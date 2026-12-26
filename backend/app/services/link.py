import logging
from datetime import datetime
from typing import BinaryIO, List, Optional, Tuple

from sqlalchemy import and_, desc, func, or_
from sqlalchemy.orm import Session

from app.core.storage_paths import LINK_IMAGES_PREFIX
from app.models.link import FriendApplication, Link as LinkModel
from app.schemas.link import (
    FriendApplicationApprove,
    FriendApplicationCreate,
    LinkCategoryStats,
    LinkCreate,
    LinkUpdate,
)
from app.services.friend_circle import is_safe_public_url, normalize_url_key
from app.services.minio_service import OSS_PROXY_PATH
from app.services.minio_service import minio_service as _minio_singleton
from app.services.minio_service import to_proxy_url
from app.services.storage_cleanup import discard_object

logger = logging.getLogger(__name__)


def _rewrite_link_image_url(link: Optional[LinkModel]) -> Optional[LinkModel]:
    """
    将链接的 OSS 直链改写为代理 URL（DB 数据保持不变，仅改返回值）。
    外部链接（image_type=external）原样返回。
    """
    if link is None:
        return None
    if link.image_url and getattr(link, "image_type", None) != "external":
        link.image_url = to_proxy_url(link.image_url)
    return link


class LinkService:
    """链接与友链申请服务类"""

    def __init__(self, db: Session):
        self.db = db
        self.minio_service = _minio_singleton

    def get_link(self, link_id: int) -> Optional[LinkModel]:
        """获取单个链接"""
        return self.db.query(LinkModel).filter(LinkModel.id == link_id).first()

    def get_links(
        self,
        category: Optional[str] = None,
        is_active: Optional[bool] = True,
        tags: Optional[str] = None,
        skip: int = 0,
        limit: int = 100,
        sort_by: str = "sort_order",
    ) -> List[LinkModel]:
        """获取链接列表"""
        query = self.db.query(LinkModel)

        if is_active is not None:
            query = query.filter(LinkModel.is_active == is_active)

        if category:
            query = query.filter(LinkModel.category == category)

        if tags:
            tag_list = [tag.strip() for tag in tags.split(",")]
            conditions = [LinkModel.tags.like(f"%{tag}%") for tag in tag_list]
            query = query.filter(or_(*conditions))

        if sort_by == "sort_order":
            query = query.order_by(desc(LinkModel.sort_order), LinkModel.id)
        elif sort_by == "created_at":
            query = query.order_by(desc(LinkModel.created_at))
        elif sort_by == "name":
            query = query.order_by(LinkModel.name)

        return query.offset(skip).limit(limit).all()

    def count_links(
        self,
        category: Optional[str] = None,
        is_active: Optional[bool] = True,
        tags: Optional[str] = None,
    ) -> int:
        """统计链接数量"""
        query = self.db.query(LinkModel)

        if is_active is not None:
            query = query.filter(LinkModel.is_active == is_active)

        if category:
            query = query.filter(LinkModel.category == category)

        if tags:
            tag_list = [tag.strip() for tag in tags.split(",")]
            conditions = [LinkModel.tags.like(f"%{tag}%") for tag in tag_list]
            query = query.filter(or_(*conditions))

        return query.count()

    def get_links_by_tags(self, tags: List[str]) -> List[LinkModel]:
        """根据标签获取链接"""
        if not tags:
            return []

        conditions = [LinkModel.tags.like(f"%{tag}%") for tag in tags]
        return (
            self.db.query(LinkModel)
            .filter(and_(LinkModel.is_active.is_(True), or_(*conditions)))
            .order_by(desc(LinkModel.sort_order))
            .all()
        )

    def get_category_stats(self) -> List[LinkCategoryStats]:
        """获取各分类链接统计"""
        result = (
            self.db.query(LinkModel.category, func.count(LinkModel.id).label("count"))
            .filter(LinkModel.is_active.is_(True))
            .group_by(LinkModel.category)
            .all()
        )

        return [
            LinkCategoryStats(category=row.category, count=row.count) for row in result
        ]

    def create_link(self, link: LinkCreate) -> LinkModel:
        """创建链接"""
        db_link = LinkModel(
            name=link.name,
            url=link.url,
            description=link.description,
            image_url=link.image_url,
            image_type=link.image_type or "external",
            tags=link.tags,
            category=link.category,
            is_active=link.is_active,
            sort_order=link.sort_order,
            rss_url=link.rss_url,
            is_recommended=link.is_recommended,
            recommendation_tier=link.recommendation_tier,
            recommendation_reason=link.recommendation_reason,
            visibility_status=link.visibility_status,
            unavailable_since=datetime.utcnow() if link.visibility_status == "temporarily_unavailable" else None,
            is_mutual=link.is_mutual,
        )
        self.db.add(db_link)
        self.db.commit()
        self.db.refresh(db_link)
        return db_link

    def update_link(self, link_id: int, link: LinkUpdate) -> Optional[LinkModel]:
        """更新链接"""
        db_link = self.get_link(link_id)
        if not db_link:
            return None

        update_data = link.dict(exclude_unset=True)
        if "visibility_status" in update_data:
            target = update_data["visibility_status"]
            if target == "temporarily_unavailable":
                if db_link.visibility_status != target or db_link.unavailable_since is None:
                    db_link.unavailable_since = datetime.utcnow()
            else:
                db_link.unavailable_since = None
        for field, value in update_data.items():
            setattr(db_link, field, value)

        self.db.commit()
        self.db.refresh(db_link)
        return db_link

    def delete_link(self, link_id: int) -> bool:
        """删除链接"""
        db_link = self.get_link(link_id)
        if not db_link:
            return False

        self.db.delete(db_link)
        self.db.commit()
        return True

    def get_all_tags(self) -> List[str]:
        """获取所有标签"""
        links = self.db.query(LinkModel).filter(LinkModel.tags.isnot(None)).all()
        all_tags = set()

        for link in links:
            if link.tags:
                tags = [tag.strip() for tag in link.tags.split(",")]
                all_tags.update(tags)

        return sorted(list(all_tags))

    def get_random_links(
        self, category: Optional[str] = None, limit: int = 5
    ) -> List[LinkModel]:
        """随机获取链接"""
        query = self.db.query(LinkModel).filter(LinkModel.is_active.is_(True),
            or_(LinkModel.visibility_status.is_(None), LinkModel.visibility_status!="temporarily_unavailable"))

        if category:
            query = query.filter(LinkModel.category == category)

        return query.order_by(func.random()).limit(limit).all()

    def upload_link_image(
        self, file_data: BinaryIO, file_name: str, content_type: str
    ) -> Tuple[str, str]:
        """上传链接图片到MinIO"""
        try:
            return self.minio_service.upload_link_image(
                file_data, file_name, content_type
            )
        except Exception as e:
            logger.error(f"上传链接图片失败: {str(e)}")
            raise

    def delete_link_image(self, image_url: str, image_type: str) -> bool:
        """删除链接图片"""
        if image_type != "minio" or not image_url:
            return False
        proxy = to_proxy_url(image_url) or ""
        _, sep, name = proxy.partition(f"{OSS_PROXY_PATH}/")
        if not sep or not name.startswith(LINK_IMAGES_PREFIX):
            return False
        return self.minio_service.delete_link_image(name)

    def update_link_with_image(
        self,
        link_id: int,
        image_data: BinaryIO,
        image_name: str,
        content_type: str,
        link_update: LinkUpdate,
    ) -> Optional[LinkModel]:
        """更新链接并上传新图片"""
        db_link = self.get_link(link_id)
        if not db_link:
            return None

        old_url, old_type = db_link.image_url, db_link.image_type
        object_name, public_url = self.upload_link_image(
            image_data, image_name, content_type
        )
        try:
            link_update.image_url = public_url
            link_update.image_type = "minio"
            for key, value in link_update.model_dump(exclude_unset=True).items():
                setattr(db_link, key, value)
            self.db.commit()
        except Exception:
            self.db.rollback()
            discard_object(self.minio_service, object_name)
            raise

        if old_url and old_url != public_url and old_type == "minio":
            try:
                self.delete_link_image(old_url, old_type)
            except Exception:
                logger.exception("链接 %s 的旧图清理失败", link_id)
        self.db.refresh(db_link)
        return db_link

    # ==================== 友链申请审批 ====================

    def create_application(
        self, payload: FriendApplicationCreate, ip_address: Optional[str] = None
    ) -> FriendApplication:
        """创建访客友链申请（带 URL 安全校验与重复待审拦截）。"""
        if payload.website_hp and payload.website_hp.strip():
            raise ValueError("请勿使用自动化脚本提交")

        url = (payload.url or "").strip()
        if not is_safe_public_url(url):
            raise ValueError("请输入有效的公开站点地址（以 http:// 或 https:// 开头）")

        avatar_url = (payload.avatar_url or "").strip() or None
        if avatar_url and not is_safe_public_url(avatar_url):
            raise ValueError("头像链接必须为有效的 http(s) 图片地址")

        rss_url = (payload.rss_url or "").strip() or None
        if rss_url and not is_safe_public_url(rss_url):
            raise ValueError("RSS 订阅地址必须为有效的 http(s) 地址")

        original_url = (payload.original_url or "").strip() or None
        if payload.apply_type == "edit" and original_url and not is_safe_public_url(original_url):
            raise ValueError("原站点地址格式无效")

        email = (payload.email or "").strip() or None
        if email and ("@" not in email or len(email) > 254):
            raise ValueError("联系邮箱格式无效")

        target_key = normalize_url_key(url)
        pending_rows = (
            self.db.query(FriendApplication)
            .filter(FriendApplication.status == "pending")
            .all()
        )
        for row in pending_rows:
            if normalize_url_key(row.url) == target_key:
                raise ValueError("该站点已有待审核的申请，请耐心等待站长审核")

        app_row = FriendApplication(
            apply_type=payload.apply_type,
            name=payload.name.strip()[:100],
            url=url[:500],
            description=(payload.description or "").strip()[:500] or None,
            avatar_url=avatar_url[:500] if avatar_url else None,
            rss_url=rss_url[:500] if rss_url else None,
            email=email,
            category=payload.category or "friend",
            tags=payload.tags,
            original_url=original_url[:500] if original_url else None,
            note=(payload.note or "").strip()[:500] or None,
            status="pending",
            ip_address=(ip_address or "")[:64] or None,
        )
        self.db.add(app_row)
        self.db.commit()
        self.db.refresh(app_row)
        return app_row

    def list_applications(
        self, status: Optional[str] = None, skip: int = 0, limit: int = 100
    ) -> Tuple[List[FriendApplication], int, int]:
        query = self.db.query(FriendApplication)
        if status and status in ("pending", "approved", "rejected"):
            query = query.filter(FriendApplication.status == status)
        total = query.count()
        pending_count = (
            self.db.query(FriendApplication)
            .filter(FriendApplication.status == "pending")
            .count()
        )
        items = (
            query.order_by(desc(FriendApplication.created_at), desc(FriendApplication.id))
            .offset(skip)
            .limit(limit)
            .all()
        )
        return items, total, pending_count

    def find_application_status(self, url: str) -> Optional[FriendApplication]:
        key = normalize_url_key(url)
        if not key:
            return None
        rows = (
            self.db.query(FriendApplication)
            .order_by(desc(FriendApplication.created_at), desc(FriendApplication.id))
            .all()
        )
        for row in rows:
            if normalize_url_key(row.url) == key or (
                row.original_url and normalize_url_key(row.original_url) == key
            ):
                return row
        return None

    def approve_application(
        self, app_id: int, options: Optional[FriendApplicationApprove] = None
    ) -> Optional[Tuple[FriendApplication, LinkModel]]:
        app_row = (
            self.db.query(FriendApplication)
            .filter(FriendApplication.id == app_id)
            .first()
        )
        if not app_row:
            return None

        opts = options or FriendApplicationApprove()
        final_category = (opts.category or app_row.category or "friend").strip() or "friend"
        final_tags = opts.tags if opts.tags is not None else app_row.tags
        final_rss = opts.rss_url if opts.rss_url is not None else app_row.rss_url

        existing_link: Optional[LinkModel] = None
        lookup_keys = {normalize_url_key(app_row.url)}
        if app_row.original_url:
            lookup_keys.add(normalize_url_key(app_row.original_url))
        for candidate in self.db.query(LinkModel).all():
            if normalize_url_key(candidate.url) in lookup_keys:
                existing_link = candidate
                break

        if existing_link:
            existing_link.name = app_row.name
            existing_link.url = app_row.url
            if app_row.description is not None:
                existing_link.description = app_row.description
            if app_row.avatar_url:
                existing_link.image_url = app_row.avatar_url
                existing_link.image_type = "external"
            existing_link.category = final_category
            if final_tags is not None:
                existing_link.tags = final_tags
            if final_rss is not None:
                existing_link.rss_url = final_rss or None
            existing_link.is_active = True
            existing_link.is_recommended = bool(opts.is_recommended)
            existing_link.is_mutual = bool(opts.is_mutual)
            if opts.sort_order:
                existing_link.sort_order = opts.sort_order
            target_link = existing_link
        else:
            target_link = LinkModel(
                name=app_row.name,
                url=app_row.url,
                description=app_row.description,
                image_url=app_row.avatar_url,
                image_type="external",
                tags=final_tags,
                category=final_category,
                is_active=True,
                sort_order=opts.sort_order or 0,
                rss_url=final_rss or None,
                is_recommended=bool(opts.is_recommended),
                is_mutual=bool(opts.is_mutual),
            )
            self.db.add(target_link)
            self.db.flush()

        app_row.status = "approved"
        app_row.review_note = (opts.review_note or "").strip()[:500] or "已通过审核并加入友人账"
        app_row.reviewed_at = datetime.utcnow()
        app_row.approved_link_id = target_link.id

        self.db.commit()
        self.db.refresh(app_row)
        self.db.refresh(target_link)
        return app_row, target_link

    def reject_application(
        self, app_id: int, review_note: Optional[str] = None
    ) -> Optional[FriendApplication]:
        app_row = (
            self.db.query(FriendApplication)
            .filter(FriendApplication.id == app_id)
            .first()
        )
        if not app_row:
            return None
        app_row.status = "rejected"
        app_row.review_note = (review_note or "").strip()[:500] or "暂未通过审核"
        app_row.reviewed_at = datetime.utcnow()
        self.db.commit()
        self.db.refresh(app_row)
        return app_row

    def delete_application(self, app_id: int) -> bool:
        app_row = (
            self.db.query(FriendApplication)
            .filter(FriendApplication.id == app_id)
            .first()
        )
        if not app_row:
            return False
        self.db.delete(app_row)
        self.db.commit()
        return True
