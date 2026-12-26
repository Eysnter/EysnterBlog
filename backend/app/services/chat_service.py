"""Chat persistence, policy, safe image storage and one-process realtime transport."""
from __future__ import annotations
import asyncio, hashlib, io, os, re, secrets, threading, time, unicodedata
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from uuid import uuid4
from fastapi import HTTPException, WebSocket
from sqlalchemy import or_,func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.models.chat import ChatSettings, ChatRoom, ChatIdentity, ChatAttachment, ChatMessage, ChatReport, ChatModeration, ChatReaction, ChatMessageAttachment
from app.services import chat_extensions as ext
from app.schemas.chat import ChatMessageCreate, ChatReportCreate, ChatSessionCreate

TOKEN_PREFIX="eychat_"
AVATAR_PRESETS={f"/images/design-preview-avatar-{i}.svg" for i in (1,2,3)}
MAX_IMAGE_BYTES=5*1024*1024
MAX_IMAGE_PIXELS=16_000_000
_SESSION_DAYS=7

class ChatError(Exception):
    def __init__(self,code:str,message:str,status:int=400):
        self.code=code;self.message=message;self.status=status
        super().__init__(message)
    def as_http(self):return HTTPException(status_code=self.status,detail={"code":self.code,"message":self.message})

def utcnow():return datetime.utcnow()
def iso(value):return value.replace(tzinfo=timezone.utc).isoformat().replace("+00:00","Z") if value else None

def ensure_chat_schema(bind):
    from app.models.base import Base
    Base.metadata.create_all(bind=bind,tables=[m.__table__ for m in (ChatSettings,ChatRoom,ChatIdentity,ChatAttachment,ChatMessage,ChatModeration,ChatReport,ChatReaction)])
    ext.ensure_chat_extension_schema(bind)
    with Session(bind=bind) as db:
        try:
            if db.get(ChatSettings,1) is None:
                db.add(ChatSettings(id=1))
                if not db.query(ChatRoom.id).first():
                    db.add(ChatRoom(slug="chat",title="公共大厅",description="欢迎来聊聊今天的见闻。",kind="text"))
                db.commit()
        except IntegrityError:db.rollback()

def get_settings(db):
    row=db.get(ChatSettings,1,populate_existing=True)
    if not row:raise ChatError("chat_unavailable","聊天服务尚未初始化",503)
    return row

def serialize_settings(r):
    return dict(enabled=bool(r.enabled),allow_guest_read=bool(r.allow_guest_read),allow_guest_write=bool(r.allow_guest_write),allow_uploads=bool(r.allow_uploads),max_message_length=min(2000,max(1,r.max_message_length or 1000)),matrix_enabled=bool(r.matrix_enabled),radio_enabled=bool(r.radio_enabled),radio_name=r.radio_name or "",radio_description=r.radio_description or "")
def serialize_room(r):
    return dict(id=r.id,slug=r.slug,title=r.title,description=r.description or "",announcement=r.announcement or "",kind=r.kind,is_public=bool(r.is_public),is_active=bool(r.is_active),created_at=iso(r.created_at))
def _safe_avatar(v):return v if v in AVATAR_PRESETS else None
def serialize_identity(r,db=None):
    result=dict(id=r.id,public_id=r.public_id,nickname=r.nickname,avatar_url=_safe_avatar(r.avatar_url),role=r.role,source=r.source or "local")
    if db is not None and r.source=="matrix":
        try:
            from app.services.chat_matrix import matrix_identity_public
            result.update(matrix_identity_public(db,r.id) or {})
        except (ImportError,AttributeError):pass
    return result
def serialize_attachment(r):
    return dict(id=r.id,url=f"/api/chat/attachments/{r.id}",mime=r.mime,size=r.size,width=r.width,height=r.height,kind=r.kind or "image",name=r.name or "chat-attachment.webp",duration_ms=r.duration_ms)
