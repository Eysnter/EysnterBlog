"""Private, explicitly opted-in WebPush device subscriptions."""
from sqlalchemy import Integer, String, UniqueConstraint, Text
from sqlalchemy.orm import Mapped,mapped_column
from app.models.base import BaseModel

class ChatPushSubscription(BaseModel):
    __tablename__ = "chat_push_subscriptions"
    __table_args__ = (UniqueConstraint("identity_id","room_id","endpoint_hash",name="uq_chat_push_device_room"),)
    identity_id: Mapped[int] = mapped_column(Integer,index=True,nullable=False)
    room_id: Mapped[int] = mapped_column(Integer,index=True,nullable=False)
    endpoint_hash: Mapped[str] = mapped_column(String(64),index=True,nullable=False)
    endpoint: Mapped[str] = mapped_column(Text,nullable=False)
    p256dh: Mapped[str] = mapped_column(String(120),nullable=False)
    auth_key: Mapped[str] = mapped_column(String(60),nullable=False)
    mode: Mapped[str] = mapped_column(String(10),nullable=False)
