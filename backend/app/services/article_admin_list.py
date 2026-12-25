"""Admin-only article catalog: metadata filters, stable ordering and global counts."""
from datetime import date
from typing import Literal, Optional
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session
from app.models.md_file import MDFile
from app.services.md_file import admin_article_order_date
from app.services.md_metadata_parser import MDMetadataParser

ArticleStatus = Literal["all", "public", "private", "draft"]
ArticleSort = Literal["default", "published-desc", "published-asc", "created-desc", "created-asc", "updated-desc", "updated-asc"]

def normalized(value):
    return str(value or "").strip().casefold()

def tag_values(value):
    return MDMetadataParser._normalize_tags(value)

def admin_article_catalog(
    db: Session, *, skip: int = 0, limit: int = 100, search: Optional[str] = None,
    is_public: Optional[bool] = None, category: Optional[str] = None,
    subcategory: Optional[str] = None, tag: Optional[str] = None,
    status: ArticleStatus = "all", pinned: Optional[bool] = None,
    sort: ArticleSort = "default", year: Optional[int] = None,
    date_from: Optional[date] = None, date_to: Optional[date] = None,
):
    # Only bounded metadata columns, never document content or URLs. This scan
    # produces exact comma-delimited Unicode tag matches and global options,
    # independent of pagination and selected filters.
    metadata = db.query(
        MDFile.id, MDFile.category, MDFile.subcategory, MDFile.tags,
        MDFile.is_public, MDFile.pinned, MDFile.published, MDFile.created_at,
    ).order_by(MDFile.id).all()
    categories = {}
    tags = {}
    years = set()
    matching_ids = []
    public_count = private_count = draft_count = pinned_count = 0
    category_filter = normalized(category)
    subcategory_filter = normalized(subcategory)
    tag_filter = normalized(tag)
    filter_catalog = bool(category_filter or subcategory_filter or tag_filter)
    for row in metadata:
        if row.is_public: public_count += 1
        else:
            private_count += 1
            if row.published is None: draft_count += 1
        if row.pinned: pinned_count += 1
        effective = row.published or row.created_at.date()
        years.add(effective.year)
        ckey = normalized(row.category)
        if ckey:
            entry = categories.setdefault(ckey, {"name": row.category.strip(), "subcategories": {}})
            skey = normalized(row.subcategory)
            if skey: entry["subcategories"].setdefault(skey, row.subcategory.strip())
        parts = tag_values(row.tags)
        keys = {normalized(part) for part in parts}
        for part in parts: tags.setdefault(normalized(part), part)
        if filter_catalog and ((not category_filter or ckey == category_filter)
            and (not subcategory_filter or normalized(row.subcategory) == subcategory_filter)
            and (not tag_filter or tag_filter in keys)):
            matching_ids.append(row.id)
    stats = {"total": len(metadata), "public": public_count, "private": private_count, "draft": draft_count, "pinned": pinned_count}
    options = {
        "categories": [{"name": entry["name"], "subcategories": sorted(entry["subcategories"].values(), key=normalized)}
                       for _, entry in sorted(categories.items())],
        "tags": sorted(tags.values(), key=normalized),
        "years": sorted(years, reverse=True),
    }
    query = db.query(MDFile)
    if filter_catalog: query = query.filter(MDFile.id.in_(matching_ids))
    if is_public is not None: query = query.filter(MDFile.is_public == is_public)
    if status == "public": query = query.filter(MDFile.is_public.is_(True))
    elif status in ("private", "draft"):
        query = query.filter(MDFile.is_public.is_not(True))
        if status == "draft": query = query.filter(MDFile.published.is_(None))
    if pinned is not None: query = query.filter(MDFile.pinned.is_(True) if pinned else MDFile.pinned.is_not(True))
    if search:
        # Literal text search, preserving the existing four searchable fields.
        query = query.filter(or_(*[col.contains(search, autoescape=True) for col in (
            MDFile.title, MDFile.description, MDFile.tags, MDFile.original_filename)]))
    effective_date = admin_article_order_date()
    if year is not None: query = query.filter(effective_date >= date(year,1,1), effective_date <= date(year,12,31))
    if date_from is not None: query = query.filter(effective_date >= date_from)
    if date_to is not None: query = query.filter(effective_date <= date_to)
    total = query.count()
    if sort == "default":
        order = [desc(MDFile.pinned), desc(MDFile.sort_order), desc(effective_date), desc(MDFile.created_at), desc(MDFile.id)]
    else:
        field, direction = sort.split("-")
        column = {"published": effective_date, "created": MDFile.created_at, "updated": MDFile.updated_at}[field]
        ordering = asc if direction == "asc" else desc
        order = [ordering(column), ordering(MDFile.created_at), ordering(MDFile.id)]
    files = query.order_by(*order).offset(skip).limit(limit).all()
    return files, total, stats, options

