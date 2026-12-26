"""Additive chat interaction models and policy-preserving message operations."""
from __future__ import annotations
import re
from sqlalchemy import inspect,text,func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.models.chat import (
    ChatMessage,ChatIdentity,ChatAttachment,ChatMessageAttachment,ChatMention,ChatReadReceipt,
    ChatFavorite,ChatPoll,ChatPollOption,ChatPollVote,
)
from app.models.base import Base

NEW_MODELS=(ChatMessageAttachment,ChatMention,ChatReadReceipt,ChatFavorite,ChatPoll,ChatPollOption,ChatPollVote)
_COLUMNS={
 "chat_messages":{"edited_at":"DATETIME NULL","thread_root_id":"INTEGER NULL","format":"VARCHAR(20) NOT NULL DEFAULT 'plain'"},
 "chat_attachments":{"kind":"VARCHAR(20) NOT NULL DEFAULT 'image'","name":"VARCHAR(160) NULL","duration_ms":"INTEGER NULL"},
}

def ensure_chat_extension_schema(bind):
    """Works after old core schema exists, preserving legacy rows and old attachment pointers."""
    Base.metadata.create_all(bind=bind,tables=[m.__table__ for m in NEW_MODELS])
    def upgrade(c):
        for table,defs in _COLUMNS.items():
            existing={col["name"] for col in inspect(c).get_columns(table)}
            for col,ddl in defs.items():
                if col not in existing:c.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))
        if not any(x.get("name")=="ix_chat_messages_thread_root_id" for x in inspect(c).get_indexes("chat_messages")):
            c.execute(text("CREATE INDEX ix_chat_messages_thread_root_id ON chat_messages (thread_root_id)"))
    if hasattr(bind,"connect"):
        with bind.begin() as conn:upgrade(conn)
    else:upgrade(bind)

def _svc():
    from app.services import chat_service as s
    return s

def _message(db,room,message_id,allow_retracted=False):
    s=_svc();row=db.get(ChatMessage,message_id,populate_existing=True)
    if not row or row.room_id!=room.id or (row.retracted_at and not allow_retracted):
        raise s.ChatError("message_not_found","消息不存在或已撤回",404)
    return row

def _positive_unique(values,limit,label):
    s=_svc()
    if len(values)>limit or any(type(x) is not int or x<=0 for x in values):
        raise s.ChatError("invalid_"+label,"所选项目不正确",422)
    return list(dict.fromkeys(values))

def attachment_rows(db,message):
    linked=db.query(ChatMessageAttachment).filter_by(message_id=message.id).order_by(ChatMessageAttachment.position.asc()).all()
    ids=[x.attachment_id for x in linked]
    if message.attachment_id and message.attachment_id not in ids:ids.insert(0,message.attachment_id)
    return [r for i in ids if (r:=db.get(ChatAttachment,i)) and r.room_id==message.room_id]

def mention_ids(db,message_id):
    return [r[0] for r in db.query(ChatMention.identity_id).filter_by(message_id=message_id).order_by(ChatMention.id).all()]

def validate_mentions(db,room,ids):
    s=_svc();ids=_positive_unique(ids,10,"mentions")
    if not ids:return []
    present={r[0] for r in db.query(ChatMessage.identity_id).filter(ChatMessage.room_id==room.id,ChatMessage.identity_id.in_(ids)).distinct()}
    present.update(p["id"] for p in s.chat_hub.presence(room.id)["items"])
    for i in ids:
        identity=db.get(ChatIdentity,i)
        if not identity or not identity.is_active or i not in present:
            raise s.ChatError("invalid_mention","只能提及当前房间成员",422)
    return ids

def set_mentions(db,row,ids):
    db.query(ChatMention).filter_by(message_id=row.id).delete(synchronize_session=False)
    db.add_all([ChatMention(message_id=row.id,identity_id=i) for i in ids])