def serialize_message(db,r,viewer_id=None):
    actor=db.get(ChatIdentity,r.identity_id)
    attachment=db.get(ChatAttachment,r.attachment_id) if r.attachment_id and not r.retracted_at else None
    quote=None
    if r.reply_to_id:
        other=db.get(ChatMessage,r.reply_to_id)
        if other and other.room_id==r.room_id:
            author=db.get(ChatIdentity,other.identity_id)
            quote=dict(id=other.id,author_name=author.nickname if author else "已注销成员",text=(other.text or "")[:140] if not other.retracted_at else "",retracted=bool(other.retracted_at),has_attachment=bool(other.attachment_id and not other.retracted_at))
    return dict(id=r.id,room_id=r.room_id,client_id=r.client_id,author=serialize_identity(actor,db) if actor else {"id":r.identity_id,"public_id":"","nickname":"已注销成员","avatar_url":None,"role":"guest"},text="" if r.retracted_at else (r.text or ""),attachment=serialize_attachment(attachment) if attachment else None,reply_to_id=r.reply_to_id,reply_to=quote,created_at=iso(r.created_at),retracted_at=iso(r.retracted_at),is_pinned=bool(r.is_pinned and not r.retracted_at),source=r.source or "local",reactions=[] if r.retracted_at else reaction_summary(db,r.id,viewer_id),**ext.message_extras(db,r,viewer_id))

def _clean(value,maximum,nickname=False):
    value=unicodedata.normalize("NFC",value or "").strip()
    value="".join(c for c in value if not unicodedata.category(c).startswith("C") or (not nickname and c in "\n\t")).strip()
    if len(value)>maximum:raise ChatError("too_long",f"内容不能超过 {maximum} 个字符",422)
    if nickname:
        if not value or any(c in value for c in ("<",">","\n","\t")):raise ChatError("invalid_nickname","请输入有效昵称",422)
        folded=unicodedata.normalize("NFKC",value).casefold().replace(" ","")
        if folded in {"admin","administrator","owner","站长","系统","管理员","官方","eysnter","eysnterblog","system"}:raise ChatError("reserved_nickname","该昵称为站点保留名称，请另选",422)
    return value

_RATE_LOCK=threading.Lock()
_RATE_BUCKETS={}
def rate_limit(key,count,span):
    now=time.monotonic()
    with _RATE_LOCK:
        if len(_RATE_BUCKETS)>8192:
            for k,values in list(_RATE_BUCKETS.items()):
                if not values or now-values[-1]>3600:_RATE_BUCKETS.pop(k,None)
            if len(_RATE_BUCKETS)>8192 and key not in _RATE_BUCKETS:raise ChatError("rate_limit","操作过于频繁，请稍后再试",429)
        values=[t for t in _RATE_BUCKETS.get(key,[]) if now-t<span]
        if len(values)>=count:raise ChatError("rate_limit","操作过于频繁，请稍后再试",429)
        _RATE_BUCKETS[key]=[*values,now]

def _token(v):return hashlib.sha256(v.encode("ascii")).hexdigest()
def authenticate_identity(db,token,required=True):
    if not token:
        if not required:return None
        raise ChatError("auth_required","请先进入聊天室",401)
    if not re.fullmatch(r"eychat_[A-Za-z0-9_-]{43}",token):raise ChatError("invalid_token","聊天会话无效或已过期",401)
    row=db.query(ChatIdentity).filter(ChatIdentity.token_hash==_token(token)).populate_existing().first()
    if not row or not row.is_active or row.expires_at<=utcnow() or row.source!="local":raise ChatError("invalid_token","聊天会话无效或已过期",401)
    if row.role=="admin":
        from app.models.user import User
        owner=db.get(User,row.admin_user_id,populate_existing=True) if row.admin_user_id else None
        if not owner or not owner.is_active or not owner.is_superuser:raise ChatError("invalid_token","管理员会话已失效",401)
    return row

def active_restrictions(db,identity,room_id=None):
    q=db.query(ChatModeration).filter(ChatModeration.identity_id==identity.id,ChatModeration.is_active.is_(True),or_(ChatModeration.expires_at.is_(None),ChatModeration.expires_at>utcnow()))
    return q.filter(or_(ChatModeration.room_id.is_(None),ChatModeration.room_id==room_id)).all() if room_id is not None else q.filter(ChatModeration.room_id.is_(None)).all()
