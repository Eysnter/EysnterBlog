"""Authenticated advanced analytics settings and aggregate reports."""
from typing import Literal
from fastapi import APIRouter,Depends,HTTPException,Query,Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.api.deps import get_current_active_superuser
from app.core.database import get_db
from app.models.visit_analytics import VisitAnalyticsSite
from app.schemas.visit_analytics_advanced import EventKeys,FunnelInput
from app.services import visit_analytics_advanced as service

router=APIRouter(dependencies=[Depends(get_current_active_superuser)])
NO_STORE={"Cache-Control":"no-store"}

def check_site(db,site_id,*,lock=False):
    statement=select(VisitAnalyticsSite).where(VisitAnalyticsSite.id==site_id)
    if lock:statement=statement.with_for_update()
    if db.scalar(statement) is None:raise HTTPException(404,"Analytics site not found")

def validate_days(days):
    if days not in (7,30,90):raise HTTPException(422,"Invalid period")

def validate_funnel(db,site_id,values):
    from app.services.visit_analytics import valid_path
    keys=set(service.read_event_keys(db,site_id))
    for step in values.steps:
        if step.kind=="event" and step.key not in keys:raise HTTPException(422,"Event is not enabled")
        if step.kind=="path" and not valid_path(db,step.key,site_id):raise HTTPException(422,"Path is not public")

@router.get("/sites/{site_id}/event-keys")
def get_event_keys(site_id:int,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE);check_site(db,site_id)
    return {"keys":service.read_event_keys(db,site_id)}

@router.put("/sites/{site_id}/event-keys")
def put_event_keys(site_id:int,values:EventKeys,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE);check_site(db,site_id,lock=True)
    return {"keys":service.write_event_keys(db,site_id,values.keys)}

@router.get("/sites/{site_id}/events")
def events(site_id:int,response:Response,days:int=Query(30),db:Session=Depends(get_db)):
    response.headers.update(NO_STORE);check_site(db,site_id);validate_days(days)
    return service.events_report(db,site_id,days)

@router.get("/sites/{site_id}/funnels")
def funnels(site_id:int,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE);check_site(db,site_id)
    return {"funnels":service.list_funnels(db,site_id)}

@router.post("/sites/{site_id}/funnels")
def add_funnel(site_id:int,values:FunnelInput,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE);check_site(db,site_id,lock=True);validate_funnel(db,site_id,values)
    try:return service.save_funnel(db,site_id,values)
    except ValueError:raise HTTPException(422,"Funnel limit reached")

@router.put("/sites/{site_id}/funnels/{funnel_id}")
def update_funnel(site_id:int,funnel_id:int,values:FunnelInput,response:Response,db:Session=Depends(get_db)):
    response.headers.update(NO_STORE);check_site(db,site_id,lock=True)
    row=service.get_funnel(db,site_id,funnel_id)
    if row is None:raise HTTPException(404,"Funnel not found")
    validate_funnel(db,site_id,values)
    return service.save_funnel(db,site_id,values,row)

@router.delete("/sites/{site_id}/funnels/{funnel_id}",status_code=204,response_class=Response)
def delete_funnel(site_id:int,funnel_id:int,db:Session=Depends(get_db)):
    check_site(db,site_id,lock=True)
    row=service.get_funnel(db,site_id,funnel_id)
    if row is None:raise HTTPException(404,"Funnel not found")
    db.delete(row);db.commit()
    return Response(status_code=204,headers=NO_STORE)

@router.get("/sites/{site_id}/funnels/{funnel_id}/report")
def report(site_id:int,funnel_id:int,response:Response,days:int=Query(30),db:Session=Depends(get_db)):
    response.headers.update(NO_STORE);check_site(db,site_id);validate_days(days)
    row=service.get_funnel(db,site_id,funnel_id)
    if row is None:raise HTTPException(404,"Funnel not found")
    return service.funnel_report(db,site_id,row.steps,days)

@router.get("/sites/{site_id}/performance")
def performance(site_id:int,response:Response,days:int=Query(30),db:Session=Depends(get_db)):
    response.headers.update(NO_STORE);check_site(db,site_id);validate_days(days)
    return service.performance_report(db,site_id,days)
