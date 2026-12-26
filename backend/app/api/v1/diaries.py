import io
import os
import uuid
from datetime import datetime
from typing import List, Literal, Optional
from urllib.parse import quote

import frontmatter
import yaml
from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_superuser, get_current_active_user, get_current_user_optional, get_db
from app.core.unified_logging import get_logger
from app.models.user import User
from app.schemas.diary import (
    DiaryCreate,
    DiaryImageCreate,
    DiaryImageInfo,
    DiaryImageResponse,
    DiaryListResponse,
    ManagedDiaryListResponse,
    DiaryResponse,
    DiaryUpdate,
    ImageUploadUrlResponse,
)
from app.services.diary_service import diary_service

logger = get_logger(__name__)

router = APIRouter()


@router.post("/", response_model=DiaryResponse, status_code=status.HTTP_201_CREATED)
async def create_diary(
    diary: DiaryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """创建日记"""
    user_id = current_user.id
    db_diary = diary_service.create_diary(db, diary, user_id)
    return _convert_diary_to_response(db_diary)


@router.get("/", response_model=DiaryListResponse)
async def get_diaries(
    skip: int = Query(0, ge=0, description="跳过的记录数"),
    limit: int = Query(20, ge=1, le=1000, description="每页记录数"),
    public_only: bool = Query(True, description="是否只获取公开日记"),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """获取日记列表"""
    # 如果用户已登录且不限制为公开日记，则获取用户的所有日记
    if current_user and not public_only:
        user_id = current_user.id
        is_public = None
    else:
        user_id = None
        is_public = True

    diaries = diary_service.get_diaries(db, user_id, is_public, skip, limit)
    total = diary_service.count_diaries(db, user_id, is_public)

    diary_responses = []
    for diary in diaries:
        try:
            logger.debug(f"开始转换日记: {diary.id}, 标题: {diary.title}")

            # 检查图片数量
            logger.debug(f"日记 {diary.id} 有 {len(diary.images)} 张图片")

            # 转换图片
            image_infos = []
            for img in diary.images:
                logger.debug(f"转换图片: {img.id}, 文件名: {img.original_filename}")
                try:
                    image_info = _convert_image_to_info(img)
                    image_infos.append(image_info)
                    logger.debug(f"图片 {img.id} 转换成功")
                except Exception as img_e:
                    logger.error(f"图片 {img.id} 转换失败: {img_e}", exception=img_e)
                    raise

            # 创建响应
            logger.debug(f"创建日记 {diary.id} 的响应")
            diary_response = DiaryResponse(
                id=diary.id,
                title=diary.title,
                content=diary.content,
                user_id=diary.user_id,
                weather=diary.weather,
                mood=diary.mood,
                tags=diary.tags or [],
                is_public=diary.is_public,
                created_at=diary.created_at,
                updated_at=diary.updated_at,
                images=image_infos,
            )
            diary_responses.append(diary_response)
            logger.info(f"日记 {diary.id} 转换成功")
        except Exception:
            logger.exception(f"转换日记失败: {diary.id}")
            raise

    return DiaryListResponse(
        diaries=diary_responses, total=total, page=skip // limit + 1, per_page=limit
    )


@router.get("/manage", response_model=ManagedDiaryListResponse)
async def get_managed_diaries(
    response: Response,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    visibility: Literal["all", "public", "private"] = "all",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Vary"] = "Authorization"
    diaries, counts = diary_service.get_managed_diaries(db, current_user.id, visibility, skip, limit)
    rows = [DiaryResponse(
        id=diary.id, title=diary.title, content=diary.content, user_id=diary.user_id,
        weather=diary.weather, mood=diary.mood, location=diary.location,
        pinned=bool(diary.pinned), gallery_images=diary.gallery_images or [], tags=diary.tags or [],
        is_public=bool(diary.is_public), created_at=diary.created_at, updated_at=diary.updated_at,
        images=[_convert_image_to_info(image) for image in diary.images],
    ) for diary in diaries]
    return ManagedDiaryListResponse(diaries=rows, total=counts[visibility],
                                    page=skip // limit + 1, per_page=limit, counts=counts)

@router.get("/{diary_id}", response_model=DiaryResponse)
async def get_diary(
    diary_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """获取单篇日记详情"""
    user_id = current_user.id if current_user else None
    db_diary = diary_service.get_diary_by_id(db, diary_id, user_id)

    if not db_diary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="日记不存在或无权访问")

    return _convert_diary_to_response(db_diary)


@router.put("/{diary_id}", response_model=DiaryResponse)
async def update_diary(
    diary_id: int,
    diary: DiaryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """更新日记"""
    user_id = current_user.id
    db_diary = diary_service.update_diary(
        db, diary_id, diary, user_id, is_superuser=bool(current_user.is_superuser)
    )

    if not db_diary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="日记不存在或无权修改")

    return _convert_diary_to_response(db_diary)


@router.delete("/{diary_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_diary(
    diary_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """删除日记"""
    user_id = current_user.id
    success = diary_service.delete_diary(db, diary_id, user_id)

    if not success:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="日记不存在或无权删除")


def _import_visibility(meta: dict, override: Optional[bool]) -> bool:
    if meta.get("password") not in (None, "") or meta.get("encrypted"):
        raise HTTPException(422, "暂不支持导入加密动态，请保留原文件")

    def flag(key, default=False):
        value = meta.get(key, default)
        if isinstance(value, bool):
            return value
        if isinstance(value, str) and value.strip().lower() in ("true", "false"):
            return value.strip().lower() == "true"
        raise HTTPException(422, f"{key} 必须为布尔值")

    return (override is not False and flag("is_public", True)
            and not any(flag(key) for key in ("draft", "private", "hidden")))


@router.post("/upload", response_model=DiaryResponse, status_code=status.HTTP_201_CREATED)
async def upload_moment_markdown(
    file: UploadFile = File(...),
    is_public: Optional[bool] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """上传 Shirone 规范动态文件（支持 .md / .mdx / .markdown）"""
    from app.models.diary import Diary

    filename = file.filename or "moment.md"
    if not filename.lower().endswith((".md", ".mdx", ".markdown")):
        raise HTTPException(status_code=400, detail="仅支持上传 .md、.mdx 或 .markdown 文件")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="上传文件为空")
    if len(raw_bytes) > 2 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="动态文件大小不能超过 2MB")
    try:
        raw_text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="文件必须是 UTF-8 编码的 Markdown/MDX 文本")

    try:
        post = frontmatter.loads(raw_text)
    except (yaml.YAMLError, ValueError) as exc:
        raise HTTPException(422, "动态元数据格式无效") from exc
    if raw_text.lstrip().startswith("---") and post.content.strip() == raw_text.strip():
        raise HTTPException(422, "无法解析动态元数据")
    meta = post.metadata or {}
    body = (post.content or "").strip()
    if not body:
        raise HTTPException(status_code=400, detail="动态正文不能为空")

    raw_pub = meta.get("published") or meta.get("date")
    created_dt = None
    if isinstance(raw_pub, datetime):
        created_dt = raw_pub.replace(tzinfo=None)
    elif raw_pub:
        try:
            created_dt = datetime.fromisoformat(str(raw_pub).replace("Z", "+00:00")).replace(tzinfo=None)
        except ValueError:
            created_dt = None

    first_line = next((ln.strip() for ln in body.splitlines() if ln.strip()), os.path.splitext(filename)[0])
    title = str(meta.get("title") or first_line)[:255]
    mood = str(meta.get("mood") or "").strip()[:100] or None
    weather = str(meta.get("weather") or "").strip()[:50] or None
    location = str(meta.get("location") or "").strip()[:120] or None
    pinned = bool(meta.get("pinned", False))

    raw_tags = meta.get("tags")
    if isinstance(raw_tags, list):
        tags = [str(t).strip() for t in raw_tags if str(t).strip()]
    elif isinstance(raw_tags, str):
        tags = [t.strip() for t in raw_tags.split(",") if t.strip()]
    else:
        tags = []

    gallery = []
    for img in (meta.get("images") or []):
        if isinstance(img, dict) and img.get("src"):
            gallery.append({"src": str(img["src"]).strip(), "alt": str(img.get("alt") or "").strip()})
        elif isinstance(img, str) and img.strip():
            gallery.append({"src": img.strip(), "alt": ""})

    pub_flag = _import_visibility(meta, is_public)

    db_diary = Diary(
        title=title,
        content=body,
        user_id=current_user.id,
        weather=weather,
        mood=mood,
        location=location,
        pinned=pinned,
        gallery_images=gallery or None,
        tags=tags,
        is_public=pub_flag,
    )
    if created_dt:
        db_diary.created_at = created_dt
        db_diary.updated_at = created_dt
    db.add(db_diary)
    db.commit()
    db.refresh(db_diary)
    return _convert_diary_to_response(db_diary)


@router.get("/{diary_id}/download")
async def download_moment_markdown(
    diary_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """导出动态为 Shirone 规范 .md 文件"""
    db_diary = diary_service.get_diary_by_id(db, diary_id, current_user.id)
    if not db_diary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="日记/动态不存在")

    fm: dict = {}
    if db_diary.created_at:
        fm["published"] = db_diary.created_at.strftime("%Y-%m-%dT%H:%M:%S+08:00")
    if db_diary.pinned:
        fm["pinned"] = True
    if db_diary.location:
        fm["location"] = db_diary.location
    if db_diary.mood:
        fm["mood"] = db_diary.mood
    if db_diary.weather:
        fm["weather"] = db_diary.weather
    if db_diary.tags:
        fm["tags"] = list(db_diary.tags)
    gallery = []
    if isinstance(db_diary.gallery_images, list):
        for img in db_diary.gallery_images:
            if isinstance(img, dict) and img.get("src"):
                entry = {"src": img["src"]}
                if img.get("alt"):
                    entry["alt"] = img["alt"]
                gallery.append(entry)
    if gallery:
        fm["images"] = gallery
    if not db_diary.is_public:
        fm["is_public"] = False

    yaml_str = yaml.safe_dump(fm, allow_unicode=True, sort_keys=False).strip()
    md_text = f"---\n{yaml_str}\n---\n\n{(db_diary.content or '').strip()}\n"
    date_prefix = db_diary.created_at.strftime("%Y-%m-%d") if db_diary.created_at else "moment"
    filename = f"{date_prefix}-moment-{db_diary.id}.md"
    return Response(
        content=md_text.encode("utf-8"),
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f"attachment; filename=\"{filename}\"; filename*=UTF-8''{quote(filename)}"
        },
    )


@router.post("/images/upload", status_code=status.HTTP_201_CREATED)
async def upload_diary_image_direct(
    file: UploadFile = File(...),
    diary_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """通过后端直传日记/动态图片到对象存储（避免浏览器直连 MinIO 跨域失败）"""
    from app.services.minio_service import minio_service

    allowed_mimes = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
        "image/avif": ".avif",
        "image/bmp": ".bmp",
    }
    mime = (file.content_type or "").lower().split(";")[0].strip()
    if mime not in allowed_mimes:
        raise HTTPException(status_code=400, detail=f"不支持的图片格式: {mime or '未知'}")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="上传文件为空")
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="图片大小不能超过 15MB")

    raw_name = file.filename or f"image{allowed_mimes[mime]}"
    ext = os.path.splitext(raw_name)[1].lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".bmp"}:
        ext = allowed_mimes[mime]

    folder = f"diaries/{diary_id}" if diary_id else "diaries/uploads"
    object_name = f"{folder}/{uuid.uuid4().hex}{ext}"

    minio_service.client.put_object(
        minio_service.bucket_name,
        object_name,
        io.BytesIO(data),
        length=len(data),
        content_type=mime,
    )

    if diary_id:
        db_diary = diary_service.get_diary_by_id(db, diary_id, current_user.id)
        if db_diary and (db_diary.user_id == current_user.id or current_user.is_superuser):
            image_create = DiaryImageCreate(
                original_filename=raw_name[:255],
                file_size=len(data),
                mime_type=mime,
            )
            diary_service.save_diary_image(db, diary_id, image_create, object_name, None)

    return {
        "object_name": object_name,
        "image_url": f"/api/v1/proxy/oss/{object_name}",
        "original_filename": raw_name,
        "file_size": len(data),
        "mime_type": mime,
    }