def get_room(db,room_id):
    row=db.get(ChatRoom,room_id,populate_existing=True)
    if row is None:raise ChatError("room_not_found","房间不存在",404)
    return row
def check_chat_access(db,identity,room,write=False):
    config=get_settings(db)
    if not config.enabled:raise ChatError("chat_disabled","聊天室当前未开放",503)
    if not config.allow_guest_read and (not identity or identity.role!="admin"):
        raise ChatError("guest_read_disabled","当前聊天室未开放访客阅读",403)
    if not room.is_active:raise ChatError("room_closed","房间已关闭",404)
    if not room.is_public and (not identity or identity.role!="admin"):raise ChatError("private_room","该房间不对访客开放",403)
    if identity:
        if not identity.is_active or identity.expires_at<=utcnow():raise ChatError("invalid_token","聊天会话无效或已过期",401)
        rights=active_restrictions(db,identity,room.id)
        if any(r.kind=="ban" for r in rights):raise ChatError("banned","此账号当前不能进入该房间",403)
        if write and any(r.kind=="mute" for r in rights):raise ChatError("muted","此账号当前不能在该房间发言",403)
    if write:
        if not identity:raise ChatError("auth_required","请先进入聊天室",401)
        if identity.role!="admin" and not config.allow_guest_write:raise ChatError("read_only","当前聊天室仅开放阅读",403)
    return config

def create_session(db,payload,token,peer):
    cfg=get_settings(db)
    if not cfg.enabled:raise ChatError("chat_disabled","聊天室当前未开放",503)
    if payload.avatar_url and payload.avatar_url not in AVATAR_PRESETS:raise ChatError("invalid_avatar","请选择本站预设头像，不接受外部地址",422)
    owner=None
    if token and token.startswith(TOKEN_PREFIX):
        row=authenticate_identity(db,token)
        if not cfg.allow_guest_read and row.role!="admin":raise ChatError("guest_read_disabled","当前聊天室未开放访客阅读",403)
        if any(r.kind=="ban" for r in active_restrictions(db,row)):raise ChatError("banned","此账号当前无法进入聊天室",403)
        rate_limit(f"rename:{row.id}",5,60)
        if row.role!="admin":row.nickname=_clean(payload.nickname,40,True)
        row.avatar_url=_safe_avatar(payload.avatar_url);db.commit();db.refresh(row)
        return dict(token=token,identity=serialize_identity(row),expires_at=iso(row.expires_at))
    elif token:
        from app.services.auth import AuthService
        try:owner=AuthService.get_current_user(db,token)
        except Exception as exc:raise ChatError("invalid_token","管理员身份验证失败",401) from exc
        if not owner or not owner.is_active or not owner.is_superuser:raise ChatError("admin_required","仅站主可以使用管理员聊天身份",403)
    if not owner and not cfg.allow_guest_read:raise ChatError("guest_read_disabled","当前聊天室未开放访客阅读",403)
    rate_limit(f"session:{peer}",30,60)
    nickname=(owner.full_name or owner.username)[:40] if owner else _clean(payload.nickname,40,True)
    raw=TOKEN_PREFIX+secrets.token_urlsafe(32)
    expires=utcnow()+timedelta(days=_SESSION_DAYS)
    if owner:
        # A verified site-admin token never gains a longer-lived chat credential.
        from jose import jwt
        claim=jwt.get_unverified_claims(token)
        expires=min(expires,utcnow()+timedelta(minutes=30),datetime.utcfromtimestamp(float(claim["exp"])))
    row=ChatIdentity(public_id=str(uuid4()),nickname=nickname,avatar_url=_safe_avatar(payload.avatar_url),role="admin" if owner else "guest",admin_user_id=owner.id if owner else None,token_hash=_token(raw),expires_at=expires,is_active=True,source="local")
    db.add(row);db.commit();db.refresh(row)
    return dict(token=raw,identity=serialize_identity(row),expires_at=iso(row.expires_at))

