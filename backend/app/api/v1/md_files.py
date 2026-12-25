from typing import Any, List, Literal, Optional
from datetime import date

from fastapi import (
    APIRouter,
    Body,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
)
from pydantic import BaseModel
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_superuser, get_current_active_user
from app.core.database import get_db
from app.core.unified_logging import get_logger
from app.core.uploads import ensure_upload_size
from app.models.md_file import MDFile as MDFileModel
from app.models.user import User
from app.models.md_file_revision import MDFileRevision
from app.schemas.md_file_revision import MDFileRevisionSummary, MDFileRevisionDetail, MDFileRevisionList
from app.services.md_file_revision import MAX_REVISIONS, protected_file, protected_source, read_current_source
from app.schemas.md_file import (
    MDFile,
    MDFileCreate,
    MDFileList,
    MDFileAdminList,
    MDFileUpdate,
    MDFileWithContent,
)
from app.services.frontend_cache import notify_frontend_revalidate
from app.services.article_admin_list import admin_article_catalog, ArticleStatus, ArticleSort
from app.services.md_file import MDFileService, admin_article_order_date

logger = get_logger(__name__)

router = APIRouter()


@router.post("/", response_model=MDFile)
def create_md_file(
    file_data: MDFileCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """创建MD文件（通过JSON输入内容）"""
    user_id = current_user.id
    md_file_service = MDFileService()

    return md_file_service.create_file(db, file_data, user_id)


@router.post("/upload", response_model=MDFile)
def upload_md_file(
    title: str = Form(...),
    description: Optional[str] = Form(None),
    tags: Optional[str] = Form(None),
    is_public: Optional[bool] = Form(False),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """上传MD文件（通过文件上传）"""
    user_id = current_user.id

    # 检查文件扩展名（UploadFile.filename 可能为 None，按不支持扩展名处理）
    filename = file.filename or ""
    if not filename.endswith((".md", ".markdown", ".mdown", ".mkd")):
        raise HTTPException(
            status_code=400, detail="只支持 .md, .markdown, .mdown, .mkd 格式的文件"
        )

    # 大小与内容校验
    ensure_upload_size(file)
    try:
        content = file.file.read().decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=400,
            detail="文件内容必须是 UTF-8 编码的 Markdown 文本",
        )

    # 创建文件数据对象
    file_data = MDFileCreate(
        title=title,
        description=description,
        content=content,
        filename=file.filename,
        tags=tags,
        is_public=is_public,
    )

    md_file_service = MDFileService()
    return md_file_service.create_file(db, file_data, user_id)


@router.get("/", response_model=MDFileAdminList | MDFileList)
def list_md_files(
    response: Response,
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0, description="跳过的记录数"),
    limit: int = Query(100, ge=1, le=1000, description="返回的记录数"),
    search: Optional[str] = Query(None, description="搜索关键词"),
    is_public: Optional[bool] = Query(None, description="是否公开"),
    category: Optional[str] = Query(None, max_length=100),
    subcategory: Optional[str] = Query(None, max_length=100),
    tag: Optional[str] = Query(None, max_length=200),
    status: ArticleStatus = Query("all"),
    pinned: Optional[bool] = Query(None),
    sort: ArticleSort = Query("default"),
    year: Optional[int] = Query(None, ge=1, le=9999),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """获取MD文件列表（超级管理员可见全部；普通用户仅公开文件）"""
    # 非超级管理员强制只返回公开文件，防止普通登录用户枚举他人私有文件
    if not current_user.is_superuser:
        is_public = True
    if current_user.is_superuser:
        if date_from and date_to and date_from > date_to:
            raise HTTPException(422, "Invalid date range")
        files, total, stats, options = admin_article_catalog(
            db, skip=skip, limit=limit, search=search, is_public=is_public,
            category=category, subcategory=subcategory, tag=tag, status=status,
            pinned=pinned, sort=sort, year=year, date_from=date_from, date_to=date_to,
        )
        response.headers["Cache-Control"] = "no-store"
        return MDFileAdminList(files=files, total=total, stats=stats, options=options)
    user_id = None

    md_file_service = MDFileService()
    # 列表场景不刷新预签名 URL：前端读内容走 /{id}/content 或 proxy_url，
    # 列表仅用于展示元信息；刷新会对每个私有文件发起一次串行 MinIO 签名请求，
    # 是列表页“加载慢”的主因。
    files, total = md_file_service.get_files(
        db,
        skip=skip,
        limit=limit,
        owner_id=user_id,
        search=search,
        is_public=is_public,
        refresh_private_urls=False,
        admin_date_fallback=bool(current_user.is_superuser),
    )

    response.headers["Cache-Control"] = "no-store"
    return MDFileList(files=files, total=total)


@router.get("/public", response_model=MDFileList)
def list_public_md_files(
    response: Response,
    db: Session = Depends(get_db),
    skip: int = Query(0, ge=0, description="跳过的记录数"),
    limit: int = Query(100, ge=1, le=1000, description="返回的记录数"),
    search: Optional[str] = Query(None, description="搜索关键词"),
) -> Any:
    """获取公开MD文件列表"""
    md_file_service = MDFileService()
    # 公开列表同理：不刷新预签名 URL（公开文件本就不需要私有签名）
    files, total = md_file_service.get_files(
        db,
        skip=skip,
        limit=limit,
        is_public=True,
        search=search,
        refresh_private_urls=False,
    )

    response.headers["Cache-Control"] = "no-store"
    return MDFileList(files=files, total=total)


@router.get("/public/{file_id}", response_model=MDFile)
def get_public_md_file(file_id: int, db: Session = Depends(get_db)):
    """按主键读取公开文章，详情页无需扫描整份列表。"""
    article = (
        db.query(MDFileModel)
        .filter(MDFileModel.id == file_id, MDFileModel.is_public.is_(True))
        .first()
    )
    if article is None:
        raise HTTPException(status_code=404, detail="文章不存在")
    return article


@router.get("/{file_id}", response_model=MDFile)
def get_md_file(
    file_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """获取MD文件信息（私有文件仅 owner / 超级管理员）"""
    # 超级管理员不限制；普通用户传入自己的ID触发归属/公开校验
    user_id = None if current_user.is_superuser else current_user.id

    md_file_service = MDFileService()
    return md_file_service.get_file(db, file_id, user_id, refresh_url=True)


@router.get("/{file_id}/content", response_model=MDFileWithContent)
def get_md_file_content(
    file_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """获取MD文件内容（私有文件仅 owner / 超级管理员）"""
    # 超级管理员不限制；普通用户传入自己的ID触发归属/公开校验
    user_id = None if current_user.is_superuser else current_user.id

    # 创建服务实例
    md_file_service = MDFileService()

    # 获取文件信息
    file = md_file_service.get_file(db, file_id, user_id, refresh_url=False, repair_proxy_url=False)

    # 获取文件内容
    content = md_file_service.get_file_content(db, file_id, user_id)

    # 返回带内容的文件信息
    return MDFileWithContent(**file.__dict__, content=content)


def _revision_article(db: Session, file_id: int, current_user: User):
    if not current_user.is_active or not current_user.is_superuser:
        raise HTTPException(403, "Administrator required", headers={"Cache-Control": "no-store"})
    # Shared lock serializes the read with an article becoming protected.
    file = db.query(MDFileModel).filter_by(id=file_id).with_for_update(read=True).first()
    if file is None:
        raise HTTPException(404, "Article not found", headers={"Cache-Control": "no-store"})
    if protected_file(file):
        return True
    try:
        return protected_source(read_current_source(MDFileService().minio_service, file))
    except Exception:
        return True


@router.get("/{file_id}/revisions", response_model=MDFileRevisionList)
def list_article_revisions(
    file_id: int,
    response: Response,
    limit: int = Query(MAX_REVISIONS, ge=1, le=MAX_REVISIONS),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    response.headers["Cache-Control"] = "no-store"
    if _revision_article(db, file_id, current_user):
        return MDFileRevisionList(revisions=[], protected=True)
    rows = db.query(
        MDFileRevision.id, MDFileRevision.file_id, MDFileRevision.title,
        MDFileRevision.created_at, MDFileRevision.source_updated_at,
        MDFileRevision.source_etag,
    ).filter_by(file_id=file_id).order_by(MDFileRevision.id.desc()).limit(limit).with_for_update(read=True).all()
    return MDFileRevisionList(revisions=[
        MDFileRevisionSummary.model_validate(row) for row in rows
    ], protected=False)


@router.get("/{file_id}/revisions/{revision_id}", response_model=MDFileRevisionDetail)
def read_article_revision(
    file_id: int,
    revision_id: int,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
):
    response.headers["Cache-Control"] = "no-store"
    if _revision_article(db, file_id, current_user):
        raise HTTPException(404, "Revision not found", headers={"Cache-Control": "no-store"})
    row = db.query(MDFileRevision).filter_by(file_id=file_id, id=revision_id).with_for_update(read=True).first()
    if row is None or protected_source(row.content):
        raise HTTPException(404, "Revision not found", headers={"Cache-Control": "no-store"})
    return MDFileRevisionDetail.model_validate(row)


@router.put("/{file_id}", response_model=MDFile)
def update_md_file(
    file_id: int,
    file_update: MDFileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """更新MD文件"""
    user_id = current_user.id

    md_file_service = MDFileService()
    return md_file_service.update_file(
        db, file_id, file_update, user_id, bool(current_user.is_superuser)
    )


@router.post("/{file_id}/toggle-public")
def toggle_file_public_status(
    file_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """切换MD文件的公开状态"""
    user_id = current_user.id

    md_file_service = MDFileService()
    file = md_file_service.get_file(
        db, file_id, user_id, check_permission=current_user.is_superuser is False
    )

    # 切换公开状态
    new_public_status = not file.is_public

    # 更新文件
    from app.schemas.md_file import MDFileUpdate

    update_data = MDFileUpdate(is_public=new_public_status)
    updated_file = md_file_service.update_file(
        db, file_id, update_data, user_id, bool(current_user.is_superuser)
    )

    # 如果文件变为公开，清除RSS缓存
    if new_public_status:
        try:
            from app.services.rss import rss_service

            rss_service.clear_cache()
        except Exception as rss_error:
            from loguru import logger

            logger.error(f"清除RSS缓存失败: {rss_error}")

    return {
        "message": f"文件已更新为{'公开' if new_public_status else '私有'}",
        "file_id": updated_file.id,
        "title": updated_file.title,
        "is_public": updated_file.is_public,
        "file_url": updated_file.file_url,
    }


@router.get("/{file_id}/download")
def download_md_file(
    file_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """下载MD文件"""
    # 超级管理员不限制；普通用户传入自己的ID触发归属/公开校验
    user_id = None if current_user.is_superuser else current_user.id

    # 创建服务实例
    md_file_service = MDFileService()

    # 获取文件信息
    file = md_file_service.get_file(db, file_id, user_id)

    # 获取文件内容
    content = md_file_service.get_file_content(db, file_id, user_id)

    # 文件名由用户上传时指定，需编码防止响应头注入/乱码
    from urllib.parse import quote

    safe_filename = quote(file.original_filename or f"file_{file_id}.md")
    return Response(
        content=content,
        media_type="text/markdown",
        headers={
            "Content-Disposition": (f"attachment; filename*=UTF-8''{safe_filename}")
        },
    )


@router.post("/{file_id}/archive")
def archive_md_file(
    file_id: int,
    archive_reason: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """归档MD文件"""
    user_id = current_user.id

    # 导入归档服务
    from app.services.md_file_archive import md_file_archive_service

    try:
        archive = md_file_archive_service.archive_file(
            db=db,
            file_id=file_id,
            archive_reason=archive_reason,
            user_id=user_id,
            is_superuser=bool(current_user.is_superuser),
        )
        # 归档改变了前台 /archive 页数据，尽力立即刷新前台 ISR 缓存
        notify_frontend_revalidate()
        return {
            "message": "MD文件归档成功",
            "archive_id": archive.id,
            "title": archive.title,
            "archive_date": archive.archive_date,
        }
    except Exception as e:
        logger.error(f"MD文件归档失败: file_id={file_id}, error: {e}")
        raise HTTPException(status_code=500, detail="MD文件归档失败")


class MoveArticleRequest(BaseModel):
    action: Literal["top", "up", "down", "reset"]


class ReorderArticlesRequest(BaseModel):
    dragged_id: int
    target_id: int


def _ordered_group(db: Session, is_pinned: bool) -> List[MDFileModel]:
    return (
        db.query(MDFileModel)
        .filter(MDFileModel.pinned.is_(True) if is_pinned else MDFileModel.pinned.is_not(True))
        .order_by(
            desc(MDFileModel.sort_order),
            desc(admin_article_order_date()),
            desc(MDFileModel.created_at),
            desc(MDFileModel.id),
        )
        .all()
    )


@router.post("/reorder")
def reorder_md_files(
    payload: ReorderArticlesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """拖拽排序：将 dragged_id 移动到 target_id 的位置（同置顶分组内）"""
    dragged = db.query(MDFileModel).filter(MDFileModel.id == payload.dragged_id).first()
    target = db.query(MDFileModel).filter(MDFileModel.id == payload.target_id).first()
    if not dragged or not target:
        raise HTTPException(status_code=404, detail="文章不存在")
    if bool(dragged.pinned) != bool(target.pinned):
        raise HTTPException(status_code=400, detail="置顶文章与普通文章分别排序，请先调整置顶状态")
    if dragged.id == target.id:
        return {"message": "顺序未变化"}

    group = _ordered_group(db, bool(dragged.pinned))
    ids = [r.id for r in group]
    if dragged.id not in ids or target.id not in ids:
        raise HTTPException(status_code=404, detail="文章不在排序分组中")

    old_idx = ids.index(dragged.id)
    new_idx = ids.index(target.id)
    item = group.pop(old_idx)
    group.insert(new_idx, item)

    end_idx = max(old_idx, new_idx)
    floor = max(((r.sort_order or 0) for r in group[end_idx + 1 :]), default=0)
    for i in range(end_idx + 1):
        group[i].sort_order = floor + (end_idx - i + 1) * 10
    db.commit()
    notify_frontend_revalidate()
    return {"message": "排序已更新"}


@router.post("/{file_id}/pin")
def toggle_pin_md_file(
    file_id: int,
    pinned: Optional[bool] = Body(None, embed=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """置顶或取消置顶文章（置顶文章始终显示在首页最上方）"""
    row = db.query(MDFileModel).filter(MDFileModel.id == file_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="文章不存在")
    next_pinned = (not bool(row.pinned)) if pinned is None else bool(pinned)
    row.pinned = next_pinned
    if not next_pinned and (row.sort_order or 0) > 0:
        row.sort_order = 0
    db.commit()
    notify_frontend_revalidate()
    return {"id": row.id, "pinned": bool(row.pinned), "sort_order": row.sort_order or 0}


@router.post("/{file_id}/move")
def move_md_file(
    file_id: int,
    payload: MoveArticleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """移动文章排序：top(移到最前) / up(上移) / down(下移) / reset(恢复按时间排序)"""
    row = db.query(MDFileModel).filter(MDFileModel.id == file_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="文章不存在")

    group = _ordered_group(db, bool(row.pinned))
    ids = [r.id for r in group]
    if row.id not in ids:
        raise HTTPException(status_code=404, detail="文章不在排序分组中")
    idx = ids.index(row.id)

    if payload.action == "top":
        max_order = max(((r.sort_order or 0) for r in group), default=0)
        row.sort_order = max_order + 10
    elif payload.action == "reset":
        row.sort_order = 0
    elif payload.action == "up":
        if idx == 0:
            return {"id": row.id, "sort_order": row.sort_order or 0, "message": "已在最前"}
        group[idx - 1], group[idx] = group[idx], group[idx - 1]
        end_idx = idx
        floor = max(((r.sort_order or 0) for r in group[end_idx + 1 :]), default=0)
        for i in range(end_idx + 1):
            group[i].sort_order = floor + (end_idx - i + 1) * 10
    elif payload.action == "down":
        if idx >= len(group) - 1:
            return {"id": row.id, "sort_order": row.sort_order or 0, "message": "已在最后"}
        group[idx], group[idx + 1] = group[idx + 1], group[idx]
        end_idx = idx + 1
        floor = max(((r.sort_order or 0) for r in group[end_idx + 1 :]), default=0)
        for i in range(end_idx + 1):
            group[i].sort_order = floor + (end_idx - i + 1) * 10

    db.commit()
    notify_frontend_revalidate()
    return {"id": row.id, "pinned": bool(row.pinned), "sort_order": row.sort_order or 0}


@router.delete("/{file_id}")
def delete_md_file(
    file_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser),
) -> Any:
    """删除MD文件"""
    user_id = current_user.id

    md_file_service = MDFileService()
    md_file_service.delete_file(db, file_id, user_id, bool(current_user.is_superuser))

    return {"message": "MD文件删除成功"}



