"""Matrix standard event relations, authenticated media and per-actor provenance."""
from __future__ import annotations
import asyncio
from datetime import datetime,timedelta,timezone
from uuid import uuid4,uuid5,NAMESPACE_URL
from contextlib import asynccontextmanager
from urllib.parse import quote
from app.models.chat import ChatIdentity,ChatMessage,ChatRoom,ChatSettings,ChatAttachment,ChatMessageAttachment,ChatReaction,ChatMention,ChatReadReceipt
from app.models.chat_matrix import ChatMatrixAccount,ChatMatrixActor,ChatMatrixEventMap,ChatMatrixOutbox,ChatMatrixRelation,ChatMatrixAction
from app.services import chat_matrix_identity as identity_tools

EMOJI={"👍","❤️","😂","🎉","😮","😢","👀"}
MEDIA_TYPES={"m.image":"image","m.sticker":"sticker","m.audio":"audio","m.video":"video","m.file":"file"}
MEDIA_MIME={"image":{"image/jpeg","image/png","image/webp","image/gif","image/avif"},"sticker":{"image/jpeg","image/png","image/webp","image/gif","image/avif"},"audio":{"audio/wav","audio/x-wav","audio/webm","audio/mp4","video/mp4"},"video":{"video/webm","video/mp4"},"file":{"text/plain","text/markdown","text/csv","application/json","application/pdf","application/octet-stream"}}
TXN_FIELD="org.eysnter.chat.txn"


def mx():
    from app.services import chat_matrix
    return chat_matrix


def relation(db,state,room_id,remote,event_id):
    return db.query(ChatMatrixRelation).filter_by(generation=state.generation,room_id=room_id,matrix_room_id=remote,event_id=event_id).first()


def target_mapping(db,state,room_id,remote,event_id):
    if not isinstance(event_id,str) or not mx().EVENT_PATTERN.fullmatch(event_id):return None
    mapping=mx().event_mapping(db,state,room_id,remote,event_id)
    if mapping and not mapping.redacted:return mapping.local_message_id
    other=relation(db,state,room_id,remote,event_id)
    if other and not other.redacted and other.kind in ("media","edit"):return other.target_message_id
    return None


def sender_details(db,state,identity_id):
    a=identity_tools.account_for_identity(db,state,identity_id)
    if a:return (a.matrix_user_id,a.id,a.generation) if identity_tools.account_token(a) else None
    return state.bot_user_id,None,None


def matching_sender(db,state,identity_id,expected):
    current=sender_details(db,state,identity_id)
    if expected and expected!=current[0]:return None
    return current


@asynccontextmanager
async def delivery_client(db,state,bot_client,job,client_factory=None):
    # Old queued records (before d8) use the original configured bot, never a new personal account.
    expected=job.sender_user_id or state.bot_user_id
    if not job.account_id:
        if expected!=state.bot_user_id:raise mx().MatrixError("delivery_identity_unavailable",403)
        yield bot_client;return
    account=db.get(ChatMatrixAccount,job.account_id,populate_existing=True)
    token=identity_tools.account_token(account)
    if not account or not account.active or not token or account.generation!=job.account_generation or account.homeserver!=state.homeserver or account.matrix_user_id!=expected:
        raise mx().MatrixError("delivery_identity_unavailable",403)
    maker=client_factory or mx().MatrixClient
    async with maker(state.homeserver,token) as client:
        if (await client.whoami()).get("user_id")!=expected:raise mx().MatrixError("delivery_identity_mismatch",403)
        joined=(await client.request("GET","/_matrix/client/v3/joined_rooms")).get("joined_rooms",[])
        if not isinstance(joined,list) or job.matrix_room_id not in joined:raise mx().MatrixError("account_not_joined",403)
        yield client


def attachment_ids(db,message):
    ids=[row.attachment_id for row in db.query(ChatMessageAttachment).filter_by(message_id=message.id).order_by(ChatMessageAttachment.position).all()]
    if message.attachment_id and message.attachment_id not in ids:ids.insert(0,message.attachment_id)
    return ids[:8]


