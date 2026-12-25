from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

class VisitSettings(BaseModel):
    enabled: bool = False
    publicEnabled: bool = False
    performanceEnabled: bool = False
    articlePublicEnabled: bool = False
    dashboardEnabled: bool = False

class VisitConfig(VisitSettings):
    eventKeys: list[str] = Field(default_factory=list)

class VisitSettingsUpdate(BaseModel):
    enabled: bool
    publicEnabled: bool
    performanceEnabled: bool | None = None
    articlePublicEnabled: bool | None = None
    dashboardEnabled: bool | None = None

class VisitSite(BaseModel):
    id: int
    name: str
    origin: str
    active: bool
    enabled: bool
    publicEnabled: bool
    performanceEnabled: bool
    articlePublicEnabled: bool
    dashboardEnabled: bool = False

class VisitSiteCreate(BaseModel):
    name: str = Field(min_length=1,max_length=100)
    origin: str = Field(min_length=1,max_length=253)

class VisitSiteUpdate(BaseModel):
    name: str | None = Field(default=None,min_length=1,max_length=100)
    active: bool | None = None

class VisitEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    kind: Literal["view", "engagement"]
    path: str = Field(min_length=1, max_length=180)
    referrer: str | None = Field(default=None, max_length=1024)
    seconds: int | None = Field(default=None, ge=0, le=7200)

class VisitCount(BaseModel):
    name: str
    count: int

class VisitTrend(BaseModel):
    date: str
    pageviews: int
    visitors: int
    sessions: int

class VisitPublic(VisitSettings):
    days: int
    timezone: Literal["Asia/Shanghai"] = "Asia/Shanghai"
    pageviews: int = 0
    visitors: int = 0
    sessions: int = 0
    averageDuration: float = 0
    through: datetime | None = None

class VisitArticleCount(BaseModel):
    id: int
    path: str
    pageviews: int
    visitors: int

class VisitArticleRank(VisitArticleCount):
    title: str

class VisitPublicArticles(BaseModel):
    enabled: bool
    publicEnabled: bool
    articlePublicEnabled: bool
    days: int = 30
    articles: list[VisitArticleCount] = Field(default_factory=list)

class VisitTransition(BaseModel):
    from_: str = Field(serialization_alias="from")
    to: str
    count: int

class VisitSummary(VisitPublic):
    online: int = 0
    bounceRate: float | None = None
    completedSessions: int = 0
    geoAvailable: bool = False
    entries: list[VisitCount] = Field(default_factory=list)
    exits: list[VisitCount] = Field(default_factory=list)
    pathTransitions: list[VisitTransition] = Field(default_factory=list)
    countries: list[VisitCount] = Field(default_factory=list)
    provinces: list[VisitCount] = Field(default_factory=list)
    articles: list[VisitArticleRank] = Field(default_factory=list)
    trend: list[VisitTrend] = Field(default_factory=list)
    pages: list[VisitCount] = Field(default_factory=list)
    sources: list[VisitCount] = Field(default_factory=list)
    devices: list[VisitCount] = Field(default_factory=list)
    browsers: list[VisitCount] = Field(default_factory=list)