@router.post(
    "/{diary_id}/images/upload-urls", response_model=List[ImageUploadUrlResponse]
)
async def get_image_upload_urls(
    diary_id: int,
    file_count: int = Query(1, ge=1, le=10, description="上传文件数量"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """获取图片预签名上传URL（仅日记 owner / 超级管理员）"""
    # 写操作授权：读取用的 get_diary_by_id 允许访问公开日记，
    # 这里必须校验归属，防止向他人日记注入图片
    user_id = current_user.id
    db_diary = diary_service.get_diary_by_id(db, diary_id, user_id)

    if not db_diary or (db_diary.user_id != user_id and not current_user.is_superuser):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="日记不存在或无权访问")

    # 生成预签名上传URL
    upload_urls = diary_service.generate_upload_urls(diary_id, user_id, file_count)
    return upload_urls


@router.get("/{diary_id}/images", response_model=List[DiaryImageResponse])
async def get_diary_images(
    diary_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """获取日记的所有图片"""
    # 检查日记是否存在
    user_id = current_user.id if current_user else None
    db_diary = diary_service.get_diary_by_id(db, diary_id, user_id)

    if not db_diary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="日记不存在或无权访问")

    # 获取并返回所有图片
    image_responses = [_convert_image_to_response(image) for image in db_diary.images]
    return image_responses


@router.post(
    "/{diary_id}/images",
    response_model=DiaryImageResponse,
    status_code=status.HTTP_201_CREATED,
)
async def save_image_info(
    diary_id: int,
    image_data: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    """保存图片信息（仅日记 owner / 超级管理员）"""
    # 写操作授权：同 upload-urls，校验日记归属
    user_id = current_user.id
    db_diary = diary_service.get_diary_by_id(db, diary_id, user_id)

    if not db_diary or (db_diary.user_id != user_id and not current_user.is_superuser):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="日记不存在或无权访问")

    # 保存图片信息
    minio_object_name = image_data.get("minio_object_name")

    # 检查必要的字段是否存在
    if not minio_object_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="minio_object_name 不能为空"
        )

    # 不再使用缩略图，设置为 None
    thumbnail_minio_object_name = None

    # 验证必填字段
    original_filename = image_data.get("original_filename")
    file_size = image_data.get("file_size")
    mime_type = image_data.get("mime_type")

    if not original_filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="original_filename 不能为空"
        )

    if file_size is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="file_size 不能为空"
        )

    if not mime_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="mime_type 不能为空"
        )

    # 创建图片信息对象
    image_create = DiaryImageCreate(
        original_filename=original_filename,
        file_size=int(file_size),  # 确保转换为整数
        mime_type=mime_type,
        width=image_data.get("width"),
        height=image_data.get("height"),
    )

    db_image = diary_service.save_diary_image(
        db, diary_id, image_create, minio_object_name, thumbnail_minio_object_name
    )

    # 不再需要图片验证步骤，因为图片上传流程已经确保了图片的存在性

    return _convert_image_to_response(db_image)


