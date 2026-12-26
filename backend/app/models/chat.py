"""Independent chat tables. No blog/article/comment tables are modified."""
from datetime import datetime
from typing import Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import BaseModel


class ChatSettings(BaseModel):
    __tablename__ = "chat_settings"
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_guest_read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_guest_write: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_uploads: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    max_message_length: Mapped[int] = mapped_column(Integer, nullable=False, default=1000)
    matrix_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    radio_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    radio_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    radio_description: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    radio_url: Mapped[Optional[str]] = mapped_column(String(700), nullable=True)


class ChatRoom(BaseModel):
    __tablename__ = "chat_rooms"
    slug: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    announcement: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    kind: Mapped[str] = mapped_column(String(20), nullable=False, default="text")
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class ChatIdentity(BaseModel):
    __tablename__ = "chat_identities"
    public_id: Mapped[str] = mapped_column(String(36), unique=True, nullable=False, index=True)
    nickname: Mapped[str] = mapped_column(String(40), nullable=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="guest")
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="local")
    admin_user_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class ChatAttachment(BaseModel):
    __tablename__ = "chat_attachments"
    identity_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    room_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    storage_key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    mime: Mapped[str] = mapped_column(String(40), nullable=False, default="image/webp")
    size: Mapped[int] = mapped_column(Integer, nullable=False)
    width: Mapped[int] = mapped_column(Integer, nullable=False)
    height: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(String(20), nullable=False, default="image", server_default="image")
    name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    duration_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class ChatMessage(BaseModel):
    __tablename__ = "chat_messages"
    __table_args__ = (
        UniqueConstraint("identity_id","client_id",name="uq_chat_message_client"),
        UniqueConstraint("attachment_id",name="uq_chat_message_attachment"),
        Index("ix_chat_message_room_cursor","room_id","id"),
    )
    room_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    identity_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    client_id: Mapped[str] = mapped_column(String(36), nullable=False)
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="local")
    bridge_opt_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    attachment_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    reply_to_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    edited_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    thread_root_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    format: Mapped[str] = mapped_column(String(20), nullable=False, default="plain", server_default="plain")
    retracted_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    retracted_by: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    retracted_by_admin_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class ChatModeration(BaseModel):
    __tablename__ = "chat_restrictions"
    identity_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    room_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class ChatReport(BaseModel):
    __tablename__ = "chat_reports"
    __table_args__ = (UniqueConstraint("message_id","reporter_id",name="uq_chat_report_reporter"),)
    room_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    message_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    reporter_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    reason: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    review_note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

class ChatReaction(BaseModel):
    __tablename__="chat_reactions"
    __table_args__=(UniqueConstraint("message_id","identity_id","emoji",name="uq_chat_reaction"),)
    message_id:Mapped[int]=mapped_column(Integer,nullable=False,index=True)
    identity_id:Mapped[int]=mapped_column(Integer,nullable=False,index=True)
    emoji:Mapped[str]=mapped_column(String(16),nullable=False)

class ChatMessageAttachment(BaseModel):
    __tablename__="chat_message_attachments"
    __table_args__=(UniqueConstraint("message_id","position",name="uq_chat_attachment_position"),)
    message_id:Mapped[int]=mapped_column(ForeignKey("chat_messages.id",ondelete="CASCADE"),nullable=False,index=True)
    attachment_id:Mapped[int]=mapped_column(ForeignKey("chat_attachments.id",ondelete="CASCADE"),nullable=False,unique=True)
    position:Mapped[int]=mapped_column(Integer,nullable=False)


class ChatMention(BaseModel):
    __tablename__="chat_mentions"
    __table_args__=(UniqueConstraint("message_id","identity_id",name="uq_chat_mention"),)
    message_id:Mapped[int]=mapped_column(ForeignKey("chat_messages.id",ondelete="CASCADE"),nullable=False,index=True)
    identity_id:Mapped[int]=mapped_column(ForeignKey("chat_identities.id",ondelete="CASCADE"),nullable=False,index=True)


class ChatReadReceipt(BaseModel):
    __tablename__="chat_read_receipts"
    __table_args__=(UniqueConstraint("room_id","identity_id",name="uq_chat_read_receipt"),)
    room_id:Mapped[int]=mapped_column(ForeignKey("chat_rooms.id",ondelete="CASCADE"),nullable=False,index=True)
    identity_id:Mapped[int]=mapped_column(ForeignKey("chat_identities.id",ondelete="CASCADE"),nullable=False,index=True)
    message_id:Mapped[int]=mapped_column(Integer,nullable=False)


class ChatFavorite(BaseModel):
    __tablename__="chat_favorites"
    __table_args__=(UniqueConstraint("message_id","identity_id",name="uq_chat_favorite"),)
    message_id:Mapped[int]=mapped_column(ForeignKey("chat_messages.id",ondelete="CASCADE"),nullable=False,index=True)
    identity_id:Mapped[int]=mapped_column(ForeignKey("chat_identities.id",ondelete="CASCADE"),nullable=False,index=True)


class ChatPoll(BaseModel):
    __tablename__="chat_polls"
    message_id:Mapped[int]=mapped_column(ForeignKey("chat_messages.id",ondelete="CASCADE"),nullable=False,unique=True,index=True)
    question:Mapped[str]=mapped_column(String(200),nullable=False)
    multiple:Mapped[bool]=mapped_column(Boolean,nullable=False,default=False)
    closed_at:Mapped[Optional[datetime]]=mapped_column(DateTime,nullable=True)


class ChatPollOption(BaseModel):
    __tablename__="chat_poll_options"
    poll_id:Mapped[int]=mapped_column(ForeignKey("chat_polls.id",ondelete="CASCADE"),nullable=False,index=True)
    text:Mapped[str]=mapped_column(String(120),nullable=False)
    position:Mapped[int]=mapped_column(Integer,nullable=False)


class ChatPollVote(BaseModel):
    __tablename__="chat_poll_votes"
    __table_args__=(UniqueConstraint("poll_id","identity_id","option_id",name="uq_chat_poll_vote"),)
    poll_id:Mapped[int]=mapped_column(ForeignKey("chat_polls.id",ondelete="CASCADE"),nullable=False,index=True)
    option_id:Mapped[int]=mapped_column(ForeignKey("chat_poll_options.id",ondelete="CASCADE"),nullable=False,index=True)
    identity_id:Mapped[int]=mapped_column(ForeignKey("chat_identities.id",ondelete="CASCADE"),nullable=False,index=True)
