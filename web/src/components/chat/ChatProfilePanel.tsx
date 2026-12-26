import React,{useEffect,useState} from "react";
import {ChatApi,CHAT_AVATARS,errorText,safeMediaURL,type ChatIdentity,type ChatMessage} from "./chat-api";
import "./chat-profile.css";
type Stats={messages:number;characters:number;images:number;active_users:number;replies_sent:number;replies_received:number;reactions_given:number;reactions_received:number;active_days:number;timeline:{date:string;messages:number}[];hours:{hour:number;messages:number}[];leaders?:{identity:ChatIdentity;messages:number}[]};
type Profile={identity:ChatIdentity;bio:string;status:string;availability:"online"|"away"|"busy";badge:string;badge_color:string;stats?:Stats};
type Base={token:string;roomId:number;apiBase?:string};
const statusNames={online:"在线",away:"暂离",busy:"忙碌"};
function useFetch<T>(token:string,path:string,apiBase:string|undefined){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState("");
 useEffect(()=>{let active=true;const abort=new AbortController();setData(null);setError("");if(token&&path)new ChatApi(apiBase).request<T>(path,token,{signal:abort.signal}).then(v=>{if(active)setData(v)}).catch(e=>{if(active)setError(errorText(e))});return()=>{active=false;abort.abort()}},[token,path,apiBase]);
 return {data,error,setData};
}
function Head({profile}:{profile:Profile}){
 const avatar=safeMediaURL(profile.identity.avatar_url);
 return <div className="ec-prof-head"><div className="ec-prof-avatar">{avatar?<img src={avatar} alt=""/>:<span>{[...profile.identity.nickname][0]||"?"}</span>}<i data-status={profile.availability}/></div><div><strong>{profile.identity.nickname}</strong><div className="ec-prof-badges"><span>{profile.identity.role==="admin"?"站主":profile.identity.role==="guest"?"访客":"成员"}</span>{profile.badge&&<span data-badge={profile.badge_color}>{profile.badge}</span>}</div><small>{statusNames[profile.availability]} {profile.status&&"· "+profile.status}</small></div>{profile.bio&&<p>{profile.bio}</p>}</div>
}
function Activity({stats}:{stats:Stats}){
 const max=Math.max(1,...stats.timeline.map(v=>v.messages)),hourMax=Math.max(1,...stats.hours.map(v=>v.messages));
 const metrics=[["消息",stats.messages],["字符",stats.characters],["图片",stats.images],["活跃日",stats.active_days],["回复发出",stats.replies_sent],["收到回复",stats.replies_received],["表情送出",stats.reactions_given],["收到表情",stats.reactions_received]] as const;
 return <div className="ec-prof-activity"><div className="ec-prof-metrics">{metrics.map(([label,n])=><div key={label}><span>{label}</span><strong>{n.toLocaleString()}</strong></div>)}</div><h4>每日活跃</h4><div className="ec-prof-calendar">{stats.timeline.map(v=><span key={v.date} title={v.date+" · "+v.messages+" 条消息"} aria-label={v.date+" "+v.messages+" 条消息"} style={{opacity:v.messages ? .3+.7*v.messages/max : 1}} data-zero={!v.messages}/>)}</div><h4>活跃时段 <small>UTC</small></h4><div className="ec-prof-bars">{stats.hours.map(v=><div key={v.hour} title={v.hour+":00 · "+v.messages+" 条"} aria-label={v.hour+"点 "+v.messages+" 条"}><i style={{height:(v.messages?Math.max(5,v.messages/hourMax*100):0)+"%"}}/></div>)}</div><div className="ec-prof-houraxis"><span>00:00</span><span>12:00</span><span>23:00</span></div></div>
}
function Pending({error}:{error:string}){return <p className={error?"ec-error":"ec-muted"}>{error||"正在加载真实记录…"}</p>}
export function ChatUserProfileCard({token,userId,roomId,apiBase}:Base&{userId:number}){
 const {data,error}=useFetch<Profile>(token,"/profile/users/"+userId+"?room_id="+roomId,apiBase);
 return <section className="ec-prof">{data?<><Head profile={data}/>{data.stats&&<><h3>近 30 天 · 本房间</h3><Activity stats={data.stats}/></>}</>:<Pending error={error}/>}</section>
}
export function ChatRoomStats({token,roomId,apiBase}:Base){
 const [days,setDays]=useState(30),[personal,setPersonal]=useState(false);
 const {data,error}=useFetch<{room:Stats;self:Stats}>(token,"/profile/stats?room_id="+roomId+"&days="+days,apiBase);
 return <section className="ec-prof"><h3>聊天室活跃记录</h3><div className="ec-prof-switch" role="group" aria-label="统计范围">{[7,30,90].map(n=><button key={n} type="button" aria-pressed={days===n} onClick={()=>setDays(n)}>{n} 天</button>)}</div><div className="ec-prof-switch"><button aria-pressed={!personal} onClick={()=>setPersonal(false)}>房间</button><button aria-pressed={personal} onClick={()=>setPersonal(true)}>我的足迹</button></div>{data?<><Activity stats={personal?data.self:data.room}/>{!personal&&<><h4>活跃成员 · {data.room.active_users} 位</h4>{data.room.leaders?.length?<ol className="ec-prof-leaders">{data.room.leaders.map(v=><li key={v.identity.id}><span>{v.identity.nickname}</span><strong>{v.messages} 条</strong></li>)}</ol>:<p className="ec-muted">暂无足迹</p>}</>}</>:<Pending error={error}/>}</section>
}
function Records({token,roomId,apiBase}:Base){
 const [before,setBefore]=useState<number|null>(null);
 const [rows,setRows]=useState<ChatMessage[]>([]);
 const {data,error}=useFetch<{items:ChatMessage[];next_before:number|null}>(token,"/profile/records?room_id="+roomId+(before?"&before="+before:""),apiBase);
 useEffect(()=>{setRows([]);setBefore(null)},[token,roomId]);
 useEffect(()=>{if(data)setRows(old=>[...old,...data.items.filter(v=>!old.some(x=>x.id===v.id))])},[data]);
 return <div className="ec-prof-records">{rows.map(m=><div key={m.id}><small>{new Date(m.created_at).toLocaleString("zh-CN")}</small><p>{m.text||"图片消息"}</p></div>)}{!data&&!rows.length?<Pending error={error}/>:null}{data&&!rows.length&&<p className="ec-muted">暂无个人发言</p>}{data?.next_before&&<button className="ec-outline" onClick={()=>setBefore(data.next_before)}>加载更多</button>}</div>
}
export default function ChatProfilePanel({token,identity,roomId,apiBase,onIdentityChange}:Base&{identity:ChatIdentity;onIdentityChange?:(identity:ChatIdentity)=>void}){
 const path="/profile/me?room_id="+roomId;
 const {data,error,setData}=useFetch<Profile>(token,path,apiBase);
 const [draft,setDraft]=useState<Profile|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[tab,setTab]=useState<"edit"|"stats"|"records">("edit");
 useEffect(()=>setDraft(data),[data]);
 async function save(){if(!draft)return;setBusy(true);setNotice("");try{const body={nickname:draft.identity.nickname,avatar_url:draft.identity.avatar_url,status:draft.status,bio:draft.bio,availability:draft.availability};
 const saved=await new ChatApi(apiBase).request<Profile>(path,token,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});setData(saved);onIdentityChange?.(saved.identity);setNotice("资料已保存")}catch(e){setNotice(errorText(e))}finally{setBusy(false)}}
 return <section className="ec-prof"><h3>我的资料</h3>{data?<Head profile={data}/>:<Pending error={error}/>}<div className="ec-prof-switch">{(["edit","stats","records"] as const).map((v,i)=><button key={v} aria-pressed={tab===v} onClick={()=>setTab(v)}>{["编辑资料","活跃","记录"][i]}</button>)}</div>{tab==="stats"?<ChatRoomStats {...{token,roomId,apiBase}}/>:tab==="records"?<Records key={token+roomId} {...{token,roomId,apiBase}}/>:draft&&<><form className="ec-prof-form" onSubmit={e=>{e.preventDefault();void save()}}><label>昵称<input value={draft.identity.nickname} maxLength={40} readOnly={identity.role==="admin"} onChange={e=>setDraft({...draft,identity:{...draft.identity,nickname:e.target.value}})}/></label><label>头像<div className="ec-prof-avatars">{CHAT_AVATARS.map(a=><button key={a} type="button" aria-label="选择头像" aria-pressed={draft.identity.avatar_url===a} onClick={()=>setDraft({...draft,identity:{...draft.identity,avatar_url:a}})}><img src={a} alt=""/></button>)}</div></label><label>状态<select value={draft.availability} onChange={e=>setDraft({...draft,availability:e.target.value as Profile["availability"]})}><option value="online">在线</option><option value="away">暂离</option><option value="busy">忙碌</option></select></label><label>状态签名<input value={draft.status} maxLength={20} placeholder="今天的心情…" onChange={e=>setDraft({...draft,status:e.target.value})}/></label><label>个人简介<textarea value={draft.bio} maxLength={160} rows={3} onChange={e=>setDraft({...draft,bio:e.target.value})}/></label><button type="submit" className="ec-primary" disabled={busy}>{busy?"保存中…":"保存资料"}</button>{notice&&<p role="status">{notice}</p>}</form></>}</section>
}

