import io
import os
import re
import uuid
from typing import Any, Dict, List

import httpx
from fastapi import APIRouter, Body, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_superuser, get_current_active_user, get_db
from app.core.config import settings
from app.core.site_defaults import DEFAULT_SITE_NAME, DEFAULT_PROFILE_IMAGE

from app.services.visit_analytics import read_settings as read_visit_settings, resolve_site as resolve_visit_site
from app.schemas.visit_analytics import VisitConfig, VisitSettings

from app.core.unified_logging import get_logger
from app.core.uploads import ensure_upload_size
from app.models.user import User
from app.schemas.site_config import (
    SiteConfig,
    SiteConfigCreate,
    SiteConfigPublic,
    SiteConfigUpdate,
)
from app.services.minio_service import MinIOService, to_proxy_url
from app.services.site_config import _rewrite_config_urls, profile_image_url, site_config_service

logger = get_logger(__name__)

router = APIRouter()


@router.get("/", response_model=List[SiteConfig])
def read_site_configs(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """获取所有站点配置（需要认证）"""
    configs = site_config_service.get_all_site_configs(db, skip=skip, limit=limit)
    # 返回前将 OSS 直链改写为代理 URL（历史数据兼容）
    return [_rewrite_config_urls(c) for c in configs]


@router.get("/active", response_model=SiteConfig)
def read_active_site_config(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)
):
    """获取当前激活的站点配置（需要认证）"""
    config = site_config_service.get_active_site_config(db)
    if not config:
        raise HTTPException(status_code=404, detail="未找到激活的站点配置")
    return _rewrite_config_urls(config)


@router.get("/public", response_model=SiteConfigPublic)
def read_public_site_config(request: Request, db: Session = Depends(get_db)):
    """获取公开的站点配置信息（不需要认证）"""
    config = site_config_service.get_public_site_config(db)
    origin=request.headers.get("origin")
    site=resolve_visit_site(db,origin) if origin else None
    analytics_site_id=site.id if site else (1 if not origin else None)
    analytics_flags=read_visit_settings(db,legacy_missing_ok=True,site_id=analytics_site_id) if analytics_site_id is not None else VisitSettings()
    from app.services.visit_analytics_advanced import read_event_keys
    analytics = VisitConfig(**analytics_flags.model_dump(),eventKeys=read_event_keys(db,analytics_site_id) if analytics_flags.enabled else [])
    if not config:
        # 返回默认配置
        return SiteConfigPublic(
            site_name=DEFAULT_SITE_NAME,
            visitAnalytics=analytics,
            site_signature=None,
            site_announcement=None,
            site_icon=None,
            profile_image=DEFAULT_PROFILE_IMAGE,
            rss_url=f"{request.url.scheme}://{request.url.netloc}/rss/feed",
        )
    return SiteConfigPublic(
        site_name=config.site_name,
        visitAnalytics=analytics,
        site_signature=config.site_signature,
        site_announcement=config.site_announcement,
        site_icon=to_proxy_url(config.site_icon),
        profile_image=profile_image_url(config.profile_image),
        appearance_settings=config.appearance_settings if isinstance(config.appearance_settings, dict) else {},
        rss_url=f"{request.url.scheme}://{request.url.netloc}/rss/feed",
    )


@router.get("/appearance", response_model=dict)
def read_appearance_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """获取博客个性化外观配置（超级管理员）"""
    config = site_config_service.get_active_site_config(db)
    data = config.appearance_settings if (config and isinstance(config.appearance_settings, dict)) else {}
    return {
        "config_id": config.id if config else None,
        "settings": data,
        "appearance_settings": data,
    }


_COPY_ID = re.compile(r"(?:tags|dash-rhythm)-copy-[0-9a-f]{16}")
_ISLAND_SCOPES = frozenset(("default", "home", "post", "friends", "circle", "music", "skills", "dashboard"))
_COPY_CENTER_SCOPES = frozenset(("home", "dashboard"))


def _validate_widget_copies(appearance: Dict[str, Any] | None) -> None:
    """Only the reserved copy namespace is new. Keep older layouts and custom IDs intact."""
    for key in ("pageWidgets", "islandPageWidgets"):
        layouts = (appearance or {}).get(key)
        if not isinstance(layouts, dict):
            continue
        for scope, layout in layouts.items():
            if not isinstance(layout, dict):
                continue
            seen: set[str] = set()
            for column in ("left", "right", "center"):
                items = layout.get(column)
                if not isinstance(items, list):
                    continue
                allowed = (
                    key == "islandPageWidgets"
                    and scope in _ISLAND_SCOPES
                    and (column != "center" or scope in _COPY_CENTER_SCOPES)
                )
                _validate_copy_column(items, allowed, seen)


