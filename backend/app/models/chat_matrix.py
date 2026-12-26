"""Optional Matrix interoperability; only encrypted per-device credentials persist."""
from datetime import datetime
from typing import Optional
from sqlalchemy import Boolean, DateTime, Integer, JSON, String, Text, LargeBinary, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects import mysql
from app.models.base import BaseModel


class ChatMatrixState(BaseModel):
    __tablename__ = "chat_matrix_state"
    enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    homeserver: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    bot_user_id: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    room_mappings: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    generation: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    sync_token: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    allow_invite_rooms: Mapped[Optional[bool]] = mapped_column(Boolean, default=False, nullable=True)
    trusted_relays: Mapped[Optional[list]] = mapped_column(JSON, default=list, nullable=True)
    site_origin: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    ready_rooms: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    state: Mapped[str] = mapped_column(String(20), default="disabled", nullable=False)
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    last_error: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)


class ChatMatrixEventMap(BaseModel):
    __tablename__ = "chat_matrix_event_maps"
    __table_args__ = (
        UniqueConstraint("generation", "matrix_room_id", "matrix_event_id", name="uq_chat_matrix_event"),
        UniqueConstraint("generation", "local_message_id", name="uq_chat_matrix_local_message"),
    )
    generation: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    room_id: Mapped[int] = mapped_column(Integer, nullable=False)
    matrix_room_id: Mapped[str] = mapped_column(String(255).with_variant(mysql.VARCHAR(255,collation="utf8mb4_bin"),"mysql","mariadb"), nullable=False)
    matrix_event_id: Mapped[str] = mapped_column(String(255).with_variant(mysql.VARCHAR(255,collation="utf8mb4_bin"),"mysql","mariadb"), nullable=False)
    local_message_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    sender_user_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    actor_key: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    edited_event_ts: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    direction: Mapped[str] = mapped_column(String(16), nullable=False)
    redacted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class ChatMatrixOutbox(BaseModel):
    __tablename__ = "chat_matrix_outbox"
    __table_args__ = (UniqueConstraint("generation", "local_message_id", "kind", name="uq_chat_matrix_outbox_action"),)
    generation: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    local_message_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    room_id: Mapped[int] = mapped_column(Integer, nullable=False)
    matrix_room_id: Mapped[str] = mapped_column(String(255), nullable=False)
    kind: Mapped[str] = mapped_column(String(12), nullable=False)
    sender_user_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    account_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    account_generation: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    media_payload: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    content_payload: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    txn_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    state: Mapped[str] = mapped_column(String(20), default="pending", nullable=False, index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    error: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)


class ChatMatrixAccount(BaseModel):
    """Verified existing Matrix account; encrypted device token, never password."""
    __tablename__="chat_matrix_accounts"
    __table_args__=(UniqueConstraint("homeserver","matrix_user_id",name="uq_chat_matrix_account"),)
    identity_id:Mapped[int]=mapped_column(Integer,unique=True,nullable=False)
    homeserver:Mapped[str]=mapped_column(String(300),nullable=False)
    matrix_user_id:Mapped[str]=mapped_column(String(255).with_variant(mysql.VARCHAR(255,collation="utf8mb4_bin"),"mysql","mariadb"),nullable=False)
    token_ciphertext:Mapped[Optional[str]]=mapped_column(Text,nullable=True)
    device_id:Mapped[Optional[str]]=mapped_column(String(255),nullable=True)
    generation:Mapped[int]=mapped_column(Integer,default=1,nullable=False)
    active:Mapped[bool]=mapped_column(Boolean,default=False,nullable=False)
    last_error:Mapped[Optional[str]]=mapped_column(String(50),nullable=True)


class ChatMatrixActor(BaseModel):
    """Author metadata from verified Matrix sender/member state or trusted relay."""
    __tablename__="chat_matrix_actors"
    identity_id:Mapped[int]=mapped_column(Integer,unique=True,nullable=False)
    sender_user_id:Mapped[str]=mapped_column(String(255),nullable=False)
    actor_key:Mapped[str]=mapped_column(String(128),nullable=False,unique=True)
    source_site:Mapped[Optional[str]]=mapped_column(String(300),nullable=True)
    source_label:Mapped[str]=mapped_column(String(100),nullable=False)
    trusted_relay:Mapped[bool]=mapped_column(Boolean,default=False,nullable=False)
    avatar_ref:Mapped[Optional[str]]=mapped_column(String(500),nullable=True)
    avatar_blob:Mapped[Optional[bytes]]=mapped_column(LargeBinary().with_variant(mysql.MEDIUMBLOB(),"mysql","mariadb"),nullable=True)


class ChatMatrixRelation(BaseModel):
    __tablename__="chat_matrix_relations"
    __table_args__=(UniqueConstraint("generation","matrix_room_id","event_id",name="uq_chat_matrix_relation_event"),)
    generation:Mapped[int]=mapped_column(Integer,nullable=False,index=True)
    room_id:Mapped[int]=mapped_column(Integer,nullable=False)
    matrix_room_id:Mapped[str]=mapped_column(String(255).with_variant(mysql.VARCHAR(255,collation="utf8mb4_bin"),"mysql","mariadb"),nullable=False)
    event_id:Mapped[str]=mapped_column(String(255).with_variant(mysql.VARCHAR(255,collation="utf8mb4_bin"),"mysql","mariadb"),nullable=False)
    target_message_id:Mapped[Optional[int]]=mapped_column(Integer,nullable=True,index=True)
    identity_id:Mapped[Optional[int]]=mapped_column(Integer,nullable=True)
    sender_user_id:Mapped[Optional[str]]=mapped_column(String(255),nullable=True)
    kind:Mapped[str]=mapped_column(String(20),nullable=False)
    emoji:Mapped[Optional[str]]=mapped_column(String(32),nullable=True)
    redacted:Mapped[bool]=mapped_column(Boolean,default=False,nullable=False)


class ChatMatrixAction(BaseModel):
    """Persisted secondary operations; no mutable transaction IDs on retries."""
    __tablename__="chat_matrix_actions"
    generation:Mapped[int]=mapped_column(Integer,nullable=False,index=True)
    room_id:Mapped[int]=mapped_column(Integer,nullable=False)
    matrix_room_id:Mapped[str]=mapped_column(String(255),nullable=False)
    message_id:Mapped[int]=mapped_column(Integer,nullable=False,index=True)
    identity_id:Mapped[int]=mapped_column(Integer,nullable=False)
    kind:Mapped[str]=mapped_column(String(20),nullable=False)
    payload:Mapped[dict]=mapped_column(JSON,nullable=False,default=dict)
    sender_user_id:Mapped[str]=mapped_column(String(255),nullable=False)
    account_id:Mapped[Optional[int]]=mapped_column(Integer,nullable=True)
    account_generation:Mapped[Optional[int]]=mapped_column(Integer,nullable=True)
    txn_id:Mapped[str]=mapped_column(String(64),unique=True,nullable=False)
    state:Mapped[str]=mapped_column(String(20),default="pending",nullable=False,index=True)
    attempts:Mapped[int]=mapped_column(Integer,default=0,nullable=False)
    next_attempt_at:Mapped[datetime]=mapped_column(DateTime,default=datetime.utcnow,nullable=False)
    error:Mapped[Optional[str]]=mapped_column(String(50),nullable=True)
