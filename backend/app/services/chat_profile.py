from datetime import timedelta, datetime
from sqlalchemy import func, case, extract, or_
from sqlalchemy.orm import aliased
from app.models.chat import ChatIdentity, ChatMessage, ChatReaction, ChatAttachment, ChatMessageAttachment
from app.models.chat_profile import ChatProfile
from app.services.chat_service import ChatError, serialize_identity, serialize_message, utcnow

def profile_row(db, identity_id, create=False):
    row=db.query(ChatProfile).filter_by(identity_id=identity_id).first()
    if not row and create:
        row=ChatProfile(identity_id=identity_id)
        db.add(row)
        db.flush()
    return row

def profile_data(db, identity):
    p=profile_row(db,identity.id)
    return {"identity":serialize_identity(identity), "status":p.status if p else "", "bio":p.bio if p else "",
            "availability":p.availability if p else "online", "badge":p.badge if p else "",
            "badge_color":p.badge_color if p else "mint"}

def date_bounds(days):
    end=utcnow().date()+timedelta(days=1)
    start=end-timedelta(days=days)
    return start,datetime.combine(start,datetime.min.time()),datetime.combine(end,datetime.min.time())

def room_stats(db,room_id,days,identity_id=None):
    start,lo,hi=date_bounds(days)
    m=ChatMessage
    q=db.query(m).filter(m.room_id==room_id,m.retracted_at.is_(None),m.created_at>=lo,m.created_at<hi)
    if identity_id is not None:q=q.filter(m.identity_id==identity_id)
    values=q.with_entities(func.count(m.id),func.coalesce(func.sum((func.char_length(m.text) if db.bind.dialect.name=="mysql" else func.length(m.text))),0),
        func.coalesce(func.sum(case((m.attachment_id.is_not(None),1),else_=0)),0),
        func.coalesce(func.sum(case((m.reply_to_id.is_not(None),1),else_=0)),0),
        func.count(func.distinct(m.identity_id))).one()
    # A legacy pointer may duplicate the first linked attachment; count each image once.
    msg_ids=q.with_entities(m.id).subquery()
    images=db.query(func.count(func.distinct(ChatAttachment.id))).filter(ChatAttachment.room_id==room_id,ChatAttachment.kind=="image",or_(
        ChatAttachment.id.in_(db.query(m.attachment_id).filter(m.id.in_(db.query(msg_ids.c.id)),m.attachment_id.is_not(None))),
        ChatAttachment.id.in_(db.query(ChatMessageAttachment.attachment_id).filter(ChatMessageAttachment.message_id.in_(db.query(msg_ids.c.id)))))).scalar()
    daily={str(day):n for day,n in q.with_entities(func.date(m.created_at),func.count(m.id)).group_by(func.date(m.created_at))}
    hourly={int(h):n for h,n in q.with_entities(extract("hour",m.created_at),func.count(m.id)).group_by(extract("hour",m.created_at))}
    reaction=db.query(ChatReaction).join(m,ChatReaction.message_id==m.id).filter(
        m.room_id==room_id,m.retracted_at.is_(None),ChatReaction.created_at>=lo,ChatReaction.created_at<hi)
    target=aliased(m)
    received=db.query(func.count(m.id)).join(target,m.reply_to_id==target.id).filter(
        m.room_id==room_id,target.room_id==room_id,m.retracted_at.is_(None),target.retracted_at.is_(None),
        m.created_at>=lo,m.created_at<hi)
    if identity_id is not None:
        given=reaction.filter(ChatReaction.identity_id==identity_id).count()
        reactions_received=reaction.filter(m.identity_id==identity_id).count()
        received=received.filter(target.identity_id==identity_id)
    else:given=reactions_received=reaction.count()
    result={"messages":values[0],"characters":values[1],"images":images,"replies_sent":values[3],
      "active_users":values[4],"reactions_given":given,"reactions_received":reactions_received,
      "replies_received":received.scalar(),"active_days":len(daily),
      "timeline":[{"date":str(start+timedelta(days=i)),"messages":daily.get(str(start+timedelta(days=i)),0)} for i in range(days)],
      "hours":[{"hour":h,"messages":hourly.get(h,0)} for h in range(24)],"timezone":"UTC"}
    if identity_id is None:
        result["leaders"]=[{"identity":serialize_identity(row),"messages":n} for iid,n in q.with_entities(m.identity_id,func.count(m.id)).group_by(m.identity_id).order_by(func.count(m.id).desc(),m.identity_id).limit(10) if (row:=db.get(ChatIdentity,iid))]
    return result

def own_records(db,room_id,identity_id,before=None,limit=20):
    q=db.query(ChatMessage).filter_by(room_id=room_id,identity_id=identity_id).filter(ChatMessage.retracted_at.is_(None))
    if before:q=q.filter(ChatMessage.id<before)
    rows=q.order_by(ChatMessage.id.desc()).limit(limit+1).all()
    page=rows[:limit]
    return {"items":[serialize_message(db,m,identity_id) for m in page],"next_before":page[-1].id if len(rows)>limit else None}