def _validate_copy_column(items: list, allowed: bool, seen: set[str]) -> None:
    for item in items:
        if isinstance(item, dict):
            height = item.get("minHeight")
            if height is not None and (type(height) is not int or not 80 <= height <= 1200):
                raise HTTPException(status_code=422, detail="组件最小高度应为 80 至 1200 的整数")
            for field, values in (("recentStyle", ("cards", "timeline")), ("recentMode", ("scroll", "pagination"))):
                if item.get(field) is not None and (item.get("id") != "friend-rss-mini" or item[field] not in values):
                    raise HTTPException(status_code=422, detail="无效的朋友圈最新动态显示选项")
        widget_id = item.get("id") if isinstance(item, dict) else None
        if not isinstance(widget_id, str) or widget_id.startswith("custom:") or "-copy-" not in widget_id:
            continue
        if not allowed or not _COPY_ID.fullmatch(widget_id) or widget_id in seen:
            raise HTTPException(status_code=422, detail="组件副本标识重复、无效或不适用于此位置")
        limit = item.get("collapseAfter", 1)
        if type(limit) is not int or not 1 <= limit <= 50:
            raise HTTPException(status_code=422, detail="组件副本展示数量应为 1 至 50 的整数")
        seen.add(widget_id)


@router.put("/appearance", response_model=dict)
def save_appearance_settings(
    payload: Dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """保存博客个性化外观配置（刷新前台立即生效）"""
    from sqlalchemy.orm.attributes import flag_modified
    from app.models.site_config import SiteConfig as SiteConfigModel

    config = site_config_service.get_active_site_config(db, lock=True)
    if not config:
        config = SiteConfigModel(site_name=DEFAULT_SITE_NAME, is_active=True)
        db.add(config)
        db.flush()

    if isinstance(payload.get("settings"), dict):
        settings_data = payload["settings"]
    elif isinstance(payload.get("appearance_settings"), dict):
        settings_data = payload["appearance_settings"]
    else:
        settings_data = {k: v for k, v in payload.items() if k not in {"reset_visitor_cache", "preserve_admin_ui"}}
    _validate_widget_copies(settings_data)
    reset_visitor_cache = bool(payload.get("reset_visitor_cache", False))
    prev = config.appearance_settings if isinstance(config.appearance_settings, dict) else {}
    prev_ver = int(prev.get("version") or 1)
    next_settings = dict(settings_data)
    # Updated frontend saves explicitly leave the independent backend style
    # untouched. Legacy clients can still explicitly supply adminUi as before.
    if payload.get("preserve_admin_ui") is True or "adminUi" not in next_settings:
        if isinstance(prev.get("adminUi"), dict):
            next_settings["adminUi"] = prev["adminUi"]
        elif payload.get("preserve_admin_ui") is True:
            next_settings.pop("adminUi", None)
    if "admin" not in next_settings and isinstance(prev.get("admin"), dict):
        next_settings["admin"] = prev["admin"]
    next_settings["version"] = (prev_ver + 1) if reset_visitor_cache else max(1, int(next_settings.get("version") or prev_ver))

    config.appearance_settings = next_settings
    flag_modified(config, "appearance_settings")
    db.commit()
    db.refresh(config)
    return {
        "config_id": config.id,
        "settings": config.appearance_settings,
        "appearance_settings": config.appearance_settings,
    }


_ADMIN_UI_ENUMS = {
    "layoutMode": {"cozy", "paper-island"}, "cozyPalette": {"peach", "latte", "mint"},
    "cozyNavStyle": {"notebook", "dock"}, "bgMode": {"default", "custom", "gradient"},
    "cardRadius": {"compact", "standard", "soft"},
    "islandPosition": {"top-right", "top-center", "hidden"},
    "contentMaxWidth": {"standard", "wide", "full"},
    "density": {"comfortable", "compact"}, "defaultTheme": {"follow", "light", "dark"},
}
_ADMIN_UI_RANGES = {
    "bgOverlayOpacity": (0, 85), "bgBlur": (0, 24), "cardOpacity": (50, 98),
    "cardBlur": (0, 24), "defaultHue": (0, 360),
}
_ADMIN_UI_FLAGS = {"bgDrift", "sidebarDefaultExpanded"}


def _validate_admin_ui_patch(payload: Dict[str, Any]) -> dict:
    patch = payload.get("patch")
    if not isinstance(patch, dict) or not patch or set(payload) != {"patch"}:
        raise HTTPException(status_code=422, detail="后台样式修改无效")
    for key, value in patch.items():
        valid = False
        if key in _ADMIN_UI_ENUMS:
            valid = isinstance(value, str) and value in _ADMIN_UI_ENUMS[key]
        elif key in _ADMIN_UI_RANGES:
            low, high = _ADMIN_UI_RANGES[key]
            valid = (key == "defaultHue" and value is None) or (type(value) is int and low <= value <= high)
        elif key in _ADMIN_UI_FLAGS:
            valid = type(value) is bool
        elif key == "bgCustomUrl":
            valid = isinstance(value, str) and len(value) <= 2048 and not any(ord(c)<32 or 127<=ord(c)<=159 for c in value)
        if not valid:
            raise HTTPException(status_code=422, detail="后台样式字段无效")
    return patch


@router.put("/admin-ui", response_model=dict)
def save_admin_ui_style(
    payload: Dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """Atomically merge only selected administrative UI fields (never frontend appearance)."""
    from sqlalchemy.orm.attributes import flag_modified
    from app.models.site_config import SiteConfig as SiteConfigModel

    patch = _validate_admin_ui_patch(payload)
    config = site_config_service.get_active_site_config(db, lock=True)
    if not config:
        config = SiteConfigModel(site_name=DEFAULT_SITE_NAME, is_active=True)
        db.add(config)
        db.flush()
    current = dict(config.appearance_settings) if isinstance(config.appearance_settings, dict) else {}
    admin_ui = dict(current["adminUi"]) if isinstance(current.get("adminUi"), dict) else {}
    admin_ui.update(patch)
    current["adminUi"] = admin_ui
    config.appearance_settings = current
    flag_modified(config, "appearance_settings")
    db.commit()
    db.refresh(config)
    return {"config_id": config.id, "adminUi": admin_ui}


@router.put("/admin-branding", response_model=dict)
def save_admin_branding(
    payload: Dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """保存后台品牌配置（后台侧栏名称、标签页标题、登录页副标题）"""
    from sqlalchemy.orm.attributes import flag_modified
    from app.models.site_config import SiteConfig as SiteConfigModel

    config = site_config_service.get_active_site_config(db, lock=True)
    if not config:
        config = SiteConfigModel(site_name=DEFAULT_SITE_NAME, is_active=True)
        db.add(config)
        db.flush()

    prev = dict(config.appearance_settings) if isinstance(config.appearance_settings, dict) else {}
    brand_name = str(payload.get("brandName") or "").strip()[:60] or "Eysnter"
    page_title = str(payload.get("pageTitle") or "").strip()[:120] or f"{brand_name} 博客后台管理系统"
    login_subtitle = str(payload.get("loginSubtitle") or "").strip()[:160] or f"{brand_name} Blog · 管理你的内容与世界"
    prev["admin"] = {
        "brandName": brand_name,
        "pageTitle": page_title,
        "loginSubtitle": login_subtitle,
    }
    config.appearance_settings = prev
    flag_modified(config, "appearance_settings")
    db.commit()
    db.refresh(config)
    return {"config_id": config.id, "admin": prev["admin"]}


@router.post("/appearance/upload-asset", response_model=dict)
async def upload_appearance_asset(
    file: UploadFile = File(...),
    kind: str = "banner",
    current_user: User = Depends(get_current_active_superuser),
):
    """上传个性化资源（横幅图片或自定义字体 .woff2/.woff/.ttf/.otf）"""
    from app.services.minio_service import minio_service

    allowed_banner = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".gif": "image/gif",
        ".avif": "image/avif",
    }
    allowed_font = {
        ".woff2": "font/woff2",
        ".woff": "font/woff",
        ".ttf": "font/ttf",
        ".otf": "font/otf",
    }
    raw_name = file.filename or "asset"
    ext = os.path.splitext(raw_name)[1].lower()
    if kind == "font":
        if ext not in allowed_font:
            raise HTTPException(status_code=400, detail="仅支持上传 .woff2、.woff、.ttf 或 .otf 字体文件")
        content_type = allowed_font[ext]
        max_bytes = 25 * 1024 * 1024
        sub = "fonts"
    else:
        if ext not in allowed_banner:
            raise HTTPException(status_code=400, detail="仅支持上传 JPG、PNG、WebP、GIF、AVIF 图片")
        content_type = allowed_banner[ext]
        max_bytes = 15 * 1024 * 1024
        sub = "banners"

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="上传文件为空")
    if len(data) > max_bytes:
        raise HTTPException(status_code=413, detail=f"文件体积超过限制（最大 {max_bytes // (1024 * 1024)}MB）")

    object_name = f"site_images/appearance/{sub}/{uuid.uuid4().hex}{ext}"
    minio_service.client.put_object(
        minio_service.bucket_name,
        object_name,
        io.BytesIO(data),
        length=len(data),
        content_type=content_type,
    )
    return {
        "object_name": object_name,
        "url": f"/api/v1/proxy/oss/{object_name}",
        "public_url": f"/media/assets/{object_name}/",
        "filename": raw_name,
        "size": len(data),
    }


@router.post("/revalidate-frontend")
async def revalidate_frontend_cache(
    current_user: User = Depends(get_current_active_superuser),
):
    """通知前台（Next.js）清除站点配置相关缓存（需要超级管理员）

    后台保存站点配置后调用。前台入口为 POST /api/site-config/revalidate，
    密钥从环境变量读取（FRONTEND_REVALIDATE_SECRET 须与前台的
    REVALIDATE_SECRET 一致），不会出现在任何接口响应中。
    """
    if not settings.FRONTEND_BASE_URL or not settings.FRONTEND_REVALIDATE_SECRET:
        raise HTTPException(
            status_code=400,
            detail="未配置 FRONTEND_BASE_URL / FRONTEND_REVALIDATE_SECRET，无法刷新前台缓存",
        )

    url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/api/site-config/revalidate"
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                url, json={"secret": settings.FRONTEND_REVALIDATE_SECRET}
            )
    except httpx.HTTPError as e:
        logger.error(f"调用前台缓存刷新失败（网络错误）: {e}")
        raise HTTPException(status_code=502, detail="调用前台缓存刷新失败（网络错误）")

    if resp.status_code != 200:
        logger.error(f"前台缓存刷新返回异常状态: HTTP {resp.status_code}")
        raise HTTPException(
            status_code=502,
            detail=(
                f"前台缓存刷新失败（HTTP {resp.status_code}），"
                "请检查 FRONTEND_REVALIDATE_SECRET 是否与前台的 REVALIDATE_SECRET 一致"
            ),
        )

    logger.info(f"前台站点配置缓存刷新成功: {url}")
    return resp.json()