def prepare_message(db,identity,room,payload):
    s=_svc();ids=_positive_unique(payload.attachment_ids or [],4,"attachments")
    if payload.attachment_id and payload.attachment_id not in ids:
        if ids:raise s.ChatError("attachment_conflict","附件字段不一致",422)
        ids=[payload.attachment_id]
    if ids and not s.get_settings(db).allow_uploads:raise s.ChatError("uploads_disabled","附件上传已关闭",403)
    for i in ids:
        row=db.get(ChatAttachment,i)
        if not row or row.identity_id!=identity.id or row.room_id!=room.id:
            raise s.ChatError("invalid_attachment","无权使用该附件",403)
        if row.created_at<s.utcnow()-s.timedelta(days=1):raise s.ChatError("attachment_expired","上传已过期，请重新选择",422)
        if db.query(ChatMessage.id).filter_by(attachment_id=i).first() or db.query(ChatMessageAttachment.id).filter_by(attachment_id=i).first():
            raise s.ChatError("attachment_in_use","该附件已发送",409)
    root_id=payload.thread_root_id
    if root_id:
        root=_message(db,room,root_id)
        if root.thread_root_id:raise s.ChatError("invalid_thread","请选择线程根消息",422)
        if payload.reply_to_id:
            reply=_message(db,room,payload.reply_to_id)
            if reply.id!=root_id and reply.thread_root_id!=root_id:
                raise s.ChatError("invalid_thread_reply","只能回复当前线程内消息",422)
    ids_mention=validate_mentions(db,room,payload.mention_ids)
    poll=payload.poll
    if poll:
        question=s._clean(poll.question,200)
        options=[s._clean(x,120) for x in poll.options]
        if not question or any(not x for x in options) or len(set(x.casefold() for x in options))!=len(options):
            raise s.ChatError("invalid_poll","投票问题和选项须非空且不重复",422)
        poll=(question,options,poll.multiple)
    return ids,ids_mention,root_id,poll

def persist_message_extras(db,row,attachments,mentions,poll):
    db.add_all([ChatMessageAttachment(message_id=row.id,attachment_id=i,position=n) for n,i in enumerate(attachments)])
    set_mentions(db,row,mentions)
    if poll:
        question,options,multiple=poll
        p=ChatPoll(message_id=row.id,question=question,multiple=multiple);db.add(p);db.flush()
        db.add_all([ChatPollOption(poll_id=p.id,text=x,position=n) for n,x in enumerate(options)])

def poll_summary(db,message_id,viewer_id=None):
    p=db.query(ChatPoll).filter_by(message_id=message_id).first()
    if not p:return None
    options=db.query(ChatPollOption).filter_by(poll_id=p.id).order_by(ChatPollOption.position).all()
    counts=dict(db.query(ChatPollVote.option_id,func.count(ChatPollVote.id)).filter_by(poll_id=p.id).group_by(ChatPollVote.option_id).all())
    voted={x[0] for x in db.query(ChatPollVote.option_id).filter_by(poll_id=p.id,identity_id=viewer_id).all()} if viewer_id else set()
    voters=db.query(ChatPollVote.identity_id).filter_by(poll_id=p.id).distinct().count()
    return dict(id=p.id,question=p.question,multiple=bool(p.multiple),closed=bool(p.closed_at),
        options=[{"id":o.id,"text":o.text,"count":counts.get(o.id,0),**({"active":o.id in voted} if viewer_id else {})} for o in options],voter_count=voters)

def message_extras(db,row,viewer_id=None):
    s=_svc()
    attachments=[] if row.retracted_at else [s.serialize_attachment(a) for a in attachment_rows(db,row)]
    thread_count=db.query(ChatMessage.id).filter(ChatMessage.thread_root_id==row.id,ChatMessage.room_id==row.room_id,ChatMessage.retracted_at.is_(None)).count()
    favorite=bool(viewer_id and db.query(ChatFavorite.id).filter_by(message_id=row.id,identity_id=viewer_id).first() and not row.retracted_at)
    return dict(edited_at=s.iso(row.edited_at),thread_root_id=row.thread_root_id,thread_reply_count=thread_count,
        format=row.format or "plain",attachments=attachments,mention_ids=[] if row.retracted_at else mention_ids(db,row.id),
        poll=None if row.retracted_at else poll_summary(db,row.id,viewer_id),**({"favorite":favorite} if viewer_id else {}))

