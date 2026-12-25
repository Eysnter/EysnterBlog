from typing import Optional

from sqlalchemy import Boolean, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import BaseModel


class SiteChangelog(BaseModel):
    """站点更新日志 / 建站演进里程碑"""

    __tablename__ = "site_changelogs"

    version: Mapped[str] = mapped_column(String(40), nullable=False, default="v1.0.0", comment="版本号")
    title: Mapped[str] = mapped_column(String(160), nullable=False, comment="更新标题")
    content: Mapped[str] = mapped_column(Text, nullable=False, default="", comment="更新详情（支持 Markdown 列表）")
    category: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="feat",
        comment="类型: feat / design / fix / milestone",
    )
    release_date: Mapped[str] = mapped_column(String(20), nullable=False, default="", comment="发布日期 YYYY-MM-DD")
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, comment="是否置顶里程碑")
    is_published: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, comment="是否公开展示")
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False, comment="排序权重，越大越靠前")
    tags: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, comment="逗号分隔标签")