def list_rooms(db,identity):
    cfg=get_settings(db)
    if not cfg.enabled or (not cfg.allow_guest_read and (not identity or identity.role!="admin")):return []
    if identity and any(r.kind=="ban" for r in active_restrictions(db,identity)):return []
    q=db.query(ChatRoom).filter(ChatRoom.is_active.is_(True))
    if not identity or identity.role!="admin":q=q.filter(ChatRoom.is_public.is_(True))
    out=[]
    for r in q.order_by(ChatRoom.id.asc()).all():
        try:check_chat_access(db,identity,r);out.append(serialize_room(r))
        except ChatError:pass
    return out
def history(db,identity,room,before=None,limit=50,query=None):
    check_chat_access(db,identity,room);limit=min(100,max(1,limit))
    q=db.query(ChatMessage).filter(ChatMessage.room_id==room.id)
    if before:q=q.filter(ChatMessage.id<before)
    if query:
        if len(query)>100:raise ChatError("query_too_long","搜索词过长",422)
        q=q.filter(ChatMessage.retracted_at.is_(None),ChatMessage.text.contains(query,autoescape=True))
    items=q.order_by(ChatMessage.id.desc()).limit(limit+1).all();more=len(items)>limit;page=list(reversed(items[:limit]))
    return dict(items=[serialize_message(db,r,identity.id if identity else None) for r in page],next_before=page[0].id if more and page else None,has_more=more)

def post_message(db,identity,room,payload):
    cfg=check_chat_access(db,identity,room,True);client_id=str(payload.client_id)
    text=_clean(payload.text or "",min(2000,max(1,cfg.max_message_length or 1000)))
    prior=db.query(ChatMessage).filter_by(identity_id=identity.id,client_id=client_id).first()
    if prior:
        if prior.room_id!=room.id:raise ChatError("idempotency_conflict","该消息编号已经使用",409)
        return serialize_message(db,prior),False
    ids,mentions,thread,poll=ext.prepare_message(db,identity,room,payload)
    if not text and not ids and not poll:raise ChatError("empty_message","不能发送空消息",422)
    rate_limit(f"message-fast:{identity.id}",4,4);rate_limit(f"message:{identity.id}",30,60)
    if payload.reply_to_id:
        reply=db.get(ChatMessage,payload.reply_to_id)
        if not reply or reply.room_id!=room.id or reply.retracted_at:raise ChatError("invalid_reply","引用的消息不存在或已撤回",422)
    opt_in=bool(payload.bridge_opt_in)
    if opt_in:
        from app.services.chat_matrix import public_status, MAX_BODY
        if not public_status(db,room.id)["enabled"]:
            raise ChatError("bridge_disabled","互联功能当前未开放；请取消跨站公开勾选",409)
        if poll or thread:
            raise ChatError("bridge_local_only","投票和线程消息仅支持本站，不支持跨站互联",422)
        if len(text)>MAX_BODY:
            raise ChatError("bridge_text_length",f"互联消息不能超过 {MAX_BODY} 个字符，请缩短或取消跨站公开",422)
    row=ChatMessage(room_id=room.id,identity_id=identity.id,client_id=client_id,text=text,attachment_id=ids[0] if ids else None,reply_to_id=payload.reply_to_id,thread_root_id=thread,format=payload.format,source="local",bridge_opt_in=opt_in)
    db.add(row);queued=False
    try:
        db.flush()
        ext.persist_message_extras(db,row,ids,mentions,poll)
        db.flush()
        if opt_in:
            try:
                with db.begin_nested():
                    from app.services.chat_matrix import enqueue_local_message
                    queued=enqueue_local_message(db,row)
            except Exception:
                queued=False
        db.commit();db.refresh(row)
    except IntegrityError:
        db.rollback();prior=db.query(ChatMessage).filter_by(identity_id=identity.id,client_id=client_id).first()
        if prior and prior.room_id==room.id:return serialize_message(db,prior),False
        raise ChatError("message_conflict","消息编号或附件已使用",409)
    return {**serialize_message(db,row),"bridge_queued":queued},True

