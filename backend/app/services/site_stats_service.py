"""Operations request logs and site runtime. Visitor analytics is solely visit_analytics."""
import os
from datetime import datetime, timedelta
from typing import Set
from urllib.parse import urlparse
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.unified_logging import get_logger
from app.models.request_log import RequestLog
from app.schemas.site_stats import LiveLogItem, LiveLogsResponse, SiteStatsResponse
from app.services.ip_location import get_ip_location_service

logger = get_logger(__name__)
LIVE_LOGS_MAX_LIMIT = 200
def _resolve_site_start_time() -> datetime:
    raw = os.getenv("SITE_START_DATE", "2025-03-20").strip()
    try:
        return datetime.strptime(raw, "%Y-%m-%d")
    except ValueError:
        return datetime(2025, 3, 20, 0, 0, 0)

START_TIME = _resolve_site_start_time()

def get_excluded_visitor_ips() -> Set[str]:
    """运维日志的排除 IP：生产环境排除本机回环 + BACKEND_BASE_URL 的主机名（服务器自身流量）+ 配置补充。

    本地开发环境（ENVIRONMENT=development）所有浏览器访问均来自回环地址，不再默认排除 127.0.0.1 / ::1，
    仅按 VISITOR_EXCLUDED_IPS 显式排除，确保本地预览可见访问请求日志。
    """
    excluded: Set[str] = set()
    if (settings.ENVIRONMENT or "").lower() != "development":
        excluded.update({"127.0.0.1", "::1"})
        if settings.BACKEND_BASE_URL:
            host = urlparse(settings.BACKEND_BASE_URL).hostname
            if host:
                excluded.add(host)
    extra = settings.VISITOR_EXCLUDED_IPS
    excluded.update(ip.strip() for ip in extra.split(",") if ip.strip())
    return excluded


def _get_live_start_time(db: Session) -> datetime:
    """优先读取 site_configs.appearance_settings.extras.siteStartDate，回退 START_TIME (2025-03-20)"""
    try:
        from app.models.site_config import SiteConfig

        cfg = db.query(SiteConfig).filter(SiteConfig.is_active.is_(True)).first()
        raw = ((cfg.appearance_settings or {}).get("extras") or {}).get("siteStartDate") if cfg and isinstance(cfg.appearance_settings, dict) else None
        if isinstance(raw, str) and raw.strip():
            return datetime.strptime(raw.strip()[:10], "%Y-%m-%d")
    except Exception:
        pass
    return START_TIME

def get_site_stats(db: Session) -> SiteStatsResponse:
    """Site start date and uptime only; never aggregate request logs into visitor counts."""
    launch_time = _get_live_start_time(db)
    uptime = max(timedelta(0), datetime.now() - launch_time)
    return SiteStatsResponse(uptime_days=uptime.days, uptime_hours=uptime.seconds // 3600, start_time=launch_time)


def get_live_logs(db: Session, after_id: int, limit: int) -> LiveLogsResponse:
    """增量拉取博客访问日志。

    初始加载（after_id=0）返回最新一页；之后客户端传上次响应的 last_id。
    服务器自身与内部调用流量已排除。
    """
    excluded = get_excluded_visitor_ips()
    rows = _get_live_log_rows(db, after_id, limit, excluded)

    location_service = get_ip_location_service()
    logs = [
        LiveLogItem(
            id=row.id,
            ip=row.ip_address,
            location=location_service.lookup(row.ip_address),
            method=row.method,
            path=row.path,
            referrer=row.referrer,
            time=row.created_at,
        )
        for row in rows
    ]
    # 初始加载为 DESC（最新在前），last_id 取首条；增量拉取为 ASC（不丢行），last_id 取末条
    if after_id <= 0:
        last_id = rows[0].id if rows else 0
    else:
        last_id = rows[-1].id if rows else after_id

    return LiveLogsResponse(logs=logs, last_id=last_id)

def _get_live_log_rows(
    db: Session, after_id: int, limit: int, excluded_ips: Set[str]
) -> list:
    """拉取实时日志行：初始加载取最新 limit 条（新→旧），增量拉取取游标之后的最早 limit 条（旧→新，保证不丢行）"""
    try:
        query = db.query(RequestLog)
        if excluded_ips:
            query = query.filter(~RequestLog.ip_address.in_(excluded_ips))
        if after_id > 0:
            query = query.filter(RequestLog.id > after_id).order_by(RequestLog.id.asc())
        else:
            query = query.order_by(RequestLog.id.desc())
        return query.limit(limit).all()
    except SQLAlchemyError as e:
        logger.debug("request_logs 表查询失败，返回空列表", exception=e)
        return []
