"""Read-only public report; no per-session or raw request information."""
from datetime import timedelta, timezone
from sqlalchemy import func, text, case
from app.services import visit_analytics as svc

PUBLIC_MIN_VISITORS = 3
PERIODS = (7, 30, 90)

def report(db, days=30, *, site_id=1, when=None):
    if days not in PERIODS:
        raise ValueError("Invalid period")
    cfg = svc.read_settings(db, site_id=site_id)
    result = dict(enabled=cfg.enabled, publicEnabled=cfg.publicEnabled,
        dashboardEnabled=cfg.dashboardEnabled, articlePublicEnabled=cfg.articlePublicEnabled,
        days=days, timezone="Asia/Shanghai", pageviews=0, visitors=0, sessions=0,
        allTimePageviews=0, allTimeVisitors=0, previousPageviews=0, previousVisitors=0,
        averageDuration=0, online=None, bounceRate=None, trend=[], pages=[],
        articles=[], sources=[], devices=[], browsers=[], countries=[], activity=[], geoAvailable=False,
        through=None)
    if not cfg.dashboardEnabled or site_id != 1:
        return result
    now = when or svc.now_utc()
    view = svc.View
    start = max(svc.window_start(now, days), now-timedelta(days=svc.RETENTION_DAYS))
    q = db.query(view).filter(view.site_id == site_id, view.created_at >= start, view.created_at <= now)
    totals = svc.summary(db, days, public=True, when=now, site_id=site_id)
    result.update({k: getattr(totals, k) for k in ("pageviews","visitors","sessions","averageDuration","through")})
    # All-time (retained) and previous equal window for period-over-period comparison
    all_pv, all_uv = db.query(func.count(view.id), func.count(func.distinct(view.visitor))).filter(view.site_id == site_id, view.created_at <= now).one()
    result["allTimePageviews"] = int(all_pv or 0)
    result["allTimeVisitors"] = int(all_uv or 0)
    prev_end = start
    prev_start = prev_end - timedelta(days=days)
    prev_pv, prev_uv = db.query(func.count(view.id), func.count(func.distinct(view.visitor))).filter(view.site_id == site_id, view.created_at >= prev_start, view.created_at < prev_end).one()
    result["previousPageviews"] = int(prev_pv or 0)
    result["previousVisitors"] = int(prev_uv or 0)
    day = func.date(view.created_at, "+8 hours") if db.get_bind().dialect.name == "sqlite" else func.date(func.date_add(view.created_at, text("INTERVAL 8 HOUR")))
    buckets = {str(d)[:10]:(pv,uv,ss) for d,pv,uv,ss in q.with_entities(day,func.count(view.id),func.count(func.distinct(view.visitor)),func.count(func.distinct(view.session))).group_by(day)}
    for offset in range(days):
        date = (svc.china_day(now)-timedelta(days=days-offset-1)).isoformat()
        pv, uv, ss = buckets.get(date, (0,0,0))
        result["trend"].append(dict(date=date,pageviews=pv,visitors=uv,sessions=ss))
    # Avoid exposing dimensions attributable to fewer than three anonymous daily visitors.
    distinct = func.count(func.distinct(view.visitor))
    for key, column in (("pages",view.path),("sources",view.source),("devices",view.device),("browsers",view.browser),("countries",view.country)):
        groups = q.with_entities(column,func.count(view.id)).group_by(column).having(distinct >= PUBLIC_MIN_VISITORS).order_by(func.count(view.id).desc(),column.asc()).limit(30)
        result[key] = [dict(name=name,count=n) for name,n in groups if key != "pages" or (name in svc.FIXED_PAGES)]
    # Hour-of-week buckets in Shanghai time; only high-enough distinct daily visitors.
    sqlite = db.get_bind().dialect.name == "sqlite"
    clock = func.datetime(view.created_at, "+8 hours") if sqlite else func.date_add(view.created_at,text("INTERVAL 8 HOUR"))
    weekday = func.strftime("%w",clock) if sqlite else func.weekday(clock)
    hour = func.strftime("%H",clock) if sqlite else func.hour(clock)
    groups = q.with_entities(weekday,hour,func.count(view.id)).group_by(weekday,hour).having(distinct >= PUBLIC_MIN_VISITORS)
    result["activity"] = [dict(day=(int(d)+6)%7 if sqlite else int(d),hour=int(h),count=n) for d,h,n in groups]
    if cfg.articlePublicEnabled:
        result["articles"] = [row for row in svc.article_ranking(db,q) if row["visitors"] >= PUBLIC_MIN_VISITORS]
    result["geoAvailable"] = svc.get_ip_location_service()._get_library() is not None
    active = svc.online(db,site_id,when=now)["online"]
    result["online"] = active if active >= PUBLIC_MIN_VISITORS or active == 0 else None
    activity = func.coalesce(view.last_active_at,view.updated_at)
    closed = q.with_entities(view.session.label("session"),func.count(view.id).label("views"),func.max(activity).label("last")).group_by(view.session).subquery()
    completed,bounced = db.query(func.count(),func.sum(case((closed.c.views==1,1),else_=0))).filter(closed.c.last <= now-timedelta(minutes=30)).one()
    if completed >= PUBLIC_MIN_VISITORS:
        result["bounceRate"] = round(100*(bounced or 0)/completed,1)
    return result
