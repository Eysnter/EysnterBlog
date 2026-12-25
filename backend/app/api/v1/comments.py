from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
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
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    query = db.query(SiteComment)
    if status in ("approved", "pending", "hidden"):
        query = query.filter(SiteComment.status == status)
    if page_key.strip():
        query = query.filter(SiteComment.page_key == page_key.strip())
    if q.strip():
        kw = f"%{q.strip()}%"
        query = query.filter((SiteComment.nickname.ilike(kw)) | (SiteComment.content.ilike(kw)))

    rows = (
        query.order_by(
            SiteComment.is_pinned.desc(),
            SiteComment.created_at.desc(),
            SiteComment.id.desc(),
        )
        .limit(200)
        .all()
    )

    all_rows = db.query(SiteComment.status, SiteComment.page_key).all()
    counts = {
        "total": len(all_rows),
        "approved": sum(1 for s, _ in all_rows if s == "approved"),
        "pending": sum(1 for s, _ in all_rows if s == "pending"),
        "hidden": sum(1 for s, _ in all_rows if s == "hidden"),
        "guestbook": sum(1 for _, k in all_rows if k == "guestbook"),
        "posts": sum(1 for _, k in all_rows if k.startswith("post:")),
    }
    return {"items": [serialize_admin_comment(r) for r in rows], "counts": counts}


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
