"""Strict public chatbot payloads; identities and roles are never client supplied."""
from typing import Optional, Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict
class PublicChatModel(BaseModel):
    model_config=ConfigDict(extra="forbid")
class ChatSessionCreate(PublicChatModel):
    nickname:str=Field(min_length=1,max_length=40)
    avatar_url:Optional[str]=Field(default=None,max_length=300)
class ChatPollCreate(PublicChatModel):
    question:str=Field(min_length=1,max_length=200)
    options:list[str]=Field(min_length=2,max_length=6)
    multiple:bool=False

class ChatMessageCreate(PublicChatModel):
    client_id:UUID
    text:Optional[str]=Field(default=None,max_length=5000)
    attachment_id:Optional[int]=Field(default=None,gt=0)
    reply_to_id:Optional[int]=Field(default=None,gt=0)
    bridge_opt_in:bool=False
    attachment_ids:list[int]=Field(default_factory=list,max_length=4)
    thread_root_id:Optional[int]=Field(default=None,gt=0)
    format:Literal["plain","markdown"]="plain"
    mention_ids:list[int]=Field(default_factory=list,max_length=10)
    poll:Optional[ChatPollCreate]=None

class ChatMessageEdit(PublicChatModel):
    text:str=Field(max_length=5000)
    format:Optional[Literal["plain","markdown"]]=None
    mention_ids:Optional[list[int]]=Field(default=None,max_length=10)
    bridge_opt_in:bool=False

class ChatReadUpdate(PublicChatModel):
    message_id:int=Field(gt=0)

class ChatToggle(PublicChatModel):
    active:bool

class ChatPollVoteInput(PublicChatModel):
    option_ids:list[int]=Field(default_factory=list,max_length=6)

class ChatReportCreate(PublicChatModel):
    message_id:int=Field(gt=0)
    reason:str=Field(min_length=1,max_length=500)
class ChatReactionCreate(PublicChatModel):
    emoji:Literal["👍","❤️","😂","🎉","😮","😢","👀"]
    active:bool
    bridge_opt_in:bool=False
