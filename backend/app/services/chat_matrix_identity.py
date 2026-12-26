"""Matrix verified account device bindings and explicitly trusted relay metadata."""
from __future__ import annotations
import asyncio, hashlib, io, os, re, secrets
from datetime import datetime,timedelta
from urllib.parse import urlsplit,urljoin
from uuid import NAMESPACE_URL,uuid5
from cryptography.fernet import Fernet, InvalidToken
from PIL import Image, ImageOps
import httpx
from app.models.chat import ChatIdentity,ChatMessage,ChatRoom
from app.models.chat_matrix import ChatMatrixAccount,ChatMatrixActor,ChatMatrixOutbox,ChatMatrixAction

PREFIX=re.compile(r"^\[ID:([^\]\r\n]{1,160})\];\[URL:([^\]\r\n]{1,500})\](?:\r?\n)?([\s\S]*)$")
RELAY_FIELD="com.aiovtue.chat.relay"
STRUCTURED_FIELD="org.tea-room.bridge"
ACTOR_ID=re.compile(r"^[A-Za-z0-9_.:@-]{1,128}$")


def mx():
    from app.services import chat_matrix
    return chat_matrix


def cipher():
    try:return Fernet(os.environ.get("CHAT_MATRIX_ACCOUNT_KEY","").encode("ascii"))
    except (ValueError,TypeError,UnicodeError):return None


def account_login_available(state):
    return bool(cipher() and mx().credentials_ready(state))


def account_for_identity(db,state,identity_id):
    if not state:return None
    row=db.query(ChatMatrixAccount).filter_by(identity_id=identity_id,active=True,homeserver=state.homeserver).first()
    return row if row and row.token_ciphertext else None


def account_token(row):
    c=cipher()
    if not c or not row or not row.token_ciphertext:return None
    try:return c.decrypt(row.token_ciphertext.encode("ascii")).decode("utf-8")
    except (InvalidToken,UnicodeError,ValueError):return None


def account_status(db,identity):
    state=mx().get_state(db);row=db.query(ChatMatrixAccount).filter_by(identity_id=identity.id).first()
    available=account_login_available(state) and mx().chat_enabled(db)
    connected=bool(available and row and row.active and row.homeserver==state.homeserver and account_token(row))
    status="connected" if connected else "disconnected" if row else "ready" if available else "unavailable"
    return {"enabled":available,"state":status,"matrix_id":row.matrix_user_id if row else "","homeserver":state.homeserver if available else "","error":row.last_error if row else None}


async def connect_account(db,identity,matrix_id,password,accept_invites=False,*,client_factory=None):
    state=mx().get_state(db)
    if not account_login_available(state) or not mx().chat_enabled(db):raise mx().MatrixError("account_login_unavailable")
    if not isinstance(matrix_id,str) or not matrix_id.startswith("@") or not mx().ID_PATTERN.fullmatch(matrix_id) or matrix_id==state.bot_user_id or not isinstance(password,str) or not 1<=len(password)<=1024 or any(ord(c)<32 for c in password):raise mx().MatrixError("invalid_account_input")
    old=db.query(ChatMatrixAccount).filter_by(identity_id=identity.id).first()
    if old and old.active:raise mx().MatrixError("disconnect_first")
    duplicate=db.query(ChatMatrixAccount).filter_by(homeserver=state.homeserver,matrix_user_id=matrix_id).first()
    if duplicate and duplicate.identity_id!=identity.id:raise mx().MatrixError("account_already_linked")
    maker=client_factory or mx().MatrixClient
    # Explicit password login creates a device on an EXISTING account; no registration.
    async with maker(state.homeserver,"",password_login=True) as anonymous:
        answer=await anonymous.request("POST","/_matrix/client/v3/login",body={"type":"m.login.password","identifier":{"type":"m.id.user","user":matrix_id},"password":password,"initial_device_display_name":"Eysnter Blog bridge"})
    token=answer.get("access_token");device=answer.get("device_id")
    if answer.get("user_id")!=matrix_id or not isinstance(token,str) or not 1<=len(token)<=4000 or any(c.isspace() for c in token):raise mx().MatrixError("account_identity_mismatch")
    try:
        async with maker(state.homeserver,token) as client:
            who=await client.whoami()
            if who.get("user_id")!=matrix_id:raise mx().MatrixError("account_identity_mismatch")
            if accept_invites and state.allow_invite_rooms:
                allowed=[m["matrix_room_id"] for m in state.room_mappings if mx().room_eligible(db,m["room_id"])]
                if allowed:
                    sync=await client.sync(allowed,None)
                    rooms=sync.get("rooms",{});invites=rooms.get("invite",{}) if isinstance(rooms,dict) else {}
                    if isinstance(invites,dict):
                        from urllib.parse import quote
                        for remote in allowed:
                            info=invites.get(remote,{});events=info.get("invite_state",{}).get("events",[]) if isinstance(info,dict) and isinstance(info.get("invite_state",{}),dict) else []
                            if isinstance(events,list) and any(isinstance(e,dict) and e.get("type")=="m.room.member" and e.get("state_key")==matrix_id and isinstance(e.get("content"),dict) and e["content"].get("membership")=="invite" for e in events):
                                await client.request("POST",f"/_matrix/client/v3/join/{quote(remote,safe='')}",body={})
            # Login proof must succeed even if not joined; sender verifies joined room per delivery.
        c=cipher()
        if not c:raise mx().MatrixError("account_login_unavailable")
        row=old or ChatMatrixAccount(identity_id=identity.id,homeserver=state.homeserver,matrix_user_id=matrix_id)
        if old:row.generation+=1
        row.homeserver=state.homeserver;row.matrix_user_id=matrix_id;row.token_ciphertext=c.encrypt(token.encode("utf-8")).decode("ascii");row.device_id=device if isinstance(device,str) and len(device)<=255 else None;row.active=True;row.last_error=None
        db.add(row);db.commit();return account_status(db,identity)
    except Exception:
        db.rollback()
        # Best-effort revoke the just-created device on failed local commit/verification.
        try:
            async with maker(state.homeserver,token) as client:await client.request("POST","/_matrix/client/v3/logout",body={})
        except Exception:pass
        raise