def retract_message(db,identity,room,message_id):
    check_chat_access(db,identity,room)
    if not identity:raise ChatError("auth_required","请先进入聊天室",401)
    row=db.get(ChatMessage,message_id)
    if not row or row.room_id!=room.id:raise ChatError("message_not_found","消息不存在",404)
    if row.identity_id!=identity.id and identity.role!="admin":raise ChatError("forbidden","无权撤回他人消息",403)
    if not row.retracted_at and identity.role!="admin" and row.created_at<utcnow()-timedelta(minutes=5):raise ChatError("retract_expired","消息发送超过5分钟，无法撤回",409)
    if row.retracted_at:return serialize_message(db,row),False
    row.retracted_at=utcnow();row.retracted_by=identity.id;row.is_pinned=False
    if identity.role=="admin":row.retracted_by_admin_id=identity.admin_user_id
    queued=False
    if row.bridge_opt_in:
        try:
            db.flush()
            with db.begin_nested():
                from app.services.chat_matrix import enqueue_local_redaction
                queued=enqueue_local_redaction(db,row)
        except Exception:queued=False
    db.commit();db.refresh(row)
    return {**serialize_message(db,row),"bridge_redaction_queued":queued},True

def report_message(db,identity,room,payload):
    check_chat_access(db,identity,room)
    if not identity:raise ChatError("auth_required","请先进入聊天室",401)
    row=db.get(ChatMessage,payload.message_id)
    if not row or row.room_id!=room.id:raise ChatError("message_not_found","消息不存在",404)
    prior=db.query(ChatReport).filter_by(message_id=row.id,reporter_id=identity.id).first()
    if prior:return dict(id=prior.id,status=prior.status)
    reason=_clean(payload.reason,500)
    if not reason:raise ChatError("invalid_reason","请填写举报理由",422)
    rate_limit(f"reports:{identity.id}",5,600)
    report=ChatReport(room_id=room.id,message_id=row.id,reporter_id=identity.id,reason=reason,status="pending")
    db.add(report)
    try:db.commit();db.refresh(report)
    except IntegrityError:
        db.rollback();report=db.query(ChatReport).filter_by(message_id=row.id,reporter_id=identity.id).first()
        if not report:raise
    return dict(id=report.id,status=report.status)

def upload_root():
    return Path(os.environ.get("BLOG_CHAT_UPLOAD_DIR",str(Path(__file__).resolve().parents[2]/"uploads"/"chat"))).resolve()
def attachment_path(key):
    from app.services.chat_media import ALLOWED_EXTENSIONS
    if not re.fullmatch(r"[a-f0-9]{32}\.[a-z0-9]+",key) or key.rsplit(".",1)[-1] not in ALLOWED_EXTENSIONS:
        raise ChatError("invalid_attachment","附件不存在",404)
    root=upload_root();path=root/key
    if path.is_symlink() or path.resolve().parent!=root:raise ChatError("attachment_not_found","附件不存在",404)
    return path

_UPLOAD_LOCK=threading.Lock()

def _media_store(db,identity,room,raw,filename,kind):
    from app.services.chat_media import validate_media,safe_name,MediaError
    pending=db.query(ChatAttachment.id).outerjoin(ChatMessage,ChatMessage.attachment_id==ChatAttachment.id).outerjoin(ChatMessageAttachment,ChatMessageAttachment.attachment_id==ChatAttachment.id).filter(ChatMessage.id.is_(None),ChatMessageAttachment.id.is_(None))
    if pending.filter(ChatAttachment.identity_id==identity.id).count()>=8 or pending.count()>=256:
        raise ChatError("pending_uploads","待发送附件过多，请先发送已有附件",429)
    try:media=validate_media(raw,filename,kind)
    except MediaError as exc:
        status=413 if any(t in str(exc) for t in ("大小","尺寸","最长")) else 415
        raise ChatError("invalid_media",str(exc),status) from exc
    body=media.body
    from app.services.chat_media import MAX_MEDIA_BYTES,MAX_SMALL_BYTES
    if len(body)>(MAX_SMALL_BYTES if kind in {"image","sticker","file"} else MAX_MEDIA_BYTES):
        raise ChatError("attachment_size","附件大小超出限制",413)
    identity_used=db.query(func.coalesce(func.sum(ChatAttachment.size),0)).filter(ChatAttachment.identity_id==identity.id).scalar() or 0
    all_used=db.query(func.coalesce(func.sum(ChatAttachment.size),0)).scalar() or 0
    try:total_limit=min(5*1024**3,max(64*1024**2,int(os.environ.get("BLOG_CHAT_STORAGE_MAX_BYTES",512*1024**2))))
    except ValueError:total_limit=512*1024**2
    if identity_used+len(body)>32*1024**2 or all_used+len(body)>total_limit:
        raise ChatError("upload_quota","聊天附件存储配额已满",413)
    key=uuid4().hex+"."+media.extension
    path=attachment_path(key);path.parent.mkdir(parents=True,exist_ok=True)
    with path.open("xb") as f:f.write(body)
    media_name=safe_name(filename,media.extension)
    row=ChatAttachment(identity_id=identity.id,room_id=room.id,storage_key=key,mime=media.mime,
        size=len(body),width=media.width,height=media.height,kind=kind,name=media_name,duration_ms=media.duration_ms)
    db.add(row)
    try:db.flush()
    except Exception:path.unlink(missing_ok=True);raise
    return row

