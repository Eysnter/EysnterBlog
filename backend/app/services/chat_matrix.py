"""Opt-in Matrix Client-Server API bridge (single worker, plain text only).

No network calls occur unless stored admin opt-in AND server-only credential/
exact hostname allowlist are all configured. No login, join or room creation.
"""
from __future__ import annotations
import asyncio
import hashlib
import ipaddress
import json
import logging
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote, urlsplit
from uuid import NAMESPACE_URL, uuid4, uuid5
import httpx
from sqlalchemy import or_, inspect, text as sql_text
from sqlalchemy.orm import Session
from app.models.chat import ChatRoom, ChatSettings, ChatIdentity, ChatMessage, ChatModeration, ChatAttachment, ChatReaction
from app.models.chat_matrix import ChatMatrixState, ChatMatrixEventMap, ChatMatrixOutbox, ChatMatrixAccount, ChatMatrixActor, ChatMatrixRelation, ChatMatrixAction
from app.services import chat_matrix_identity as accounts, chat_matrix_events as events
from app.services.chat_matrix_identity import matrix_identity_public

log = logging.getLogger(__name__)
worker_lock = asyncio.Lock()
MAX_ROOMS = 8
MAX_BYTES = 2_000_000
MAX_BODY = 1000
MAX_ATTEMPTS = 8
ID_PATTERN = re.compile(r"^[!@][^\s:/?#\\\x00-\x1f]{1,160}:[A-Za-z0-9.\-:\[\]]{1,90}$")
ROOM_PATTERN = re.compile(r"^![^\s:/?#\\\x00-\x1f]{1,160}(?::[A-Za-z0-9.\-:\[\]]{1,90})?$")
EVENT_PATTERN = re.compile(r"^\$[^\s\x00-\x1f]{1,254}$")
HOST_PATTERN = re.compile(r"^[a-z0-9][a-z0-9.-]{1,251}[a-z0-9]$")


class MatrixError(Exception):
    def __init__(self, code: str, status: int = 0, retry_after: int = 0):
        self.code, self.status, self.retry_after = code, status, retry_after
        super().__init__(code)


def ensure_chat_matrix_schema(engine):
    for model in (ChatMatrixState, ChatMatrixEventMap, ChatMatrixOutbox, ChatMatrixAccount, ChatMatrixActor, ChatMatrixRelation, ChatMatrixAction):
        model.__table__.create(engine, checkfirst=True)
    additions={"chat_matrix_state":{"allow_invite_rooms":"BOOLEAN","trusted_relays":"JSON","site_origin":"VARCHAR(300)"},
        "chat_matrix_event_maps":{"sender_user_id":"VARCHAR(255)","actor_key":"VARCHAR(128)","edited_event_ts":"VARCHAR(32)"},
        "chat_matrix_outbox":{"sender_user_id":"VARCHAR(255)","account_id":"INTEGER","account_generation":"INTEGER","media_payload":"JSON","content_payload":"JSON"}}
    def modify(conn):
        for table,cols in additions.items():
            existing={c["name"] for c in inspect(conn).get_columns(table)}
            for name,ddl in cols.items():
                if name not in existing:conn.execute(sql_text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl} NULL"))
        if conn.dialect.name in ("mysql","mariadb"):
            for name in ("matrix_room_id","matrix_event_id"):
                collation=conn.execute(sql_text("SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chat_matrix_event_maps' AND COLUMN_NAME=:name"),{"name":name}).scalar()
                if collation and collation.lower()!="utf8mb4_bin":
                    conn.execute(sql_text(f"ALTER TABLE chat_matrix_event_maps MODIFY COLUMN {name} VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL"))
    from sqlalchemy.engine import Connection
    if isinstance(engine,Connection):modify(engine)
    else:
        with engine.begin() as conn:modify(conn)


def env_token() -> str:
    value = os.environ.get("CHAT_MATRIX_ACCESS_TOKEN", "").strip()
    return value if 1 <= len(value) <= 4000 and not any(c.isspace() or ord(c)<32 for c in value) else ""


def normalized_host(value: str) -> str:
    try:
        host = value.encode("idna").decode("ascii").lower().rstrip(".")
    except (AttributeError, UnicodeError):
        raise ValueError("invalid_homeserver") from None
    if not HOST_PATTERN.fullmatch(host) or "." not in host or ".." in host or host.endswith((".local", ".internal", ".localhost", ".invalid")):
        raise ValueError("invalid_homeserver")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        return host
    raise ValueError("invalid_homeserver")


def media_path(value):
    if not isinstance(value,str) or len(value)>500:return None
    matched=re.fullmatch(r"mxc://([A-Za-z0-9.-]+(?::[0-9]{1,5})?)/([A-Za-z0-9_-]{1,255})",value)
    if not matched or matched[1] in (".",".."):return None
    return quote(matched[1],safe="")+"/"+quote(matched[2],safe="")


def homeserver_origin(raw: str) -> str:
    if not raw or len(raw)>300 or any(c.isspace() or ord(c)<32 for c in raw):
        raise ValueError("invalid_homeserver")
    parts=urlsplit(raw)
    if parts.scheme!="https" or not parts.hostname or parts.username is not None or parts.password is not None or parts.port not in (None,443) or parts.path not in ("","/") or parts.query or parts.fragment:
        raise ValueError("invalid_homeserver")
    return "https://"+normalized_host(parts.hostname)


