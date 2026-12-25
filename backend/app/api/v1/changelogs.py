from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.site_changelog import SiteChangelog

router = APIRouter()

VALID_CATEGORIES = {"feat", "design", "fix", "milestone"}


class ChangelogPayload(BaseModel):
    version: str = Field(..., min_length=1, max_length=40)
    title: str = Field(..., min_length=1, max_length=160)
    content: str = Field(default="", max_length=8000)
    category: str = Field(default="feat")
    release_date: str = Field(default="")
    is_pinned: bool = False
    is_published: bool = True
    sort_order: int = 0
    tags: Optional[str] = Field(default="", max_length=255)


def serialize_changelog(row: SiteChangelog) -> dict:
    return {
        "id": row.id,
        "version": row.version,
        "title": row.title,
        "content": row.content or "",
        "category": row.category if row.category in VALID_CATEGORIES else "feat",
        "release_date": row.release_date or (row.created_at.strftime("%Y-%m-%d") if row.created_at else ""),
        "is_pinned": bool(row.is_pinned),
        "is_published": bool(row.is_published),
        "sort_order": row.sort_order or 0,
        "tags": [t.strip() for t in (row.tags or "").split(",") if t.strip()],
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def seed_initial_changelogs(db: Session) -> None:
    if db.query(SiteChangelog.id).first() is not None:
        return
    seeds = [
        SiteChangelog(
            version="v2.5.0",
            title="全站创意焕新：星轨传送门、氛围粒子、3D 词云球与透明账单",
            content="- 新增「时光刻度」与「星语问候」侧栏组件，日历升级农历节气与站点纪念日彩蛋\n- 友人账上线星轨传送门随机跃迁与后端实时延迟探针\n- 后台组件工作室支持自定义自由卡片、设备显隐、单卡背景跨页同步与布局预设\n- 新增独立「更新日志」与「建站账单」透明页面，以及文章动态 OG 分享图",
            category="milestone",
            release_date="2026-12-25",
            is_pinned=True,
            is_published=True,
            sort_order=100,
            tags="里程碑,组件系统,交互动效",
        ),
        SiteChangelog(
            version="v2.4.0",
            title="站点仪表盘重塑与可玩贪吃蛇热力图",
            content="- 引入站点访问脉搏趋势曲线与 7×24 活跃时段热力图\n- 创作更新节奏热力图新增可交互贪吃蛇小游戏（支持多倍速切换）\n- 全新数据分布甜甜圈图与中国访客分布地图",
            category="design",
            release_date="2026-12-24",
            is_pinned=False,
            is_published=True,
            sort_order=90,
            tags="仪表盘,数据可视化",
        ),
        SiteChangelog(
            version="v2.3.0",
            title="可视组件工作室与全站个性化外观中心上线",
            content="- 支持 8 个页面作用域独立编排左右侧栏与粘性吸顶\n- 新增二次元看板娘、定制娃娃光标、右键菜单模式与字体预览系统\n- 全站配置实时写入 MySQL，后台保存后前台刷新即刻生效",
            category="feat",
            release_date="2026-12-22",
            is_pinned=False,
            is_published=True,
            sort_order=80,
            tags="个性化,看板娘,MySQL",
        ),
        SiteChangelog(
            version="v1.0.0",
            title="Eysnter Blog 启航建站",
            content="- 确立 Shirone 前台美学与 WitchBlog 全栈后台融合架构\n- 完成文章、日记、友人账、朋友圈、音乐馆、相册与技能树核心模块落地",
            category="milestone",
            release_date="2025-03-20",
            is_pinned=False,
            is_published=True,
            sort_order=10,
            tags="建站日,启航",
        ),
    ]
    db.add_all(seeds)
    db.commit()


@router.get("")
@router.get("/")
def list_changelogs(db: Session = Depends(get_db)):
    rows = (
        db.query(SiteChangelog)
        .order_by(
            SiteChangelog.is_pinned.desc(),
            SiteChangelog.release_date.desc(),
            SiteChangelog.sort_order.desc(),
            SiteChangelog.id.desc(),
        )
        .all()
    )
    return {"items": [serialize_changelog(r) for r in rows], "total": len(rows)}


@router.post("")
@router.post("/")
def create_changelog(payload: ChangelogPayload, db: Session = Depends(get_db)):
    category = payload.category if payload.category in VALID_CATEGORIES else "feat"
    row = SiteChangelog(
        version=payload.version.strip(),
        title=payload.title.strip(),
        content=payload.content.strip(),
        category=category,
        release_date=(payload.release_date or date.today().isoformat()).strip()[:20],
        is_pinned=payload.is_pinned,
        is_published=payload.is_published,
        sort_order=payload.sort_order,
        tags=(payload.tags or "").strip()[:255],
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize_changelog(row)


@router.put("/{item_id}")
def update_changelog(item_id: int, payload: ChangelogPayload, db: Session = Depends(get_db)):
    row = db.query(SiteChangelog).filter(SiteChangelog.id == item_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="更新日志不存在")
    row.version = payload.version.strip()
    row.title = payload.title.strip()
    row.content = payload.content.strip()
    row.category = payload.category if payload.category in VALID_CATEGORIES else "feat"
    row.release_date = (payload.release_date or row.release_date or date.today().isoformat()).strip()[:20]
    row.is_pinned = payload.is_pinned
    row.is_published = payload.is_published
    row.sort_order = payload.sort_order
    row.tags = (payload.tags or "").strip()[:255]
    db.commit()
    db.refresh(row)
    return serialize_changelog(row)


@router.delete("/{item_id}")
def delete_changelog(item_id: int, db: Session = Depends(get_db)):
    row = db.query(SiteChangelog).filter(SiteChangelog.id == item_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="更新日志不存在")
    db.delete(row)
    db.commit()
    return {"ok": True, "id": item_id}
