"""WebPush is optional, provider-constrained and privacy-preserving. No delivery by default."""
from __future__ import annotations
import asyncio, base64, hashlib, importlib.util, ipaddress, json, os, re, socket
from urllib.parse import urlsplit
import requests
from app.models.chat import ChatIdentity, ChatRoom, ChatMessage
from app.models.chat_push import ChatPushSubscription
from app.services.chat_service import ChatError,check_chat_access,utcnow

PROVIDERS=frozenset({"fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com","wns.windows.com"})

def decode_key(value,size):
    if not isinstance(value,str) or len(value)>120 or not re.fullmatch(r"[A-Za-z0-9_-]+",value):raise ValueError("invalid key")
    raw=base64.urlsafe_b64decode(value+"="*(-len(value)%4));
    if len(raw)!=size:raise ValueError("invalid key length")
    return raw

def validate_subscription(endpoint,p256dh,auth):
    if not isinstance(endpoint,str) or len(endpoint)>1600 or re.search(r"[\s\\\x00-\x1f]",endpoint):raise ValueError("invalid endpoint")
    u=urlsplit(endpoint)
    if u.scheme!="https" or u.hostname not in PROVIDERS or u.netloc!=u.hostname or not u.path.startswith("/") or len(u.path)<2 or u.fragment or u.username or u.password:raise ValueError("unsupported provider")
    if decode_key(p256dh,65)[0]!=4:raise ValueError("invalid public key")
    decode_key(auth,16)
    return endpoint

def push_config():
    public=os.getenv("BLOG_CHAT_PUSH_PUBLIC_KEY","").strip();private=os.getenv("BLOG_CHAT_PUSH_PRIVATE_KEY","").strip();subject=os.getenv("BLOG_CHAT_PUSH_SUBJECT","").strip()
    if os.getenv("BLOG_CHAT_PUSH_ENABLED","")!="1" or not public or not private or not subject or not importlib.util.find_spec("pywebpush"):return None
    try:
        if decode_key(public,65)[0]!=4: return None
    except (ValueError,TypeError):return None
    if not subject.startswith("mailto:") or len(subject)>180:return None
    return {"public":public,"private":private,"subject":subject}

def public_config():
    cfg=push_config();return {"enabled":bool(cfg),"public_key":cfg["public"] if cfg else None}

def endpoint_hash(endpoint):return hashlib.sha256(endpoint.encode("utf-8")).hexdigest()

def upsert_subscription(db,identity,room,endpoint,p256dh,auth,mode):
    check_chat_access(db,identity,room)
    if not room.is_public:raise ChatError("push_public_only","仅可订阅公开房间",403)
    if mode not in ("all","mentions"):raise ChatError("push_mode","无效的通知模式",422)
    try:validate_subscription(endpoint,p256dh,auth)
    except (ValueError,TypeError):raise ChatError("push_endpoint","浏览器推送地址或密钥不受支持",422)
    digest=endpoint_hash(endpoint)
    rows=db.query(ChatPushSubscription).filter_by(endpoint_hash=digest).all()
    for old in list(rows):
        previous=db.get(ChatIdentity,old.identity_id)
        if previous is None or not previous.is_active or previous.expires_at<=utcnow():db.delete(old);rows.remove(old)
    db.flush()
    if any(x.identity_id!=identity.id for x in rows):raise ChatError("push_device_owner","设备已经绑定其他账号，请先删除旧订阅",409)
    row=next((x for x in rows if x.room_id==room.id),None)
    if not row:
        if db.query(ChatPushSubscription).filter_by(identity_id=identity.id).count()>=12:raise ChatError("push_limit","订阅数量已达上限",429)
        row=ChatPushSubscription(identity_id=identity.id,room_id=room.id,endpoint_hash=digest,endpoint=endpoint,p256dh=p256dh,auth_key=auth,mode=mode);db.add(row)
    else:row.p256dh=p256dh;row.auth_key=auth;row.mode=mode
    db.commit();return {"subscribed":True,"mode":mode,"room_id":room.id}

def remove_subscription(db,identity,room_id,digest):
    if not isinstance(digest,str) or not re.fullmatch(r"[0-9a-f]{64}",digest):raise ChatError("push_endpoint","无效设备标识",422)
    db.query(ChatPushSubscription).filter_by(identity_id=identity.id,room_id=room_id,endpoint_hash=digest).delete();db.commit();return {"subscribed":False}

class SafePushSession(requests.Session):
    def __init__(self):super().__init__();self.trust_env=False
    def request(self,method,url,*args,**kwargs):
        host=urlsplit(url).hostname
        if method.upper()!="POST" or host not in PROVIDERS or urlsplit(url).scheme!="https" or urlsplit(url).netloc!=host:raise ValueError("unsupported provider")
        # Only fixed provider domains; also reject any non-public DNS answer.
        if not all(ipaddress.ip_address(row[4][0]).is_global for row in socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)):raise ValueError("unsafe address")
        kwargs.update(allow_redirects=False,timeout=5,verify=True,proxies={});return super().request(method,url,*args,**kwargs)

def deliver(row,payload,config):
    validate_subscription(row.endpoint,row.p256dh,row.auth_key)
    from pywebpush import webpush,WebPushException
    try:
        with SafePushSession() as session:
            response=webpush(subscription_info={"endpoint":row.endpoint,"keys":{"p256dh":row.p256dh,"auth":row.auth_key}},data=json.dumps(payload,ensure_ascii=False),vapid_private_key=config["private"],vapid_claims={"sub":config["subject"]},ttl=90,timeout=5,requests_session=session)
            return response.status_code
    except WebPushException as exc:return exc.response.status_code if exc.response is not None else 503
    except Exception:return 503

def send_to_room(db,room_id,message_id,online_ids,config,sender=deliver):
    room=db.get(ChatRoom,room_id);message=db.get(ChatMessage,message_id)
    if not room or not room.is_public or not message or message.room_id!=room_id or message.retracted_at:return 0
    from app.services.chat_extensions import mention_ids
    mentioned=set(mention_ids(db,message.id))
    rows=db.query(ChatPushSubscription).filter_by(room_id=room_id).limit(50).all();sent=0
    for row in rows:
        identity=db.get(ChatIdentity,row.identity_id)
        if not identity or identity.id==message.identity_id or identity.id in online_ids or row.mode=="mentions" and identity.id not in mentioned:continue
        try:check_chat_access(db,identity,room)
        except ChatError:continue
        payload={"room_id":room_id,"message_id":message_id,"mention":identity.id in mentioned}
        try:status=sender(row,payload,config)
        except Exception:status=503
        if status in (404,410):db.delete(row)
        elif 200<=status<300:sent+=1
    db.commit();return sent

_pending:set[asyncio.Task]=set()
def queue_chat_push(room_id,event):
    if event.get("type")!="message" or len(_pending)>=8:return
    config=push_config()
    if not config:return
    message=event.get("message") or {};message_id=message.get("id")
    if not isinstance(message_id,int) or message_id<=0:return
    from app.services.chat_service import chat_hub
    online_ids={p.identity["id"] for p in chat_hub.peers.values() if p.room_id==room_id}
    def work():
        from app.core.database import SessionLocal
        with SessionLocal() as db:send_to_room(db,room_id,message_id,online_ids,config)
    async def run():
        try:await asyncio.to_thread(work)
        except Exception:pass
    try:
        task=asyncio.create_task(run());_pending.add(task);task.add_done_callback(_pending.discard)
    except RuntimeError:return