def host_allowed(origin: str) -> bool:
    try:
        allowed=normalized_host(os.environ.get("CHAT_MATRIX_ALLOWED_HOST", ""))
        return homeserver_origin(origin)=="https://"+allowed
    except (ValueError, TypeError):
        return False


def public_ip(value: str) -> bool:
    try:
        ip=ipaddress.ip_address(value)
        if isinstance(ip,ipaddress.IPv6Address):
            if ip.ipv4_mapped:
                ip=ip.ipv4_mapped
            elif ip.sixtofour or ip.teredo or ip.is_site_local:
                return False
        return ip.is_global and not ip.is_multicast and not ip.is_unspecified
    except ValueError:
        return False


async def resolve_public_host(host: str) -> list[str]:
    answers=await asyncio.get_running_loop().getaddrinfo(host,443,type=1)
    addresses=list(dict.fromkeys(item[4][0] for item in answers))
    if not addresses or any(not public_ip(a) for a in addresses):
        raise MatrixError("dns_not_public")
    return addresses[:4]


class MatrixClient:
    """Token is sent only to explicitly configured origin, validated numeric IP, original SNI."""
    def __init__(self, origin: str, token: str, *, transport=None, resolver=resolve_public_host, password_login=False):
        self.origin=homeserver_origin(origin)
        if not host_allowed(self.origin) or (not token and not password_login):
            raise MatrixError("credentials_not_configured")
        self.host=urlsplit(self.origin).hostname
        self.resolver=resolver;self.password_login=password_login;self.has_token=bool(token)
        self.client=httpx.AsyncClient(transport=transport, verify=True, trust_env=False, follow_redirects=False,
            limits=httpx.Limits(max_connections=8,max_keepalive_connections=0), timeout=httpx.Timeout(15,connect=4),
            headers={**({"Authorization":"Bearer "+token} if token else {}),"Accept":"application/json","Accept-Encoding":"identity","Connection":"close"})

    async def __aenter__(self):
        return self

    async def __aexit__(self,*args):
        await self.client.aclose()

    async def request(self, method: str, path: str, *, params=None, body=None, timeout=12, raw_body=None, mime=None, binary_limit=0):
        if not path.startswith(("/_matrix/client/v3/","/_matrix/client/v1/media/download/","/_matrix/media/v3/upload")) or path.startswith("//") or (not self.has_token and (not self.password_login or path!="/_matrix/client/v3/login" or method!="POST")):
            raise MatrixError("request_path_invalid")
        async def once():
            try:
                addresses=await self.resolver(self.host)
            except MatrixError:
                raise
            except (OSError,ValueError):
                raise MatrixError("dns_failed") from None
            if not addresses or any(not public_ip(a) for a in addresses):
                raise MatrixError("dns_not_public")
            for address in addresses[:4]:
                try:
                    url=httpx.URL(self.origin+path).copy_with(host=address)
                    async with self.client.stream(method,url,params=params,**({"content":raw_body} if raw_body is not None else {"json":body}),headers={"Host":self.host,**({"Content-Type":mime} if mime else {})},extensions={"sni_hostname":self.host}) as response:
                        if response.is_redirect:
                            raise MatrixError("redirect_refused",response.status_code)
                        if response.headers.get("content-encoding","identity").lower() not in ("identity",""):
                            raise MatrixError("compressed_response_refused")
                        data=bytearray();limit=binary_limit if binary_limit and response.status_code<400 else MAX_BYTES
                        if response.is_stream_consumed:
                            data.extend(response.content)
                        else:
                            async for chunk in response.aiter_raw(chunk_size=16384):
                                if len(data)+len(chunk)>limit:
                                    raise MatrixError("response_too_large")
                                data.extend(chunk)
                        if len(data)>limit:
                            raise MatrixError("response_too_large")
                        if binary_limit and response.status_code<400:
                            return bytes(data),response.headers.get("content-type","").split(";",1)[0].lower()
                        try:
                            result=json.loads(data)
                        except (ValueError,UnicodeError):
                            raise MatrixError("response_invalid",response.status_code) from None
                        if not isinstance(result,dict):
                            raise MatrixError("response_invalid",response.status_code)
                        if response.status_code>=400:
                            raw_code=result.get("errcode")
                            code=raw_code if isinstance(raw_code,str) and re.fullmatch(r"M_[A-Z0-9_]{1,38}",raw_code) else "matrix_http_error"
                            wait=result.get("retry_after_ms",0)
                            retry_header=response.headers.get("retry-after","");wait=max(wait if isinstance(wait,(int,float)) else 0,int(retry_header)*1000 if retry_header.isdigit() and len(retry_header)<8 else 0)
                            wait=min(300,max(1,int(wait/1000))) if type(wait) in (int,float) and 0<wait<1e9 else 0
                            raise MatrixError(code,response.status_code,wait)
                        return result
                except MatrixError:
                    raise
                except (httpx.HTTPError,httpx.InvalidURL,OSError,ValueError,LookupError):
                    continue
            raise MatrixError("matrix_network_error")
        try:
            return await asyncio.wait_for(once(),timeout)
        except asyncio.TimeoutError:
            raise MatrixError("matrix_timeout") from None

    async def whoami(self):
        return await self.request("GET","/_matrix/client/v3/account/whoami")

    async def room_ready(self,room: str,allow_invite=False) -> bool:
        try:
            await self.request("GET",f"/_matrix/client/v3/rooms/{quote(room,safe='')}/state/m.room.encryption")
        except MatrixError as exc:
            if not (exc.status==404 and exc.code=="M_NOT_FOUND"):
                return False
        else:
            return False  # encryption state exists; no plaintext relay either
        # Joining an invite-only group is not permission to publish its members'
        # messages on the blog. Only an explicitly mapped public-join room qualifies.
        try:
            join=await self.request("GET",f"/_matrix/client/v3/rooms/{quote(room,safe='')}/state/m.room.join_rules")
            return join.get("join_rule")=="public" or (allow_invite and join.get("join_rule")=="invite")
        except MatrixError:
            return False

    async def sync(self,rooms:list[str],since: str | None):
        filt={"presence":{"types":[]},"account_data":{"types":[]},"room":{
            "rooms":rooms,"timeline":{"types":["m.room.message","m.room.redaction","m.reaction","m.sticker","m.room.member","m.room.encryption","m.room.join_rules"],"limit":50},
            "state":{"types":["m.room.encryption","m.room.join_rules","m.room.member"],"lazy_load_members":True},"ephemeral":{"types":["m.receipt"]},"account_data":{"types":[]}}}
        params={"timeout":8000 if since else 0,"filter":json.dumps(filt,separators=(",",":")),"set_presence":"offline"}
        if since:
            params["since"]=since
        return await self.request("GET","/_matrix/client/v3/sync",params=params,timeout=14)

    async def send(self,room:str,txn:str,body:str):
        return await self.request("PUT",f"/_matrix/client/v3/rooms/{quote(room,safe='')}/send/m.room.message/{quote(txn,safe='')}",body={"msgtype":"m.text","body":body},timeout=10)

    async def send_event(self, room, txn, content, event_type="m.room.message"):
        if event_type not in ("m.room.message","m.reaction","m.sticker"):raise MatrixError("unsupported_event")
        return await self.request("PUT",f"/_matrix/client/v3/rooms/{quote(room,safe='')}/send/{event_type}/{quote(txn,safe='')}",body=content,timeout=12)

    async def download(self,mxc,limit):
        path=media_path(mxc)
        if not path:raise MatrixError("invalid_mxc")
        return await self.request("GET","/_matrix/client/v1/media/download/"+path,binary_limit=limit,timeout=18)

    async def upload(self,raw,mime,filename):
        return await self.request("POST","/_matrix/media/v3/upload",params={"filename":filename},raw_body=raw,mime=mime,timeout=20)

    async def member_profile(self,room,sender):
        return await self.request("GET",f"/_matrix/client/v3/rooms/{quote(room,safe='')}/state/m.room.member/{quote(sender,safe='')}")

    async def redact(self,room:str,event:str,txn:str):
        return await self.request("PUT",f"/_matrix/client/v3/rooms/{quote(room,safe='')}/redact/{quote(event,safe='')}/{quote(txn,safe='')}",body={"reason":"Message withdrawn on linked blog"},timeout=10)


