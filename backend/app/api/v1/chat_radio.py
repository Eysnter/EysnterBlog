"""Public chat radio and separately JWT-authenticated administrator controls."""
import os
import time
import unicodedata
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Response, Query
from sqlalchemy import select, or_, case
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.chat_admin import require_chat_manager
from app.models.user import User
from app.models.chat import ChatRoom, ChatIdentity
from app.models.chat_radio import ChatRadioRoom, ChatRadioLibrary
from app.models.music import MusicLibrary, MusicTrack
from app.schemas.chat_radio import RadioRequest, RadioControl, RadioLibraryUpdate, RadioVote
from app.services.chat_radio import RadioState, RadioError, authorized_sources, parse_authorized_lyrics
from app.services.chat_service import (
    authenticate_identity, get_room, get_settings, check_chat_access, ChatError, chat_hub, rate_limit,
)

router=APIRouter()
admin_router=APIRouter()
PREFIX="/rooms/{room_id}/radio"

def _error(status,message):
    return HTTPException(status_code=status,detail={"code":"radio_error","message":message})

def _authorize(db,room_id,authorization,write=False):
    # No guest-controlled role parameters or user IDs.
    try:
        kind,_,token=(authorization or "").partition(" ")
        identity=authenticate_identity(db,token.strip() if kind.lower()=="bearer" else None,required=True)
        room=get_room(db,room_id)
        check_chat_access(db,identity,room,write=write)
        rate_limit(("radio-write" if write else "radio-read",identity.id),24 if write else 150,60)
        return identity
    except ChatError as exc:
        raise exc.as_http()

def _tracks_stmt():
    return select(MusicTrack).join(MusicLibrary,MusicTrack.library_id==MusicLibrary.id).where(
        MusicTrack.is_active.is_(True),MusicLibrary.is_active.is_(True),MusicLibrary.is_public.is_(True))

def _track_data(track,approved):
    result={"id":track.id,"title":track.title,"artist":track.artist,"album":track.album or "",
            "duration_ms":None,"audio_url":None,"source_label":"站点音乐收藏（仅来源）","playable":False,
            "has_lyrics":False}
    if approved:
        result.update(audio_url=approved["audio_url"],duration_ms=approved["duration_ms"],
                      playable=True,source_label="站点授权媒体",has_lyrics=bool(approved["lyrics_authorized"] and track.lyrics))
    return result

def _catalog(db):
    authorized=authorized_sources(os.getenv("CHAT_RADIO_TRACKS",""))
    return {track.id:_track_data(track,authorized[track.id]) for track in db.scalars(_tracks_stmt().where(MusicTrack.id.in_(authorized)))} if authorized else {}

def _public_metadata(db,ids):
    if not ids:return {}
    authorized=authorized_sources(os.getenv("CHAT_RADIO_TRACKS",""))
    return {track.id:_track_data(track,authorized.get(track.id)) for track in db.scalars(_tracks_stmt().where(MusicTrack.id.in_(ids)))}

def _disable_media(track):
    return {**track,"playable":False,"audio_url":None,"has_lyrics":False}

def _enabled(db):
    try:settings=get_settings(db)
    except ChatError as exc:raise exc.as_http()
    return bool(settings.enabled and settings.radio_enabled)

def _state(db,room_id,*,mutation=None):
    # Lock an existing parent row before reading/writing state, including the
    # first request. This serializes different worker processes on MySQL.
    room=db.scalar(select(ChatRoom).where(ChatRoom.id==room_id).with_for_update().execution_options(populate_existing=True))
    if not room:raise _error(404,"房间不存在。")
    now=int(time.time()*1000)
    enabled=_enabled(db) and bool(room.is_active)
    if mutation and not enabled:raise _error(403,"电台尚未开启。")
    row=db.get(ChatRadioRoom,room.id,with_for_update=True)
    catalog=_catalog(db)
    state=RadioState(row.state if row else None,catalog=catalog if enabled else {})
    old=state.export()
    valid_ids=set(catalog)
    # Changing or revoking an audio authorization invalidates persisted
    # entries instead of returning their previous URLs.
    invalid=[]
    for entry in ([old["current"]] if old["current"] else [])+old["queue"]:
        prev=entry["track"]
        fresh=catalog.get(prev["id"])
        if not fresh or any(prev[k]!=fresh[k] for k in ("audio_url","duration_ms")):
            invalid.append(prev["id"])
    state.catalog={i:t for i,t in catalog.items() if i not in invalid} if enabled else {}
    if not enabled:
        if state.data["rotation_mode"]!="off":
            state.data["rotation_mode"]="off";state._bump()
        state.prune(set(),now)
    else:
        state.prune(valid_ids-set(invalid),now)
        for entry in ([state.data["current"]] if state.data["current"] else [])+state.data["queue"]:
            fresh=catalog.get(entry["track"]["id"])
            if fresh and fresh!=entry["track"]:entry["track"]=fresh;state._bump()
    try:
        if mutation:mutation(state,catalog,now)
        snapshot={**state.snapshot(now),"room_id":room_id,"enabled":enabled,"available_tracks":len(catalog) if enabled else 0}
    except RadioError as exc:
        db.rollback()
        raise _error(exc.status,str(exc))
    new=state.export()
    changed=new!=old
    if changed:
        if row:row.state=new
        else:db.add(ChatRadioRoom(room_id=room_id,state=new))
        db.commit()
    else:db.rollback()
    return snapshot,changed

