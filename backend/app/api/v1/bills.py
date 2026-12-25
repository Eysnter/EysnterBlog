from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.site_bill import SiteBill

router = APIRouter()

VALID_CATEGORIES = {"domain", "server", "storage", "cdn", "ai", "other"}
VALID_CYCLES = {"yearly", "monthly", "one_time"}

CATEGORY_LABELS = {
    "domain": "域名注册",
    "server": "云服务器",
    "storage": "对象存储 / 图床",
    "cdn": "CDN 加速",
    "ai": "AI 生图与接口",
    "other": "其他杂项",
}


class BillPayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    category: str = Field(default="server")
    amount: float = Field(default=0.0, ge=0.0, le=999999.0)
    currency: str = Field(default="CNY", max_length=12)
    billing_cycle: str = Field(default="yearly")
    provider: Optional[str] = Field(default="", max_length=80)
    paid_date: str = Field(default="")
    next_due_date: Optional[str] = Field(default="", max_length=20)
    note: Optional[str] = Field(default="", max_length=1000)
    is_published: bool = True
    sort_order: int = 0


def annualized_amount(amount: float, cycle: str) -> float:
    if cycle == "monthly":
        return round(amount * 12.0, 2)
    if cycle == "yearly":
        return round(amount, 2)
    return 0.0


def serialize_bill(row: SiteBill) -> dict:
    amount = float(row.amount or 0)
    cycle = row.billing_cycle if row.billing_cycle in VALID_CYCLES else "yearly"
    cat = row.category if row.category in VALID_CATEGORIES else "other"
    return {
        "id": row.id,
        "name": row.name,
        "category": cat,
        "category_label": CATEGORY_LABELS.get(cat, "其他"),
        "amount": round(amount, 2),
        "annualized": annualized_amount(amount, cycle),
        "currency": row.currency or "CNY",
        "billing_cycle": cycle,
        "provider": row.provider or "",
        "paid_date": row.paid_date or "",
        "next_due_date": row.next_due_date or "",
        "note": row.note or "",
        "is_published": bool(row.is_published),
        "sort_order": row.sort_order or 0,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def summarize_bills(rows: list[SiteBill]) -> dict:
    items = [serialize_bill(r) for r in rows]
    yearly_recurring = round(sum(i["annualized"] for i in items), 2)
    one_time_total = round(sum(i["amount"] for i in items if i["billing_cycle"] == "one_time"), 2)
    total_spent = round(sum(i["amount"] for i in items), 2)
    monthly_avg = round(yearly_recurring / 12.0, 2)

    cat_map: dict[str, dict] = {}
    for item in items:
        cat = item["category"]
        if cat not in cat_map:
            cat_map[cat] = {
                "category": cat,
                "label": item["category_label"],
                "amount": 0.0,
                "annualized": 0.0,
                "count": 0,
            }
        cat_map[cat]["amount"] = round(cat_map[cat]["amount"] + item["amount"], 2)
        cat_map[cat]["annualized"] = round(cat_map[cat]["annualized"] + item["annualized"], 2)
        cat_map[cat]["count"] += 1

    categories = sorted(cat_map.values(), key=lambda x: (-x["amount"], x["category"]))
    return {
        "items": items,
        "summary": {
            "count": len(items),
            "yearly_recurring": yearly_recurring,
            "monthly_avg": monthly_avg,
            "one_time_total": one_time_total,
            "total_spent": total_spent,
            "categories": categories,
        },
    }


def seed_initial_bills(db: Session) -> None:
    if db.query(SiteBill.id).first() is not None:
        return
    seeds = [
        SiteBill(
            name="主域名 eysnter.cn 年度续费",
            category="domain",
            amount=39.00,
            currency="CNY",
            billing_cycle="yearly",
            provider="阿里云万网",
            paid_date="2025-03-20",
            next_due_date="2027-03-20",
            note="个人博客主域名与子域解析",
            is_published=True,
            sort_order=100,
        ),
        SiteBill(
            name="轻量应用服务器（2C2G）",
            category="server",
            amount=99.00,
            currency="CNY",
            billing_cycle="yearly",
            provider="腾讯云 Lighthouse",
            paid_date="2025-03-20",
            next_due_date="2027-03-20",
            note="承载 Astro SSR、FastAPI 后端与 MySQL 数据库",
            is_published=True,
            sort_order=90,
        ),
        SiteBill(
            name="对象存储与静态图床流量包",
            category="storage",
            amount=18.00,
            currency="CNY",
            billing_cycle="yearly",
            provider="Cloudflare R2 / COS",
            paid_date="2026-01-10",
            next_due_date="2027-01-10",
            note="相册原图、文章插画与音乐封面分发",
            is_published=True,
            sort_order=80,
        ),
        SiteBill(
            name="AI 定制光标与站点插画生成额度",
            category="ai",
            amount=20.00,
            currency="CNY",
            billing_cycle="one_time",
            provider="Gemini Nano Banana API",
            paid_date="2026-12-22",
            next_due_date="",
            note="用于绘制站点专属娃娃光标与看板娘素材",
            is_published=True,
            sort_order=70,
        ),
    ]
    db.add_all(seeds)
    db.commit()


@router.get("")
@router.get("/")
def list_bills(db: Session = Depends(get_db)):
    rows = (
        db.query(SiteBill)
        .order_by(SiteBill.sort_order.desc(), SiteBill.paid_date.desc(), SiteBill.id.desc())
        .all()
    )
    return summarize_bills(rows)


@router.post("")
@router.post("/")
def create_bill(payload: BillPayload, db: Session = Depends(get_db)):
    row = SiteBill(
        name=payload.name.strip(),
        category=payload.category if payload.category in VALID_CATEGORIES else "other",
        amount=round(float(payload.amount), 2),
        currency=(payload.currency or "CNY").strip()[:12],
        billing_cycle=payload.billing_cycle if payload.billing_cycle in VALID_CYCLES else "yearly",
        provider=(payload.provider or "").strip()[:80],
        paid_date=(payload.paid_date or date.today().isoformat()).strip()[:20],
        next_due_date=(payload.next_due_date or "").strip()[:20],
        note=(payload.note or "").strip()[:1000],
        is_published=payload.is_published,
        sort_order=payload.sort_order,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize_bill(row)


@router.put("/{item_id}")
def update_bill(item_id: int, payload: BillPayload, db: Session = Depends(get_db)):
    row = db.query(SiteBill).filter(SiteBill.id == item_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="账单记录不存在")
    row.name = payload.name.strip()
    row.category = payload.category if payload.category in VALID_CATEGORIES else "other"
    row.amount = round(float(payload.amount), 2)
    row.currency = (payload.currency or "CNY").strip()[:12]
    row.billing_cycle = payload.billing_cycle if payload.billing_cycle in VALID_CYCLES else "yearly"
    row.provider = (payload.provider or "").strip()[:80]
    row.paid_date = (payload.paid_date or row.paid_date or date.today().isoformat()).strip()[:20]
    row.next_due_date = (payload.next_due_date or "").strip()[:20]
    row.note = (payload.note or "").strip()[:1000]
    row.is_published = payload.is_published
    row.sort_order = payload.sort_order
    db.commit()
    db.refresh(row)
    return serialize_bill(row)


@router.delete("/{item_id}")
def delete_bill(item_id: int, db: Session = Depends(get_db)):
    row = db.query(SiteBill).filter(SiteBill.id == item_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="账单记录不存在")
    db.delete(row)
    db.commit()
    return {"ok": True, "id": item_id}
