"""Site-scoped events, funnel steps and metric reports. No raw visit rows leave SQL."""
from datetime import timedelta
from math import ceil
from sqlalchemy import and_, delete, func, select
from app.models.visit_analytics import VisitAnalyticsView as View
from app.models.visit_analytics_advanced import (
    VisitAnalyticsEventKey as EventKey,VisitAnalyticsEvent as Event,
    VisitAnalyticsVital as Vital,VisitAnalyticsFunnel as Funnel,
)

TABLES=(EventKey.__table__,Event.__table__,Vital.__table__,Funnel.__table__)
def ensure_advanced_schema(engine):
    for table in TABLES:table.create(engine,checkfirst=True)

def purge_advanced(db,cutoff):
    db.execute(delete(Event).where(Event.created_at<cutoff))
    db.execute(delete(Vital).where(Vital.created_at<cutoff))

def read_event_keys(db,site_id):
    return list(db.scalars(select(EventKey.key).where(EventKey.site_id==site_id).order_by(EventKey.key)).all())

def write_event_keys(db,site_id,keys):
    existing=set(read_event_keys(db,site_id))
    wanted=set(keys)
    if existing-wanted:
        db.execute(delete(EventKey).where(EventKey.site_id==site_id,EventKey.key.in_(existing-wanted)))
    for key in wanted-existing:db.add(EventKey(site_id=site_id,key=key))
    db.commit()
    return read_event_keys(db,site_id)

def collect_advanced(db,site_id,view,packet,when):
    # The core collector has already verified site, visitor, public path, age,
    # performance permission and rate. The view is held with a row lock.
    view_id=str(packet.viewId)
    if view.site_id!=site_id or view.id!=view_id:return False
    if packet.kind=="event":
        if db.get(EventKey,(site_id,packet.key)) is None:return False
        event_id=str(packet.id)
        existing=db.get(Event,(site_id,event_id))
        if existing is not None:return existing.view_id==view_id and existing.key==packet.key
        # Additional cap per view prevents repeat-click inflation/storage abuse.
        n=db.scalar(select(func.count()).select_from(Event).where(Event.site_id==site_id,Event.view_id==view_id))
        if n>=64:return False
        db.add(Event(site_id=site_id,id=event_id,view_id=view_id,key=packet.key,created_at=when))
        return True
    row=db.get(Vital,(site_id,view_id,packet.key))
    if row is None:
        db.add(Vital(site_id=site_id,view_id=view_id,key=packet.key,value=packet.value,created_at=view.created_at))
    else:row.value=packet.value
    return True

def report_window(days,when=None):
    from app.services.visit_analytics import window_start,now_utc,RETENTION_DAYS
    now=when or now_utc()
    return max(window_start(now,days),now-timedelta(days=RETENTION_DAYS)),now

def events_report(db,site_id,days,when=None):
    start,end=report_window(days,when)
    rows=db.execute(select(Event.key,func.count(Event.id),func.count(func.distinct(View.session)))
      .join(View,and_(View.site_id==Event.site_id,View.id==Event.view_id))
      .where(Event.site_id==site_id,Event.created_at>=start,Event.created_at<=end)
      .group_by(Event.key).order_by(func.count(Event.id).desc(),Event.key).limit(100)).all()
    return {"events":[{"key":key,"count":count,"sessions":sessions} for key,count,sessions in rows]}

def funnel_data(row):
    return {"id":row.id,"name":row.name,"steps":row.steps}

def list_funnels(db,site_id):
    return [funnel_data(row) for row in db.scalars(select(Funnel).where(Funnel.site_id==site_id).order_by(Funnel.id)).all()]

def get_funnel(db,site_id,funnel_id):
    return db.scalar(select(Funnel).where(Funnel.site_id==site_id,Funnel.id==funnel_id))

def save_funnel(db,site_id,values,row=None):
    if row is None:
        n=db.scalar(select(func.count()).select_from(Funnel).where(Funnel.site_id==site_id))
        if n>=20:raise ValueError("Funnel limit reached")
        row=Funnel(site_id=site_id,name=values.name,steps=[]);db.add(row)
    row.name=values.name;row.steps=[step.model_dump() for step in values.steps]
    db.commit();db.refresh(row)
    return funnel_data(row)

def funnel_report(db,site_id,steps,days,when=None):
    start,end=report_window(days,when)
    # Each successive CTE includes only sessions reaching the prior step and
    # selects the earliest qualifying timestamp strictly after it. SQL groups
    # by session internally, so neither session IDs nor individual rows escape.
    previous=None
    ctes=[]
    for idx,step in enumerate(steps):
        if step["kind"]=="event":
            time=Event.created_at
            statement=select(View.session.label("session_key"),func.min(time).label("reached")).select_from(Event).join(View,and_(View.site_id==Event.site_id,View.id==Event.view_id)).where(Event.site_id==site_id,Event.key==step["key"])
        else:
            time=View.created_at
            statement=select(View.session.label("session_key"),func.min(time).label("reached")).select_from(View).where(View.site_id==site_id,View.path==step["key"])
        statement=statement.where(time>=start,time<=end)
        if previous is not None:statement=statement.join(previous,and_(View.session==previous.c.session_key,time>previous.c.reached))
        previous=statement.group_by(View.session).cte("step_"+str(idx))
        ctes.append(previous)
    counts=[int(db.scalar(select(func.count()).select_from(cte)) or 0) for cte in ctes]
    converted=counts[-1] if counts else 0
    return {"steps":[{**step,"count":n} for step,n in zip(steps,counts)],"converted":converted,
            "rate":round(converted*100/counts[0],2) if counts and counts[0] else 0}

def performance_report(db,site_id,days,when=None):
    from app.schemas.visit_analytics_advanced import VITAL_LIMITS
    start,end=report_window(days,when)
    metrics=[]
    for key in VITAL_LIMITS:
        where=(Vital.site_id==site_id,Vital.key==key,Vital.created_at>=start,Vital.created_at<=end)
        count=int(db.scalar(select(func.count()).select_from(Vital).where(*where)) or 0)
        def percentile(p):
            if not count:return None
            value=db.scalar(select(Vital.value).where(*where).order_by(Vital.value).offset(ceil(count*p)-1).limit(1))
            return round(float(value),3) if value is not None else None
        metrics.append({"key":key,"count":count,"p50":percentile(.5),"p75":percentile(.75)})
    return {"metrics":metrics}
