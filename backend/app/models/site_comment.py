from typing import Optional

from sqlalchemy import Boolean, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import BaseModel


class SiteComment(BaseModel):
    """原生评论与留言板数据表"""

    __tablename__ = "site_comments"

    page_key: Mapped[str] = mapped_column(String(120), nullable=False, index=True, comment="页面标识，如 guestbook 或 post:article-18")
    page_title: Mapped[str] = mapped_column(String(160), nullable=False, default="", comment="页面标题")
    parent_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True, comment="根评论 ID（楼中楼归属）")
    reply_to_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, comment="被回复评论 ID")
    reply_to_nickname: Mapped[Optional[str]] = mapped_column(String(60), nullable=True, comment="被回复人昵称")
    nickname: Mapped[str] = mapped_column(String(60), nullable=False, comment="访客昵称")
    email: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, comment="邮箱（仅用于头像，绝不对公开接口暴露）")
    website: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, comment="个人站点链接")
    avatar_url: Mapped[Optional[str]] = mapped_column(String(300), nullable=True, comment="解析后的头像地址")
    content: Mapped[str] = mapped_column(Text, nullable=False, comment="评论正文")
    mood_tag: Mapped[str] = mapped_column(String(24), nullable=False, default="discuss", comment="情绪/意图标签")
    is_owner: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, comment="是否站主认证")
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, comment="是否置顶精选")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="approved", index=True, comment="approved / pending / hidden")
    likes: Mapped[int] = mapped_column(Integer, default=0, nullable=False, comment="点赞数")
    ip_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, comment="单向哈希 IP（仅用于频控）")
    ua_label: Mapped[Optional[str]] = mapped_column(String(60), nullable=True, comment="简短浏览器/系统标识")