def chat_enabled(db: Session) -> bool:
    row=db.query(ChatSettings).first()
    return bool(row and row.enabled and row.allow_guest_read)


def room_eligible(db: Session,room_id:int) -> bool:
    row=db.get(ChatRoom,room_id)
    return bool(row and row.is_active and row.is_public and row.kind=="text")


def get_state(db: Session):
    return db.get(ChatMatrixState,1)


def mapped_room(state, room_id: int) -> str | None:
    if not state or not state.enabled:
        return None
    for m in state.room_mappings or []:
        if isinstance(m,dict) and m.get("room_id")==room_id and isinstance(m.get("matrix_room_id"),str):
            return m["matrix_room_id"]
    return None


def credentials_ready(state) -> bool:
    return bool(state and state.enabled and env_token() and host_allowed(state.homeserver) and ID_PATTERN.fullmatch(state.bot_user_id or "") and state.bot_user_id.startswith("@"))


def state_summary(db: Session) -> dict:
    row=get_state(db)
    enabled=bool(row and row.enabled)
    configured=bool(row and host_allowed(row.homeserver))
    token_present=bool(env_token())
    extra_pending=db.query(ChatMatrixAction).filter_by(generation=row.generation,state="pending").count() if row else 0
    pending=db.query(ChatMatrixOutbox).filter(ChatMatrixOutbox.generation==row.generation,ChatMatrixOutbox.state=="pending").count() if row else 0
    failed=db.query(ChatMatrixOutbox).filter(ChatMatrixOutbox.generation==row.generation,ChatMatrixOutbox.state=="failed").count() if row else 0
    delivery_problem=db.query(ChatMatrixOutbox).filter(ChatMatrixOutbox.generation==row.generation,ChatMatrixOutbox.state.in_(["pending","failed"]),ChatMatrixOutbox.error.is_not(None)).order_by(ChatMatrixOutbox.id.desc()).first() if row else None
    if row and not delivery_problem:delivery_problem=db.query(ChatMatrixAction).filter(ChatMatrixAction.generation==row.generation,ChatMatrixAction.state.in_(["pending","failed"]),ChatMatrixAction.error.is_not(None)).order_by(ChatMatrixAction.id.desc()).first()
    effective="disabled" if not enabled else "misconfigured" if not credentials_ready(row) or not chat_enabled(db) else row.state
    stale=bool(effective=="connected" and (not row.last_sync_at or datetime.utcnow()-row.last_sync_at>=timedelta(minutes=2)))
    if stale:effective="connecting"
    return {"enabled":enabled,"homeserver":row.homeserver if row else "","bot_user_id":row.bot_user_id if row else "",
        "room_mappings":row.room_mappings if row else [],"allow_invite_rooms":bool(row and row.allow_invite_rooms),"trusted_relays":row.trusted_relays or [] if row else [],"site_origin":row.site_origin or "" if row else "","account_login_available":accounts.account_login_available(row),"token_present":token_present,"allowed_host":configured,
        "state":effective,"last_sync_at":row.last_sync_at.isoformat()+"Z" if row and row.last_sync_at else None,
        "last_error":(("sync_stale" if stale else row.last_error) or (delivery_problem.error if delivery_problem else None)) if enabled and row else None,"pending":pending+extra_pending,"failed":failed+(db.query(ChatMatrixAction).filter_by(generation=row.generation,state="failed").count() if row else 0)}


