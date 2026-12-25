"""Strict allowlisted event and aggregate report inputs."""
import re
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, model_validator

EVENT_KEY = re.compile(r"^[a-z][a-z0-9_-]{0,39}$")
VITAL_LIMITS = {"LCP":120000,"CLS":10,"INP":60000,"FCP":120000,"TTFB":120000}

class AdvancedVisitPacket(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    viewId: UUID
    kind: Literal["event","vital"]
    key: str = Field(min_length=1,max_length=40,strict=True)
    value: float | None = Field(default=None,strict=True,allow_inf_nan=False)
    @model_validator(mode="after")
    def validate_packet(self):
        if self.kind=="event":
            if not EVENT_KEY.fullmatch(self.key) or self.value is not None or "value" in self.model_fields_set:
                raise ValueError("Invalid event")
        elif self.key not in VITAL_LIMITS or self.value is None or not 0<=self.value<=VITAL_LIMITS[self.key]:
            raise ValueError("Invalid metric")
        return self

class EventKeys(BaseModel):
    model_config = ConfigDict(extra="forbid")
    keys: list[str] = Field(max_length=32)
    @model_validator(mode="after")
    def check_keys(self):
        if len(set(self.keys))!=len(self.keys) or any(not EVENT_KEY.fullmatch(k) for k in self.keys):
            raise ValueError("Invalid event keys")
        return self

class FunnelStep(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["path","event"]
    key: str=Field(min_length=1,max_length=180)
    @model_validator(mode="after")
    def validate_shape(self):
        if self.kind=="event" and not EVENT_KEY.fullmatch(self.key):raise ValueError("Invalid event key")
        if self.kind=="path" and not re.fullmatch(r"/(?:[a-z0-9-]+/){0,3}",self.key):raise ValueError("Invalid path")
        return self

class FunnelInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str=Field(min_length=1,max_length=80)
    steps: list[FunnelStep]=Field(min_length=2,max_length=8)
    @model_validator(mode="after")
    def check_name(self):
        self.name=self.name.strip()
        if not self.name or any(ord(c)<32 or ord(c)==127 for c in self.name):raise ValueError("Invalid funnel name")
        return self
