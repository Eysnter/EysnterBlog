"""Superuser-only chat operations. Public guest tokens are never accepted here."""
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, inspect, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_superuser, get_db, oauth2_scheme
from app.models.user import User
from app.schemas.chat import ChatSessionCreate
from app.models.chat import ChatRoom, ChatIdentity, ChatMessage, ChatAttachment, ChatReport, ChatModeration
from app.services.chat_service import (
    ChatError, create_session, get_settings, serialize_room, serialize_identity, serialize_message, chat_hub,
)


def require_chat_manager(user: User = Depends(get_current_active_superuser)) -> User:
    if not user.is_active:
        raise HTTPException(403, "管理员账号不可用")
    return user


router = APIRouter(dependencies=[Depends(require_chat_manager)])


class StrictInput(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SettingsPatch(StrictInput):
    enabled: bool | None = None
    allow_guest_read: bool | None = None
    allow_guest_write: bool | None = None
    allow_uploads: bool | None = None
    max_message_length: int | None = Field(default=None, ge=1, le=2000)
    radio_enabled: bool | None = None
    radio_name: str | None = Field(default=None, max_length=80)
    radio_description: str | None = Field(default=None, max_length=500)


class RoomCreate(StrictInput):
    slug: str = Field(min_length=1, max_length=40, pattern=r"^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$")
    title: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
    announcement: str = Field(default="", max_length=1000)
    kind: Literal["text", "radio"] = "text"
    is_public: bool = True
    is_active: bool = True

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value):
        return value.strip() if isinstance(value, str) else value


class RoomPatch(StrictInput):
    title: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)
    announcement: str | None = Field(default=None, max_length=1000)
    kind: Literal["text", "radio"] | None = None
    is_public: bool | None = None
    is_active: bool | None = None

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value):
        return value.strip() if isinstance(value, str) else value


class PinInput(StrictInput):
    pinned: bool


class RestrictionCreate(StrictInput):
    identity_id: int = Field(gt=0)
    room_id: int | None = Field(default=None, gt=0)
    kind: Literal["mute", "ban"]
    reason: str = Field(min_length=1, max_length=500)
    # None means indefinite; UI asks for explicit confirmation.
    duration_minutes: int | None = Field(default=None, ge=1, le=525600)

    @field_validator("reason", mode="before")
    @classmethod
    def strip_reason(cls, value):
        return value.strip() if isinstance(value, str) else value


class ReportReview(StrictInput):
    status: Literal["reviewed", "dismissed"]
    review_note: str = Field(default="", max_length=500)


def _row(db: Session, model, identifier: int, label: str):
    row = db.get(model, identifier)
    if row is None:
        raise HTTPException(404, f"{label}不存在")
    return row


def _commit(db: Session):
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "数据冲突，请刷新后重试") from exc


def _read_settings(db: Session):
    try:
        return get_settings(db)
    except ChatError as exc:
        raise exc.as_http() from exc


def _settings(row):
    # Neither Matrix credentials nor any other private config is exposed.
    return {
        "enabled": bool(row.enabled),
        "allow_guest_read": bool(row.allow_guest_read),
        "allow_guest_write": bool(row.allow_guest_write),
        "allow_uploads": bool(row.allow_uploads),
        "max_message_length": int(row.max_message_length),
        "radio_enabled": bool(row.radio_enabled),
        "radio_name": row.radio_name or "",
        "radio_description": row.radio_description or "",
    }


def _identity(db: Session, identity_id: int):
    row = db.get(ChatIdentity, identity_id)
    return serialize_identity(row) if row else None


def _room_name(db: Session, room_id: int | None):
    row = db.get(ChatRoom, room_id) if room_id is not None else None
    return row.title if row else None


def _restriction(db: Session, row: ChatModeration):
    return {
        "id": row.id,
        "identity_id": row.identity_id,
        "identity": _identity(db, row.identity_id),
        "room_id": row.room_id,
        "room_title": _room_name(db, row.room_id),
        "kind": row.kind,
        "reason": row.reason,
        "expires_at": row.expires_at,
        "is_active": row.is_active,
        "effective_active": bool(row.is_active and (row.expires_at is None or row.expires_at > datetime.utcnow())),
        "created_at": row.created_at,
    }


