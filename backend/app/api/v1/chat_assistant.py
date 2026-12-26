"""Opt-in assistant: explicit prompts only, no automatic chat-history export."""
from __future__ import annotations
import asyncio
from datetime import datetime, timedelta
from typing import Literal
from fastapi import APIRouter, Depends, Request, Query, Response, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, update
from sqlalchemy.orm import Session
from app.api.deps import get_db, get_current_active_superuser
from app.api.v1.chat_public import ChatRoute, validate_origin, actor
from app.models.chat import ChatRoom, ChatIdentity
from app.models.chat_assistant import ChatAssistantConfig, ChatAssistantTask
from app.schemas.ai import AIProvider, AIChatRequest, AIMessage, MessageRole
from app.services.chat_service import ChatError, get_room, check_chat_access, rate_limit, utcnow, get_settings
from app.services.ai_service import AIServiceFactory

router = APIRouter(prefix="/public/chat/assistant", route_class=ChatRoute, dependencies=[Depends(validate_origin)])
admin_router = APIRouter(prefix="/assistant", route_class=ChatRoute, dependencies=[Depends(get_current_active_superuser)])
_running: dict[int, asyncio.Task] = {}


class AssistantConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    enabled: bool = False
    allow_guests: bool = False
    name: str = Field(default="小岛助手", min_length=1, max_length=40)
    instructions: str = Field(default="用友好、简洁的中文答复。", max_length=2000)
    provider: Literal["glm","deepseek"] = "glm"
    model: str = Field(default="", max_length=100)
    room_ids: list[int] = Field(default_factory=list, max_length=20)
    daily_limit: int = Field(default=20, ge=1, le=100)
    max_tokens: int = Field(default=400, ge=64, le=1000)
    revision: int | None = None