def store_attachment(db,identity,room,raw,filename=None,kind="image"):
    cfg=check_chat_access(db,identity,room,True)
    if not cfg.allow_uploads:raise ChatError("uploads_disabled","附件上传已关闭",403)
    rate_limit(f"upload:{identity.id}",4,60)
    with _UPLOAD_LOCK:
        row=_media_store(db,identity,room,raw,filename,kind)
        try:db.commit();db.refresh(row)
        except Exception:
            db.rollback();attachment_path(row.storage_key).unlink(missing_ok=True);raise
        return serialize_attachment(row)

def store_inbound_attachment(db,identity,room,raw,filename,kind):
    cfg=get_settings(db)
    if identity.source!="matrix" or not identity.is_active or not room.is_active or not room.is_public or not cfg.enabled or not cfg.allow_uploads or any(rule.kind in {"ban","mute"} for rule in active_restrictions(db,identity,room.id)):
        raise ChatError("forbidden","当前房间不接受互联附件",403)
    with _UPLOAD_LOCK:return _media_store(db,identity,room,raw,filename,kind)

def readable_attachment(db,identity,attachment_id):
    row=db.get(ChatAttachment,attachment_id)
    if not row:raise ChatError("attachment_not_found","附件不存在",404)
    room=get_room(db,row.room_id);check_chat_access(db,identity,room)
    published=db.query(ChatMessage).outerjoin(ChatMessageAttachment,ChatMessageAttachment.message_id==ChatMessage.id).filter(
        or_(ChatMessage.attachment_id==row.id,ChatMessageAttachment.attachment_id==row.id),
        ChatMessage.room_id==room.id,ChatMessage.retracted_at.is_(None)).first()
    if not published and (not identity or identity.id!=row.identity_id):
        raise ChatError("attachment_not_found","附件不存在",404)
    path=attachment_path(row.storage_key)
    if not path.is_file():raise ChatError("attachment_not_found","附件不存在",404)
    return path

@dataclass
class Peer:
    socket:WebSocket
    identity:dict
    room_id:int
    lock:asyncio.Lock=field(default_factory=asyncio.Lock)
