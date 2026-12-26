
import React, {useState} from "react";
import {Card} from "animal-island-ui";
import {IslandIcon} from "./IslandIcon";
import type {IslandDedicatedData,IslandWidgetPlacement} from "./types";
import "./island-friend-widgets.css";

type Friends=NonNullable<IslandDedicatedData["friends"]>;
type Item=Friends["recentArticles"][number];
type Translate=(s:string)=>string;
const identity=(s:string)=>s;
const pct=(n:number,d:number)=>d>0?Math.max(0,Math.min(100,Math.round(n/d*100))):0;
const safeHttpHref=(value:string)=>/^https?:\/\//i.test(value)||/^\/(?!\/)/.test(value)?value:undefined;

export function FriendOverview({friends,title,t=identity}:{friends?:Friends;title?:string;t?:Translate}){
 const total=friends?.total||0, subscribed=friends?.subscribed||0, recommended=friends?.recommended||0;
 const coverage=pct(subscribed,total);
 return <Card pattern="app-teal" className="ij-widget-card ij-friend-overview">
  <div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name="friends" size={18}/><span>{title||t("友人账概览")}</span></span><a className="ij-friend-link" href="/friends/#ij-friend-results">{t("全部")} →</a></div>
  <div className="ij-friend-passport">
   <div className="ij-friend-passport-top">
    <div className="ij-passport-counter"><span>{t("海岛友人")}</span><strong>{total}</strong></div>
    <div className="ij-postmark"><IslandIcon name="sailboat" size={28}/><span>{t("友人账")}</span></div>
   </div>
   <div className="ij-friend-coverage">
    <div><span>{t("RSS 订阅覆盖")}</span><b>{total?coverage+"%":"—"}</b></div>
    <div className="ij-friend-progress" role="progressbar" aria-label={t("RSS 订阅覆盖")} aria-valuenow={coverage}><span style={{width:coverage+"%"}}/></div>
    <small>{subscribed} / {total} · {t("已配置订阅")}</small>
   </div>
   <div className="ij-passport-stamps">
    <a href="/friends/?show=recommended#ij-friend-results"><IslandIcon name="star" size={19}/><strong>{recommended}</strong><span>{t("推荐")}</span></a>
    <a href="/friends/?show=rss#ij-friend-results"><IslandIcon name="rss" size={19}/><strong>{subscribed}</strong><span>{t("已订阅")}</span></a>
    <a href="/friends/?show=unsubscribed#ij-friend-results"><IslandIcon name="sticky-note" size={19}/><strong>{Math.max(0,total-subscribed)}</strong><span>{t("待订阅")}</span></a>
   </div>
  </div>
 </Card>;
}

type HealthItem={status?:"online"|"slow"|"offline"|"unknown"|"restricted"|"blocked";latency_ms?:number|null};
type Probe={items:Record<string,HealthItem>;checked_at:string|null};
export function FriendHealth({friends,title,isPreview,t=identity}:{friends?:Friends;title?:string;isPreview:boolean;t?:Translate}){
 const total=friends?.total||0;
 const [probe,setProbe]=useState<Probe|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 const sample=isPreview?{online:Math.min(2,total),slow:total>=3?1:0,offline:total>=4?1:0,unknown:Math.max(0,total-4)}:null;
 const values=Object.values(probe?.items||{});
 const online=sample?.online??values.filter(i=>i?.status==="online").length;
 const slow=sample?.slow??values.filter(i=>i?.status==="slow"||i?.status==="restricted").length;
 const offline=sample?.offline??values.filter(i=>i?.status==="offline").length;
 const unknown=sample?.unknown??Math.max(0,total-online-slow-offline);
 const checked=online+slow+offline;
 const ratio=checked?pct(online+slow,checked):null;
 const pieces=[{key:"online",label:t("在线"),n:online},{key:"slow",label:t("较慢"),n:slow},{key:"offline",label:t("离线"),n:offline},{key:"unknown",label:t("未检测"),n:unknown}];
 async function check(){
  if(isPreview||busy||!total)return;
  setBusy(true);setError(false);
  try {
   const res=await fetch("/api/friends-health?refresh=1",{cache:"no-store",signal:AbortSignal.timeout(15000)});
   if(!res.ok)throw Error("health");
   const body=await res.json() as Probe;
   if(!body.items||typeof body.items!=="object")throw Error("health-data");
   setProbe(body);
  }catch{setError(true)}finally{setBusy(false)}
 }
 return <Card pattern="app-blue" className="ij-widget-card ij-friend-health">
  <div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name="compass" size={18}/><span>{title||t("友链连通健康度")}</span></span><span className="ij-signal-chip">{ratio===null?"—":ratio+"%"}</span></div>
  <div className="ij-lighthouse-board">
   <div className="ij-lighthouse-head"><div className="ij-lighthouse-graphic" aria-hidden="true"><IslandIcon name="sailboat" size={37}/><span className="ij-sea-lines">≈ ≈</span></div><div><small>{t("连通率")}</small><strong>{ratio===null?"—":ratio+"%"}</strong><span>{checked?((online+slow)+"/"+checked+" "+t("已检测可达")):t("等待测速")}</span></div></div>
   <div className="ij-signal-bar" role="img" aria-label={pieces.map(p=>p.label+" "+p.n).join(" · ")}>
    {pieces.map(p=>p.n>0&&<span key={p.key} className={"ij-signal-"+p.key} style={{flex:p.n}}/>)}
    {!total&&<span className="ij-signal-unknown" style={{flex:1}}/>}
   </div>
   <div className="ij-signal-legend">{pieces.map(p=><span key={p.key}><i className={"ij-signal-"+p.key}/>{p.label}<b>{p.n}</b></span>)}</div>
  </div>
  <button type="button" className="ij-friend-action" disabled={busy||isPreview||!total} onClick={check}><IslandIcon name="compass" size={16}/>{busy?t("读取中…"):t("查看检测结果")}</button>
  <p className="ij-friend-footnote" role="status">{error?t("检测暂不可用，请稍后重试。"):probe?.checked_at?t("检测于")+" "+new Date(probe.checked_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}):isPreview?t("示例检测结果"):t("定时后台检测 · 不影响页面加载")}</p>
 </Card>;
}