def edit_message(db,identity,room,message_id,payload):
    s=_svc();cfg=s.check_chat_access(db,identity,room,True);row=_message(db,room,message_id)
    if row.identity_id!=identity.id or row.source!="local":raise s.ChatError("forbidden","只能编辑自己的本地消息",403)
    if identity.role!="admin" and row.created_at<s.utcnow()-s.timedelta(minutes=30):raise s.ChatError("edit_expired","发送超过30分钟，无法编辑",409)
    value=s._clean(payload.text,min(2000,max(1,cfg.max_message_length or 1000)))
    if not value and not attachment_rows(db,row) and not poll_summary(db,row.id):
        raise s.ChatError("empty_message","消息不能为空",422)
    fmt=payload.format or row.format or "plain"
    ids=validate_mentions(db,room,payload.mention_ids) if payload.mention_ids is not None else mention_ids(db,row.id)
    if row.text==value and row.format==fmt and ids==mention_ids(db,row.id):return s.serialize_message(db,row,identity.id),False
    s.rate_limit(f"edit:{identity.id}",12,60)
    row.text=value;row.edited_at=s.utcnow();row.format=fmt;set_mentions(db,row,ids)
    queued=False
    if row.bridge_opt_in:
        try:
            db.flush()
            with db.begin_nested():
                from app.services.chat_matrix import enqueue_local_edit
                queued=enqueue_local_edit(db,row)
        except Exception:queued=False
    db.commit();db.refresh(row)
    return {**s.serialize_message(db,row,identity.id),"bridge_edit_queued":queued},True

def _paginate(db,q,viewer_id,before,limit):
    s=_svc();limit=min(100,max(1,limit))
    if before:q=q.filter(ChatMessage.id<before)
    entries=q.order_by(ChatMessage.id.desc()).limit(limit+1).all();more=len(entries)>limit;page=list(reversed(entries[:limit]))
    return dict(items=[s.serialize_message(db,r,viewer_id) for r in page],next_before=page[0].id if more and page else None,has_more=more)

def thread_history(db,identity,room,root_id,before=None,limit=50):
    s=_svc();s.check_chat_access(db,identity,room);root=_message(db,room,root_id,True)
    if root.thread_root_id:raise s.ChatError("invalid_thread","请选择线程根消息",422)
    q=db.query(ChatMessage).filter_by(room_id=room.id,thread_root_id=root_id)
    viewer=identity.id if identity else None
    return {"root":s.serialize_message(db,root,viewer),**_paginate(db,q,viewer,before,limit)}

def single_message(db,identity,room,message_id):
    s=_svc();s.check_chat_access(db,identity,room);return s.serialize_message(db,_message(db,room,message_id,True),identity.id if identity else None)

def vote_poll(db,identity,room,message_id,values):
    s=_svc();s.check_chat_access(db,identity,room,True);_message(db,room,message_id)
    p=db.query(ChatPoll).filter_by(message_id=message_id).with_for_update().first()
    if not p or p.closed_at:raise s.ChatError("poll_closed","投票不存在或已关闭",409)
    ids=_positive_unique(values,6,"poll")
    valid={x[0] for x in db.query(ChatPollOption.id).filter_by(poll_id=p.id).all()}
    if not set(ids)<=valid or (not p.multiple and len(ids)>1):raise s.ChatError("invalid_vote","无效投票选项",422)
    prior={x[0] for x in db.query(ChatPollVote.option_id).filter_by(poll_id=p.id,identity_id=identity.id).all()}
    if prior!=set(ids):
        s.rate_limit(f"poll_vote:{identity.id}",20,60)
        db.query(ChatPollVote).filter_by(poll_id=p.id,identity_id=identity.id).delete(synchronize_session=False)
        db.add_all([ChatPollVote(poll_id=p.id,option_id=i,identity_id=identity.id) for i in ids])
        db.commit()
    return poll_summary(db,message_id,identity.id)

