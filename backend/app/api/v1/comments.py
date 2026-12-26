from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.site_comment import SiteComment
from app.services.comment_service import (
    MOOD_META,
    read_comment_settings,
    serialize_admin_comment,
)

router = APIRouter()


class CommentAdminPatch(BaseModel):
    status: Optional[str] = None
    is_pinned: Optional[bool] = None
    mood_tag: Optional[str] = None


class OwnerReplyPayload(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


@router.get("")
@router.get("/")
def list_admin_comments(
    status: str = Query(default="all"),
    page_key: str = Query(default=""),
    q: str = Query(default="", max_length=200),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    source: str = Query(default="all"),
    db: Session = Depends(get_db),
):
    query = db.query(SiteComment)
    if status in ("approved", "pending", "hidden"):
        query = query.filter(SiteComment.status == status)
    if page_key.strip():
        query = query.filter(SiteComment.page_key == page_key.strip())
    if source == "guestbook":
        query = query.filter(SiteComment.page_key == "guestbook")
    elif source == "posts":
        query = query.filter(SiteComment.page_key.startswith("post:"))
    if q.strip():
        # Treat %, _ and the escape character as literal text in search.
        kw = "%" + q.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%"
        query = query.filter((SiteComment.nickname.ilike(kw, escape="!")) | (SiteComment.content.ilike(kw, escape="!")))

    # Count only matching rows before fetching the requested page. Clamp out-of-range
    # pages so a deletion (including child replies) never strands the operator.
    total = query.count()
    total_pages = max(1, (total + page_size - 1) // page_size)
    page = min(page, total_pages)
    rows = (
        query.order_by(
            SiteComment.is_pinned.desc(),
            SiteComment.created_at.desc(),
            SiteComment.id.desc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    # These badges are site-wide, intentionally independent of the list filters.
    totals = db.query(
        func.count(SiteComment.id),
        func.count(case((SiteComment.status == "approved", 1))),
        func.count(case((SiteComment.status == "pending", 1))),
        func.count(case((SiteComment.status == "hidden", 1))),
        func.count(case((SiteComment.page_key == "guestbook", 1))),
        func.count(case((SiteComment.page_key.startswith("post:"), 1))),
    ).one()
    counts = dict(zip(("total", "approved", "pending", "hidden", "guestbook", "posts"), totals))
    return {
        "items": [serialize_admin_comment(r) for r in rows],
        "counts": counts,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


@router.patch("/{comment_id}")
def patch_admin_comment(comment_id: int, payload: CommentAdminPatch, db: Session = Depends(get_db)):
    row = db.query(SiteComment).filter(SiteComment.id == comment_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="评论不存在")
    if payload.status in ("approved", "pending", "hidden"):
        row.status = payload.status
    if payload.is_pinned is not None:
        row.is_pinned = bool(payload.is_pinned)
    if payload.mood_tag in MOOD_META:
        row.mood_tag = payload.mood_tag
    db.commit()
    db.refresh(row)
    return serialize_admin_comment(row)


@router.post("/{comment_id}/reply")
def owner_reply_comment(comment_id: int, payload: OwnerReplyPayload, db: Session = Depends(get_db)):
    target = db.query(SiteComment).filter(SiteComment.id == comment_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="目标评论不存在")
    settings = read_comment_settings(db)
    owner_name = settings["siteName"].replace(" Blog", "").strip() or "Eysnter"
    owner_avatar = settings["ownerAvatar"] or ""
    if "/api/v1/proxy/oss/site_images/" in owner_avatar:
        owner_avatar = "/media/assets/" + owner_avatar.split("/api/v1/proxy/oss/", 1)[1] + "/"

    root_id = target.parent_id or target.id
    reply = SiteComment(
        page_key=target.page_key,
        page_title=target.page_title,
        parent_id=root_id,
        reply_to_id=target.id,
        reply_to_nickname=target.nickname,
        nickname=owner_name,
        avatar_url=owner_avatar,
        content=payload.content.strip(),
        mood_tag="discuss",
        is_owner=True,
        is_pinned=False,
        status="approved",
        ua_label="站主回复",
    )
    if target.status == "pending":
        target.status = "approved"
    db.add(reply)
    db.commit()
    db.refresh(reply)
    return serialize_admin_comment(reply)


@router.delete("/{comment_id}")
def delete_admin_comment(comment_id: int, db: Session = Depends(get_db)):
    row = db.query(SiteComment).filter(SiteComment.id == comment_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="评论不存在")
    db.query(SiteComment).filter(SiteComment.parent_id == comment_id).delete(synchronize_session=False)
    db.delete(row)
    db.commit()
    return {"ok": True, "id": comment_id}