function LetterAvatar({article}:{article:Item}){
 const [loaded,setLoaded]=useState(false);
 return <span className="ij-letter-avatar">{article.author.slice(0,1)}{article.avatar&&<img src={article.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" ref={node=>{if(node?.complete)setLoaded(node.naturalWidth>0)}} onLoad={()=>setLoaded(true)} onError={()=>setLoaded(false)} style={{opacity:loaded?1:0}}/>}</span>;
}
export function FriendRecentLetters({friends,title,item,t=identity}:{friends?:Friends;title?:string;item:IslandWidgetPlacement;t?:Translate}){
 const letters=friends?.recentArticles||[];
 const mode=item.recentMode??"pagination";
 const style=item.recentStyle??"cards";
 const pageSize=Math.max(1,Math.min(8,item.collapseAfter||3));
 const pageCount=Math.max(1,Math.ceil(letters.length/pageSize));
 const [page,setPage]=useState(0);
 const current=Math.min(page,pageCount-1);
 const shown=mode==="pagination"?letters.slice(current*pageSize,(current+1)*pageSize):letters;
 return <Card pattern={style==="timeline"?"none":"app-green"} className="ij-widget-card ij-friend-letters" data-recent-style={style} data-recent-mode={mode}>
  <div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name="feed" size={18}/><span>{title||t("友圈最新动态")}</span></span><a className="ij-friend-link" href="/circle/">{t("全部")} →</a></div>
  {letters.length===0?<p className="ij-letter-empty">{t("暂无友圈更新")}</p>:<div className={"ij-letter-stack"+(style==="timeline"?" is-timeline":"")+(mode==="scroll"?" is-scroll":"")} tabIndex={mode==="scroll"?0:undefined} aria-label={t("友圈最新动态")} aria-live={mode==="pagination"?"polite":undefined}>
   {shown.map((a,idx)=><a key={a.link+idx} href={safeHttpHref(a.link)} target={a.link.startsWith("/")?undefined:"_blank"} rel={a.link.startsWith("/")?undefined:"noopener noreferrer"} className="ij-letter-paper" title={a.title}>
    <div className="ij-letter-sender"><LetterAvatar article={a}/><b>{a.author}</b><time dateTime={a.published||undefined}>{a.published||"—"}</time></div>
    <span className="ij-letter-subject">{a.title}</span>
   </a>)}
  </div>}
  <div className="ij-letter-nav">
   {mode==="pagination"&&pageCount>1?<><button type="button" disabled={current===0} onClick={()=>setPage(current-1)} aria-label={t("上一页")}><IslandIcon name="arrow-left" size={17}/></button><span aria-live="polite">{current+1} / {pageCount}</span><button type="button" disabled={current+1>=pageCount} onClick={()=>setPage(current+1)} aria-label={t("下一页")}><IslandIcon name="arrow-right" size={17}/></button></>:<span>{letters.length} {t("封来信")}</span>}
   <a href="/circle/#ij-circle-results" className="ij-friend-link">{t("进入友圈")} ↗</a>
  </div>
 </Card>;
}