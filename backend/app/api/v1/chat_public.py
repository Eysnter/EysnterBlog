"""Allowlisted public REST and first-frame authenticated WebSocket."""
from __future__ import annotations
import asyncio, json
from fastapi import APIRouter, Depends, Request, WebSocket, WebSocketDisconnect, UploadFile, File, Form, Query
from fastapi.responses import FileResponse
from fastapi.routing import APIRoute
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.chat import ChatSessionCreate, ChatMessageCreate, ChatReportCreate, ChatReactionCreate, ChatMessageEdit, ChatReadUpdate, ChatToggle, ChatPollVoteInput
from app.services import chat_extensions as ext
from app.services.chat_media import MAX_MEDIA_BYTES
from app.models.chat import ChatAttachment, ChatMessage
from app.services.chat_service import serialize_message
from app.services.chat_service import (
    ChatError, allowed_origins, authenticate_identity, get_settings, serialize_settings,
    get_room, serialize_identity, check_chat_access, create_session, list_rooms,
    history, post_message, retract_message, report_message, store_attachment,
    readable_attachment, react_message, reaction_summary, chat_hub, rate_limit,
    MAX_IMAGE_BYTES, iso, utcnow,
)

class ChatRoute(APIRoute):
    def get_route_handler(self):
        original=super().get_route_handler()
        async def handler(request):
            try:return await original(request)
            except ChatError as exc:raise exc.as_http() from exc
            except RequestValidationError as exc:
                raise ChatError("invalid_payload","请求字段不正确或超出限制",422).as_http() from exc
        return handler

def validate_origin(request:Request):
    if "token" in request.query_params:raise ChatError("invalid_token","不得将认证令牌写入网址",400)
    origin=request.headers.get("origin")
    if origin and origin.rstrip("/") not in allowed_origins():
        raise ChatError("forbidden_origin","请求来源不受信任",403)
    return True

def bearer_token(header):
    if not header:return None
    scheme,_,token=header.partition(" ")
    if scheme.lower()!="bearer" or not token or len(token)>2048:
        raise ChatError("invalid_token","身份认证格式错误",401)
    return token.strip()

def actor(db,request,required=True):
    return authenticate_identity(db,bearer_token(request.headers.get("authorization")),required=required)

router=APIRouter(prefix="/public/chat")
http=APIRouter(route_class=ChatRoute,dependencies=[Depends(validate_origin)])

@http.get("/settings")
def settings_public(db:Session=Depends(get_db)):
    return serialize_settings(get_settings(db))

@http.get("/rooms")
def rooms(request:Request,db:Session=Depends(get_db)):
    identity=actor(db,request,False)
    return {"items":list_rooms(db,identity),"server_time":iso(utcnow())}

@http.post("/session")
def session(payload:ChatSessionCreate,request:Request,db:Session=Depends(get_db)):
    peer=request.client.host if request.client else "proxy"
    return create_session(db,payload,bearer_token(request.headers.get("authorization")),peer)

@http.get("/rooms/{room_id}/messages")
def messages(room_id:int,request:Request,before:int|None=Query(None,gt=0),limit:int=Query(50,ge=1,le=100),q:str|None=Query(None,max_length=100),db:Session=Depends(get_db)):
    return history(db,actor(db,request,False),get_room(db,room_id),before,limit,q)

@http.post("/rooms/{room_id}/messages")
async def send_message(room_id:int,payload:ChatMessageCreate,request:Request,db:Session=Depends(get_db)):
    message,created=post_message(db,actor(db,request),get_room(db,room_id),payload)
    if created:await chat_hub.broadcast(room_id,{"type":"message","message":message})
    return message

@http.post("/rooms/{room_id}/messages/{message_id}/retract")
async def retract(room_id:int,message_id:int,request:Request,db:Session=Depends(get_db)):
    message,changed=retract_message(db,actor(db,request),get_room(db,room_id),message_id)
    if changed:await chat_hub.broadcast(room_id,{"type":"retract","message":message})
    return message

@http.post("/rooms/{room_id}/messages/{message_id}/reactions")
async def reactions(room_id:int,message_id:int,payload:ChatReactionCreate,request:Request,db:Session=Depends(get_db)):
    identity=actor(db,request);result=react_message(db,identity,get_room(db,room_id),message_id,payload)
    await chat_hub.broadcast(room_id,{"type":"reaction","room_id":room_id,"message_id":message_id,
        "reactions":reaction_summary(db,message_id)})
    return result

@http.post("/rooms/{room_id}/reports")
def report(room_id:int,payload:ChatReportCreate,request:Request,db:Session=Depends(get_db)):
    return report_message(db,actor(db,request),get_room(db,room_id),payload)

@http.get("/rooms/{room_id}/presence")
def presence(room_id:int,request:Request,db:Session=Depends(get_db)):
    identity=actor(db,request,False)
    check_chat_access(db,identity,get_room(db,room_id))
    return chat_hub.presence(room_id)

