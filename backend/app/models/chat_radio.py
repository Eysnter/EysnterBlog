"""One persistent radio state per chat room, locked via the parent room row."""
from sqlalchemy import ForeignKey, JSON, Integer
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import Base

class ChatRadioRoom(Base):
    __tablename__ = "chat_radio_rooms"
    room_id: Mapped[int] = mapped_column(Integer, ForeignKey("chat_rooms.id",ondelete="CASCADE"),primary_key=True)
    state: Mapped[dict] = mapped_column(JSON,nullable=False)

class ChatRadioLibrary(Base):
    __tablename__ = "chat_radio_libraries"
    identity_id: Mapped[int] = mapped_column(Integer, ForeignKey("chat_identities.id",ondelete="CASCADE"),primary_key=True)
    state: Mapped[dict] = mapped_column(JSON,nullable=False)

def ensure_chat_radio_schema(engine):
    ChatRadioRoom.__table__.create(engine,checkfirst=True)
    ChatRadioLibrary.__table__.create(engine,checkfirst=True)