def action(db,state,message,identity_id,remote,kind,payload,sender=None):
    delivery=sender or sender_details(db,state,identity_id)
    if not delivery:return False
    actor,account_id,generation=delivery
    db.add(ChatMatrixAction(generation=state.generation,room_id=message.room_id,matrix_room_id=remote,message_id=message.id,identity_id=identity_id,kind=kind,payload=payload,sender_user_id=actor,account_id=account_id,account_generation=generation,txn_id="eysnter-"+uuid4().hex));return True


def enqueue_attachment_parts(db,state,message,remote,delivery):
    for aid in attachment_ids(db,message)[1:]:action(db,state,message,message.identity_id,remote,"media",{"attachment_id":aid},delivery)


def enqueue_edit(db,state,message,remote):
    mapping=mx().message_mapping(db,state,message.id)
    primary=db.query(ChatMatrixOutbox).filter_by(generation=state.generation,local_message_id=message.id,kind="send").first()
    if primary and primary.state=="pending" and not primary.attempts:return True  # send reads current text
    expected=mapping.sender_user_id if mapping else primary.sender_user_id if primary else None
    if not mapping and not primary:return False
    delivery=matching_sender(db,state,message.identity_id,expected or state.bot_user_id)
    return action(db,state,message,message.identity_id,remote,"edit",{"text":message.text or ""},delivery) if delivery else False


def enqueue_reaction(db,state,message,identity,emoji,active,remote):
    if emoji not in EMOJI:return False
    deliver=sender_details(db,state,identity.id)
    if not deliver or not deliver[1]:return False  # shared account cannot represent multiple users' individual reactions
    if active:
        existing=db.query(ChatMatrixRelation).filter_by(generation=state.generation,target_message_id=message.id,identity_id=identity.id,kind="reaction_out",emoji=emoji,redacted=False).first()
        if existing:return True
        pending=db.query(ChatMatrixAction).filter_by(generation=state.generation,message_id=message.id,identity_id=identity.id,kind="reaction",state="pending").all()
        if any(j.payload.get("emoji")==emoji for j in pending):return True
        return action(db,state,message,identity.id,remote,"reaction",{"emoji":emoji},deliver)
    pending=db.query(ChatMatrixAction).filter_by(generation=state.generation,message_id=message.id,identity_id=identity.id,kind="reaction",state="pending").all()
    for row in pending:
        if row.payload.get("emoji")==emoji and not row.attempts:row.state="cancelled";row.error="reaction_removed"
    current=db.query(ChatMatrixRelation).filter_by(generation=state.generation,target_message_id=message.id,identity_id=identity.id,kind="reaction_out",emoji=emoji,redacted=False).all()
    queued=False
    for item in current:
        if item.sender_user_id==deliver[0]:
            deletes=db.query(ChatMatrixAction).filter_by(generation=state.generation,message_id=message.id,identity_id=identity.id,kind="redact_relation",state="pending").all()
            if any(j.payload.get("event_id")==item.event_id for j in deletes):queued=True
            else:queued=action(db,state,message,identity.id,remote,"redact_relation",{"event_id":item.event_id},deliver) or queued
    return queued or bool(pending)


def enqueue_media_redactions(db,state,message,remote):
    for job in db.query(ChatMatrixAction).filter(ChatMatrixAction.generation==state.generation,ChatMatrixAction.message_id==message.id,ChatMatrixAction.state=="pending",ChatMatrixAction.kind.in_(["media","edit"])).all():
        if not job.attempts:job.state="cancelled";job.error="withdrawn_before_delivery"
    queued=False
    for row in db.query(ChatMatrixRelation).filter(ChatMatrixRelation.generation==state.generation,ChatMatrixRelation.target_message_id==message.id,ChatMatrixRelation.kind.in_(["media_out","edit_out"]),ChatMatrixRelation.redacted.is_(False)).all():
        delivery=matching_sender(db,state,message.identity_id,row.sender_user_id)
        if delivery:queued=action(db,state,message,message.identity_id,remote,"redact_relation",{"event_id":row.event_id},delivery) or queued
    return queued


def reply_event(db,state,message):
    if not message.reply_to_id:return None
    mapping=mx().message_mapping(db,state,message.reply_to_id)
    return mapping.matrix_event_id if mapping and not mapping.redacted and mapping.room_id==message.room_id else None