def public_status(db: Session,room_id:int) -> dict:
    row=get_state(db)
    enabled=bool(mapped_room(row,room_id) and room_eligible(db,room_id) and chat_enabled(db) and credentials_ready(row))
    connected=bool(enabled and row.state=="connected" and room_id in (row.ready_rooms or []) and row.last_sync_at and datetime.utcnow()-row.last_sync_at<timedelta(minutes=2))
    return {"enabled":enabled,"connected":connected,"connection_state":"connected" if connected else "unavailable" if enabled else "disabled"}


def configure(db: Session, *, enabled: bool, homeserver:str, bot_user_id:str, room_mappings:list[dict],allow_invite_rooms=None,trusted_relays=None,site_origin=None):
    host=homeserver_origin(homeserver) if homeserver else ""
    if bot_user_id and (not ID_PATTERN.fullmatch(bot_user_id) or not bot_user_id.startswith("@")):
        raise ValueError("invalid_bot_user_id")
    if len(room_mappings)>MAX_ROOMS:
        raise ValueError("too_many_rooms")
    local_ids=set(); remote_ids=set()
    clean=[]
    for m in room_mappings:
        local=m.get("room_id"); remote=m.get("matrix_room_id")
        if type(local) is not int or local<=0 or not isinstance(remote,str) or not remote.startswith("!") or not ROOM_PATTERN.fullmatch(remote):
            raise ValueError("invalid_room_mapping")
        if local in local_ids or remote in remote_ids or (enabled and not room_eligible(db,local)):
            raise ValueError("room_mapping_requires_unique_public_text_rooms")
        local_ids.add(local); remote_ids.add(remote); clean.append({"room_id":local,"matrix_room_id":remote})
    clean.sort(key=lambda r:r["room_id"])
    if enabled and (not host or not bot_user_id or not clean or not env_token() or not host_allowed(host) or not chat_enabled(db)):
        raise ValueError("enable_requires_credentials_allowed_host_and_public_room")
    state=get_state(db)
    if not state:
        state=ChatMatrixState(id=1); db.add(state);db.flush()
    invite=bool(state.allow_invite_rooms) if allow_invite_rooms is None else bool(allow_invite_rooms)
    site=state.site_origin or "" if site_origin is None else (homeserver_origin(site_origin) if site_origin else "")
    relays=state.trusted_relays or [] if trusted_relays is None else trusted_relays
    if not isinstance(relays,list) or len(relays)>32:raise ValueError("invalid_trusted_relays")
    checked=[];seen_relays=set()
    for relay in relays:
        sender=relay.get("sender") if isinstance(relay,dict) else None
        name=clean_text(relay.get("site_name"),80) if isinstance(relay,dict) else None
        if not isinstance(sender,str) or not sender.startswith("@") or not ID_PATTERN.fullmatch(sender) or sender==bot_user_id or sender in seen_relays or not name:raise ValueError("invalid_trusted_relays")
        origin=homeserver_origin(relay.get("site") or "")
        seen_relays.add(sender);checked.append({"sender":sender,"site":origin,"site_name":name})
    checked.sort(key=lambda r:r["sender"])
    changed=(state.enabled!=enabled or state.homeserver!=host or state.bot_user_id!=bot_user_id or state.room_mappings!=clean or bool(state.allow_invite_rooms)!=invite or (state.trusted_relays or [])!=checked or (state.site_origin or "")!=site)
    if changed:
        # A new configuration is a new consent scope. Never replay old queued messages.
        db.query(ChatMatrixOutbox).filter(ChatMatrixOutbox.state=="pending").update({"state":"cancelled","error":"configuration_changed"},synchronize_session=False)
        db.query(ChatMatrixAction).filter(ChatMatrixAction.state=="pending").update({"state":"cancelled","error":"configuration_changed"},synchronize_session=False)
        state.generation+=1;state.sync_token=None;state.ready_rooms=[];state.last_sync_at=None;state.last_error=None
        state.state="connecting" if enabled else "disabled"
    state.enabled=enabled;state.homeserver=host;state.bot_user_id=bot_user_id;state.room_mappings=clean;state.allow_invite_rooms=invite;state.trusted_relays=checked;state.site_origin=site
    db.commit()
    return state_summary(db)


def event_mapping(db,state,room_id,remote_room,event_id):
    return db.query(ChatMatrixEventMap).filter_by(generation=state.generation,room_id=room_id,matrix_room_id=remote_room,matrix_event_id=event_id).first()


def message_mapping(db,state,message_id):
    return db.query(ChatMatrixEventMap).filter_by(generation=state.generation,local_message_id=message_id).first()


