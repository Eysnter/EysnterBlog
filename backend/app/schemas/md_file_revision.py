from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class MDFileRevisionSummary(BaseModel):
    id: int
    file_id: int
    title: str
    created_at: datetime
    source_updated_at: datetime
    source_etag: Optional[str] = None

    class Config:
        from_attributes = True


class MDFileRevisionDetail(MDFileRevisionSummary):
    content: str


class MDFileRevisionList(BaseModel):
    revisions: list[MDFileRevisionSummary]
    protected: bool
