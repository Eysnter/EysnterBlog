"""Matrix configuration is owner/admin-only; browser receives only room availability."""
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from fastapi.responses import Response
import ipaddress
from urllib.parse import urlsplit
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy.orm import Session
from app.api.deps import get_db, get_current_active_superuser
from app.services import chat_matrix as matrix
from app.services import chat_matrix_identity as accounts
from app.services.chat_service import authenticate_identity,allowed_origins,rate_limit,ChatError

router=APIRouter(prefix="/chat",tags=["chat-matrix"])
public_router=APIRouter(prefix="/public/chat",tags=["chat-matrix-public"])


class MatrixRoomMapping(BaseModel):
    model_config=ConfigDict(extra="forbid",strict=True)
    room_id:int=Field(gt=0)
    matrix_room_id:str=Field(max_length=255)


class TrustedRelay(BaseModel):
    model_config=ConfigDict(extra="forbid",strict=True)
    sender:str=Field(max_length=255)
    site:str=Field(max_length=300)
    site_name:str=Field(max_length=80)


class MatrixConfig(BaseModel):
    model_config=ConfigDict(extra="forbid",strict=True)
    enabled:bool
    homeserver:str=Field(max_length=300)
    bot_user_id:str=Field(max_length=255)
    room_mappings:list[MatrixRoomMapping]=Field(max_length=matrix.MAX_ROOMS)
    allow_invite_rooms:bool|None=None
    trusted_relays:list[TrustedRelay]|None=Field(default=None,max_length=32)
    site_origin:str|None=Field(default=None,max_length=300)


@public_router.get("/matrix/public-status")
def public_status(room_id:int=Query(gt=0),db:Session=Depends(get_db)):
    return matrix.public_status(db,room_id)


@router.get("/admin/matrix")
def admin_status(db:Session=Depends(get_db),_admin=Depends(get_current_active_superuser)):
    return matrix.state_summary(db)


@router.put("/admin/matrix")
async def update_settings(request:Request,db:Session=Depends(get_db),_admin=Depends(get_current_active_superuser)):
    # Parse manually so an invalid request cannot cause FastAPI/Pydantic to echo
    # posted secrets or unexpected fields. Tokens can only come from environment.
    try:
        raw=await request.body()
        if len(raw)>16_384:raise ValueError()
        config=MatrixConfig.model_validate_json(raw)
    except (ValidationError,ValueError):
        raise HTTPException(status_code=400,detail="invalid_matrix_configuration") from None
    try:
        async with matrix.worker_lock:
            return matrix.configure(db,**config.model_dump())
    except ValueError as exc:
        safe={"invalid_homeserver","invalid_bot_user_id","too_many_rooms","invalid_room_mapping","room_mapping_requires_unique_public_text_rooms","enable_requires_credentials_allowed_host_and_public_room","invalid_trusted_relays"}
        detail=str(exc)
        raise HTTPException(status_code=400,detail=detail if detail in safe else "invalid_matrix_configuration") from None


class AccountConnect(BaseModel):
    model_config=ConfigDict(extra="forbid",strict=True)
    matrix_id:str=Field(max_length=255)
    password:str=Field(min_length=1,max_length=1024)
    accept_invites:bool=False


def account_actor(request:Request,db:Session,mutation=False):
    origin=request.headers.get("origin","")
    if (origin and origin.rstrip("/") not in allowed_origins()) or (mutation and not origin):raise HTTPException(403,"forbidden_origin")
    peer=request.client.host if request.client else ""
    try:loopback=ipaddress.ip_address(peer).is_loopback
    except ValueError:loopback=peer=="localhost"
    if mutation:
        part=urlsplit(origin)
        local_origin=part.scheme=="http" and part.hostname in ("localhost","127.0.0.1","::1")
        if not (part.scheme=="https" and (request.url.scheme=="https" or loopback)) and not (loopback and local_origin):raise HTTPException(403,"secure_connection_required")
    token=request.headers.get("authorization","");scheme,_,value=token.partition(" ")
    if scheme.lower()!="bearer" or not value or len(value)>2048:raise HTTPException(401,"chat_auth_required")
    try:
        identity=authenticate_identity(db,value)
        rate_limit(f"matrix-account:{identity.id}:{'write' if mutation else 'read'}",5 if mutation else 30,60)
        if mutation:rate_limit(f"matrix-account-peer:{peer}",20,60)
    except ChatError as exc:raise exc.as_http() from None
    return identity


@public_router.get("/matrix/account/status")
def account_status(request:Request,db:Session=Depends(get_db)):
    return accounts.account_status(db,account_actor(request,db))


@public_router.post("/matrix/account/connect")
async def account_connect(request:Request,db:Session=Depends(get_db)):
    identity=account_actor(request,db,True)
    try:
        data=await request.body()
        if len(data)>4096:raise ValueError()
        payload=AccountConnect.model_validate_json(data)
    except (ValueError,ValidationError):raise HTTPException(400,"invalid_matrix_account_input") from None
    try:
        async with matrix.worker_lock:
            return await accounts.connect_account(db,identity,payload.matrix_id,payload.password,payload.accept_invites)
    except matrix.MatrixError as exc:raise HTTPException(400,exc.code) from None
    except Exception:raise HTTPException(503,"matrix_account_unavailable") from None


@public_router.post("/matrix/account/disconnect")
async def account_disconnect(request:Request,db:Session=Depends(get_db)):
    identity=account_actor(request,db,True)
    data=await request.body()
    if len(data)>1024:raise HTTPException(400,"invalid_matrix_account_input")
    try:
        async with matrix.worker_lock:return await accounts.disconnect_account(db,identity)
    except Exception:raise HTTPException(503,"matrix_account_unavailable") from None


@public_router.get("/matrix/avatars/{identity_id}")
def avatar(identity_id:int,db:Session=Depends(get_db)):
    blob=accounts.public_avatar(db,identity_id)
    if not blob:raise HTTPException(404,"avatar_not_found")
    return Response(blob,media_type="image/webp",headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"})
