from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.mysql import LONGTEXT
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import BaseModel


class MDFileRevision(BaseModel):
    """Previous source of an explicitly saved article, never public."""
    __tablename__ = "md_file_revisions"
    __table_args__ = (Index("ix_md_revision_file_id_id", "file_id", "id"),)

    file_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("md_files.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(
        Text().with_variant(LONGTEXT(), "mysql"), nullable=False
    )
    source_updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    source_etag: Mapped[Optional[str]] = mapped_column(String(100))