def mention_content(db,state,message):
    found=[]
    for row in db.query(ChatMention).filter_by(message_id=message.id).limit(20):
        account=identity_tools.account_for_identity(db,state,row.identity_id)
        actor=db.query(ChatMatrixActor).filter_by(identity_id=row.identity_id,trusted_relay=False).first()
        user=account.matrix_user_id if account else actor.sender_user_id if actor else None
        if user and user not in found and user!=state.bot_user_id:found.append(user)
    return {"m.mentions":{"user_ids":found}} if found else {}


def outgoing_text(db,state,message,identity,user,job,body=None):
    text=message.text or "" if body is None else body
    content=identity_tools.shared_content(state,identity,text) if user==state.bot_user_id else {"msgtype":"m.text","body":text}
    reply=reply_event(db,state,message)
    if reply:content["m.relates_to"]={"m.in_reply_to":{"event_id":reply}}
    elif message.reply_to_id:content["body"]="[回复本站消息]\n"+content["body"]
    content.update(mention_content(db,state,message));content[TXN_FIELD]={"txn":job.txn_id}
    return content


async def outgoing_media(db,state,message,identity,user,job,client,attachment_id,caption):
    content=outgoing_text(db,state,message,identity,user,job,caption or "")
    item=db.get(ChatAttachment,attachment_id)
    if not item or item.room_id!=message.room_id or item.identity_id!=message.identity_id or item.kind not in MEDIA_MIME:
        content["body"]+="\n[附件不可用]";return content,"m.room.message"
    payload=job.media_payload if isinstance(job,ChatMatrixOutbox) else (job.payload or {}).get("media_payload")
    kind=item.kind
    if not payload:
        try:
            from app.services.chat_service import attachment_path
            from app.services.chat_media import validate_media
            limit=5*1024*1024 if kind in ("image","sticker","file") else 12*1024*1024
            path=attachment_path(item.storage_key)
            if not path.is_file() or item.size>limit or path.stat().st_size!=item.size:raise ValueError("invalid_media_file")
            with path.open("rb") as fp:raw=fp.read(limit+1)
            validated=validate_media(raw,item.name,kind)
            if len(validated.body)>limit or validated.mime not in MEDIA_MIME[kind]:raise ValueError("invalid_media_type")
            response=await client.upload(validated.body,validated.mime,item.name or ("attachment."+validated.extension))
            uri=response.get("content_uri")
            if not mx().media_path(uri):raise mx().MatrixError("media_upload_invalid")
            payload={"url":uri,"info":{"mimetype":validated.mime,"size":len(validated.body)}}
            if validated.width and validated.height:payload["info"].update(w=validated.width,h=validated.height)
            if validated.duration_ms:payload["info"]["duration"]=validated.duration_ms
            if isinstance(job,ChatMatrixOutbox):job.media_payload=payload
            else:job.payload={**job.payload,"media_payload":payload}
            db.commit()  # avoid duplicate media upload on send retry
        except mx().MatrixError:raise
        except Exception:
            content["body"]+="\n[附件未能安全转发]";return content,"m.room.message"
    event_type="m.sticker" if kind=="sticker" else "m.room.message"
    content["msgtype"]={"image":"m.image","sticker":"m.image","audio":"m.audio","video":"m.video","file":"m.file"}[kind]
    content.update(payload);content["filename"]=item.name or "attachment"
    if not caption and user!=state.bot_user_id:content["body"]=content["filename"]
    return content,event_type


async def import_media(db,state,client,identity,room,kind,content,staged):
    if not client or not mx().media_path(content.get("url")) or content.get("file"):return None
    try:
        limit=5*1024*1024 if kind in ("image","sticker","file") else 12*1024*1024
        info=content.get("info") if isinstance(content.get("info"),dict) else {}
        if type(info.get("size")) is int and not 0<info["size"]<=limit:return None
        raw,mime=await client.download(content["url"],limit)
        if mime not in MEDIA_MIME[kind]:return None
        filename=content.get("filename") or content.get("body") or "matrix attachment"
        from app.services.chat_service import store_inbound_attachment,attachment_path
        with db.begin_nested():
            item=store_inbound_attachment(db,identity,room,raw,filename if isinstance(filename,str) else "matrix attachment",kind)
            staged.append(attachment_path(item.storage_key))
        return item
    except Exception:return None


