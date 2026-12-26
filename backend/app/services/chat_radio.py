"""Persistent radio state machine; the server clock is authoritative.

No external media fetching. Public metadata is resolved separately from explicit
operator-approved, same-origin audio paths. A request is a queue entry, never a URL.
"""
from copy import deepcopy
import json
import re
import hashlib

MAX_QUEUE = 50
MAX_PER_IDENTITY = 3
MAX_OPS = 2048
OP_TTL_MS = 24 * 60 * 60 * 1000
MAX_DURATION_MS = 60 * 60 * 1000

class RadioError(Exception):
    def __init__(self, message, status=409):
        super().__init__(message)
        self.status = status

def safe_media_path(value):
    return (isinstance(value,str) and len(value)<=300
            and bool(re.fullmatch(r"/music/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\.(?:mp3|wav|ogg|m4a|flac|aac|opus)",value,re.I))
            and ".." not in value)

def authorized_sources(raw):
    """Invalid entries fail closed; no URL discovery or third-party fetching."""
    try:
        data=json.loads(raw or "{}")
    except (ValueError,TypeError):
        return {}
    if not isinstance(data,dict):
        return {}
    result={}
    for key,entry in list(data.items())[:500]:
        if not isinstance(key,str) or not re.fullmatch(r"[1-9][0-9]{0,9}",key) or not isinstance(entry,dict):
            continue
        dur=entry.get("duration_ms")
        if type(dur) is int and 1000<=dur<=MAX_DURATION_MS and safe_media_path(entry.get("audio_url")):
            result[int(key)]={"audio_url":entry["audio_url"],"duration_ms":dur,"lyrics_authorized":entry.get("lyrics_authorized") is True}
    return result

def parse_authorized_lyrics(value,duration_ms):
    """Only parse explicitly approved, already stored LRC text. Never fetch."""
    if not isinstance(value,str):return []
    result=[]
    for src in value[:24000].splitlines()[:500]:
        stamps=re.findall(r"\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]",src)
        text=re.sub(r"\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]","",src).strip()[:300]
        if not text:continue
        for m,s,frac in stamps[:5]:
            at=int(m)*60000+int(s)*1000+int((frac+"000")[:3])
            if int(s)<60 and 0<=at<duration_ms:result.append({"at_ms":at,"text":text})
    return sorted(result,key=lambda x:x["at_ms"])[:300]