def close_poll(db,identity,room,message_id):
    s=_svc();s.check_chat_access(db,identity,room,True);msg=_message(db,room,message_id)
    if msg.identity_id!=identity.id and identity.role!="admin":raise s.ChatError("forbidden","仅发起人或管理员可关闭投票",403)
    p=db.query(ChatPoll).filter_by(message_id=message_id).with_for_update().first()
    if not p:raise s.ChatError("poll_not_found","投票不存在",404)
    if not p.closed_at:p.closed_at=s.utcnow();db.commit()
    return poll_summary(db,message_id,identity.id)

def read_receipts(db,identity,room):
    s=_svc();s.check_chat_access(db,identity,room);rows=db.query(ChatReadReceipt).filter_by(room_id=room.id).limit(256).all()
    own=next((r.message_id for r in rows if r.identity_id==identity.id),0)
    if not own:
        item=db.query(ChatReadReceipt).filter_by(room_id=room.id,identity_id=identity.id).first();own=item.message_id if item else 0
    unread=db.query(ChatMessage.id).filter(ChatMessage.room_id==room.id,ChatMessage.id>own,ChatMessage.identity_id!=identity.id,ChatMessage.retracted_at.is_(None)).count()
    return dict(items=[dict(identity_id=r.identity_id,message_id=r.message_id,read_at=s.iso(r.updated_at)) for r in rows],my_message_id=own,unread_count=unread)

def mark_read(db,identity,room,message_id):
    s=_svc();s.check_chat_access(db,identity,room);_message(db,room,message_id,True)
    row=db.query(ChatReadReceipt).filter_by(room_id=room.id,identity_id=identity.id).with_for_update().first()
    if not row:
        row=ChatReadReceipt(room_id=room.id,identity_id=identity.id,message_id=message_id);db.add(row)
        try:db.commit();db.refresh(row)
        except IntegrityError:
            db.rollback();row=db.query(ChatReadReceipt).filter_by(room_id=room.id,identity_id=identity.id).with_for_update().first()
    if row.message_id<message_id:
        row.message_id=message_id;db.commit()
    return dict(room_id=room.id,identity_id=identity.id,message_id=row.message_id,read_at=s.iso(row.updated_at))

def set_favorite(db,identity,room,message_id,active):
    s=_svc();s.check_chat_access(db,identity,room);_message(db,room,message_id,not active)
    row=db.query(ChatFavorite).filter_by(message_id=message_id,identity_id=identity.id).first()
    if bool(row)!=active:
        s.rate_limit(f"favorite:{identity.id}",40,60)
        if active:db.add(ChatFavorite(message_id=message_id,identity_id=identity.id))
        elif row:db.delete(row)
        try:db.commit()
        except IntegrityError:db.rollback()
    return dict(message_id=message_id,active=active)

def favorites(db,identity,room,before=None,limit=50):
    s=_svc();s.check_chat_access(db,identity,room)
    q=db.query(ChatMessage).join(ChatFavorite,ChatFavorite.message_id==ChatMessage.id).filter(ChatFavorite.identity_id==identity.id,ChatMessage.room_id==room.id,ChatMessage.retracted_at.is_(None))
    return _paginate(db,q,identity.id,before,limit)

def mentions(db,identity,room,before=None,limit=50):
    s=_svc();s.check_chat_access(db,identity,room)
    q=db.query(ChatMessage).join(ChatMention,ChatMention.message_id==ChatMessage.id).filter(ChatMention.identity_id==identity.id,ChatMessage.room_id==room.id,ChatMessage.retracted_at.is_(None))
    return _paginate(db,q,identity.id,before,limit)

def pins(db,identity,room):
    s=_svc();s.check_chat_access(db,identity,room)
    rows=db.query(ChatMessage).filter(ChatMessage.room_id==room.id,ChatMessage.is_pinned.is_(True),ChatMessage.retracted_at.is_(None)).order_by(ChatMessage.id.desc()).limit(100)
    return {"items":[s.serialize_message(db,r,identity.id if identity else None) for r in rows]}

def pin_message(db,identity,room,message_id,active):
    s=_svc();s.check_chat_access(db,identity,room)
    if identity.role!="admin":raise s.ChatError("forbidden","仅管理员可以设置房间置顶",403)
    row=_message(db,room,message_id)
    row.is_pinned=active;db.commit();db.refresh(row)
    return s.serialize_message(db,row,identity.id)
