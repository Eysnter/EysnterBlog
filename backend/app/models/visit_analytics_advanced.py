"""Aggregate-only visitor analytics extensions; no request payload or personal IDs."""
from datetime import datetime
from sqlalchemy import DateTime, Float, Integer, JSON, String, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import Base

class VisitAnalyticsEventKey(Base):
    __tablename__ = "visit_analytics_event_keys"
    site_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(40), primary_key=True)

class VisitAnalyticsEvent(Base):
    __tablename__ = "visit_analytics_events"
    __table_args__ = (
        Index("ix_visit_event_site_time_key", "site_id", "created_at", "key"),
        Index("ix_visit_event_site_view", "site_id", "view_id"),
    )
    site_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    view_id: Mapped[str] = mapped_column(String(36), nullable=False)
    key: Mapped[str] = mapped_column(String(40), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

class VisitAnalyticsVital(Base):
    __tablename__ = "visit_analytics_vitals"
    __table_args__ = (Index("ix_visit_vital_site_time_metric", "site_id", "created_at", "key"),)
    site_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    view_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    key: Mapped[str] = mapped_column(String(5), primary_key=True)
    value: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

class VisitAnalyticsFunnel(Base):
    __tablename__ = "visit_analytics_funnels"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    site_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    steps: Mapped[list] = mapped_column(JSON, nullable=False)
