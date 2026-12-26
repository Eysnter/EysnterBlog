"""Operations-only runtime and request log response models."""
from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field

class SiteStatsResponse(BaseModel):
    uptime_days: int = Field(..., description="站点运行天数")
    uptime_hours: int = Field(..., description="站点运行小时数")
    start_time: datetime = Field(..., description="站点启动时间")

class LiveLogItem(BaseModel):
    """实时日志条目"""

    id: int = Field(..., description="日志自增 ID（游标）")
    ip: str = Field(..., description="访客 IP")
    location: str = Field(..., description="IP 归属地")
    method: str = Field(..., description="HTTP 方法")
    path: str = Field(..., description="请求路径")
    referrer: Optional[str] = Field(None, description="来源页")
    time: datetime = Field(..., description="请求时间")


class LiveLogsResponse(BaseModel):
    """实时日志响应"""

    logs: List[LiveLogItem] = Field(default_factory=list, description="日志条目（新→旧）")
    last_id: int = Field(..., description="最新日志 ID，下次拉取作为 after_id 游标传入")