def queue_action(db,state,message,remote,kind):
    old=db.query(ChatMatrixOutbox).filter_by(generation=state.generation,local_message_id=message.id,kind=kind).first()
    if old:return old.state in ("pending","sent")
    delivery=events.sender_details(db,state,message.identity_id)
    if not delivery:return False
    if kind=="redact":
        mapping=message_mapping(db,state,message.id)
        if mapping and mapping.sender_user_id and mapping.sender_user_id!=delivery[0]:return False
    row=ChatMatrixOutbox(generation=state.generation,local_message_id=message.id,room_id=message.room_id,matrix_room_id=remote,kind=kind,txn_id="eysnter-"+uuid4().hex,sender_user_id=delivery[0],account_id=delivery[1],account_generation=delivery[2])
    db.add(row)
    if kind=="send":events.enqueue_attachment_parts(db,state,message,remote,delivery)
    return True


def enqueue_local_message(db:Session,message:ChatMessage)->bool:
    state=get_state(db);remote=mapped_room(state,message.room_id)
    if not (remote and credentials_ready(state) and room_eligible(db,message.room_id) and chat_enabled(db) and message.id and message.source=="local" and message.bridge_opt_in and (clean_text(message.text) or message.attachment_id) and not message.retracted_at):return False
    return queue_action(db,state,message,remote,"send")


def enqueue_local_redaction(db:Session,message:ChatMessage)->bool:
    state=get_state(db);remote=mapped_room(state,message.room_id)
    if not (remote and credentials_ready(state) and room_eligible(db,message.room_id) and message.id and message.source=="local" and message.bridge_opt_in):return False
    extras=events.enqueue_media_redactions(db,state,message,remote)
    mapping=message_mapping(db,state,message.id)
    if mapping and not mapping.redacted:return queue_action(db,state,message,remote,"redact") or extras
    pending=db.query(ChatMatrixOutbox).filter_by(generation=state.generation,local_message_id=message.id,kind="send").first()
    if pending and pending.state=="pending":
        if not pending.attempts:pending.state="cancelled";pending.error="withdrawn_before_delivery";return True
        return queue_action(db,state,message,remote,"redact") or extras
    return extras


def enqueue_local_edit(db:Session,message:ChatMessage)->bool:
    state=get_state(db);remote=mapped_room(state,message.room_id)
    if not (remote and credentials_ready(state) and room_eligible(db,message.room_id) and chat_enabled(db) and message.id and message.source=="local" and message.bridge_opt_in and not message.retracted_at):return False
    return events.enqueue_edit(db,state,message,remote)


def enqueue_local_reaction(db:Session,message:ChatMessage,identity:ChatIdentity,emoji:str,active:bool)->bool:
    state=get_state(db);remote=mapped_room(state,message.room_id)
    if not (remote and credentials_ready(state) and room_eligible(db,message.room_id) and chat_enabled(db) and identity.source=="local" and not message.retracted_at):return False
    return events.enqueue_reaction(db,state,message,identity,emoji,active,remote)


def enqueue_local_receipt(db:Session,message:ChatMessage,identity:ChatIdentity)->bool:
    state=get_state(db);remote=mapped_room(state,message.room_id)
    if not (remote and credentials_ready(state) and room_eligible(db,message.room_id) and chat_enabled(db) and identity.source=="local"):return False
    sender=events.sender_details(db,state,identity.id)
    return bool(sender and sender[1] and events.action(db,state,message,identity.id,remote,"receipt",{},sender))


def clean_text(value:Any,limit=MAX_BODY) -> str | None:
    if not isinstance(value,str) or len(value)>limit:
        return None
    text="".join(c for c in value if c in "\n\t" or (ord(c)>=32 and ord(c)!=127 and ord(c) not in (0x202A,0x202B,0x202C,0x202D,0x202E,0x2066,0x2067,0x2068,0x2069)))
    return text.strip() or None


def external_identity(db,state,sender):
    uid=str(uuid5(NAMESPACE_URL,"eysnter-matrix:"+state.homeserver+":"+sender))
    identity=db.query(ChatIdentity).filter_by(public_id=uid).first()
    if identity:
        return identity if identity.source=="matrix" else None
    identity=ChatIdentity(public_id=uid,nickname=("Matrix "+sender)[:40],role="matrix",source="matrix",token_hash=hashlib.sha256(secrets.token_bytes(32)).hexdigest(),expires_at=datetime.utcnow()-timedelta(days=1),is_active=True)
    db.add(identity);db.flush();return identity


def identity_blocked(db,identity,room_id):
    if not identity or not identity.is_active:
        return True
    return bool(db.query(ChatModeration).filter(ChatModeration.identity_id==identity.id,ChatModeration.is_active.is_(True),
        or_(ChatModeration.room_id==room_id,ChatModeration.room_id.is_(None)),
        ChatModeration.kind.in_(["mute","ban"]),or_(ChatModeration.expires_at.is_(None),ChatModeration.expires_at>datetime.utcnow())).first())


