from typing import Any, Optional

from sqlalchemy import JSON, Boolean, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import BaseModel
from app.core.site_defaults import DEFAULT_SITE_NAME, DEFAULT_PROFILE_IMAGE


class SiteConfig(BaseModel):
    """站点配置模型"""

    __tablename__ = "site_configs"

    # 基本站点信息
    site_name: Mapped[str] = mapped_column(
        String(100), nullable=False, default=DEFAULT_SITE_NAME, comment="站点名称"
    )
    site_signature: Mapped[Optional[str]] = mapped_column(
        String(200), nullable=True, comment="站点签名"
    )
    site_announcement: Mapped[Optional[str]] = mapped_column(
        Text, nullable=True, comment="站点公告"
    )

    # 图片相关
    site_icon: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="站点图标URL"
    )
    profile_image: Mapped[Optional[str]] = mapped_column(
        String(500).evaluates_none(), nullable=True, default=DEFAULT_PROFILE_IMAGE, comment="个人头像URL"
    )

    # 博客个性化外观配置（JSON，供 Shirone SSR 实时读取生效）
    appearance_settings: Mapped[Optional[Any]] = mapped_column(
        JSON, nullable=True, comment="博客个性化外观配置JSON"
    )

    # 状态标志
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False, comment="是否启用"
    )

    def __repr__(self):
        return (
            f"<SiteConfig(id={self.id}, site_name={self.site_name}, "
            f"is_active={self.is_active})>"
        )