def _convert_diary_to_response(diary) -> DiaryResponse:
    """将日记模型转换为响应模型"""
    image_responses = [_convert_image_to_info(image) for image in diary.images]

    return DiaryResponse(
        id=diary.id,
        title=diary.title,
        content=diary.content,
        user_id=diary.user_id,
        weather=diary.weather,
        mood=diary.mood,
        location=diary.location,
        pinned=bool(diary.pinned),
        gallery_images=diary.gallery_images or [],
        tags=diary.tags or [],
        is_public=diary.is_public,
        created_at=diary.created_at,
        updated_at=diary.updated_at,
        images=image_responses,
    )


def _convert_image_to_response(image) -> DiaryImageResponse:
    """将图片模型转换为响应模型"""
    image_url = diary_service.get_image_url(image.minio_object_name)

    return DiaryImageResponse(
        id=image.id,
        diary_id=image.diary_id,
        minio_bucket=image.minio_bucket,
        minio_object_name=image.minio_object_name,
        original_filename=image.original_filename,
        file_size=image.file_size,
        mime_type=image.mime_type,
        width=image.width,
        height=image.height,
        image_url=image_url,
        created_at=image.created_at,
    )


def _convert_image_to_info(image) -> DiaryImageInfo:
    """将图片模型转换为信息模型（用于日记响应）"""
    image_url = diary_service.get_image_url(image.minio_object_name)

    return DiaryImageInfo(
        id=image.id,
        minio_bucket=image.minio_bucket,
        minio_object_name=image.minio_object_name,
        original_filename=image.original_filename,
        file_size=image.file_size,
        mime_type=image.mime_type,
        width=image.width,
        height=image.height,
        image_url=image_url,
        created_at=image.created_at,
    )