class RadioState:
    def __init__(self,data=None,catalog=None):
        self.data=deepcopy(data) if data else {"revision":0,"current":None,"queue":[],"paused":False,"started_at_ms":None,"position_ms":0,"ops":{}}
        self.data.setdefault("history",[])
        self.data.setdefault("rotation_mode","off")
        self.data.setdefault("rotation_cursor",0)
        self.catalog=catalog or {}

    def export(self):
        return deepcopy(self.data)

    def _bump(self):
        self.data["revision"]+=1

    def _rotation_entry(self,t):
        d=self.data
        if d["rotation_mode"]=="off" or not self.catalog:return None
        ids=sorted(self.catalog)
        previous=d["rotation_cursor"]
        if d["rotation_mode"]=="sequence":
            chosen=next((i for i in ids if i>previous),ids[0])
        else:
            options=[i for i in ids if i!=previous] or ids
            seed=hashlib.sha256(f"{t}:{d['revision']}:{previous}".encode()).digest()
            chosen=options[int.from_bytes(seed[:4],"big")%len(options)]
        d["rotation_cursor"]=chosen
        return {"request_id":f"rotation-{t}-{d['revision']}","requested_by":"radio","requested_by_name":"电台轮播","track":deepcopy(self.catalog[chosen])}

    def _next(self,t,reason="finished"):
        d=self.data
        previous=d["current"]
        if previous:
            d["history"].insert(0,{"request_id":previous["request_id"],"track_id":previous["track"]["id"],
                                   "requested_by":previous["requested_by"],"requested_by_name":previous["requested_by_name"],
                                   "ended_at_ms":t,"reason":reason})
            d["history"]=d["history"][:100]
        d["current"]=d["queue"].pop(0) if d["queue"] else self._rotation_entry(t)
        for entry in d["queue"]+([d["current"]] if d["current"] else []):entry.pop("votes",None)
        d["position_ms"]=0
        d["paused"]=False
        d["started_at_ms"]=t if d["current"] else None
        self._bump()

    def _position(self,t):
        d=self.data
        if not d["current"]:return 0
        elapsed=0 if d["paused"] else max(0,t-d["started_at_ms"])
        return min(d["current"]["track"]["duration_ms"],d["position_ms"]+elapsed)

    def advance(self,t):
        d=self.data
        steps=0
        while d["current"] and not d["paused"] and self._position(t)>=d["current"]["track"]["duration_ms"]:
            steps+=1
            if steps>150: # bounded catch-up after a prolonged offline period
                self._next(t);break
            end=d["started_at_ms"]+d["current"]["track"]["duration_ms"]-d["position_ms"]
            self._next(end)
        if not d["current"] and (d["queue"] or (d["rotation_mode"]!="off" and self.catalog)):self._next(t)

    def prune(self,valid_ids,t):
        """Revoke removed/private/unapproved audio immediately on next access."""
        d=self.data
        before=len(d["queue"])
        d["queue"]=[x for x in d["queue"] if x["track"]["id"] in valid_ids]
        if before!=len(d["queue"]):self._bump()
        if d["current"] and d["current"]["track"]["id"] not in valid_ids:self._next(t,"revoked")

    def _duplicate(self,actor,key,fingerprint,t):
        ops=self.data["ops"]
        for k,v in list(ops.items()):
            if v["at"]<t-OP_TTL_MS:del ops[k]
        op=ops.get(key)
        if op:
            if op["actor"]!=actor or op["fingerprint"]!=fingerprint:
                raise RadioError("请求编号已使用，请勿重复提交不同操作。")
            return True
        if len(ops)>=MAX_OPS:raise RadioError("电台操作过多，请稍后再试。",429)
        if sum(v["actor"]==actor and v["at"]>t-10000 for v in ops.values())>=8:
            raise RadioError("操作太频繁，请稍后再试。",429)
        return False

    def _record(self,actor,key,fingerprint,t):
        self.data["ops"][key]={"actor":actor,"fingerprint":fingerprint,"at":t}

    def request(self,track,actor,display_name,key,t):
        self.advance(t)
        fingerprint=f"track:{track['id']}"
        if self._duplicate(actor,key,fingerprint,t):return
        d=self.data
        if len(d["queue"])>=MAX_QUEUE:raise RadioError("点歌队列已满，请等待其他曲目播放。",429)
        if sum(x["requested_by"]==actor for x in d["queue"])>=MAX_PER_IDENTITY:
            raise RadioError("你已有 3 首待播曲目，请稍后再点歌。",429)
        if any(x["track"]["id"]==track["id"] for x in d["queue"]+([d["current"]] if d["current"] else [])):
            raise RadioError("这首曲目已经在播放或等待播放。")
        entry={"request_id":key,"requested_by":actor,"requested_by_name":display_name,"track":deepcopy(track)}
        d["queue"].append(entry)
        self._record(actor,key,fingerprint,t)
        if not d["current"]:self._next(t)
        else:self._bump()

    def cancel(self,key,actor,t):
        self.advance(t)
        d=self.data
        entry=next((x for x in d["queue"] if x["request_id"]==key),None)
        if not entry:
            op=d["ops"].get(key)
            if op and op["actor"]==actor and op["fingerprint"].startswith("track:"):
                if d["current"] and d["current"]["request_id"]==key:
                    raise RadioError("这首曲目已经开始播放，无法取消。")
                return
            raise RadioError("没有找到这条点歌记录。",404)
        if entry["requested_by"]!=actor:raise RadioError("只能取消自己点的曲目。",403)
        d["queue"].remove(entry)
        self._bump()

    def vote(self,target,actor,key,t,wanted,direct=False):
        self.advance(t)
        fingerprint=f"vote:{target}:{wanted}"
        if self._duplicate(actor,key,fingerprint,t):return
        d=self.data
        entry=next((x for x in d["queue"] if x["request_id"]==target),None)
        if not entry:raise RadioError("该曲目不在待播队列中。",404)
        votes=entry.setdefault("votes",[])
        if wanted and actor not in votes:votes.append(actor)
        if not wanted and actor in votes:votes.remove(actor)
        self._record(actor,key,fingerprint,t)
        if wanted and (direct or len(votes)>=2):
            d["queue"].remove(entry);d["queue"].insert(0,entry)
            self._next(t,"voted")
        else:self._bump()

    def control(self,action,actor,key,t):
        if action not in ("skip","pause","resume","rotation-off","rotation-sequence","rotation-shuffle"):raise RadioError("未知的电台操作。",422)
        self.advance(t)
        fingerprint=f"control:{action}"
        if self._duplicate(actor,key,fingerprint,t):return
        d=self.data
        if action.startswith("rotation-"):
            mode=action.removeprefix("rotation-")
            if d["rotation_mode"]!=mode:d["rotation_mode"]=mode;self._bump()
            self.advance(t)
            self._record(actor,key,fingerprint,t);return
        if not d["current"]:raise RadioError("当前没有正在播放的曲目。")
        if action=="skip":self._next(t,"skipped")
        elif action=="pause" and not d["paused"]:
            d["position_ms"]=self._position(t);d["paused"]=True;d["started_at_ms"]=None;self._bump()
        elif action=="resume" and d["paused"]:
            d["started_at_ms"]=t;d["paused"]=False;self._bump()
        self._record(actor,key,fingerprint,t)

    def snapshot(self,t):
        self.advance(t)
        return {**{key:deepcopy(self.data[key]) for key in ("revision","current","queue","paused","started_at_ms","rotation_mode")},
                "position_ms":self._position(t),"server_time_ms":t}