def _message(db: Session, row: ChatMessage):
    # Public serialization deliberately suppresses retracted text/attachments.
    data = serialize_message(db, row)
    return {**data, "identity_id": row.identity_id, "room_title": _room_name(db, row.room_id), "is_pinned": bool(row.is_pinned)}


def _report(db: Session, report: ChatReport):
    message = db.get(ChatMessage, report.message_id)
    return {
        "id": report.id,
        "room_id": report.room_id,
        "room_title": _room_name(db, report.room_id),
        "message_id": report.message_id,
        "message": _message(db, message) if message else None,
        "reporter": _identity(db, report.reporter_id),
        "reason": report.reason,
        "status": report.status,
        "review_note": report.review_note,
        "created_at": report.created_at,
        "updated_at": report.updated_at,
    }


def _page(query, page: int, size: int):
    return {"items": query.offset((page - 1) * size).limit(size).all(), "total": query.order_by(None).count(), "page": page, "size": size}


async def _scope_broadcast(db: Session, room_id: int | None, event: dict):
    ids = [room_id] if room_id is not None else [x[0] for x in db.query(ChatRoom.id).filter(ChatRoom.is_active.is_(True)).all()]
    for rid in ids:
        await chat_hub.broadcast(rid, event)


@router.post("/owner-session", status_code=201)
async def owner_session(response: Response, db: Session = Depends(get_db), user: User = Depends(require_chat_manager), token: str = Depends(oauth2_scheme)):
    """Exchange a verified JWT for a separate short-lived chat credential only."""
    try:
        result = create_session(db, ChatSessionCreate(nickname=(user.full_name or user.username)[:40]), token, f"owner:{user.id}")
    except ChatError as exc:
        raise exc.as_http() from exc
    if result.get("identity", {}).get("role") != "admin":
        raise HTTPException(403, "未能建立站主聊天身份")
    response.headers["Cache-Control"] = "private, no-store, max-age=0"
    response.headers["Pragma"] = "no-cache"
    return result


@router.get("/settings")
async def settings_get(db: Session = Depends(get_db)):
    return _settings(_read_settings(db))


@router.patch("/settings")
async def settings_patch(payload: SettingsPatch, db: Session = Depends(get_db)):
    row = _read_settings(db)
    old_enabled, old_read = row.enabled, row.allow_guest_read
    for key, value in payload.model_dump(exclude_none=True).items():
        setattr(row, key, value)
    _commit(db)
    out = _settings(row)
    await _scope_broadcast(db, None, {"type": "settings", "settings": out})
    if (old_enabled and not row.enabled) or (old_read and not row.allow_guest_read):
        for (rid,) in db.query(ChatRoom.id).filter(ChatRoom.is_active.is_(True)).all():
            await chat_hub.disconnect_room(rid)
    return out


@router.get("/rooms")
async def room_list(db: Session = Depends(get_db)):
    online = chat_hub.online_snapshot()
    rooms = db.query(ChatRoom).order_by(ChatRoom.id).all()
    counts = dict(db.query(ChatMessage.room_id, func.count(ChatMessage.id)).group_by(ChatMessage.room_id).all())
    return [{**serialize_room(row), "online": online.get(row.id, 0), "message_count": counts.get(row.id, 0)} for row in rooms]


@router.post("/rooms", status_code=201)
async def room_create(payload: RoomCreate, db: Session = Depends(get_db)):
    if db.query(ChatRoom.id).filter(ChatRoom.slug == payload.slug).first():
        raise HTTPException(409, "房间标识已存在")
    row = ChatRoom(**payload.model_dump())
    db.add(row)
    _commit(db)
    db.refresh(row)
    return serialize_room(row)


@router.patch("/rooms/{room_id}")
async def room_patch(room_id: int, payload: RoomPatch, db: Session = Depends(get_db)):
    row = _row(db, ChatRoom, room_id, "房间")
    old_active, old_public = row.is_active, row.is_public
    for key, value in payload.model_dump(exclude_none=True).items():
        setattr(row, key, value)
    _commit(db)
    out = serialize_room(row)
    await chat_hub.broadcast(room_id, {"type": "room", "room": out})
    if (old_active and not row.is_active) or (old_public and not row.is_public):
        await chat_hub.disconnect_room(room_id)
    return out


