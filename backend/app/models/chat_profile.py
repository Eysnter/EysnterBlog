"""Chat profile extension with no account credentials or contact identifiers."""
from sqlalchemy import String, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import BaseModel

class ChatProfile(BaseModel):
    __tablename__ = "chat_profiles"
    __table_args__ = (UniqueConstraint("identity_id", name="uq_chat_profile_identity"),)
    identity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    bio: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    availability: Mapped[str] = mapped_column(String(12), nullable=False, default="online")
    badge: Mapped[str] = mapped_column(String(24), nullable=False, default="")
    badge_color: Mapped[str] = mapped_column(String(12), nullable=False, default="mint")