class ChatHub:
    """Single-process realtime hub; MySQL retains history for reconnect."""
    def __init__(self):self.peers={}
    def online_snapshot(self):
        ids={}
        for p in self.peers.values():ids.setdefault(p.room_id,set()).add(p.identity["id"])
        return {k:len(v) for k,v in ids.items()}
    def presence(self,room_id):
        items={p.identity["id"]:p.identity for p in self.peers.values() if p.room_id==room_id}
        return dict(room_id=room_id,items=list(items.values()),online_count=len(items))
    async def _send(self,p,event):
        try:
            async with p.lock:await asyncio.wait_for(p.socket.send_json(event),2)
            return True
        except Exception:
            self.peers.pop(p.socket,None)
            try:await p.socket.close(code=1011)
            except Exception:pass
            return False
    async def send(self,socket,event):
        peer=self.peers.get(socket)
        if peer:await self._send(peer,event)
        else:await socket.send_json(event)
    async def broadcast(self,room_id,event):
        peers=[p for p in self.peers.values() if p.room_id==room_id]
        if peers:
            results=await asyncio.gather(*(self._send(p,event) for p in peers))
            if not all(results):
                await self.broadcast_presence(room_id)
        if event.get("type")=="message":
            try:
                from app.services.chat_push import queue_chat_push
                queue_chat_push(room_id,event)
            except (ImportError,AttributeError,RuntimeError):
                pass
            except Exception:
                # Push availability never affects local message fanout.
                pass
    async def broadcast_presence(self,room_id):await self.broadcast(room_id,{"type":"presence",**self.presence(room_id)})
    async def connect(self,socket,identity,room_id):
        if len(self.peers)>=256 or sum(p.identity["id"]==identity["id"] for p in self.peers.values())>=4:raise ChatError("connection_limit","连接数量达到上限",429)
        self.peers[socket]=Peer(socket,identity,room_id)
    async def subscribe(self,socket,room_id):
        p=self.peers[socket];old=p.room_id;p.room_id=room_id
        if old!=room_id:await self.broadcast_presence(old)
        await self.broadcast_presence(room_id)
    async def disconnect(self,socket):
        p=self.peers.pop(socket,None)
        if p:await self.broadcast_presence(p.room_id)
    async def disconnect_identity(self,identity_id,code=4403,room_id=None):
        targets=[p for p in self.peers.values() if p.identity["id"]==identity_id and (room_id is None or room_id==p.room_id)]
        for p in targets:
            await self.disconnect(p.socket)
            try:await p.socket.close(code=code)
            except Exception:pass
    async def disconnect_room(self,room_id,code=4403):
        for p in [p for p in self.peers.values() if room_id==p.room_id]:
            await self.disconnect(p.socket)
            try:await p.socket.close(code=code)
            except Exception:pass
chat_hub=ChatHub()
def allowed_origins():
    origins={"https://blog.eysnter.cn","http://127.0.0.1:13471","http://localhost:13471"}
    for key in ("BLOG_CHAT_ALLOWED_ORIGINS","CHAT_ALLOWED_ORIGINS"):
        origins.update(x.strip().rstrip("/") for x in os.getenv(key,"").split(",") if x.strip().startswith(("https://","http://")))
    return origins

def reaction_summary(db,message_id,viewer_id=None):
    from sqlalchemy import func
    counts=db.query(ChatReaction.emoji,func.count(ChatReaction.id)).filter_by(message_id=message_id).group_by(ChatReaction.emoji).all()
    active={x[0] for x in db.query(ChatReaction.emoji).filter_by(message_id=message_id,identity_id=viewer_id).all()} if viewer_id else set()
    return [{"emoji":emoji,"count":count,**({"active":emoji in active} if viewer_id else {})} for emoji,count in counts]

def react_message(db,identity,room,message_id,payload):
    check_chat_access(db,identity,room,True)
    msg=db.get(ChatMessage,message_id)
    if not msg or msg.room_id!=room.id or msg.retracted_at:raise ChatError("message_not_found","消息不存在或已撤回",404)
    current=db.query(ChatReaction).filter_by(message_id=message_id,identity_id=identity.id,emoji=payload.emoji).first()
    queued=False;changed=bool(current)!=payload.active
    if changed:
        rate_limit(f"reaction:{identity.id}",30,60)
        if payload.active:db.add(ChatReaction(message_id=message_id,identity_id=identity.id,emoji=payload.emoji))
        elif current:db.delete(current)
    if payload.bridge_opt_in:
        try:
            db.flush()
            with db.begin_nested():
                from app.services.chat_matrix import enqueue_local_reaction
                queued=enqueue_local_reaction(db,msg,identity,payload.emoji,payload.active)
        except Exception:queued=False
    if changed or payload.bridge_opt_in:
        try:db.commit()
        except IntegrityError:db.rollback()
    return dict(message_id=message_id,reactions=reaction_summary(db,message_id,identity.id),bridge_queued=queued)