@router.delete("/rooms/{room_id}")
async def room_delete(room_id: int, db: Session = Depends(get_db)):
    row = _row(db, ChatRoom, room_id, "房间")
    if row.is_active:
        raise HTTPException(409, "请先关闭房间")
    # Never cascade away conversation or moderation history.
    if any(db.query(model.id).filter(model.room_id == room_id).first() for model in (ChatMessage, ChatAttachment, ChatReport, ChatModeration)):
        raise HTTPException(409, "此房间有历史记录，关闭即可归档，不允许删除")
    # A disabled Matrix mapping must not accidentally point to a newly reused room ID.
    from app.models.chat_matrix import ChatMatrixState
    if inspect(db.connection()).has_table(ChatMatrixState.__tablename__):
        for state in db.query(ChatMatrixState).all():
            if any(isinstance(item, dict) and item.get("room_id") == room_id for item in state.room_mappings or []):
                raise HTTPException(409, "请先解除该房间的 Matrix 映射")
    db.delete(row)
    _commit(db)
    await chat_hub.disconnect_room(room_id)
    return {"deleted": True}


@router.get("/messages")
async def message_list(
    room_id: int | None = Query(None, gt=0), identity_id: int | None = Query(None, gt=0),
    q: str = Query("", max_length=100), page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100),
    include_retracted: bool = True, db: Session = Depends(get_db),
):
    query = db.query(ChatMessage)
    if room_id is not None:
        query = query.filter(ChatMessage.room_id == room_id)
    if identity_id is not None:
        query = query.filter(ChatMessage.identity_id == identity_id)
    if not include_retracted:
        query = query.filter(ChatMessage.retracted_at.is_(None))
    if q.strip():
        keyword = q.strip()
        query = query.join(ChatIdentity, ChatIdentity.id == ChatMessage.identity_id).filter(
            or_(ChatIdentity.nickname.contains(keyword, autoescape=True),
                ChatMessage.retracted_at.is_(None) & ChatMessage.text.contains(keyword, autoescape=True))
        )
    result = _page(query.order_by(ChatMessage.id.desc()), page, size)
    result["items"] = [_message(db, row) for row in result["items"]]
    return result


@router.post("/messages/{message_id}/retract")
async def message_retract(message_id: int, db: Session = Depends(get_db), user: User = Depends(require_chat_manager)):
    row = _row(db, ChatMessage, message_id, "消息")
    if row.retracted_at is None:
        row.retracted_at = datetime.utcnow()
        row.retracted_by_admin_id = user.id
        row.is_pinned = False
        if row.bridge_opt_in:
            # Queue remote redaction atomically; the bridge worker performs delivery later.
            from app.services.chat_matrix import enqueue_local_redaction
            enqueue_local_redaction(db, row)
        _commit(db)
        await chat_hub.broadcast(row.room_id, {"type": "retract", "message": serialize_message(db, row)})
    return _message(db, row)


@router.post("/messages/{message_id}/pin")
async def message_pin(message_id: int, payload: PinInput, db: Session = Depends(get_db)):
    row = _row(db, ChatMessage, message_id, "消息")
    if row.retracted_at is not None:
        raise HTTPException(409, "已撤回消息不可置顶")
    if row.is_pinned != payload.pinned:
        row.is_pinned = payload.pinned
        _commit(db)
        await chat_hub.broadcast(row.room_id, {"type": "pin", "message": serialize_message(db, row)})
    return _message(db, row)


