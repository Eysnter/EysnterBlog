from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import BaseModel


class Link(BaseModel):
    """链接 / 友链模型"""

    __tablename__ = "links"

    # 基本信息
    name: Mapped[str] = mapped_column(String(100), nullable=False, comment="链接名称")
    url: Mapped[str] = mapped_column(String(500), nullable=False, comment="链接地址")
    description: Mapped[Optional[str]] = mapped_column(
        Text, nullable=True, comment="链接描述"
    )

    # 图片和标签
    image_url: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="链接图片URL（可以是外部URL或MinIO对象名称）"
    )
    image_type: Mapped[Optional[str]] = mapped_column(
        String(20),
        nullable=True,
        default="external",
        comment="图片类型：external（外部链接）或minio（MinIO存储）",
    )
    tags: Mapped[Optional[str]] = mapped_column(
        String(200), nullable=True, comment="标签，多个标签用逗号分隔"
    )

    # 分类和状态
    category: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="friend",
        comment="链接分类(friend:友链,video:视频,支持自定义分类)",
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False, comment="是否启用"
    )
    sort_order: Mapped[int] = mapped_column(
        Integer, default=0, nullable=False, comment="排序权重"
    )

    # 友人账 & 朋友圈 RSS 扩展字段
    rss_url: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="RSS/Atom 订阅地址（选填，留空可自动发现）"
    )
    is_recommended: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, comment="是否推荐友链"
    )
    recommendation_tier: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    recommendation_reason: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    visibility_status: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    unavailable_since: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    is_mutual: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, comment="是否已互链"
    )
    rss_status: Mapped[Optional[str]] = mapped_column(
        String(30), nullable=True, comment="RSS抓取状态: ok/empty/error/unconfigured"
    )
    rss_error: Mapped[Optional[str]] = mapped_column(
        String(300), nullable=True, comment="RSS最近错误信息"
    )
    rss_feed_url: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="自动发现或验证通过的Feed地址"
    )
    last_article_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime, nullable=True, comment="该友链最新文章发布时间"
    )
    last_rss_sync_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime, nullable=True, comment="最近一次RSS抓取时间"
    )

    def __repr__(self):
        return (
            f"<Link(id={self.id}, name={self.name}, "
            f"category={self.category}, is_active={self.is_active})>"
        )


class FriendApplication(BaseModel):
    """访客自助友链申请模型"""

    __tablename__ = "friend_applications"

    apply_type: Mapped[str] = mapped_column(
        String(20), default="new", nullable=False, comment="申请类型: new/edit"
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False, comment="站点名称")
    url: Mapped[str] = mapped_column(String(500), nullable=False, comment="站点地址")
    description: Mapped[Optional[str]] = mapped_column(
        Text, nullable=True, comment="站点简介"
    )
    avatar_url: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="站点头像URL"
    )
    rss_url: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="RSS订阅地址"
    )
    email: Mapped[Optional[str]] = mapped_column(
        String(254), nullable=True, comment="联系邮箱"
    )
    category: Mapped[str] = mapped_column(
        String(50), default="friend", nullable=False, comment="期望分类"
    )
    tags: Mapped[Optional[str]] = mapped_column(
        String(200), nullable=True, comment="站点标签（逗号分隔）"
    )
    original_url: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="修改申请时的原站点URL"
    )
    note: Mapped[Optional[str]] = mapped_column(
        Text, nullable=True, comment="补充留言/互链说明"
    )

    # 审批状态
    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        nullable=False,
        index=True,
        comment="审批状态: pending/approved/rejected",
    )
    review_note: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="管理员审批备注或拒绝原因"
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime, nullable=True, comment="审批时间"
    )
    approved_link_id: Mapped[Optional[int]] = mapped_column(
        Integer, nullable=True, comment="批准后创建或更新的 links.id"
    )
    ip_address: Mapped[Optional[str]] = mapped_column(
        String(64), nullable=True, comment="申请者IP"
    )


class FriendCircleArticle(BaseModel):
    """朋友圈（友链RSS聚合文章）缓存表"""

    __tablename__ = "friend_circle_articles"

    link_id: Mapped[Optional[int]] = mapped_column(
        Integer, nullable=True, index=True, comment="关联友链ID（本站文章为空）"
    )
    friend_name: Mapped[str] = mapped_column(
        String(100), nullable=False, comment="博主/站点名称"
    )
    friend_url: Mapped[str] = mapped_column(
        String(500), nullable=False, comment="站点主页URL"
    )
    friend_avatar: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True, comment="站点头像URL"
    )
    title: Mapped[str] = mapped_column(String(300), nullable=False, comment="文章标题")
    article_url: Mapped[str] = mapped_column(
        String(700), nullable=False, index=True, comment="文章直达链接"
    )
    summary: Mapped[Optional[str]] = mapped_column(
        Text, nullable=True, comment="文章摘要"
    )
    published_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, index=True, comment="文章发布时间"
    )
    is_own_site: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, comment="是否本站文章"
    )
    is_recommended: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, comment="是否推荐友链文章"
    )
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, nullable=False, comment="抓取入库时间"
    )


class FriendHealthSample(BaseModel):
    """Latest trusted server probe, tied to the exact configured URL."""
    __tablename__ = "friend_health_samples"
    link_id: Mapped[int] = mapped_column(Integer, nullable=False, unique=True, index=True)
    site_url: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="unknown")
    latency_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    http_status: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    consecutive_failures: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    checked_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class FriendClick(BaseModel):
    """Anonymous aggregate event; no IP, user agent, URL or visitor ID is stored."""
    __tablename__ = "friend_clicks"
    event_id: Mapped[str] = mapped_column(String(36), nullable=False, unique=True)
    link_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    is_owner: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