def read_mentions(db,state,message,content):
    data=content.get("m.mentions")
    if not isinstance(data,dict) or not isinstance(data.get("user_ids"),list):return
    seen=set()
    for user in data["user_ids"][:20]:
        if not isinstance(user,str):continue
        account=db.query(ChatMatrixAccount).filter_by(homeserver=state.homeserver,matrix_user_id=user,active=True).first()
        if account and account.identity_id not in seen:
            seen.add(account.identity_id);db.add(ChatMention(message_id=message.id,identity_id=account.identity_id))
    # Never turn remote @room/body text into a privileged local all-users mention.


def update_receipts(db,state,room,remote,info):
    ephemeral=info.get("ephemeral",{});events=ephemeral.get("events",[]) if isinstance(ephemeral,dict) else []
    if not isinstance(events,list):return
    for event in events:
        if not isinstance(event,dict) or event.get("type")!="m.receipt" or not isinstance(event.get("content"),dict):continue
        for eid,data in list(event["content"].items())[:100]:
            mid=target_mapping(db,state,room,remote,eid)
            reads=data.get("m.read") if isinstance(data,dict) else None
            if not mid or not isinstance(reads,dict):continue
            for sender in list(reads)[:100]:
                if sender==state.bot_user_id:continue
                account=db.query(ChatMatrixAccount).filter_by(homeserver=state.homeserver,matrix_user_id=sender,active=True).first()
                actor=db.query(ChatMatrixActor).filter_by(sender_user_id=sender,trusted_relay=False).first()
                identity_id=account.identity_id if account else actor.identity_id if actor else None
                if not identity_id:continue
                receipt=db.query(ChatReadReceipt).filter_by(room_id=room,identity_id=identity_id).first()
                if receipt:receipt.message_id=max(receipt.message_id,mid)
                else:db.add(ChatReadReceipt(room_id=room,identity_id=identity_id,message_id=mid));db.flush()


