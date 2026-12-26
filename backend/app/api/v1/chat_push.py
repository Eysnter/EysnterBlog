"""Same-origin WebPush opt-in/revoke/test, no arbitrary external fetch."""
from fastapi import APIRouter,Depends,Request,Query
from pydantic import BaseModel,Field
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.api.v1.chat_public import ChatRoute,validate_origin,actor
from app.models.chat_push import ChatPushSubscription
from app.services.chat_service import ChatError,get_room,check_chat_access,rate_limit
from app.services import chat_push as push
router=APIRouter(prefix="/public/chat/push",route_class=ChatRoute,dependencies=[Depends(validate_origin)])
class Subscribe(BaseModel):
    room_id:int=Field(gt=0)
    endpoint:str=Field(min_length=12,max_length=1600)
    p256dh:str=Field(max_length=120)
    auth:str=Field(max_length=60)
    mode:str=Field(max_length=10)
class Device(BaseModel):
    room_id:int=Field(gt=0)
    endpoint_hash:str=Field(pattern=r"^[0-9a-f]{64}$")
@router.get("/config")
def config(room_id:int=Query(gt=0),db:Session=Depends(get_db)):
    room=get_room(db,room_id);return push.public_config() if room.is_public and room.is_active else {"enabled":False,"public_key":None}
@router.post("/subscribe")
def subscribe(payload:Subscribe,request:Request,db:Session=Depends(get_db)):
    identity=actor(db,request);rate_limit(f"push-subscribe:{identity.id}",8,60)
    if not push.push_config():raise ChatError("push_disabled","离线通知尚未配置",503)
    return push.upsert_subscription(db,identity,get_room(db,payload.room_id),payload.endpoint,payload.p256dh,payload.auth,payload.mode)
@router.post("/unsubscribe")
def unsubscribe(payload:Device,request:Request,db:Session=Depends(get_db)):
    identity=actor(db,request);rate_limit(f"push-subscribe:{identity.id}",8,60)
    return push.remove_subscription(db,identity,payload.room_id,payload.endpoint_hash)
@router.post("/test")
def test_notice(payload:Device,request:Request,db:Session=Depends(get_db)):
    identity=actor(db,request);rate_limit(f"push-test:{identity.id}",1,30)
    config=push.push_config()
    if not config:raise ChatError("push_disabled","离线通知尚未配置",503)
    room=get_room(db,payload.room_id);check_chat_access(db,identity,room)
    row=db.query(ChatPushSubscription).filter_by(identity_id=identity.id,room_id=room.id,endpoint_hash=payload.endpoint_hash).first()
    if not row or not room.is_public:raise ChatError("push_not_found","没有找到本设备订阅",404)
    status=push.deliver(row,{"test":True},config)
    if status in (404,410):db.delete(row);db.commit()
    if not 200<=status<300:raise ChatError("push_unavailable","通知服务暂不可用",503)
    return {"accepted":True}
