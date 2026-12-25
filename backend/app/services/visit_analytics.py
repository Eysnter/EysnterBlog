"""First-party pageview collection; no raw visitor identifiers persisted."""
import hashlib, hmac, ipaddress, os, re, secrets, threading, time, logging
from datetime import date, datetime, timedelta, timezone
from collections import Counter, OrderedDict
from urllib.parse import urlsplit
from sqlalchemy import delete, select, func, text, case
from sqlalchemy.exc import IntegrityError, OperationalError, ProgrammingError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.rate_limit import client_ip
from app.models.md_file import MDFile
from app.models.site_config import SiteConfig
from app.models.visit_analytics import VisitAnalyticsSite as Site, VisitAnalyticsSettings as Settings, VisitAnalyticsSession as VisitSession, VisitAnalyticsView as View
from app.schemas.visit_analytics import VisitSettings, VisitPublic, VisitSummary, VisitPublicArticles
from app.services.visit_analytics_migration import upgrade_core_schema
from app.services.ip_location import get_ip_location_service, to_country_bucket, to_province_bucket, CHINA_PROVINCES
from app.services.published_articles import published

SHANGHAI = timezone(timedelta(hours=8))
MAX_SECONDS = 1800
RETENTION_DAYS = 90
COLLECT_PATH = "/api/v1/visit-analytics/collect"
FIXED_PAGES = {"/", *("/"+p+"/" for p in ("about","albums","anime","archive","categories","circle","compass","dashboard","devices","friends","games","moments","music","projects","rss","series","skills","sponsors","tags","timeline"))}
PAGINATION = re.compile(r"/([1-9][0-9]{0,5})/")
ARTICLE = re.compile(r"/posts/article-([1-9][0-9]{0,9})/")
BOT = re.compile(r"bot|spider|crawler|slurp|curl|wget|python-requests|aiohttp|httpx|scrapy|headless|puppeteer|preview|facebookexternalhit", re.I)
DOMAIN = re.compile(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_rate_lock = threading.Lock()
_rate = OrderedDict()
_RATE_LIMIT = 120
_RATE_MAX_KEYS = 8192
_RATE_WINDOW = 60

def now_utc():
    return datetime.now(timezone.utc).replace(tzinfo=None)

def china_day(value):
    return (value + timedelta(hours=8)).date()

def exact_https_origin(raw):
    try:
        u=urlsplit(raw)
        return raw if u.scheme=="https" and u.hostname and not u.username and not u.password and not u.path and not u.query and not u.fragment and raw=="https://"+u.netloc and len(raw)<=253 else None
    except ValueError:return None

def main_origins():
    result=set()
    value=exact_https_origin(os.getenv("BLOG_PUBLIC_ORIGIN","").strip().rstrip("/"))
    if value:result.add(value)
    if settings.ENVIRONMENT.lower()=="development":result.update({"http://127.0.0.1:13471","http://localhost:13471"})
    return result

def main_origin():
    return exact_https_origin(os.getenv("BLOG_PUBLIC_ORIGIN","").strip().rstrip("/")) or "http://127.0.0.1:13471"

def extra_origins():
    return {v for raw in os.getenv("BLOG_VISIT_ANALYTICS_SITE_ORIGINS","").split(",") if (v:=exact_https_origin(raw.strip())) and v not in main_origins()}

def trusted_origins():
    return main_origins()|extra_origins()

def site_exists(db,site_id):
    return db.get(Site,site_id) is not None

def resolve_site(db,origin):
    if origin not in trusted_origins():return None
    # Main deployment aliases map to the same existing history; extra
    # deployment origins must be explicitly registered and active.
    if origin in main_origins() or origin==main_origin():
        site=db.get(Site,1)
    else:
        site=db.query(Site).filter(Site.origin==origin,Site.id!=1).first()
        # Retain backwards fixture compatibility, never use this fallback
        # for configured production additional origins.
        if site is None and not extra_origins() and origin=="http://127.0.0.1:13471":site=db.get(Site,1)
    return site if site and site.active else None

def site_payload(db,site):
    flags=read_settings(db,site_id=site.id)
    return {"id":site.id,"name":site.name,"origin":main_origin() if site.id==1 else site.origin,"active":site.active,**flags.model_dump()}

def list_sites(db):
    return [site_payload(db,site) for site in db.query(Site).order_by(Site.id).all()]

def create_site(db,values):
    origin=values.origin.strip()
    name=values.name.strip()
    if not name or origin not in extra_origins():raise ValueError("Origin is not deployment-approved")
    if db.query(Site).filter(Site.origin==origin).first():raise ValueError("Site origin already registered")
    site=Site(name=name,origin=origin,active=True);db.add(site);db.commit();db.refresh(site)
    return site_payload(db,site)

def update_site(db,site_id,values):
    site=db.get(Site,site_id)
    if not site:raise LookupError("Site not found")
    if values.name is not None:
        if not values.name.strip():raise ValueError("Site name is empty")
        site.name=values.name.strip()
    if values.active is not None:
        if values.active and site_id!=1 and site.origin not in extra_origins():raise ValueError("Site origin no longer deployment-approved")
        site.active=values.active
    db.commit()
    return site_payload(db,site)

def allowed_request(request):
    origin = request.headers.get("origin")
    if not origin or origin not in trusted_origins(): return False
    host = request.headers.get("host", "").lower()
    hosts={urlsplit(origin).netloc.lower(), "127.0.0.1:18001", "localhost:18001"}
    hosts.update(h.strip().lower() for h in os.getenv("BLOG_VISIT_ANALYTICS_API_HOSTS","").split(",") if re.fullmatch(r"[a-zA-Z0-9.-]+:\d{1,5}",h.strip()))
    if host not in hosts:return False
    if request.headers.get("sec-fetch-site") != "same-origin" or request.headers.get("authorization") or request.headers.get("cookie") or request.headers.get("forwarded") or request.headers.get("x-forwarded-host") or request.query_params: return False
    if request.headers.get("dnt") == "1" or request.headers.get("sec-gpc") == "1": return False
    ua = request.headers.get("user-agent","")[:512]
    return bool(ua) and not BOT.search(ua)

def peer_ip(request):
    try:
        address = ipaddress.ip_address(request.client.host if request.client else "")
        # Trust deployment-configured proxy hops only from local transport.
        trusted = address.is_loopback
        for entry in os.getenv("BLOG_VISIT_ANALYTICS_TRUSTED_PROXY_CIDRS","").split(","):
            if entry.strip():
                try:trusted = trusted or address in ipaddress.ip_network(entry.strip(),strict=True)
                except ValueError:pass
        raw = client_ip(request) if trusted else str(address)
        ip = ipaddress.ip_address(raw)
        if settings.ENVIRONMENT.lower() != "development" and (ip.is_loopback or (trusted and ip==address)): return None
        return ip.compressed
    except ValueError:
        return None

def classes(ua):
    ua = ua.lower()
    device = "tablet" if "ipad" in ua or "tablet" in ua or ("android" in ua and "mobile" not in ua) else "mobile" if "mobile" in ua or "iphone" in ua else "desktop"
    browser = "edge" if "edg/" in ua else "firefox" if "firefox/" in ua or "fxios/" in ua else "safari" if "safari/" in ua and not any(s in ua for s in ("chrome/","crios/","chromium/")) else "chrome" if any(s in ua for s in ("chrome/","crios/","chromium/")) else "other"
    return device, browser

def digest(*parts):
    return hmac.new(settings.SECRET_KEY.encode(), ("visit-v1\0"+"\0".join(parts)).encode(), hashlib.sha256).hexdigest()

def visitor_id(ip,device,browser,when,site_id=1):
    return digest("visitor", china_day(when).isoformat(), ip, device, browser) if site_id==1 else digest("visitor-site",str(site_id),china_day(when).isoformat(),ip,device,browser)

def allow_rate(visitor):
    now=time.monotonic()
    with _rate_lock:
        # Fixed bounded one-minute counters, evict only expired keys.
        while _rate and next(iter(_rate.values()))[0]+_RATE_WINDOW<=now:
            _rate.popitem(last=False)
        if visitor in _rate:
            first,count=_rate[visitor]
            if count>=_RATE_LIMIT:return False
            _rate[visitor]=(first,count+1);return True
        if len(_rate)>=_RATE_MAX_KEYS:return False
        _rate[visitor]=(now,1);return True

def source_host(raw, origin):
    if not raw:return "direct"
    try:
        u=urlsplit(raw if "://" in raw else "https://"+raw)
        if u.scheme not in ("http","https") or u.username or u.password or not u.hostname:return "direct"
        host=u.hostname.rstrip(".").encode("idna").decode("ascii").lower()
        if host==urlsplit(origin).hostname or not DOMAIN.fullmatch(host) or host.endswith((".local",".internal",".localhost",".lan")):return "direct"
        try:ipaddress.ip_address(host);return "direct"
        except ValueError:pass
        return host
    except (ValueError,UnicodeError):return "direct"

_validity_lock=threading.Lock()
_validity=OrderedDict()

def valid_path(db,path,site_id=1):
    if path in FIXED_PAGES:return True
    if site_id!=1:return False
    pagination=PAGINATION.fullmatch(path)
    if pagination:
        page=int(pagination.group(1))
        if page==1:return True
        # Check actual published rows; only paginated list visits use this
        # path, no arbitrary page count or client-provided page size.
        cfg=db.query(SiteConfig.appearance_settings).filter(SiteConfig.is_active.is_(True)).first()
        appearance=cfg[0] if cfg and isinstance(cfg[0],dict) else {}
        layout=appearance.get("layout",{})
        size=layout.get("pageSize",8) if isinstance(layout,dict) else 8
        size=size if type(size) is int and size>0 else 12
        # Cheap candidate count rejects impossible page numbers without storage.
        upper=db.query(MDFile.id).filter(MDFile.is_public.is_(True),MDFile.encrypted.is_not(True)).count()
        if (page-1)*size>=upper:return False
        return sum(1 for _ in published(db))>(page-1)*size
    m=ARTICLE.fullmatch(path)
    if not m:return False
    article_id=int(m.group(1))
    row=db.query(MDFile.id,MDFile.is_public,MDFile.encrypted,MDFile.published,MDFile.created_at,MDFile.updated_at,MDFile.etag,MDFile.object_name).filter(MDFile.id==article_id).first()
    if not row or not row.is_public or row.encrypted or (row.published or row.created_at.date())>date.today():return False
    key=tuple(row)
    now=time.monotonic()
    # Cache only the public/private decision, never raw source. Metadata
    # (including protection flags, object revision) checked every request.
    with _validity_lock:
        old=_validity.get(article_id)
        if old and old[0]==key and old[1]>now:return old[2]
    value=next(published(db,article_id),None) is not None
    with _validity_lock:
        _validity[article_id]=(key,now+15,value)
        _validity.move_to_end(article_id)
        while len(_validity)>1024:_validity.popitem(last=False)
    return value

def read_settings(db,legacy_missing_ok=False,site_id=1):
    try:row=db.get(Settings,site_id)
    except (OperationalError,ProgrammingError) as exc:
        original=getattr(exc,"orig",None)
        args=getattr(original,"args",())
        missing=(args and args[0]==1146 and "visit_analytics_settings" in str(original)) or str(original)=="no such table: visit_analytics_settings"
        if not legacy_missing_ok or not missing:raise
        db.rollback()
        return VisitSettings()
    active=db.get(Site,site_id)
    enabled=bool(row and row.enabled and active and active.active and (site_id==1 or active.origin in extra_origins()))
    return VisitSettings(enabled=enabled,publicEnabled=bool(enabled and row.public_enabled),performanceEnabled=bool(enabled and row.performance_enabled),articlePublicEnabled=bool(site_id==1 and enabled and row.public_enabled and row.article_public_enabled),dashboardEnabled=bool(site_id==1 and enabled and row.public_enabled and row.dashboard_enabled))

def write_settings(db,values,site_id=1):
    site=db.get(Site,site_id)
    if not site:raise LookupError("Site not found")
    if values.enabled and (not site.active or (site_id!=1 and site.origin not in extra_origins())):raise ValueError("Site inactive or origin not approved")
    row=db.get(Settings,site_id)
    if row is None:
        row=Settings(id=site_id,performance_enabled=False,article_public_enabled=False);db.add(row)
    row.enabled=values.enabled;row.public_enabled=bool(values.enabled and values.publicEnabled)
    if values.performanceEnabled is not None:row.performance_enabled=values.performanceEnabled
    if values.articlePublicEnabled is not None:row.article_public_enabled=values.articlePublicEnabled
    row.performance_enabled=bool(row.enabled and row.performance_enabled)
    row.article_public_enabled=bool(site_id==1 and row.enabled and row.public_enabled and row.article_public_enabled)
    if values.dashboardEnabled is not None:row.dashboard_enabled=values.dashboardEnabled
    row.dashboard_enabled=bool(site_id==1 and row.enabled and row.public_enabled and row.dashboard_enabled)
    db.commit()
    return read_settings(db,site_id=site_id)

# Strict coarse labels only. Unrecognized offline database fields (city/ISP,
# malformed region, less common country spelling) are never retained.
_COUNTRY_LABELS=set(("中国 美国 加拿大 墨西哥 巴西 阿根廷 智利 哥伦比亚 秘鲁 乌拉圭 巴拉圭 玻利维亚 厄瓜多尔 委内瑞拉 英国 法国 德国 西班牙 葡萄牙 意大利 荷兰 比利时 卢森堡 爱尔兰 瑞士 奥地利 丹麦 挪威 瑞典 芬兰 冰岛 波兰 捷克 斯洛伐克 匈牙利 罗马尼亚 保加利亚 希腊 乌克兰 白俄罗斯 俄罗斯 爱沙尼亚 拉脱维亚 立陶宛 塞尔维亚 克罗地亚 斯洛文尼亚 阿尔巴尼亚 土耳其 日本 韩国 朝鲜 蒙古 新加坡 马来西亚 泰国 越南 印度尼西亚 菲律宾 印度 巴基斯坦 孟加拉国 尼泊尔 斯里兰卡 缅甸 老挝 柬埔寨 哈萨克斯坦 乌兹别克斯坦 阿联酋 沙特阿拉伯 卡塔尔 以色列 伊朗 伊拉克 约旦 黎巴嫩 阿曼 科威特 澳大利亚 新西兰 南非 埃及 摩洛哥 阿尔及利亚 突尼斯 肯尼亚 尼日利亚 埃塞俄比亚 加纳 坦桑尼亚 乌干达 安哥拉 塞内加尔 喀麦隆 津巴布韦 赞比亚 冰岛 其他 未知 本地网络 海外").split())
def coarse_region(ip):
    locator=get_ip_location_service()
    if locator._get_library() is None:return "未知","未知"
    location=locator._resolve(ip)  # offline, no raw-IP cache
    country,province=to_country_bucket(location),to_province_bucket(location)
    country=country if country in _COUNTRY_LABELS else "未知"
    province=province if province in CHINA_PROVINCES or province in ("未知","本地网络","海外") else "未知"
    return country,province

def collect(db,request,event,when=None):
    now=when or now_utc()
    if not allowed_request(request):return False
    site=resolve_site(db,request.headers.get("origin"))
    if not site:return False
    site_id=site.id
    values=read_settings(db,site_id=site_id)
    if not values.enabled:return False
    ip=peer_ip(request)
    if not ip:return False
    device,browser=classes(request.headers.get("user-agent","")[:512])
    visitor=visitor_id(ip,device,browser,now,site_id)
    if not allow_rate(visitor):return False
    # Row locks preserve idempotent UUID and inactivity-session semantics.
    for attempt in range(2):
        try:
            current=db.execute(select(View).where(View.site_id==site_id,View.id==str(event.viewId if event.kind in ("event","vital") else event.id)).with_for_update()).scalar_one_or_none()
            if current is not None:
                owner=visitor_id(ip,device,browser,current.created_at,site_id)
                if current.visitor!=owner or (event.kind in ("view","engagement") and current.path!=event.path):return False
                if event.kind in ("event","vital"):
                    if now-current.created_at>timedelta(hours=2) or not valid_path(db,current.path,site_id):return False
                    if event.kind=="vital" and not values.performanceEnabled:return False
                    from app.services.visit_analytics_advanced import collect_advanced
                    result=collect_advanced(db,site_id,current,event,now)
                    db.commit();return bool(result)
                if event.kind=="engagement":
                    if now-current.created_at>timedelta(hours=2) or not valid_path(db,current.path,site_id):return False
                    elapsed=max(0,int((now-current.created_at).total_seconds()))
                    seconds=max(current.seconds,min(MAX_SECONDS,event.seconds or 0,elapsed))
                    if seconds>current.seconds:current.seconds=seconds;current.updated_at=now
                    if (event.seconds or 0)>=current.seconds:current.last_active_at=now
                    active=db.execute(select(VisitSession).where(VisitSession.site_id==site_id,VisitSession.visitor==owner).with_for_update()).scalar_one_or_none()
                    if active and active.session==current.session and (event.seconds or 0)>=current.seconds and now-active.last_seen<=timedelta(minutes=30):active.last_seen=max(active.last_seen,now)
                    db.commit()
                return True
            if event.kind!="view" or not valid_path(db,event.path,site_id):return False
            active=db.execute(select(VisitSession).where(VisitSession.site_id==site_id,VisitSession.visitor==visitor).with_for_update()).scalar_one_or_none()
            if active is None:
                active=VisitSession(site_id=site_id,visitor=visitor,session=digest("session",visitor,secrets.token_hex(16)),last_seen=now);db.add(active)
            elif now-active.last_seen>timedelta(minutes=30):
                active.session=digest("session",visitor,secrets.token_hex(16));active.last_seen=now
            else:active.last_seen=max(active.last_seen,now)
            country,province=coarse_region(ip)
            db.add(View(site_id=site_id,id=str(event.id),visitor=visitor,session=active.session,created_at=now,updated_at=now,last_active_at=now,path=event.path,country=country,province=province,
                source=source_host(event.referrer,request.headers["origin"]),device=device,browser=browser,seconds=0))
            db.commit();return True
        except IntegrityError:
            db.rollback()
            if attempt:return False
    return False

class CollectorAccessFilter(logging.Filter):
    def filter(self, record):
        args=record.args
        if isinstance(args,tuple) and len(args)>=3 and isinstance(args[2],str):
            if args[2].split("?",1)[0].rstrip("/")==COLLECT_PATH:return False
        return True

def install_collector_access_filter():
    logger=logging.getLogger("uvicorn.access")
    if not any(isinstance(f,CollectorAccessFilter) for f in logger.filters):
        logger.addFilter(CollectorAccessFilter())

def ensure_schema(engine):
    with engine.begin() as conn:upgrade_core_schema(conn)
    with Session(engine) as db:
        if db.get(Site,1) is None:db.add(Site(id=1,name="Eysnter Blog",origin=main_origin(),active=True))
        db.commit()
    from app.services.visit_analytics_advanced import ensure_advanced_schema
    ensure_advanced_schema(engine)

def purge(db,when=None):
    now=when or now_utc()
    from app.services.visit_analytics_advanced import purge_advanced
    purge_advanced(db,now-timedelta(days=RETENTION_DAYS))
    db.execute(delete(View).where(View.created_at<now-timedelta(days=RETENTION_DAYS)))
    db.execute(delete(VisitSession).where(VisitSession.last_seen<now-timedelta(hours=3)))
    db.commit()

def scheduled_visit_analytics_cleanup():
    from app.core.database import SessionLocal
    with SessionLocal() as db:purge(db)

def window_start(now,days):
    return datetime.combine(china_day(now)-timedelta(days=days-1),datetime.min.time())-timedelta(hours=8)

def summary(db,days=7,public=False,when=None,site_id=1):
    now=when or now_utc();cfg=read_settings(db,site_id=site_id)
    data=dict(**cfg.model_dump(),days=days,timezone="Asia/Shanghai")
    if public and (not cfg.enabled or not cfg.publicEnabled):
        return VisitPublic(**data) if public else VisitSummary(**data)
    start=max(window_start(now,days),now-timedelta(days=RETENTION_DAYS))
    q=db.query(View).filter(View.site_id==site_id,View.created_at>=start,View.created_at<=now)
    count,visitors,sessions,seconds,last=q.with_entities(func.count(View.id),func.count(func.distinct(View.visitor)),func.count(func.distinct(View.session)),func.sum(View.seconds),func.max(View.updated_at)).one()
    data.update(pageviews=count,visitors=visitors,sessions=sessions,averageDuration=round((seconds or 0)/max(count,1),1),through=last.replace(tzinfo=timezone.utc) if last else None)
    if public:return VisitPublic(**data)
    # SQL groups only aggregate day buckets (at most 90), not every raw
    # event. SQLite fixtures and MySQL production use equivalent UTC+8.
    day_expr=func.date(View.created_at,"+8 hours") if db.get_bind().dialect.name=="sqlite" else func.date(func.date_add(View.created_at,text("INTERVAL 8 HOUR")))
    rows=q.with_entities(day_expr,func.count(View.id),func.count(func.distinct(View.visitor)),func.count(func.distinct(View.session))).group_by(day_expr).all()
    buckets={str(d)[:10]:(pv,uv,ss) for d,pv,uv,ss in rows}
    trend=[]
    for offset in range(days):
        d=china_day(now)-timedelta(days=days-offset-1);pv,uv,ss=buckets.get(d.isoformat(),(0,0,0))
        trend.append(dict(date=d.isoformat(),pageviews=pv,visitors=uv,sessions=ss))
    data["trend"]=trend
    for key,column in (("pages",View.path),("sources",View.source),("devices",View.device),("browsers",View.browser),("countries",View.country),("provinces",View.province)):
        data[key]=[dict(name=name,count=n) for name,n in q.with_entities(column,func.count(View.id)).group_by(column).order_by(func.count(View.id).desc(),column.asc()).limit(30)]
    data["geoAvailable"]=get_ip_location_service()._get_library() is not None
    data["online"]=online(db,site_id,when=now)["online"]
    activity=func.coalesce(View.last_active_at,View.updated_at)
    closed=q.with_entities(View.session.label("session"),func.count(View.id).label("views"),func.max(activity).label("last")).group_by(View.session).subquery()
    completed,bounced=db.query(func.count(),func.sum(case((closed.c.views==1,1),else_=0))).filter(closed.c.last<=now-timedelta(minutes=30)).one()
    data["completedSessions"]=completed
    data["bounceRate"]=round(100*(bounced or 0)/completed,1) if completed else None
    ranked=q.with_entities(View.path.label("path"),func.row_number().over(partition_by=View.session,order_by=(View.created_at,View.id)).label("entry"),
        func.row_number().over(partition_by=View.session,order_by=(View.created_at.desc(),View.id.desc())).label("exit"),
        func.lag(View.path).over(partition_by=View.session,order_by=(View.created_at,View.id)).label("prev")).subquery()
    for key,col in (("entries",ranked.c.entry),("exits",ranked.c.exit)):
        data[key]=[dict(name=name,count=n) for name,n in db.query(ranked.c.path,func.count()).filter(col==1).group_by(ranked.c.path).order_by(func.count().desc(),ranked.c.path).limit(30)]
    data["pathTransitions"]=[dict(from_=a,to=b,count=n) for a,b,n in db.query(ranked.c.prev,ranked.c.path,func.count()).filter(ranked.c.prev.is_not(None),ranked.c.prev!=ranked.c.path).group_by(ranked.c.prev,ranked.c.path).order_by(func.count().desc(),ranked.c.prev,ranked.c.path).limit(30)]
    data["articles"]=article_ranking(db,q,site_id=site_id)
    return VisitSummary(**data)







def article_ranking(db,query,site_id=1,ids=None,include_title=True):
    if site_id!=1:return []
    groups=query.with_entities(View.path,func.count(View.id),func.count(func.distinct(View.visitor)))
    if ids is not None:
        paths=[f"/posts/article-{i}/" for i in ids]
        groups=groups.filter(View.path.in_(paths))
    else:groups=groups.filter(View.path.like("/posts/article-%/"))
    ranked=groups.group_by(View.path).order_by(func.count(View.id).desc(),View.path).limit(120).all()
    by_path={path:(pv,uv) for path,pv,uv in ranked}
    candidates=paths if ids is not None else [r[0] for r in ranked]
    result=[]
    for path in candidates:
        match=ARTICLE.fullmatch(path)
        if not match:continue
        article_id=int(match.group(1))
        if not valid_path(db,path,site_id=1):continue
        pv,uv=by_path.get(path,(0,0))
        row=dict(id=article_id,path=path,pageviews=pv,visitors=uv)
        if include_title:
            title=db.query(MDFile.title).filter(MDFile.id==article_id,MDFile.is_public.is_(True),MDFile.encrypted.is_not(True)).scalar()
            if title is None:continue
            row["title"]=title
        result.append(row)
        if len(result)>=30:break
    return result

def public_articles(db,ids=None,when=None,site_id=1):
    cfg=read_settings(db,site_id=site_id)
    result=dict(enabled=cfg.enabled,publicEnabled=cfg.publicEnabled,articlePublicEnabled=cfg.articlePublicEnabled,days=30)
    if site_id!=1 or not cfg.articlePublicEnabled:return VisitPublicArticles(**result)
    now=when or now_utc()
    query=db.query(View).filter(View.site_id==1,View.created_at>=window_start(now,30),View.created_at<=now)
    return VisitPublicArticles(**result,articles=article_ranking(db,query,ids=ids,include_title=False))

def online(db,site_id=1,when=None):
    now=when or now_utc()
    cfg=read_settings(db,site_id=site_id)
    value=db.query(func.count(func.distinct(View.visitor))).filter(View.site_id==site_id,View.last_active_at>=now-timedelta(seconds=120),View.last_active_at<=now).scalar() if cfg.enabled else 0
    return {"online":value or 0,"asOf":now.replace(tzinfo=timezone.utc)}