async def apply_events(db,state,ready,result,client,staged):
    notifications=[];seen_sender={};media_count=0;avatar_count=0
    rooms=result.get("rooms",{});joined=rooms.get("join",{}) if isinstance(rooms,dict) else {}
    if not isinstance(joined,dict):return notifications
    settings=db.query(ChatSettings).first();max_length=min(mx().MAX_BODY,max(1,settings.max_message_length or 1000)) if settings else mx().MAX_BODY
    for mapping in ready:
        local=mapping["room_id"];remote=mapping["matrix_room_id"]
        if not mx().room_eligible(db,local):continue
        info=joined.get(remote)
        if not isinstance(info,dict):continue
        timeline=info.get("timeline",{});events=timeline.get("events",[]) if isinstance(timeline,dict) else []
        state_events=info.get("state",{});state_events=state_events.get("events",[]) if isinstance(state_events,dict) else []
        if not isinstance(events,list):continue
        profiles={}
        for member in [*(state_events if isinstance(state_events,list) else []),*events]:
            if isinstance(member,dict) and member.get("type")=="m.room.member" and member.get("sender")==member.get("state_key") and isinstance(member.get("content"),dict) and member["content"].get("membership")=="join":profiles[member["sender"]]=member["content"]
        for event in events[-250:]:
            if not isinstance(event,dict):continue
            eid=event.get("event_id");sender=event.get("sender");kind=event.get("type");content=event.get("content")
            if not isinstance(eid,str) or not mx().EVENT_PATTERN.fullmatch(eid) or not isinstance(sender,str) or not sender.startswith("@") or not mx().ID_PATTERN.fullmatch(sender) or sender==state.bot_user_id or not isinstance(content,dict):continue
            if mx().event_mapping(db,state,local,remote,eid) or relation(db,state,local,remote,eid):continue
            marker=content.get(TXN_FIELD)
            if isinstance(marker,dict) and isinstance(marker.get("txn"),str):
                job=db.query(ChatMatrixOutbox).filter_by(generation=state.generation,room_id=local,matrix_room_id=remote,txn_id=marker["txn"],sender_user_id=sender).first()
                if job and job.kind=="send" and job.attempts:
                    original=mx().message_mapping(db,state,job.local_message_id)
                    if not original:db.add(ChatMatrixEventMap(generation=state.generation,room_id=local,matrix_room_id=remote,matrix_event_id=eid,local_message_id=job.local_message_id,direction="outgoing",sender_user_id=sender));db.flush()
                    job.state="sent";job.error=None;continue
                action_row=db.query(ChatMatrixAction).filter_by(generation=state.generation,room_id=local,matrix_room_id=remote,txn_id=marker["txn"],sender_user_id=sender).first()
                if action_row and action_row.attempts:
                    db.add(ChatMatrixRelation(generation=state.generation,room_id=local,matrix_room_id=remote,event_id=eid,target_message_id=action_row.message_id,identity_id=action_row.identity_id,sender_user_id=sender,kind=action_row.kind+"_out",emoji=action_row.payload.get("emoji")));action_row.state="sent";db.flush();continue
            if kind=="m.room.redaction":
                target=content.get("redacts") or event.get("redacts")
                if not isinstance(target,str) or not mx().EVENT_PATTERN.fullmatch(target):continue
                secondary=relation(db,state,local,remote,target)
                if secondary:
                    if not secondary.redacted:
                        secondary.redacted=True
                        if secondary.kind in ("reaction","reaction_out") and secondary.identity_id and secondary.target_message_id:
                            active=db.query(ChatMatrixRelation).filter_by(generation=state.generation,target_message_id=secondary.target_message_id,identity_id=secondary.identity_id,emoji=secondary.emoji,redacted=False).filter(ChatMatrixRelation.id!=secondary.id).first()
                            if not active:db.query(ChatReaction).filter_by(message_id=secondary.target_message_id,identity_id=secondary.identity_id,emoji=secondary.emoji).delete(synchronize_session=False)
                            notifications.append((local,secondary.target_message_id,"reaction"))
                    continue
                existing=mx().event_mapping(db,state,local,remote,target)
                if existing:
                    if not existing.redacted:
                        existing.redacted=True;msg=db.get(ChatMessage,existing.local_message_id) if existing.local_message_id else None
                        if msg and msg.room_id==local and not msg.retracted_at:msg.retracted_at=datetime.utcnow();msg.is_pinned=False;notifications.append((local,msg.id,"retract"))
                else:db.add(ChatMatrixEventMap(generation=state.generation,room_id=local,matrix_room_id=remote,matrix_event_id=target,direction="incoming",redacted=True));db.flush()
                continue
            if settings and not settings.allow_guest_write:continue
            if kind not in ("m.room.message","m.sticker","m.reaction") or (isinstance(event.get("unsigned"),dict) and event["unsigned"].get("redacted_because")):continue
            rel=content.get("m.relates_to");rel=rel if isinstance(rel,dict) else {}
            msgtype=content.get("msgtype");media_kind="sticker" if kind=="m.sticker" else MEDIA_TYPES.get(msgtype)
            effective=content.get("m.new_content") if rel.get("rel_type")=="m.replace" else content
            if not isinstance(effective,dict):continue
            actor_info=identity_tools.relay_info(state,sender,effective,profiles.get(sender))
            if kind=="m.reaction":
                target=target_mapping(db,state,local,remote,rel.get("event_id"));emoji=rel.get("key")
                if rel.get("rel_type")!="m.annotation" or not target or emoji not in EMOJI:continue
                message=db.get(ChatMessage,target)
                if not message or message.retracted_at:continue
                identity,actor=identity_tools.external_actor(db,state,sender,actor_info)
                if mx().identity_blocked(db,identity,local):continue
                prior=db.query(ChatReaction).filter_by(message_id=target,identity_id=identity.id,emoji=emoji).first()
                if not prior:db.add(ChatReaction(message_id=target,identity_id=identity.id,emoji=emoji))
                db.add(ChatMatrixRelation(generation=state.generation,room_id=local,matrix_room_id=remote,event_id=eid,target_message_id=target,identity_id=identity.id,sender_user_id=sender,kind="reaction",emoji=emoji));db.flush();notifications.append((local,target,"reaction"));continue
            if rel.get("rel_type")=="m.replace":
                old=mx().event_mapping(db,state,local,remote,rel.get("event_id")) if isinstance(rel.get("event_id"),str) else None
                if not old or old.redacted or not old.local_message_id or old.sender_user_id!=sender or (old.actor_key and old.actor_key!=actor_info["key"]):continue
                message=db.get(ChatMessage,old.local_message_id);body=mx().clean_text(actor_info["body"],max_length)
                if not message or message.retracted_at or not body:continue
                stamp=event.get("origin_server_ts");stamp=stamp if type(stamp) is int and 0<stamp<=int(datetime.now(timezone.utc).timestamp()*1000)+300000 else int(datetime.now(timezone.utc).timestamp()*1000)
                if old.edited_event_ts and stamp<=int(old.edited_event_ts):continue
                message.text=body;message.edited_at=datetime.utcnow();old.edited_event_ts=str(stamp)
                db.add(ChatMatrixRelation(generation=state.generation,room_id=local,matrix_room_id=remote,event_id=eid,target_message_id=message.id,sender_user_id=sender,kind="edit"));db.flush();notifications.append((local,message.id,"edit"));continue
            if rel.get("rel_type") not in (None,"m.thread"):continue
            if not media_kind and msgtype not in ("m.text","m.notice","m.emote"):continue
            if media_kind and not (mx().media_path(content.get("url")) or isinstance(content.get("file"),dict)):continue
            # Strip Matrix plain fallback quote only for actual reply relation.
            reply=rel.get("m.in_reply_to");reply_id=target_mapping(db,state,local,remote,reply.get("event_id")) if isinstance(reply,dict) else None
            body=actor_info["body"]
            if isinstance(reply,dict) and isinstance(body,str):
                import re
                body=re.sub(r"^(?:>[^\n]*\n)+\n", "",body,count=1)
            body=mx().clean_text(body,max_length) or ""
            if not body and not media_kind:continue
            rate=(remote,actor_info["key"]);seen_sender[rate]=seen_sender.get(rate,0)+1
            if seen_sender[rate]>15:continue
            identity,actor=identity_tools.external_actor(db,state,sender,actor_info)
            if mx().identity_blocked(db,identity,local):continue
            if avatar_count<8 and actor_info.get("avatar") and actor.avatar_ref!=actor_info["avatar"]:
                await identity_tools.update_avatar(client,actor,actor_info);avatar_count+=1
            client_id=str(uuid5(NAMESPACE_URL,"eysnter-matrix-event:"+state.homeserver+":"+remote+":"+eid))
            message=db.query(ChatMessage).filter_by(identity_id=identity.id,client_id=client_id).first()
            if not message:
                attach=None
                if media_kind:
                    if media_count<4:
                        media_count+=1;attach=await import_media(db,state,client,identity,db.get(ChatRoom,local),media_kind,content,staged)
                    if not attach:body=(body+"\n" if body else "")+"[Matrix 附件无法安全导入]"
                message=ChatMessage(room_id=local,identity_id=identity.id,client_id=client_id,text=body,attachment_id=attach.id if attach else None,reply_to_id=reply_id,source="matrix",bridge_opt_in=False,format="plain")
                db.add(message);db.flush()
                if attach:db.add(ChatMessageAttachment(message_id=message.id,attachment_id=attach.id,position=0))
                read_mentions(db,state,message,content);notifications.append((local,message.id,"message"))
            if message.room_id!=local:continue
            db.add(ChatMatrixEventMap(generation=state.generation,room_id=local,matrix_room_id=remote,matrix_event_id=eid,local_message_id=message.id,direction="incoming",sender_user_id=sender,actor_key=actor_info["key"]));db.flush()
        update_receipts(db,state,local,remote,info)
    return notifications


