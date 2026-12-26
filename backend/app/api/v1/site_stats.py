"""运维 API：站点运行时间与增量请求日志。"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_superuser
from app.core.database import get_db
from app.core.unified_logging import get_logger
from app.models.user import User
from app.schemas.site_stats import (
    LiveLogsResponse,
    SiteStatsResponse,
)
from app.services import site_stats_service

logger = get_logger(__name__)
router = APIRouter()


@router.get("/", response_model=SiteStatsResponse, dependencies=[Depends(get_current_active_superuser)])
async def get_site_stats(
    db: Session = Depends(get_db),
) -> SiteStatsResponse:
    """仅返回站点运行时间（超级管理员）。"""
    try:
        return site_stats_service.get_site_stats(db)
    except Exception as e:
        logger.error(f"获取站点统计失败: {e}", exception=e)
        raise


@router.get("/detailed", include_in_schema=False, dependencies=[Depends(get_current_active_superuser)])
@router.get("/visitors", include_in_schema=False, dependencies=[Depends(get_current_active_superuser)])
def retired_request_analytics():
    """Old request analytics are permanently retired; operational log access is separate."""
    raise HTTPException(status_code=410, detail="Use /api/v1/visit-analytics/summary")

@router.get("/live-logs", response_model=LiveLogsResponse)
async def get_live_logs(
    after_id: int = Query(
        0,
        ge=0,
        description="游标：只返回 id 大于该值的日志；0 表示初始加载（返回最新一页）",
    ),
    limit: int = Query(
        50, ge=1, le=site_stats_service.LIVE_LOGS_MAX_LIMIT, description="单次拉取条数"
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> LiveLogsResponse:
    """增量拉取博客访问日志（仅超级管理员）。

    客户端轮询：首次不传 after_id 拿最新一页；之后每次传上次响应的 last_id。
    服务器自身与内部调用流量已排除。
    """
    try:
        return site_stats_service.get_live_logs(db, after_id, limit)
    except Exception as e:
        logger.error(f"获取实时日志失败: {e}", exception=e)
        raise