async def disconnect_account(db,identity,*,client_factory=None):
    row=db.query(ChatMatrixAccount).filter_by(identity_id=identity.id).first()
    if not row or not row.active:return account_status(db,identity)
    token=account_token(row);host=row.homeserver
    row.active=False;row.token_ciphertext=None;row.generation+=1;row.last_error=None
    for Job in (ChatMatrixOutbox,ChatMatrixAction):
        db.query(Job).filter_by(account_id=row.id,state="pending").update({"state":"cancelled","error":"account_disconnected"},synchronize_session=False)
    db.commit()
    if token and mx().host_allowed(host):
        try:
            async with (client_factory or mx().MatrixClient)(host,token) as client:await client.request("POST","/_matrix/client/v3/logout",body={})
        except Exception:row.last_error="remote_device_logout_failed";db.commit()
    elif token is None:row.last_error="remote_device_logout_unverified";db.commit()
    return account_status(db,identity)


def relay_actor_id(state,identity):
    return hashlib.sha256((state.bot_user_id+":"+identity.public_id).encode("utf-8")).hexdigest()


def shared_content(state,identity,body):
    nick=(mx().clean_text(identity.nickname,40) or "Guest").replace("\n"," ").replace("\t"," ").replace("]"," ")
    site=state.site_origin or ""
    stable=relay_actor_id(state,identity)
    fallback=f"[Eysnter Blog] {nick}: {body}"
    result={"msgtype":"m.text","body":fallback,RELAY_FIELD:{"userId":stable}}
    if site:
        avatar=identity.avatar_url if isinstance(identity.avatar_url,str) and identity.avatar_url.startswith("/") and not identity.avatar_url.startswith("//") else "/favicon.ico"
        avatar_url=urljoin(site+"/",avatar)
        result["body"]=f"[ID:{nick} · Eysnter Blog];[URL:{avatar_url}]\n{body}"
        result[STRUCTURED_FIELD]={"version":1,"site":site,"actor":{"id":stable,"nick":nick,"avatar":avatar_url},"text":body}
    return result


def trusted_relay(state,sender):
    return next((r for r in (state.trusted_relays or []) if isinstance(r,dict) and r.get("sender")==sender),None)


def relay_info(state,sender,content,profile=None):
    """Return stable actor identity and text; metadata from unlisted senders is inert."""
    profile=profile if isinstance(profile,dict) else {}
    native_nick=mx().clean_text(profile.get("displayname"),100) or sender
    native_nick=("Matrix "+native_nick)[:40] if native_nick==sender else native_nick[:40]
    trusted=trusted_relay(state,sender)
    body=content.get("body")
    actor_id="native";nick=native_nick;site=None;label=sender.split(":",1)[-1][:100];avatar=profile.get("avatar_url") if isinstance(profile.get("avatar_url"),str) else None
    if trusted:
        site=trusted["site"];label=trusted["site_name"]
        struct=content.get(STRUCTURED_FIELD)
        if isinstance(struct,dict) and struct.get("version")==1 and isinstance(struct.get("actor"),dict):
            actor=struct["actor"];key=actor.get("id");name=mx().clean_text(actor.get("nick"),80);original=struct.get("text")
            if isinstance(key,str) and ACTOR_ID.fullmatch(key) and name and isinstance(original,str):
                actor_id=key;nick=name[:40];body=original;avatar=actor.get("avatar") if isinstance(actor.get("avatar"),str) else None
        if actor_id=="native" and isinstance(body,str):
            parsed=PREFIX.fullmatch(body)
            relay=content.get(RELAY_FIELD)
            if parsed:
                nick=(mx().clean_text(parsed[1],160) or sender)[:40];avatar=parsed[2];body=parsed[3]
                hint=relay.get("userId") if isinstance(relay,dict) else None
                actor_id=hint if isinstance(hint,str) and ACTOR_ID.fullmatch(hint) else "legacy-"+hashlib.sha256(nick.encode("utf-8")).hexdigest()
    key=hashlib.sha256((state.homeserver+"\0"+sender+"\0"+actor_id).encode("utf-8")).hexdigest()
    return {"key":key,"nick":nick,"site":site,"label":label,"trusted":bool(trusted),"avatar":avatar,"body":body}


