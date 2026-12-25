"""First-party analytics routes. Collector accepts only tiny JSON; no auth cookies."""
import json
from fastapi import APIRouter, Depends, Request, Response, HTTPException, Query
from starlette.concurrency import run_in_threadpool
from sqlalchemy.orm import Session
from typing import Literal
from app.api.deps import get_current_active_superuser
from app.core.database import get_db
from app.schemas.visit_analytics import VisitEvent, VisitSettings, VisitSettingsUpdate, VisitPublic, VisitSummary, VisitSite, VisitSiteCreate, VisitSiteUpdate, VisitPublicArticles
from app.schemas.visit_analytics_advanced import AdvancedVisitPacket
from app.services import visit_analytics as service

router=APIRouter()
NO_STORE={"Cache-Control":"no-store"}

@router.post("/collect",status_code=204,response_class=Response)
async def collect(request:Request,db:Session=Depends(get_db)):
    # Reject/ignore before body parsing; never expose invalid input in errors.
    if not service.allowed_request(request):return Response(status_code=204,headers=NO_STORE)
    if request.headers.get("content-type","").split(";")[0].strip().lower()!="application/json":
        return Response(status_code=415,headers=NO_STORE)
    body=bytearray()
    try:
        async for chunk in request.stream():
            body.extend(chunk)
            if len(body)>4096:return Response(status_code=413,headers=NO_STORE)
        payload=json.loads(body)
        event=(AdvancedVisitPacket if isinstance(payload,dict) and payload.get("kind") in ("event","vital") else VisitEvent).model_validate(payload)
        await run_in_threadpool(service.collect,db,request,event)
    except (ValueError,TypeError,UnicodeError):
        return Response(status_code=400,headers=NO_STORE)
    except Exception:
        db.rollback()
        return Response(status_code=503,headers=NO_STORE)
    return Response(status_code=204,headers=NO_STORE)

def require_site(db,site_id):
    if not service.site_exists(db,site_id):raise HTTPException(404,"Site not found")

@router.get("/sites",response_model=list[VisitSite],dependencies=[Depends(get_current_active_superuser)])
def sites(response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    return service.list_sites(db)

@router.post("/sites",response_model=VisitSite,dependencies=[Depends(get_current_active_superuser)])
def create_site(values:VisitSiteCreate,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    try:return service.create_site(db,values)
    except ValueError:raise HTTPException(422,"Unapproved or duplicate site")

@router.patch("/sites/{site_id}",response_model=VisitSite,dependencies=[Depends(get_current_active_superuser)])
def update_site(site_id:int,values:VisitSiteUpdate,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    try:return service.update_site(db,site_id,values)
    except LookupError:raise HTTPException(404,"Site not found")
    except ValueError:raise HTTPException(422,"Invalid site settings")

@router.get("/settings",response_model=VisitSettings,dependencies=[Depends(get_current_active_superuser)])
def get_settings(response:Response,siteId:int=Query(1,ge=1),db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    require_site(db,siteId)
    return service.read_settings(db,site_id=siteId)

@router.patch("/settings",response_model=VisitSettings,dependencies=[Depends(get_current_active_superuser)])
def set_settings(values:VisitSettingsUpdate,response:Response,siteId:int=Query(1,ge=1),db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    require_site(db,siteId)
    try:return service.write_settings(db,values,site_id=siteId)
    except ValueError:raise HTTPException(422,"Site inactive or unapproved")

@router.get("/summary",response_model=VisitSummary,dependencies=[Depends(get_current_active_superuser)])
def summary(response:Response,days:int=Query(7),siteId:int=Query(1,ge=1),db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    require_site(db,siteId)
    if days not in (7,30,90):raise HTTPException(422,"Invalid period")
    return service.summary(db,days,site_id=siteId)

@router.get("/online",dependencies=[Depends(get_current_active_superuser)])
def online(response:Response,siteId:int=Query(1,ge=1),db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    require_site(db,siteId)
    return service.online(db,siteId)
def public_site(db,request,explicit=False):
    origin=request.headers.get("origin")
    if origin is None and not explicit:return 1
    site=service.resolve_site(db,origin)
    if not site:raise HTTPException(404,"Site unavailable")
    return site.id

@router.get("/public/config")
def public_config(request:Request,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    site_id=public_site(db,request,explicit=True)
    cfg=service.read_settings(db,site_id=site_id)
    from app.services.visit_analytics_advanced import read_event_keys
    return {**cfg.model_dump(),"eventKeys":read_event_keys(db,site_id) if cfg.enabled else []}

@router.get("/public",response_model=VisitPublic)
def public_summary(request:Request,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    return service.summary(db,30,public=True,site_id=public_site(db,request))

@router.get("/public/dashboard")
def public_dashboard(request:Request,response:Response,days:int=Query(30),db:Session=Depends(get_db)):
    from app.services.public_visit_dashboard import report
    response.headers.update(NO_STORE)
    if days not in (7,30,90):raise HTTPException(422,"Invalid period")
    return report(db,days,site_id=public_site(db,request))

@router.get("/public/articles",response_model=VisitPublicArticles)
def public_articles(request:Request,response:Response,ids:str|None=Query(None,max_length=350),db:Session=Depends(get_db)):
    response.headers.update(NO_STORE)
    site_id=public_site(db,request)
    if site_id!=1:raise HTTPException(404,"Article statistics unavailable")
    requested=None
    if ids is not None:
        import re
        parts=ids.split(",")
        if len(parts)>30 or any(not re.fullmatch(r"[1-9][0-9]{0,9}",p) for p in parts):raise HTTPException(422,"Invalid article ids")
        requested=list(dict.fromkeys(int(p) for p in parts))
    return service.public_articles(db,ids=requested,site_id=site_id)