@router.get("/identities")
async def identity_list(q: str = Query("", max_length=100), page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    query = db.query(ChatIdentity)
    if q.strip():
        keyword = q.strip()
        query = query.filter(or_(ChatIdentity.nickname.contains(keyword, autoescape=True), ChatIdentity.public_id.contains(keyword, autoescape=True)))
    result = _page(query.order_by(ChatIdentity.id.desc()), page, size)
    result["items"] = [{**serialize_identity(row), "is_active": row.is_active, "created_at": row.created_at} for row in result["items"]]
    return result


@router.get("/restrictions")
async def restriction_list(
    active_only: bool = True, identity_id: int | None = Query(None, gt=0), page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db),
):
    query = db.query(ChatModeration)
    if active_only:
        query = query.filter(ChatModeration.is_active.is_(True), or_(ChatModeration.expires_at.is_(None), ChatModeration.expires_at > datetime.utcnow()))
    if identity_id is not None:
        query = query.filter(ChatModeration.identity_id == identity_id)
    result = _page(query.order_by(ChatModeration.id.desc()), page, size)
    result["items"] = [_restriction(db, row) for row in result["items"]]
    return result


@router.post("/restrictions", status_code=201)
async def restriction_create(payload: RestrictionCreate, db: Session = Depends(get_db)):
    identity = _row(db, ChatIdentity, payload.identity_id, "访客")
    if identity.role != "guest":
        raise HTTPException(403, "只有访客可被限制")
    if payload.room_id is not None:
        _row(db, ChatRoom, payload.room_id, "房间")
    now = datetime.utcnow()
    scope = ChatModeration.room_id.is_(None) if payload.room_id is None else ChatModeration.room_id == payload.room_id
    exists = db.query(ChatModeration).filter(
        ChatModeration.identity_id == identity.id, scope, ChatModeration.kind == payload.kind,
        ChatModeration.is_active.is_(True), or_(ChatModeration.expires_at.is_(None), ChatModeration.expires_at > now),
    ).first()
    if exists:
        raise HTTPException(409, "已有相同限制，请先解除或选择不同范围")
    row = ChatModeration(identity_id=identity.id, room_id=payload.room_id, kind=payload.kind, reason=payload.reason,
                         expires_at=now + timedelta(minutes=payload.duration_minutes) if payload.duration_minutes is not None else None, is_active=True)
    db.add(row)
    _commit(db)
    db.refresh(row)
    await _scope_broadcast(db, row.room_id, {"type": "moderation", "identity_id": row.identity_id, "room_id": row.room_id, "kind": row.kind, "is_active": True})
    if row.kind == "ban":
        await chat_hub.disconnect_identity(row.identity_id, room_id=row.room_id)
    return _restriction(db, row)


@router.post("/restrictions/{restriction_id}/lift")
async def restriction_lift(restriction_id: int, db: Session = Depends(get_db)):
    row = _row(db, ChatModeration, restriction_id, "限制记录")
    if row.is_active:
        row.is_active = False
        _commit(db)
        await _scope_broadcast(db, row.room_id, {"type": "moderation", "identity_id": row.identity_id, "room_id": row.room_id, "kind": row.kind, "is_active": False})
    return _restriction(db, row)


@router.get("/reports")
async def report_list(status: Literal["all", "pending", "reviewed", "dismissed"] = "pending",
                      page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    query = db.query(ChatReport)
    if status != "all":
        query = query.filter(ChatReport.status == status)
    result = _page(query.order_by(ChatReport.id.desc()), page, size)
    result["items"] = [_report(db, row) for row in result["items"]]
    return result


@router.post("/reports/{report_id}/review")
async def report_review(report_id: int, payload: ReportReview, db: Session = Depends(get_db)):
    row = _row(db, ChatReport, report_id, "举报")
    row.status = payload.status
    row.review_note = payload.review_note.strip()
    _commit(db)
    return _report(db, row)


@router.get("/stats")
async def stats_get(db: Session = Depends(get_db)):
    online = chat_hub.online_snapshot()
    return {
        "online_by_room": online,
        # One identity may participate in several rooms. This sum counts room seats, not unique site visitors.
        "online_room_seats": sum(online.values()),
        "rooms": db.query(ChatRoom.id).count(),
        "active_rooms": db.query(ChatRoom.id).filter(ChatRoom.is_active.is_(True)).count(),
        "messages": db.query(ChatMessage.id).count(),
        "pending_reports": db.query(ChatReport.id).filter(ChatReport.status == "pending").count(),
        "active_restrictions": db.query(ChatModeration.id).filter(
            ChatModeration.is_active.is_(True), or_(ChatModeration.expires_at.is_(None), ChatModeration.expires_at > datetime.utcnow())
        ).count(),
    }
