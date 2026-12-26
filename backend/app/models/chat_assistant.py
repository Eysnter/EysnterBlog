"""Independent optional chat assistant settings and private request ledger."""
from datetime import datetime, timedelta
from sqlalchemy import Boolean, Integer, String, Text, JSON
from sqlalchemy.orm import Mapped, mapped_column, Session
from app.models.base import BaseModel


class ChatAssistantConfig(BaseModel):
    __tablename__ = "chat_assistant_config"
    enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    allow_guests: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    name: Mapped[str] = mapped_column(String(40), default="小岛助手", nullable=False)
    instructions: Mapped[str] = mapped_column(Text, default="用友好、简洁的中文答复。", nullable=False)
    provider: Mapped[str] = mapped_column(String(20), default="glm", nullable=False)
    model: Mapped[str] = mapped_column(String(100), default="", nullable=False)
    room_ids: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    daily_limit: Mapped[int] = mapped_column(Integer, default=20, nullable=False)
    max_tokens: Mapped[int] = mapped_column(Integer, default=400, nullable=False)
    revision: Mapped[int] = mapped_column(Integer, default=1, nullable=False)


class ChatAssistantTask(BaseModel):
    __tablename__ = "chat_assistant_tasks"
    identity_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    room_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(20), default="running", nullable=False)
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    model: Mapped[str] = mapped_column(String(100), default="", nullable=False)
    answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    input_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    output_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)


def ensure_chat_assistant_schema(bind):
    for model in (ChatAssistantConfig, ChatAssistantTask):
        model.__table__.create(bind, checkfirst=True)
    with Session(bind=bind) as db:
        if db.get(ChatAssistantConfig, 1) is None:
            db.add(ChatAssistantConfig(id=1))
        # The single-process worker does not replay interrupted external calls.
        db.query(ChatAssistantTask).filter(ChatAssistantTask.status == "running",ChatAssistantTask.created_at<datetime.utcnow()-timedelta(minutes=10)).update({"status": "failed"})
        db.query(ChatAssistantTask).filter(ChatAssistantTask.created_at<datetime.utcnow()-timedelta(hours=24),ChatAssistantTask.answer.is_not(None)).update({"answer":None})
        db.commit()