@http.post("/attachments")
async def upload(request:Request,room_id:int=Form(...,gt=0),file:UploadFile=File(...),kind:str=Form("image",max_length=20),db:Session=Depends(get_db)):
    identity=actor(db,request)
    try:
        raw=await file.read(MAX_MEDIA_BYTES+1)
        return store_attachment(db,identity,get_room(db,room_id),raw,file.filename,kind)
    finally:await file.close()

@http.get("/attachments/{attachment_id}")
def attachment(attachment_id:int,request:Request,db:Session=Depends(get_db)):
    path=readable_attachment(db,actor(db,request,False),attachment_id)
    row=db.get(ChatAttachment,attachment_id)
    mime=row.mime if row.mime in {"image/webp","audio/wav","audio/webm","audio/mp4","video/webm","video/mp4","text/plain; charset=utf-8","application/pdf"} else "application/octet-stream"
    return FileResponse(path,media_type=mime,filename=row.name if row.kind=="file" else None,content_disposition_type="attachment",
        headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"})


@http.get("/rooms/{room_id}/messages/{message_id}")
def message_get(room_id:int,message_id:int,request:Request,db:Session=Depends(get_db)):
    return ext.single_message(db,actor(db,request,False),get_room(db,room_id),message_id)

@http.get("/rooms/{room_id}/messages/{message_id}/thread")
def thread_get(room_id:int,message_id:int,request:Request,before:int|None=Query(None,gt=0),limit:int=Query(50,ge=1,le=100),db:Session=Depends(get_db)):
    return ext.thread_history(db,actor(db,request,False),get_room(db,room_id),message_id,before,limit)

@http.post("/rooms/{room_id}/messages/{message_id}/edit")
async def message_edit(room_id:int,message_id:int,payload:ChatMessageEdit,request:Request,db:Session=Depends(get_db)):
    result,changed=ext.edit_message(db,actor(db,request),get_room(db,room_id),message_id,payload)
    if changed:
        public=serialize_message(db,db.get(ChatMessage,message_id))
        await chat_hub.broadcast(room_id,{"type":"edit","message":public})
    return result

@http.post("/rooms/{room_id}/messages/{message_id}/poll/vote")
async def poll_vote(room_id:int,message_id:int,payload:ChatPollVoteInput,request:Request,db:Session=Depends(get_db)):
    poll=ext.vote_poll(db,actor(db,request),get_room(db,room_id),message_id,payload.option_ids)
    await chat_hub.broadcast(room_id,{"type":"poll","message_id":message_id,"poll":ext.poll_summary(db,message_id)})
    return poll

@http.post("/rooms/{room_id}/messages/{message_id}/poll/close")
async def poll_close(room_id:int,message_id:int,request:Request,db:Session=Depends(get_db)):
    poll=ext.close_poll(db,actor(db,request),get_room(db,room_id),message_id)
    await chat_hub.broadcast(room_id,{"type":"poll","message_id":message_id,"poll":ext.poll_summary(db,message_id)})
    return poll

@http.get("/rooms/{room_id}/read")
def room_reads(room_id:int,request:Request,db:Session=Depends(get_db)):
    return ext.read_receipts(db,actor(db,request),get_room(db,room_id))

@http.post("/rooms/{room_id}/read")
async def room_mark_read(room_id:int,payload:ChatReadUpdate,request:Request,db:Session=Depends(get_db)):
    identity=actor(db,request);rate_limit(f"read:{identity.id}",60,60)
    receipt=ext.mark_read(db,identity,get_room(db,room_id),payload.message_id)
    await chat_hub.broadcast(room_id,{"type":"read_receipt",**receipt})
    return receipt

@http.get("/rooms/{room_id}/favorites")
def room_favorites(room_id:int,request:Request,before:int|None=Query(None,gt=0),limit:int=Query(50,ge=1,le=100),db:Session=Depends(get_db)):
    return ext.favorites(db,actor(db,request),get_room(db,room_id),before,limit)

@http.post("/rooms/{room_id}/messages/{message_id}/favorite")
def message_favorite(room_id:int,message_id:int,payload:ChatToggle,request:Request,db:Session=Depends(get_db)):
    return ext.set_favorite(db,actor(db,request),get_room(db,room_id),message_id,payload.active)

@http.get("/rooms/{room_id}/mentions")
def room_mentions(room_id:int,request:Request,before:int|None=Query(None,gt=0),limit:int=Query(50,ge=1,le=100),db:Session=Depends(get_db)):
    return ext.mentions(db,actor(db,request),get_room(db,room_id),before,limit)

@http.get("/rooms/{room_id}/pinned")
def room_pinned(room_id:int,request:Request,db:Session=Depends(get_db)):
    return ext.pins(db,actor(db,request,False),get_room(db,room_id))

@http.post("/rooms/{room_id}/messages/{message_id}/pin")
async def message_pin(room_id:int,message_id:int,payload:ChatToggle,request:Request,db:Session=Depends(get_db)):
    msg=ext.pin_message(db,actor(db,request),get_room(db,room_id),message_id,payload.active)
    await chat_hub.broadcast(room_id,{"type":"pin","message":serialize_message(db,db.get(ChatMessage,message_id))})
    return msg

router.include_router(http)

def room_number(raw):
    if isinstance(raw,bool) or not isinstance(raw,int) or raw<=0:raise ChatError("invalid_room","请选择有效房间",422)
    return raw

async def frame(socket,seconds):
    packet=await asyncio.wait_for(socket.receive_text(),seconds)
    if len(packet.encode("utf-8"))>16_384:raise ChatError("frame_too_large","消息数据过大",413)
    try:
        body=json.loads(packet)
        if not isinstance(body,dict):raise ValueError()
        return body
    except (ValueError,TypeError) as exc:raise ChatError("invalid_frame","聊天消息格式不正确",422) from exc

@router.websocket("/ws")
async def websocket_chat(socket:WebSocket,db:Session=Depends(get_db)):
    origin=socket.headers.get("origin")
    if not origin or origin.rstrip("/") not in allowed_origins() or socket.query_params.get("token") is not None:
        await socket.close(code=4403);return
    peer=socket.client.host if socket.client else "proxy"
    try:rate_limit(f"ws-connect:{peer}",60,60)
    except ChatError:await socket.close(code=4429);return
    await socket.accept()
    token=None;room_id=None
    try:
        first=await frame(socket,8)
        if first.get("type")!="auth" or not isinstance(first.get("token"),str):raise ChatError("auth_required","首帧必须验证聊天身份",401)
        token=first["token"];identity=authenticate_identity(db,token);room_id=room_number(first.get("room_id"))
        room=get_room(db,room_id);check_chat_access(db,identity,room)
        details=serialize_identity(identity)
        db.rollback()
        await chat_hub.connect(socket,details,room_id)
        await chat_hub.send(socket,{"type":"ready","identity":details,"room_id":room_id})
        await chat_hub.broadcast_presence(room_id)
        while socket in chat_hub.peers:
            body=await frame(socket,90)
            client_id=body.get("client_id")
            try:
                identity=authenticate_identity(db,token)
                rate_limit(f"ws-frame:{identity.id}",60,10)
                type_=body.get("type")
                if type_=="subscribe":
                    next_room=room_number(body.get("room_id"));check_chat_access(db,identity,get_room(db,next_room));room_id=next_room
                    await chat_hub.subscribe(socket,room_id)
                    await chat_hub.send(socket,{"type":"ready","identity":serialize_identity(identity),"room_id":room_id})
                else:
                    room=get_room(db,room_id);check_chat_access(db,identity,room)
                    if type_=="message":
                        payload=ChatMessageCreate.model_validate({k:v for k,v in body.items() if k!="type"})
                        message,created=post_message(db,identity,room,payload)
                        if created:await chat_hub.broadcast(room_id,{"type":"message","message":message})
                        else:await chat_hub.send(socket,{"type":"message","message":message})
                    elif type_=="read":
                        payload=ChatReadUpdate.model_validate({k:v for k,v in body.items() if k!="type"})
                        rate_limit(f"read:{identity.id}",60,60)
                        receipt=ext.mark_read(db,identity,room,payload.message_id)
                        await chat_hub.broadcast(room_id,{"type":"read_receipt",**receipt})
                    elif type_=="typing":
                        check_chat_access(db,identity,room,True)
                        if not isinstance(body.get("active"),bool):raise ChatError("invalid_frame","输入状态不正确",422)
                        rate_limit(f"typing:{identity.id}",8,10)
                        await chat_hub.broadcast(room_id,{"type":"typing","room_id":room_id,"author":serialize_identity(identity),"active":body["active"]})
                    elif type_=="ping":await chat_hub.send(socket,{"type":"pong"})
                    elif type_=="reaction":
                        payload=ChatReactionCreate.model_validate({k:v for k,v in body.items() if k not in ("type","message_id")})
                        mid=room_number(body.get("message_id"))
                        react_message(db,identity,room,mid,payload)
                        await chat_hub.broadcast(room_id,{"type":"reaction","room_id":room_id,"message_id":mid,"reactions":reaction_summary(db,mid)})
                    else:raise ChatError("unsupported_event","不支持的聊天事件",422)
            except (ValidationError,ChatError) as issue:
                exc=issue if isinstance(issue,ChatError) else ChatError("invalid_payload","聊天消息字段不正确",422)
                db.rollback()
                await chat_hub.send(socket,{"type":"error","code":exc.code,"message":exc.message,**({"client_id":client_id} if isinstance(client_id,str) else {})})
                if exc.code in ("invalid_token","banned","room_closed","chat_disabled","guest_read_disabled"):
                    await socket.close(code=4403);break
            finally:db.rollback()
    except ChatError as exc:
        await chat_hub.send(socket,{"type":"error","code":exc.code,"message":exc.message})
        try:await socket.close(code=4401 if exc.status==401 else 4403)
        except Exception:pass
    except (WebSocketDisconnect,asyncio.TimeoutError,RuntimeError,KeyError):
        try:await socket.close(code=1000)
        except Exception:pass
    finally:
        db.rollback();await chat_hub.disconnect(socket)
