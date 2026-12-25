"""Privacy-minimized first-party visit analytics, separate from request logs."""
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Integer, String, Index, text
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import Base

class VisitAnalyticsSite(Base):
    __tablename__ = "visit_analytics_sites"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    origin: Mapped[str] = mapped_column(String(253), nullable=False, unique=True)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

class VisitAnalyticsSettings(Base):
    __tablename__ = "visit_analytics_settings"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    public_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    performance_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))
    article_public_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))
    dashboard_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))

class VisitAnalyticsSession(Base):
    __tablename__ = "visit_analytics_sessions"
    site_id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1, server_default=text("1"))
    visitor: Mapped[str] = mapped_column(String(64), primary_key=True)
    session: Mapped[str] = mapped_column(String(64), nullable=False)
    last_seen: Mapped[datetime] = mapped_column(DateTime, nullable=False, index=True)

class VisitAnalyticsView(Base):
    __tablename__ = "visit_analytics_views"
    __table_args__ = (Index("ix_visit_analytics_created_visitor", "created_at", "visitor"), Index("ix_visit_site_created", "site_id","created_at"), Index("ix_visit_site_session","site_id","session","created_at"), Index("ix_visit_site_activity","site_id","last_active_at"))
    site_id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1, server_default=text("1"))
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    visitor: Mapped[str] = mapped_column(String(64), nullable=False)
    session: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    last_active_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    path: Mapped[str] = mapped_column(String(180), nullable=False)
    source: Mapped[str] = mapped_column(String(253), nullable=False)
    device: Mapped[str] = mapped_column(String(16), nullable=False)
    browser: Mapped[str] = mapped_column(String(16), nullable=False)
    country: Mapped[str] = mapped_column(String(64), nullable=False, default="未知", server_default="未知")
    province: Mapped[str] = mapped_column(String(64), nullable=False, default="未知", server_default="未知")
    seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)