def apply_events(db,state,ready:list[dict],result:dict) -> list[tuple[int,int,str]]:
    """Process only configured joined rooms. Persist mapping and message atomically with cursor."""
    notifications=[];seen_sender={}
    joined=result.get("rooms",{});joined=joined.get("join",{}) if isinstance(joined,dict) else {}
    if not isinstance(joined,dict):return notifications
    settings=db.query(ChatSettings).first()
    max_length=min(MAX_BODY,max(1,settings.max_message_length)) if settings else MAX_BODY
    for mapping in ready:
        local=mapping["room_id"];remote=mapping["matrix_room_id"]
        if not room_eligible(db,local):continue
        info=joined.get(remote)
        if not isinstance(info,dict):continue
        timeline=info.get("timeline",{});events=timeline.get("events",[]) if isinstance(timeline,dict) else []
        if not isinstance(events,list):continue
        for event in events[-100:]:
            if not isinstance(event,dict):continue
            eid=event.get("event_id"); sender=event.get("sender"); kind=event.get("type"); content=event.get("content")
            if not isinstance(eid,str) or not EVENT_PATTERN.fullmatch(eid) or not isinstance(sender,str) or not sender.startswith("@") or not ID_PATTERN.fullmatch(sender) or sender==state.bot_user_id:
                continue
            if event_mapping(db,state,local,remote,eid):continue
            if not isinstance(content,dict):continue
            if kind=="m.room.redaction":
                target=content.get("redacts") or event.get("redacts")
                if not isinstance(target,str) or not EVENT_PATTERN.fullmatch(target):continue
                existing=event_mapping(db,state,local,remote,target)
                if existing:
                    if not existing.redacted:
                        existing.redacted=True
                        msg=db.get(ChatMessage,existing.local_message_id) if existing.local_message_id else None
                        if msg and msg.room_id==local and not msg.retracted_at:
                            msg.retracted_at=datetime.utcnow();msg.is_pinned=False
                            notifications.append((local,msg.id,"retract"))
                else:
                    # A tombstone stops redacted events arriving later (out of order).
                    db.add(ChatMatrixEventMap(generation=state.generation,room_id=local,matrix_room_id=remote,matrix_event_id=target,direction="incoming",redacted=True));db.flush()
                continue
            if settings and not settings.allow_guest_write:continue
            if kind!="m.room.message" or content.get("msgtype")!="m.text" or (isinstance(event.get("unsigned"),dict) and event["unsigned"].get("redacted_because")):
                continue
            relation=content.get("m.relates_to")
            if relation is not None:continue  # no edits/replies/threads/reactions in first bridge version
            body=clean_text(content.get("body"),max_length)
            if not body:continue
            key=(remote,sender);seen_sender[key]=seen_sender.get(key,0)+1
            if seen_sender[key]>15:continue
            identity=external_identity(db,state,sender)
            if identity_blocked(db,identity,local):continue
            client_id=str(uuid5(NAMESPACE_URL,"eysnter-matrix-event:"+state.homeserver+":"+remote+":"+eid))
            message=db.query(ChatMessage).filter_by(identity_id=identity.id,client_id=client_id).first()
            if not message:
                message=ChatMessage(room_id=local,identity_id=identity.id,client_id=client_id,text=body,source="matrix",bridge_opt_in=False)
                db.add(message);db.flush();notifications.append((local,message.id,"message"))
            if message.room_id!=local:continue
            db.add(ChatMatrixEventMap(generation=state.generation,room_id=local,matrix_room_id=remote,matrix_event_id=eid,local_message_id=message.id,direction="incoming"));db.flush()
    return notifications


async def notify_events(db,notifications):
    """Stored events remain in history even if an individual WS fanout fails."""
    from app.services.chat_service import chat_hub,serialize_message,reaction_summary
    for room_id,message_id,kind in notifications:
        try:
            row=db.get(ChatMessage,message_id)
            if row:
                event={"type":"reaction","room_id":room_id,"message_id":message_id,"reactions":reaction_summary(db,message_id)} if kind=="reaction" else {"type":kind,"message":serialize_message(db,row)}
                await chat_hub.broadcast(room_id,event)
        except Exception:
            log.warning("Matrix WS fanout unavailable")


def update_failure(job,exc:MatrixError):
    job.error=exc.code
    if job.attempts>=MAX_ATTEMPTS or (exc.status in (400,403,404) and exc.status!=429):
        job.state="failed";return
    job.next_attempt_at=datetime.utcnow()+timedelta(seconds=min(300,max(exc.retry_after or 0,2**min(job.attempts,8))))


