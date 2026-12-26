"""Room-scoped profile reads, personal edits and statistics; explicit administrator badge controls."""
from typing import Literal
from fastapi import APIRouter, Depends, Request, Response, Query, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.core.database import get_db
from app.api.v1.chat_public import ChatRoute, validate_origin, actor
from app.api.v1.chat_admin import require_chat_manager
from app.models.chat import ChatIdentity,ChatMessage
from app.services.chat_service import ChatError, get_room, check_chat_access, rate_limit, _clean, _safe_avatar, AVATAR_PRESETS, chat_hub
from app.services.chat_profile import profile_row,profile_data,room_stats,own_records

router=APIRouter(prefix="/public/chat/profile",route_class=ChatRoute,dependencies=[Depends(validate_origin)])
admin_router=APIRouter(prefix="/profiles",dependencies=[Depends(require_chat_manager)])

class ProfileEdit(BaseModel):
    model_config=ConfigDict(extra="forbid")
    nickname:str|None=Field(None,max_length=40)
    avatar_url:str|None=Field(None,max_length=300)
    status:str|None=Field(None,max_length=20)
    bio:str|None=Field(None,max_length=160)
    availability:Literal["online","away","busy"]|None=None

class BadgeEdit(BaseModel):
    model_config=ConfigDict(extra="forbid")
    badge:str|None=Field(None,max_length=24)
    badge_color:Literal["mint","blue","peach","violet","gold"]|None=None
    clear_status:bool=False
    clear_bio:bool=False

def guard(db,request,response,room_id):
    me=actor(db,request)
    check_chat_access(db,me,get_room(db,room_id))
    response.headers["Cache-Control"]="private, no-store"
    return me

def commit(db):
    try:db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ChatError("profile_conflict","资料正在更新，请重试",409) from exc

@router.get("/me")
def own(request:Request,response:Response,room_id:int=Query(gt=0),db:Session=Depends(get_db)):
    me=guard(db,request,response,room_id)
    return profile_data(db,me)

@router.patch("/me")
def edit(body:ProfileEdit,request:Request,response:Response,room_id:int=Query(gt=0),db:Session=Depends(get_db)):
    me=guard(db,request,response,room_id)
    rate_limit(f"profile:{me.id}",12,60)
    if body.nickname is not None and me.role!="admin":
        me.nickname=_clean(body.nickname,40,True)
    if "avatar_url" in body.model_fields_set:
        if body.avatar_url and body.avatar_url not in AVATAR_PRESETS:
            raise ChatError("invalid_avatar","请选择本站头像",422)
        me.avatar_url=_safe_avatar(body.avatar_url)
    profile=profile_row(db,me.id,True)
    if body.status is not None:profile.status=_clean(body.status.replace("\n"," ").replace("\r"," ").replace("\t"," "),20)
    if body.bio is not None:profile.bio=_clean(body.bio,160)
    if body.availability is not None:profile.availability=body.availability
    commit(db)
    return profile_data(db,me)

@router.get("/users/{user_id}")
def user(user_id:int,request:Request,response:Response,room_id:int=Query(gt=0),db:Session=Depends(get_db)):
    me=guard(db,request,response,room_id)
    rate_limit(f"profile-read:{me.id}",90,60)
    other=db.get(ChatIdentity,user_id)
    if not other or (other.id!=me.id and not any(member["id"]==user_id for member in chat_hub.presence(room_id)["items"]) and not db.query(ChatMessage.id).filter(
        ChatMessage.room_id==room_id,ChatMessage.identity_id==user_id,ChatMessage.retracted_at.is_(None)).first()):
        raise ChatError("profile_not_found","此房间暂无该成员资料",404)
    return {**profile_data(db,other),"stats":room_stats(db,room_id,30,other.id)}

@router.get("/stats")
def stats(request:Request,response:Response,room_id:int=Query(gt=0),days:int=Query(30,ge=7,le=90),db:Session=Depends(get_db)):
    me=guard(db,request,response,room_id)
    if days not in (7,30,90):raise ChatError("invalid_range","请选择 7、30 或 90 天",422)
    rate_limit(f"profile-stats:{me.id}",35,60)
    return {"room":room_stats(db,room_id,days),"self":room_stats(db,room_id,days,me.id)}

@router.get("/records")
def records(request:Request,response:Response,room_id:int=Query(gt=0),before:int|None=Query(None,gt=0),db:Session=Depends(get_db)):
    me=guard(db,request,response,room_id)
    rate_limit(f"profile-records:{me.id}",45,60)
    return own_records(db,room_id,me.id,before)

@admin_router.get("/{identity_id}")
def admin_read(identity_id:int,response:Response,db:Session=Depends(get_db)):
    me=db.get(ChatIdentity,identity_id)
    if not me:raise HTTPException(404,"成员不存在")
    response.headers["Cache-Control"]="private, no-store"
    return profile_data(db,me)

@admin_router.patch("/{identity_id}")
def admin_edit(identity_id:int,body:BadgeEdit,response:Response,db:Session=Depends(get_db)):
    me=db.get(ChatIdentity,identity_id)
    if not me:raise HTTPException(404,"成员不存在")
    p=profile_row(db,me.id,True)
    if body.badge is not None:p.badge=_clean(body.badge,24,True) if body.badge.strip() else ""
    if body.badge_color is not None:p.badge_color=body.badge_color
    if body.clear_status:p.status=""
    if body.clear_bio:p.bio=""
    commit(db)
    response.headers["Cache-Control"]="private, no-store"
    return profile_data(db,me)