async def _publish(room_id,snapshot,changed):
    if changed:
        # Same existing WebSocket hub, not a second connection. Client polling
        # remains authoritative for reconnect and cross-worker synchronization.
        await chat_hub.broadcast(room_id,{"type":"radio.updated","data":snapshot})
    return snapshot

@router.get(PREFIX)
async def radio_status(room_id:int,response:Response,authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    _authorize(db,room_id,authorization)
    response.headers["Cache-Control"]="no-store"
    return await _publish(room_id,*_state(db,room_id))

@router.get(PREFIX+"/tracks")
def radio_tracks(room_id:int,response:Response,q:str=Query("",max_length=100),page:int=Query(1,ge=1,le=1000),size:int=Query(30,ge=1,le=100),track_id:int|None=Query(None,gt=0),authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    _authorize(db,room_id,authorization)
    response.headers["Cache-Control"]="no-store"
    enabled=_enabled(db)
    authorized=authorized_sources(os.getenv("CHAT_RADIO_TRACKS",""))
    stmt=_tracks_stmt()
    if track_id is not None:stmt=stmt.where(MusicTrack.id==track_id)
    query=q.strip()
    if query:
        # SQLAlchemy escapes literal wildcard characters; bounded query and pagination.
        stmt=stmt.where(or_(MusicTrack.title.contains(query,autoescape=True),MusicTrack.artist.contains(query,autoescape=True),MusicTrack.album.contains(query,autoescape=True)))
    ordering=[case((MusicTrack.id.in_(authorized),0),else_=1)] if authorized else []
    rows=list(db.scalars(stmt.order_by(*ordering,MusicTrack.id.desc()).offset((page-1)*size).limit(size+1)))
    tracks=[_track_data(t,authorized.get(t.id)) for t in rows[:size]]
    if not enabled:tracks=[_disable_media(t) for t in tracks]
    return {"enabled":enabled,"tracks":tracks,"page":page,"has_more":len(rows)>size}

@router.get(PREFIX+"/tracks/{track_id}/lyrics")
def radio_lyrics(room_id:int,track_id:int,response:Response,authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    _authorize(db,room_id,authorization)
    response.headers["Cache-Control"]="no-store"
    approved=authorized_sources(os.getenv("CHAT_RADIO_TRACKS","")).get(track_id)
    if not approved or not approved["lyrics_authorized"] or not _enabled(db):return {"lines":[]}
    track=db.scalar(_tracks_stmt().where(MusicTrack.id==track_id))
    return {"lines":parse_authorized_lyrics(track.lyrics,approved["duration_ms"]) if track else []}

@router.get(PREFIX+"/history")
async def radio_history(room_id:int,response:Response,limit:int=Query(50,ge=1,le=100),authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    _authorize(db,room_id,authorization)
    response.headers["Cache-Control"]="no-store"
    await _publish(room_id,*_state(db,room_id))
    row=db.get(ChatRadioRoom,room_id)
    history=(row.state.get("history",[]) if row else [])[:limit]
    tracks=_public_metadata(db,{x["track_id"] for x in history})
    enabled=_enabled(db)
    return {"items":[{**entry,"track":tracks[entry["track_id"]] if enabled else _disable_media(tracks[entry["track_id"]])}
                     for entry in history if entry["track_id"] in tracks]}

def _library_payload(db,state):
    favorites=state.get("favorites",[])
    playlists=state.get("playlists",[])
    tracks=_public_metadata(db,set(favorites)|{i for p in playlists for i in p["track_ids"]})
    enabled=_enabled(db)
    return {"revision":state.get("revision",0),"favorites":[i for i in favorites if i in tracks],
            "playlists":[{**p,"track_ids":[i for i in p["track_ids"] if i in tracks]} for p in playlists],
            "tracks":[t if enabled else _disable_media(t) for t in tracks.values()]}

@router.get(PREFIX+"/library")
def radio_library(room_id:int,response:Response,authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    identity=_authorize(db,room_id,authorization)
    response.headers["Cache-Control"]="no-store"
    row=db.get(ChatRadioLibrary,identity.id)
    return _library_payload(db,row.state if row else {})

@router.put(PREFIX+"/library")
def save_radio_library(room_id:int,body:RadioLibraryUpdate,response:Response,authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    identity=_authorize(db,room_id,authorization,write=True)
    response.headers["Cache-Control"]="no-store"
    actor=identity.id
    # Serialize first-write and updates for a single owner across rooms/workers.
    db.scalar(select(ChatIdentity.id).where(ChatIdentity.id==actor).with_for_update())
    row=db.get(ChatRadioLibrary,actor,with_for_update=True)
    old=row.state if row else {}
    if body.revision!=old.get("revision",0):raise _error(409,"歌单已在其他窗口更新，请刷新后重试。")
    favorites=list(dict.fromkeys(body.favorites))
    playlists=[]
    seen=set()
    for playlist in body.playlists:
        key=str(playlist.id)
        name="".join(c for c in unicodedata.normalize("NFC",playlist.name) if not unicodedata.category(c).startswith("C")).strip()
        if not name or key in seen:raise _error(422,"歌单名称无效或编号重复。")
        seen.add(key);playlists.append({"id":key,"name":name,"track_ids":list(dict.fromkeys(playlist.track_ids))})
    ids=set(favorites)|{i for p in playlists for i in p["track_ids"]}
    if ids-set(_public_metadata(db,ids)):raise _error(422,"歌单中存在不可见或已经移除的曲目，请刷新。")
    state={"revision":body.revision+1,"favorites":favorites,"playlists":playlists}
    if row:row.state=state
    else:db.add(ChatRadioLibrary(identity_id=actor,state=state))
    db.commit()
    return _library_payload(db,state)

@router.post(PREFIX+"/requests")
async def request_song(room_id:int,body:RadioRequest,authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    identity=_authorize(db,room_id,authorization,write=True)
    actor,name=identity.public_id,identity.nickname
    def op(state,catalog,now):
        track=catalog.get(body.track_id)
        if not track:raise RadioError("该曲目尚未授权聊天室同步播放。",422)
        state.request(track,actor,name,str(body.request_id),now)
    return await _publish(room_id,*_state(db,room_id,mutation=op))

@router.delete(PREFIX+"/requests/{request_id}")
async def cancel_song(room_id:int,request_id:UUID,authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    identity=_authorize(db,room_id,authorization,write=True)
    actor=identity.public_id
    return await _publish(room_id,*_state(db,room_id,mutation=lambda s,c,t:s.cancel(str(request_id),actor,t)))

@router.post(PREFIX+"/requests/{request_id}/vote")
async def vote_song(room_id:int,request_id:UUID,body:RadioVote,authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    identity=_authorize(db,room_id,authorization,write=True)
    actor=identity.public_id
    user=db.get(User,identity.admin_user_id) if identity.role=="admin" and identity.admin_user_id else None
    direct=bool(user and user.is_active and user.is_superuser)
    return await _publish(room_id,*_state(db,room_id,mutation=lambda s,c,t:s.vote(str(request_id),actor,str(body.request_id),t,body.vote,direct)))

@router.post(PREFIX+"/control")
async def public_control(room_id:int,body:RadioControl,authorization:str|None=Header(default=None),db:Session=Depends(get_db)):
    identity=_authorize(db,room_id,authorization,write=True)
    # Chat admin token must be associated with a currently active superuser.
    user=db.get(User,identity.admin_user_id) if identity.role=="admin" and identity.admin_user_id else None
    if not user or not user.is_active or not user.is_superuser:raise _error(403,"仅管理员可以控制全房间播放。")
    actor=f"admin:{user.id}"
    return await _publish(room_id,*_state(db,room_id,mutation=lambda s,c,t:s.control(body.action,actor,str(body.request_id),t)))

@admin_router.get(PREFIX)
async def management_status(room_id:int,response:Response,user:User=Depends(require_chat_manager),db:Session=Depends(get_db)):
    response.headers["Cache-Control"]="no-store"
    return await _publish(room_id,*_state(db,room_id))

@admin_router.post(PREFIX+"/control")
async def management_control(room_id:int,body:RadioControl,user:User=Depends(require_chat_manager),db:Session=Depends(get_db)):
    actor=f"admin:{user.id}"
    return await _publish(room_id,*_state(db,room_id,mutation=lambda s,c,t:s.control(body.action,actor,str(body.request_id),t)))