async def drain_outbox(db:Session,state,client,ready:list[dict],client_factory=None):
    generation=state.generation
    remote_rooms={m["room_id"]:m["matrix_room_id"] for m in ready}
    jobs=db.query(ChatMatrixOutbox).filter_by(generation=generation,state="pending").filter(ChatMatrixOutbox.next_attempt_at<=datetime.utcnow()).order_by(ChatMatrixOutbox.id).limit(3).all()
    for job in jobs:
        db.refresh(job)
        if job.state!="pending":continue
        msg=db.get(ChatMessage,job.local_message_id)
        eligible=msg and msg.room_id==job.room_id and msg.source=="local" and msg.bridge_opt_in and room_eligible(db,job.room_id) and chat_enabled(db)
        if not eligible:job.state="cancelled";job.error="message_or_room_unavailable";db.commit();continue
        if remote_rooms.get(job.room_id)!=job.matrix_room_id:job.error="room_not_public_joined_or_encrypted";job.next_attempt_at=datetime.utcnow()+timedelta(seconds=60);db.commit();continue
        existing=message_mapping(db,state,msg.id)
        if job.kind=="send":
            if existing:job.state="sent";job.error=None;db.commit();continue
            if msg.retracted_at:job.state="cancelled";job.error="delivery_unknown" if job.attempts else "withdrawn_before_delivery";db.commit();continue
            identity=db.get(ChatIdentity,msg.identity_id)
            if not (clean_text(msg.text) or msg.attachment_id) or not identity or identity.source!="local":job.state="cancelled";job.error="unsupported_message";db.commit();continue
        else:
            if existing and existing.redacted:job.state="sent";job.error=None;db.commit();continue
            if not existing:
                send=db.query(ChatMatrixOutbox).filter_by(generation=generation,local_message_id=msg.id,kind="send").first()
                if send and send.state=="pending":job.next_attempt_at=datetime.utcnow()+timedelta(seconds=10)
                else:job.state="failed";job.error="delivery_unknown"
                db.commit();continue
        job.attempts+=1;db.commit()
        try:
            async with events.delivery_client(db,state,client,job,client_factory) as sender:
                if not await sender.room_ready(job.matrix_room_id,bool(state.allow_invite_rooms)):raise MatrixError("room_not_public_joined_or_encrypted")
                db.refresh(msg)
                if not room_eligible(db,job.room_id) or not chat_enabled(db):raise MatrixError("message_or_room_unavailable",403)
                if job.kind=="send" and msg.retracted_at:job.state="cancelled";job.error="delivery_unknown" if job.attempts>1 else "withdrawn_before_delivery";db.commit();continue
                if job.kind=="send":
                    if job.content_payload:content=job.content_payload["content"];event_type=job.content_payload["event_type"]
                    else:
                        if msg.attachment_id:
                            try:content,event_type=await events.outgoing_media(db,state,msg,identity,job.sender_user_id or state.bot_user_id,job,sender,msg.attachment_id,msg.text or "")
                            except MatrixError as exc:
                                if exc.status not in (400,403,404,413,415):raise
                                content=events.outgoing_text(db,state,msg,identity,job.sender_user_id or state.bot_user_id,job);content["body"]+="\n[附件未能安全转发]";event_type="m.room.message"
                        else:content=events.outgoing_text(db,state,msg,identity,job.sender_user_id or state.bot_user_id,job);event_type="m.room.message"
                        job.content_payload={"content":content,"event_type":event_type};db.commit()
                    response=await sender.send_event(job.matrix_room_id,job.txn_id,content,event_type)
                else:
                    if existing.sender_user_id and existing.sender_user_id!=(job.sender_user_id or state.bot_user_id):raise MatrixError("delivery_identity_mismatch",403)
                    response=await sender.redact(job.matrix_room_id,existing.matrix_event_id,job.txn_id)
                eid=response.get("event_id")
                if not isinstance(eid,str) or not EVENT_PATTERN.fullmatch(eid):raise MatrixError("event_id_missing")
                if job.kind=="send":
                    existing=message_mapping(db,state,msg.id)
                    if not existing:
                        tombstone=event_mapping(db,state,job.room_id,job.matrix_room_id,eid)
                        if tombstone:tombstone.local_message_id=msg.id;tombstone.direction="outgoing";tombstone.sender_user_id=job.sender_user_id or state.bot_user_id
                        else:db.add(ChatMatrixEventMap(generation=generation,room_id=job.room_id,matrix_room_id=job.matrix_room_id,matrix_event_id=eid,local_message_id=msg.id,direction="outgoing",sender_user_id=job.sender_user_id or state.bot_user_id))
                        db.flush()
                    db.refresh(msg)
                    if msg.retracted_at:queue_action(db,state,msg,job.matrix_room_id,"redact")
                else:existing.redacted=True
                job.state="sent";job.error=None;db.commit()
        except MatrixError as exc:update_failure(job,exc);db.commit()


def _unsafe_state_in_sync(info,allow_invite=False):
    if not isinstance(info,dict):return False
    for key in ("state","timeline"):
        value=info.get(key,{});events=value.get("events",[]) if isinstance(value,dict) else []
        if isinstance(events,list) and any(isinstance(e,dict) and (e.get("type")=="m.room.encryption" or (e.get("type")=="m.room.join_rules" and (not isinstance(e.get("content"),dict) or e["content"].get("join_rule") not in (("public","invite") if allow_invite else ("public",))))) for e in events):return True
    return False


async def recover_gaps(db,state,client,ready,result):
    """Fetch bounded missing incremental history; never backfill before initial cursor."""
    if not state.sync_token:return False
    rooms=result.get("rooms",{});joined=rooms.get("join",{}) if isinstance(rooms,dict) else {}
    if not isinstance(joined,dict):return False
    partial=False
    for room in ready:
        info=joined.get(room["matrix_room_id"],{});timeline=info.get("timeline",{}) if isinstance(info,dict) else {}
        if not isinstance(timeline,dict) or not timeline.get("limited"):continue
        cursor=timeline.get("prev_batch");recovered=[];finished=False
        if not isinstance(cursor,str) or not 1<=len(cursor)<=4096:partial=True;continue
        for _ in range(3):
            try:
                page=await client.request("GET",f"/_matrix/client/v3/rooms/{quote(room['matrix_room_id'],safe='')}/messages",params={"dir":"b","from":cursor,"to":state.sync_token,"limit":50},timeout=10)
            except MatrixError:partial=True;break
            chunk=page.get("chunk");end=page.get("end")
            if not isinstance(chunk,list):partial=True;break
            # Matrix server may paginate backwards; preserve its chronological order.
            for event in chunk[:50]:
                if not isinstance(event,dict):continue
                # Do not import older data from a server that ignores the range token.
                stamp=event.get("origin_server_ts")
                if state.last_sync_at and type(stamp) is int and stamp<int(state.last_sync_at.replace(tzinfo=timezone.utc).timestamp()*1000):
                    finished=True;break
                if isinstance(event.get("event_id"),str) and event_mapping(db,state,room["room_id"],room["matrix_room_id"],event["event_id"]):
                    finished=True;break
                recovered.append(event)
            if finished or end==state.sync_token or not chunk:finished=True;break
            if not isinstance(end,str) or not end or len(end)>4096 or end==cursor:partial=True;break
            cursor=end
        if not finished:partial=True
        if recovered:
            current=timeline.get("events",[]);current=current if isinstance(current,list) else []
            combined=list(reversed(recovered))+current;seen=set();timeline["events"]=[]
            for event in combined:
                if not isinstance(event,dict):continue
                eid=event.get("event_id")
                if isinstance(eid,str) and eid not in seen:seen.add(eid);timeline["events"].append(event)
    return partial