def external_actor(db,state,sender,info):
    uid=str(uuid5(NAMESPACE_URL,"eysnter-matrix-actor:"+info["key"]))
    actor=db.query(ChatMatrixActor).filter_by(actor_key=info["key"]).first()
    identity=db.get(ChatIdentity,actor.identity_id) if actor else db.query(ChatIdentity).filter_by(public_id=uid).first()
    if not actor and not identity and not info["trusted"]:
        legacy=str(uuid5(NAMESPACE_URL,"eysnter-matrix:"+state.homeserver+":"+sender))
        identity=db.query(ChatIdentity).filter_by(public_id=legacy,source="matrix").first()
    if identity and identity.source!="matrix":return None,None
    if not identity:
        identity=ChatIdentity(public_id=uid,nickname=info["nick"],role="matrix",source="matrix",token_hash=hashlib.sha256(secrets.token_bytes(32)).hexdigest(),expires_at=datetime.utcnow()-timedelta(days=1),is_active=True)
        db.add(identity);db.flush()
    identity.nickname=info["nick"]
    if not actor:
        actor=ChatMatrixActor(identity_id=identity.id,sender_user_id=sender,actor_key=info["key"],source_label=info["label"],trusted_relay=info["trusted"]);db.add(actor);db.flush()
    actor.source_site=info["site"];actor.source_label=info["label"];actor.trusted_relay=info["trusted"]
    return identity,actor


async def update_avatar(client,actor,info):
    ref=info.get("avatar")
    if not isinstance(ref,str) or not 1<=len(ref)<=500 or actor.avatar_ref==ref:return
    actor.avatar_ref=ref;actor.avatar_blob=None
    try:
        if mx().media_path(ref):
            raw,mime=await client.download(ref,1_000_000)
        elif info["trusted"] and info.get("site"):
            raw,mime=await trusted_avatar(ref,info["site"])
        else:return
        if mime not in ("image/jpeg","image/png","image/webp","image/gif","image/avif"):return
        with Image.open(io.BytesIO(raw)) as im:
            if im.width*im.height>4_000_000:return
            im=ImageOps.exif_transpose(im).convert("RGBA");im.thumbnail((160,160));out=io.BytesIO();im.save(out,"WEBP",quality=85)
            if out.tell()<=128_000:actor.avatar_blob=out.getvalue()
    except Exception:pass  # readable name/default avatar, not a broken message


async def trusted_avatar(raw,site):
    parts=urlsplit(raw);expected=mx().homeserver_origin(site)
    if parts.scheme!="https" or parts.username is not None or parts.password is not None or parts.port not in (None,443) or not parts.hostname or "https://"+mx().normalized_host(parts.hostname)!=expected or parts.fragment:raise ValueError("avatar_origin")
    host=urlsplit(expected).hostname
    addresses=await mx().resolve_public_host(host)
    async def load():
        async with httpx.AsyncClient(verify=True,trust_env=False,follow_redirects=False,timeout=4,headers={"Accept-Encoding":"identity","Connection":"close"}) as http:
            for addr in addresses[:2]:
                try:
                    async with http.stream("GET",httpx.URL(raw).copy_with(host=addr),headers={"Host":host},extensions={"sni_hostname":host}) as res:
                        if res.status_code!=200 or res.headers.get("content-encoding","identity").lower() not in ("identity",""):continue
                        b=bytearray()
                        async for chunk in res.aiter_raw(chunk_size=16384):
                            if len(b)+len(chunk)>1_000_000:raise ValueError("avatar_too_large")
                            b.extend(chunk)
                        return bytes(b),res.headers.get("content-type","").split(";",1)[0].lower()
                except httpx.HTTPError:continue
        raise ValueError("avatar_unavailable")
    return await asyncio.wait_for(load(),5)


def matrix_identity_public(db,identity_id):
    actor=db.query(ChatMatrixActor).filter_by(identity_id=identity_id).first()
    if not actor:return {}
    result={"matrix_id":actor.sender_user_id,"source_site":actor.source_site or "","source_label":actor.source_label,"trusted_relay":bool(actor.trusted_relay)}
    if actor.avatar_blob:result["avatar_url"]=f"/api/chat/matrix/avatars/{identity_id}"
    return result


def public_avatar(db,identity_id):
    if not mx().chat_enabled(db):return None
    actor=db.query(ChatMatrixActor).filter_by(identity_id=identity_id).first()
    if not actor or not actor.avatar_blob:return None
    visible=db.query(ChatMessage.id).join(ChatRoom,ChatRoom.id==ChatMessage.room_id).filter(ChatMessage.identity_id==identity_id,ChatMessage.retracted_at.is_(None),ChatRoom.is_active.is_(True),ChatRoom.is_public.is_(True)).first()
    return actor.avatar_blob if visible else None