@router.post("/", response_model=SiteConfig)
def create_site_config(
    config_in: SiteConfigCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """创建新的站点配置（需要认证）"""
    _validate_widget_copies(config_in.appearance_settings)
    config = site_config_service.create_site_config(db, obj_in=config_in)
    return _rewrite_config_urls(config)


@router.put("/{config_id}", response_model=SiteConfig)
def update_site_config(
    config_id: int,
    config_in: SiteConfigUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """更新站点配置（需要认证）"""
    config = site_config_service.get_site_config(db, config_id=config_id)
    if not config:
        raise HTTPException(status_code=404, detail="站点配置不存在")

    _validate_widget_copies(config_in.appearance_settings)
    config = site_config_service.update_site_config(db, db_obj=config, obj_in=config_in)
    return _rewrite_config_urls(config)


@router.delete("/{config_id}", response_model=dict)
def delete_site_config(
    config_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """删除站点配置（需要认证）"""
    success = site_config_service.delete_site_config(db, config_id=config_id)
    if not success:
        raise HTTPException(status_code=404, detail="站点配置不存在")

    return {"detail": "站点配置已删除"}


@router.post("/{config_id}/upload-icon", response_model=dict)
def upload_site_icon(
    config_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """上传站点图标（需要认证）"""
    ensure_upload_size(file)

    # 验证文件类型
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="只能上传图片文件")

    # 使用 Pillow 校验文件内容是否为真实图片
    file_data = file.file.read()
    file.file.seek(0)
    is_valid, _, _ = MinIOService.validate_image_content(file_data)
    if not is_valid:
        raise HTTPException(
            status_code=400,
            detail="文件内容不是有效图片或格式不被支持（仅允许 JPEG/PNG/GIF/WEBP/BMP）",
        )

    # 上传图片
    url = site_config_service.upload_site_icon(db, config_id=config_id, file=file)
    if not url:
        raise HTTPException(status_code=404, detail="站点配置不存在")

    return {"detail": "站点图标上传成功", "url": url}


@router.post("/{config_id}/upload-profile", response_model=dict)
def upload_profile_image(
    config_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """上传个人头像（需要认证）"""
    ensure_upload_size(file)

    # 验证文件类型
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="只能上传图片文件")

    # 使用 Pillow 校验文件内容是否为真实图片
    file_data = file.file.read()
    file.file.seek(0)
    is_valid, _, _ = MinIOService.validate_image_content(file_data)
    if not is_valid:
        raise HTTPException(
            status_code=400,
            detail="文件内容不是有效图片或格式不被支持（仅允许 JPEG/PNG/GIF/WEBP/BMP）",
        )

    # 上传图片
    url = site_config_service.upload_profile_image(db, config_id=config_id, file=file)
    if not url:
        raise HTTPException(status_code=404, detail="站点配置不存在")

    return {"detail": "个人头像上传成功", "url": url}