async def poll_once(session_factory, *, client_factory=MatrixClient, notify=notify_events):
    """One bounded worker tick; dependency injection is for isolated HTTP tests only."""
    async with worker_lock:
        with session_factory() as db:
            state=get_state(db)
            if not state or not state.enabled or not chat_enabled(db):return 5
            if not credentials_ready(state):
                state.state="misconfigured";state.last_error="credentials_not_configured";state.ready_rooms=[];db.commit();return 15
            try:
                async with client_factory(state.homeserver,env_token()) as client:
                    info=await client.whoami()
                    if info.get("user_id")!=state.bot_user_id:raise MatrixError("bot_identity_mismatch")
                    joined=await client.request("GET","/_matrix/client/v3/joined_rooms")
                    remote_ids=joined.get("joined_rooms",[])
                    if not isinstance(remote_ids,list):raise MatrixError("joined_rooms_invalid")
                    allowed=[m for m in state.room_mappings if room_eligible(db,m["room_id"]) and m["matrix_room_id"] in remote_ids]
                    statuses=await asyncio.gather(*(client.room_ready(m["matrix_room_id"],bool(state.allow_invite_rooms)) for m in allowed))
                    ready=[m for m,ok in zip(allowed,statuses) if ok]
                    if not ready:raise MatrixError("room_not_public_joined_or_encrypted")
                    initial=not state.sync_token
                    result=await client.sync([m["matrix_room_id"] for m in ready],state.sync_token)
                    since=result.get("next_batch")
                    if not isinstance(since,str) or not 1<=len(since)<=4096:raise MatrixError("sync_cursor_invalid")
                    rooms=result.get("rooms",{});joined_info=rooms.get("join",{}) if isinstance(rooms,dict) else {}
                    if not isinstance(joined_info,dict):raise MatrixError("sync_rooms_invalid")
                    left_info=rooms.get("leave",{}) if isinstance(rooms,dict) else {}
                    db.commit()
                    ready=[m for m in ready if (not isinstance(left_info,dict) or m["matrix_room_id"] not in left_info) and not _unsafe_state_in_sync(joined_info.get(m["matrix_room_id"]),bool(state.allow_invite_rooms)) and room_eligible(db,m["room_id"])]
                    if not ready:raise MatrixError("room_not_public_joined_or_encrypted")
                    if not chat_enabled(db):return 5
                    # Initial sync establishes a cursor only; never import historical chat.
                    gap_warning=False if initial else await recover_gaps(db,state,client,ready,result)
                    staged=[]
                    try:
                        notifications=[] if initial else await events.apply_events(db,state,ready,result,client,staged)
                    except Exception:
                        for path in staged:path.unlink(missing_ok=True)
                        raise
                    state.sync_token=since;state.last_sync_at=datetime.utcnow();state.ready_rooms=[m["room_id"] for m in ready];state.state="connected"
                    state.last_error=("sync_gap_limited" if gap_warning else None) if len(ready)==len(state.room_mappings) else "some_rooms_not_public_joined_or_encrypted"
                    try:db.commit()
                    except Exception:
                        for path in staged:path.unlink(missing_ok=True)
                        raise
                    if notifications:
                        try:await notify(db,notifications)
                        except Exception:log.warning("Matrix WS fanout unavailable")
                    await drain_outbox(db,state,client,ready,client_factory)
                    await events.drain_actions(db,state,client,ready,client_factory)
                return 2
            except MatrixError as exc:
                db.rollback();state=get_state(db)
                if state:
                    state.ready_rooms=[];state.state="backoff" if exc.status==429 or exc.status>=500 or exc.status==0 else "error";state.last_error=exc.code;db.commit()
                return max(10,min(300,exc.retry_after or 10))
            except Exception:
                db.rollback();state=get_state(db)
                if state:
                    state.ready_rooms=[];state.state="error";state.last_error="bridge_processing_error";db.commit()
                log.warning("Matrix bridge processing failed")
                return 15


async def run_chat_matrix_worker(stop_event:asyncio.Event,session_factory=None):
    if session_factory is None:
        from app.core.database import SessionLocal
        session_factory=SessionLocal
    while not stop_event.is_set():
        try:
            delay=await poll_once(session_factory)
        except asyncio.CancelledError:
            raise
        except Exception:
            # No exception dump: neither token, cursor nor message text appears in logs.
            log.warning("Matrix bridge worker temporarily unavailable")
            delay=15
        try:await asyncio.wait_for(stop_event.wait(),timeout=delay)
        except asyncio.TimeoutError:pass