class Ask(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    room_id: int = Field(gt=0)
    prompt: str = Field(min_length=1,max_length=1000)
    consent: Literal[True]


class Preview(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    prompt: str = Field(min_length=1,max_length=1000)
    consent: Literal[True]


def available_provider(cfg):
    if cfg.provider not in ('glm','deepseek'): return False
    try:
        service = AIServiceFactory.get_service(AIProvider(cfg.provider))
        return bool(service.is_available()) and (not cfg.model or cfg.model in {m.model for m in service.get_model_info()})
    except (ValueError, RuntimeError):
        return False


async def run_provider(cfg, prompt):
    request = AIChatRequest(provider=AIProvider(cfg.provider),model=cfg.model or None,
        messages=[AIMessage(role=MessageRole.SYSTEM,content=cfg.instructions),
                  AIMessage(role=MessageRole.USER,content=prompt)],
        max_tokens=cfg.max_tokens, temperature=0.6)
    return await AIServiceFactory.get_service(AIProvider(cfg.provider)).chat(request)


def config(db, lock=False):
    query=db.query(ChatAssistantConfig).filter(ChatAssistantConfig.id==1)
    row=(query.with_for_update().populate_existing() if lock else query).first()
    if row is None:
        row=ChatAssistantConfig(id=1)
        db.add(row);db.commit();db.refresh(row)
        if lock:return config(db,True)
    return row


def cfg_dict(row):
    return {key:getattr(row,key) for key in ("enabled","allow_guests","name","instructions","provider","model","room_ids","daily_limit","max_tokens","revision")}


def room_allowed(row, room):
    return bool(row.enabled and room.is_active and room.is_public and room.id in row.room_ids)


def ledger(db):
    since=utcnow().replace(hour=0,minute=0,second=0,microsecond=0)
    return db.query(ChatAssistantTask).filter(ChatAssistantTask.created_at>=since)


def task_json(task, include_answer=False):
    value={"id":task.id,"room_id":task.room_id,"status":task.status,"model":task.model,
           "provider":task.provider,"created_at":task.created_at.isoformat()+"Z",
           "input_tokens":task.input_tokens,"output_tokens":task.output_tokens}
    if include_answer:value["answer"]=task.answer if task.created_at>=utcnow()-timedelta(hours=24) else None
    return value


def usage_int(value):
    return value if type(value) is int and 0<=value<=10_000_000 else None


async def execute(db, prompt, identity_id=None, room_id=None):
    if not prompt.strip(): raise ChatError("empty_prompt","问题不能为空",422)
    # Start a fresh transaction before locking the singleton. Locking reads
    # make quota admissions current even under MySQL REPEATABLE READ.
    db.rollback()
    synced=config(db,True)
    if room_id is not None:
        room=get_room(db,room_id)
        identity=db.get(ChatIdentity,identity_id,populate_existing=True)
        if not identity:raise ChatError("assistant_disabled","聊天身份已失效",403)
        check_chat_access(db,identity,room,write=True)
        if not room_allowed(synced,room) or (identity.role!="admin" and not synced.allow_guests):
            raise ChatError("assistant_disabled","本房间未开放 AI 助手",403)
    if not available_provider(synced):raise ChatError("assistant_unavailable","尚未配置可用的 AI 服务",503)
    if len(ledger(db).with_entities(ChatAssistantTask.id).with_for_update().all())>=synced.daily_limit:
        raise ChatError("assistant_budget","今日 AI 助手次数已用完",429)
    running=db.query(ChatAssistantTask.id).filter(ChatAssistantTask.status=="running").with_for_update().all()
    if len(running)>=2:raise ChatError("assistant_busy","AI 助手正在回复，请稍后再试",429)
    db.query(ChatAssistantTask).filter(ChatAssistantTask.created_at<utcnow()-timedelta(hours=24),ChatAssistantTask.answer.is_not(None)).update({"answer":None})
    task=ChatAssistantTask(identity_id=identity_id,room_id=room_id,provider=synced.provider,model=synced.model)
    # Snapshot only non-secret model settings; no ORM access in async task.
    settings=AssistantConfig(**cfg_dict(synced))
    db.add(task);db.commit();db.refresh(task);task_id=task.id
    db.commit() # release connection/transaction while waiting for external response
    model_task=asyncio.create_task(run_provider(settings,prompt.strip()))
    _running[task_id]=model_task
    changes={"status":"failed"}
    try:
        result=await asyncio.wait_for(model_task,25)
        answer=result.message.content
        if not isinstance(answer,str) or not answer.strip():raise ValueError("empty response")
        usage=result.usage or {}
        changes={"answer":answer[:6000],"status":"succeeded","model":result.model[:100],
                 "input_tokens":usage_int(usage.get("prompt_tokens",usage.get("input_tokens"))),
                 "output_tokens":usage_int(usage.get("completion_tokens",usage.get("output_tokens")))}
    except asyncio.CancelledError:
        changes={"status":"cancelled"}
    except Exception:
        pass
    finally:
        _running.pop(task_id,None)
    db.rollback()
    if room_id is not None:
        try:
            current=config(db,True);identity=db.get(ChatIdentity,identity_id,populate_existing=True);room=get_room(db,room_id)
            if not identity or not room_allowed(current,room) or (identity.role!="admin" and not current.allow_guests):
                raise ChatError("assistant_disabled","权限已变更",403)
            check_chat_access(db,identity,room,write=False)
        except ChatError:
            changes.pop("answer",None);changes["status"]="cancelled"
    db.execute(update(ChatAssistantTask).where(ChatAssistantTask.id==task_id,ChatAssistantTask.status=="running").values(**changes))
    db.commit()
    task=db.get(ChatAssistantTask,task_id,populate_existing=True)
    return task_json(task,True)


def no_store(response):
    response.headers["Cache-Control"]="private, no-store, max-age=0"
    response.headers["Referrer-Policy"]="no-referrer"


@router.get("/status")
def public_status(response:Response,room_id:int=Query(gt=0),db:Session=Depends(get_db)):
    no_store(response)
    row=config(db);room=get_room(db,room_id);chat=get_settings(db)
    enabled=bool(chat.enabled and room_allowed(row,room) and available_provider(row))
    return {"enabled":enabled,"name":row.name if enabled else "AI 助手","provider":row.provider if enabled else None,"allow_guests":bool(enabled and row.allow_guests and chat.allow_guest_read and chat.allow_guest_write)}


@router.post("/ask")
async def ask(payload:Ask,request:Request,response:Response,db:Session=Depends(get_db)):
    no_store(response)
    identity=actor(db,request);room=get_room(db,payload.room_id)
    check_chat_access(db,identity,room,write=True)
    row=config(db)
    if not room_allowed(row,room) or (identity.role!="admin" and not row.allow_guests):
        raise ChatError("assistant_disabled","本房间未开放 AI 助手",403)
    rate_limit(f"chat-assistant:{identity.id}",4,60)
    return await execute(db,payload.prompt,identity.id,room.id)


@router.get("/tasks/{task_id}")
def get_task(task_id:int,request:Request,response:Response,db:Session=Depends(get_db)):
    no_store(response)
    identity=actor(db,request)
    task=db.get(ChatAssistantTask,task_id)
    if not task or task.identity_id!=identity.id:raise ChatError("not_found","任务不存在",404)
    check_chat_access(db,identity,get_room(db,task.room_id),write=False)
    return task_json(task,True)


@admin_router.get("/settings")
def get_config(response:Response,db:Session=Depends(get_db)):
    no_store(response)
    row=config(db)
    return {**cfg_dict(row),"provider_available":available_provider(row)}


@admin_router.patch("/settings")
def save_config(payload:AssistantConfig,response:Response,db:Session=Depends(get_db)):
    no_store(response)
    rooms=payload.room_ids
    if len(set(rooms))!=len(rooms) or any(not (r:=db.get(ChatRoom,rid)) or not r.is_public or not r.is_active for rid in rooms):
        raise ChatError("invalid_rooms","仅允许选择启用的公开房间",422)
    row=config(db,True)
    if payload.revision is not None and row.revision!=payload.revision:raise ChatError("revision_conflict","配置已更新，请刷新重试",409)
    for key,value in payload.model_dump(exclude={"revision"}).items():
        setattr(row,key,value)
    row.revision+=1;db.commit();db.refresh(row)
    return {**cfg_dict(row),"provider_available":available_provider(row)}


@admin_router.post("/preview")
async def preview(payload:Preview,response:Response,db:Session=Depends(get_db)):
    no_store(response)
    return await execute(db,payload.prompt)


@admin_router.get("/tasks")
def tasks(response:Response,db:Session=Depends(get_db)):
    no_store(response)
    today=ledger(db)
    rows=db.query(ChatAssistantTask).order_by(ChatAssistantTask.id.desc()).limit(50).all()
    totals=today.with_entities(func.sum(ChatAssistantTask.input_tokens),func.sum(ChatAssistantTask.output_tokens)).one()
    return {"items":[task_json(task) for task in rows],"daily_requests":today.count(),
            "input_tokens":totals[0],"output_tokens":totals[1]}


@admin_router.post("/tasks/{task_id}/cancel")
async def cancel(task_id:int,response:Response,db:Session=Depends(get_db)):
    no_store(response)
    task=db.get(ChatAssistantTask,task_id)
    if not task:raise ChatError("not_found","任务不存在",404)
    changed=db.execute(update(ChatAssistantTask).where(ChatAssistantTask.id==task_id,ChatAssistantTask.status=="running").values(status="cancelled"))
    db.commit()
    if changed.rowcount:
        active=_running.get(task_id)
        if active:active.cancel()
    return task_json(db.get(ChatAssistantTask,task_id,populate_existing=True))