async def drain_actions(db,state,bot_client,ready,client_factory=None):
    remote_rooms={m["room_id"]:m["matrix_room_id"] for m in ready}
    jobs=db.query(ChatMatrixAction).filter_by(generation=state.generation,state="pending").filter(ChatMatrixAction.next_attempt_at<=datetime.utcnow()).order_by(ChatMatrixAction.id).limit(4).all()
    for job in jobs:
        db.refresh(job)
        if job.state!="pending":continue
        message=db.get(ChatMessage,job.message_id);identity=db.get(ChatIdentity,job.identity_id)
        if not message or message.room_id!=job.room_id or not identity or identity.source!="local" or not mx().room_eligible(db,job.room_id) or not mx().chat_enabled(db):
            job.state="cancelled";job.error="message_or_room_unavailable";db.commit();continue
        if remote_rooms.get(job.room_id)!=job.matrix_room_id:
            job.error="room_not_public_joined_or_encrypted";job.next_attempt_at=datetime.utcnow()+timedelta(seconds=60);db.commit();continue
        original=mx().message_mapping(db,state,message.id)
        if job.kind!="redact_relation" and (not original or original.redacted):
            job.next_attempt_at=datetime.utcnow()+timedelta(seconds=15);db.commit();continue
        if job.kind in ("edit","media","reaction","receipt") and message.retracted_at:
            job.state="cancelled";job.error="message_withdrawn";db.commit();continue
        if job.kind=="reaction" and not db.query(ChatReaction).filter_by(message_id=message.id,identity_id=identity.id,emoji=job.payload.get("emoji")).first():
            job.state="cancelled";job.error="delivery_unknown" if job.attempts else "reaction_removed";db.commit();continue
        job.attempts+=1;db.commit()
        try:
            async with delivery_client(db,state,bot_client,job,client_factory) as client:
                if not await client.room_ready(job.matrix_room_id,bool(state.allow_invite_rooms)):raise mx().MatrixError("room_not_public_joined_or_encrypted")
                if not mx().room_eligible(db,job.room_id) or not mx().chat_enabled(db):raise mx().MatrixError("message_or_room_unavailable",403)
                if job.kind=="redact_relation":
                    target=relation(db,state,job.room_id,job.matrix_room_id,job.payload.get("event_id"))
                    if not target or target.redacted:job.state="sent";job.error=None;db.commit();continue
                    if target.sender_user_id!=job.sender_user_id:raise mx().MatrixError("delivery_identity_mismatch",403)
                    response=await client.redact(job.matrix_room_id,target.event_id,job.txn_id);target.redacted=True
                elif job.kind=="receipt":
                    await client.request("POST",f"/_matrix/client/v3/rooms/{quote(job.matrix_room_id,safe='')}/receipt/m.read/{quote(original.matrix_event_id,safe='')}",body={})
                    job.state="sent";job.error=None;db.commit();continue
                else:
                    event_type="m.room.message"
                    if job.kind=="edit":
                        new=outgoing_text(db,state,message,identity,job.sender_user_id,job,job.payload.get("text") or "")
                        content={"msgtype":"m.text","body":"* "+new["body"],"m.new_content":new,"m.relates_to":{"rel_type":"m.replace","event_id":original.matrix_event_id},TXN_FIELD:{"txn":job.txn_id}}
                    elif job.kind=="reaction":
                        event_type="m.reaction";content={"m.relates_to":{"rel_type":"m.annotation","event_id":original.matrix_event_id,"key":job.payload["emoji"]},TXN_FIELD:{"txn":job.txn_id}}
                    elif job.kind=="media":
                        content,event_type=await outgoing_media(db,state,message,identity,job.sender_user_id,job,client,job.payload.get("attachment_id"),"")
                    else:raise mx().MatrixError("unsupported_event",400)
                    old_payload=(job.payload or {}).get("event_payload")
                    if old_payload:content,event_type=old_payload["content"],old_payload["event_type"]
                    else:job.payload={**job.payload,"event_payload":{"content":content,"event_type":event_type}};db.commit()
                    response=await client.send_event(job.matrix_room_id,job.txn_id,content,event_type)
                eid=response.get("event_id")
                if not isinstance(eid,str) or not mx().EVENT_PATTERN.fullmatch(eid):raise mx().MatrixError("event_id_missing")
                if job.kind!="redact_relation" and not relation(db,state,job.room_id,job.matrix_room_id,eid):
                    db.add(ChatMatrixRelation(generation=state.generation,room_id=job.room_id,matrix_room_id=job.matrix_room_id,event_id=eid,target_message_id=message.id,identity_id=identity.id,sender_user_id=job.sender_user_id,kind=job.kind+"_out",emoji=job.payload.get("emoji")));db.flush()
                    db.refresh(message)
                    removed=job.kind=="reaction" and not db.query(ChatReaction).filter_by(message_id=message.id,identity_id=identity.id,emoji=job.payload.get("emoji")).first()
                    if message.retracted_at or removed:
                        action(db,state,message,identity.id,job.matrix_room_id,"redact_relation",{"event_id":eid},(job.sender_user_id,job.account_id,job.account_generation))
                job.state="sent";job.error=None;db.commit()
        except mx().MatrixError as exc:
            mx().update_failure(job,exc);db.commit()
