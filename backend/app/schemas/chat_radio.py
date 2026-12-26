"""Strict JSON API bodies for the room radio."""
from typing import Literal, Annotated
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

class RadioRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")
    track_id:int=Field(gt=0,strict=True)
    request_id:UUID

class RadioControl(BaseModel):
    model_config=ConfigDict(extra="forbid")
    action:Literal["skip","pause","resume","rotation-off","rotation-sequence","rotation-shuffle"]
    request_id:UUID

PositiveTrack=Annotated[int,Field(gt=0,strict=True)]
class RadioPlaylist(BaseModel):
    model_config=ConfigDict(extra="forbid")
    id:UUID
    name:str=Field(min_length=1,max_length=60)
    track_ids:list[PositiveTrack]=Field(default_factory=list,max_length=50)

class RadioLibraryUpdate(BaseModel):
    model_config=ConfigDict(extra="forbid")
    revision:int=Field(ge=0,strict=True)
    favorites:list[PositiveTrack]=Field(default_factory=list,max_length=150)
    playlists:list[RadioPlaylist]=Field(default_factory=list,max_length=12)

class RadioVote(BaseModel):
    model_config=ConfigDict(extra="forbid")
    vote:bool=Field(strict=True)
    request_id:UUID
