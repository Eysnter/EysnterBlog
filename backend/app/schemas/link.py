from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, validator

# 与 links.category 列长度（String(50)）保持一致
LINK_CATEGORY_MAX_LENGTH = 50
DEFAULT_LINK_CATEGORY = "friend"


def normalize_category(value: Optional[str], *, default: Optional[str] = None) -> str:
    """归一化链接分类：去除首尾空白；空值回退到 default；超长拒绝。

    自定义分类（如"论坛"）与内置分类（friend/video/other）同等合法，
    后台管理端允许自由填写分类。
    """
    if value is None:
        if default is None:
            raise ValueError("category 不能为空")
        return default
    normalized = value.strip()
    if not normalized:
        if default is None:
            raise ValueError("category 不能为空")
        return default
    if len(normalized) > LINK_CATEGORY_MAX_LENGTH:
        raise ValueError(f"category 长度不能超过 {LINK_CATEGORY_MAX_LENGTH} 个字符")
    return normalized


class LinkBase(BaseModel):
    """链接基础模型"""

    name: str
    url: str
    description: Optional[str] = None
    image_url: Optional[str] = None
    image_type: Optional[str] = "external"
    tags: Optional[str] = None
    category: str = DEFAULT_LINK_CATEGORY
    is_active: bool = True
    sort_order: int = 0
    rss_url: Optional[str] = None
    is_recommended: bool = False
    recommendation_tier: Optional[Literal["static", "animated"]] = None
    recommendation_reason: Optional[str] = None
    visibility_status: Optional[Literal["normal", "temporarily_unavailable"]] = None
    is_mutual: bool = False

    @validator("recommendation_reason")
    def validate_recommendation_reason(cls, v):
        if not v:
            return None
        v = v.strip()
        if len(v) > 300:
            raise ValueError("推荐理由不能超过 300 个字符")
        return v or None

    @validator("tags")
    def validate_tags(cls, v):
        if v is None:
            return None
        if isinstance(v, str):
            tags = [tag.strip() for tag in v.split(",") if tag.strip()]
            return ",".join(tags) if tags else None
        return v

    @validator("category")
    def validate_category(cls, v):
        return normalize_category(v, default=DEFAULT_LINK_CATEGORY)

    @validator("image_type")
    def validate_image_type(cls, v):
        if v and v not in ["external", "minio"]:
            raise ValueError("image_type must be one of: external, minio")
        return v

    @validator("rss_url")
    def validate_rss_url(cls, v):
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class LinkCreate(LinkBase):
    """创建链接模型"""


class LinkUpdate(BaseModel):
    """更新链接模型"""

    name: Optional[str] = None
    url: Optional[str] = None
    description: Optional[str] = None
    image_url: Optional[str] = None
    image_type: Optional[Literal["external", "minio"]] = None
    tags: Optional[str] = None
    category: Optional[str] = None
    is_active: Optional[bool] = None
    sort_order: Optional[int] = None
    rss_url: Optional[str] = None
    is_recommended: Optional[bool] = None
    recommendation_tier: Optional[Literal["static", "animated"]] = None
    recommendation_reason: Optional[str] = None
    visibility_status: Optional[Literal["normal", "temporarily_unavailable"]] = None
    is_mutual: Optional[bool] = None

    @validator("recommendation_reason")
    def validate_recommendation_reason(cls, v):
        if not v:
            return None
        v = v.strip()
        if len(v) > 300:
            raise ValueError("推荐理由不能超过 300 个字符")
        return v or None

    @validator("tags")
    def validate_tags(cls, v):
        if v is None:
            return None
        if isinstance(v, str):
            tags = [tag.strip() for tag in v.split(",") if tag.strip()]
            return ",".join(tags) if tags else None
        return v

    @validator("category")
    def validate_category(cls, v):
        return normalize_category(v, default=DEFAULT_LINK_CATEGORY)

    @validator("rss_url")
    def validate_rss_url(cls, v):
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class Link(LinkBase):
    """链接响应模型"""

    id: int
    unavailable_since: Optional[datetime] = None
    rss_status: Optional[str] = None
    rss_error: Optional[str] = None
    rss_feed_url: Optional[str] = None
    last_article_at: Optional[datetime] = None
    last_rss_sync_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class LinkList(BaseModel):
    """链接列表响应模型"""

    items: List[Link]
    total: int
    page: int
    size: int
    pages: int


class LinkCategoryStats(BaseModel):
    """链接分类统计模型"""

    category: str
    count: int


class LinkImageUploadResponse(BaseModel):
    """链接图片上传响应模型"""

    object_name: str
    image_url: str
    message: str = "图片上传成功"


# ==================== 友链申请相关 ====================


class FriendClickInput(BaseModel):
    link_id: int
    event_id: UUID
    # Role is deliberately absent; only the authenticated admin route can set it.


class FriendApplicationCreate(BaseModel):
    """访客提交友链申请"""

    apply_type: Literal["new", "edit"] = "new"
    name: str
    url: str
    description: Optional[str] = None
    avatar_url: Optional[str] = None
    rss_url: Optional[str] = None
    email: Optional[str] = None
    category: Optional[str] = DEFAULT_LINK_CATEGORY
    tags: Optional[str] = None
    original_url: Optional[str] = None
    note: Optional[str] = None
    website_hp: Optional[str] = None  # 蜜罐防刷字段，正常用户留空

    @validator("name")
    def validate_name(cls, v):
        s = (v or "").strip()
        if not s:
            raise ValueError("站点名称不能为空")
        if len(s) > 100:
            raise ValueError("站点名称不能超过 100 个字符")
        return s

    @validator("tags")
    def validate_tags(cls, v):
        if not v:
            return None
        parts = [t.strip() for t in v.split(",") if t.strip()]
        return ",".join(parts[:8]) if parts else None

    @validator("category")
    def validate_category(cls, v):
        return normalize_category(v, default=DEFAULT_LINK_CATEGORY)


class FriendApplicationOut(BaseModel):
    id: int
    apply_type: str
    name: str
    url: str
    description: Optional[str] = None
    avatar_url: Optional[str] = None
    rss_url: Optional[str] = None
    email: Optional[str] = None
    category: str
    tags: Optional[str] = None
    original_url: Optional[str] = None
    note: Optional[str] = None
    status: str
    review_note: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    approved_link_id: Optional[int] = None
    ip_address: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class FriendApplicationList(BaseModel):
    items: List[FriendApplicationOut]
    total: int
    pending_count: int


class FriendApplicationApprove(BaseModel):
    category: Optional[str] = None
    tags: Optional[str] = None
    rss_url: Optional[str] = None
    is_recommended: bool = False
    is_mutual: bool = True
    sort_order: int = 0
    review_note: Optional[str] = None


class FriendApplicationReject(BaseModel):
    review_note: Optional[str] = None
