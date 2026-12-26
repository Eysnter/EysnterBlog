import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Avatar, Card, Input, NoData, Pagination } from "animal-island-ui";
import ChatPublicSharePicker from "../chat/ChatPublicSharePicker";
import {chatItemAnchor,chatItemUrl,chatItemTarget,scrollToChatItem} from "../chat/chat-share";
import { IslandIcon } from "./IslandIcon";
import { orderIslandCenterModules, type IslandCenterModuleItem } from "./island-center-modules";
import "./island-circle-postoffice.css";

export interface IslandCircleArticle {
 id: number;
 centerCardInstance?: string;
 title: string;
 link: string;
 summary?: string | null;
 published_at?: string | null;
 author?: string | null;
 friend_id?: number | null;
 friend_name?: string | null;
 friend_avatar?: string | null;
 is_own_site?: boolean;
}
export interface IslandCircleSource {
 friend_id: number;
 name: string;
 avatar?: string | null;
 article_count: number;
}
interface IslandCircleViewProps {
 stats: { total_friends: number; subscribed_friends: number; total_articles: number; recent_week_articles: number; last_sync_at?: string | null };
 sources: IslandCircleSource[];
 articles: IslandCircleArticle[];
 initialSource?: string;
 centerItems?: readonly IslandCenterModuleItem[]; shareEnabled?:boolean;
}
const PAGE_SIZE = 12;
const ROTATE_MS = 9000;
const safeHref=(value:string)=>/^https?:\/\//i.test(value)||/^\/(?!\/)/.test(value)?value:undefined;
function tone(article: IslandCircleArticle) {
 if(article.is_own_site) return "leaf";
 const tones=["mint","coral","sky","amber","peach"];
 const key=article.friend_name||article.author||String(article.friend_id||"");
 return tones[Array.from(key).reduce((n,c)=>n+(c.codePointAt(0)||0),0)%tones.length];
}
function Sender({ article, large = false }: {article:IslandCircleArticle;large?:boolean}) {
 const name=article.friend_name||article.author||"友链博主";
 return <div className="ij-postoffice-sender">
   <span className={"ij-postoffice-stamp"+(large?" is-featured":"")}><Avatar size={large?40:28} src={article.friend_avatar||undefined} alt={name}>{name.slice(0,1)}</Avatar></span>
   <span className="ij-postoffice-identity"><b title={name}>{name}</b>{article.is_own_site&&<small>本站来信</small>}</span>
   <time dateTime={article.published_at||undefined}>{article.published_at?.slice(0,10)||"日期未知"}</time>
  </div>;
}
function RandomLetter({articles}:{articles:IslandCircleArticle[]}) {
 const [index,setIndex]=useState(0);
 const [auto,setAuto]=useState(true);
 const [hover,setHover]=useState(false);
 const [focus,setFocus]=useState(false);
 const [hidden,setHidden]=useState(false);
 const [reduced,setReduced]=useState(false);
 const [elapsed,setElapsed]=useState(0);
 const next=useCallback(()=>{
  if(articles.length>1)setIndex(prev=>(prev+1+Math.floor(Math.random()*(articles.length-1)))%articles.length);
  setElapsed(0);
 },[articles.length]);
 useEffect(()=>{
  if(articles.length>1)setIndex(Math.floor(Math.random()*articles.length));
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const sync=()=>setReduced(media.matches);
  const visibility=()=>setHidden(document.hidden);
  sync();visibility();media.addEventListener("change",sync);document.addEventListener("visibilitychange",visibility);
  return ()=>{media.removeEventListener("change",sync);document.removeEventListener("visibilitychange",visibility)};
 },[]);
 const playing=auto&&!hover&&!focus&&!hidden&&!reduced&&articles.length>1;
 useEffect(()=>{
  if(!playing) return;
  const time=window.setInterval(()=>setElapsed(prev=>Math.min(ROTATE_MS,prev+100)),100);
  return ()=>clearInterval(time);
 },[playing]);
 useEffect(()=>{if(elapsed>=ROTATE_MS)next()},[elapsed,next]);
 const art=articles[index%Math.max(1,articles.length)];
 if(!art)return <Card pattern="none" className="ij-widget-card ij-postoffice-random" data-center-card="circle-random"><p className="ij-postoffice-empty">暂时没有漂流来信。</p></Card>;
 return <Card pattern="none" className="ij-widget-card ij-postoffice-random" data-center-card="circle-random" onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocusCapture={()=>setFocus(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setFocus(false)}}>
  <div className="ij-postoffice-random-head"><span className="ij-postoffice-label"><IslandIcon name="send" size={19}/>随机漂流来信</span><div className="ij-postoffice-actions">
   <button type="button" aria-pressed={auto&&!reduced} disabled={articles.length<=1||reduced} onClick={()=>setAuto(v=>!v)} title={reduced?"已遵循系统减少动画设置":undefined}><IslandIcon name={auto&&!reduced?"pause":"play"} size={14}/>{auto&&!reduced?(playing?"自动轮换":"轮换暂停"):"手动轮换"}</button>
   <button type="button" disabled={articles.length<=1} onClick={next}><IslandIcon name="arrow-right" size={14}/>换一篇</button>
  </div></div>
  <a className="ij-postoffice-random-body" data-random-letter={art.id} href={safeHref(art.link)} target={art.is_own_site?undefined:"_blank"} rel={art.is_own_site?undefined:"noopener noreferrer"}>
   <Sender article={art} large/>
   <span className="ij-postoffice-random-content"><strong>{art.title}</strong><p>{art.summary||"打开这封来信，阅读原文。"}</p></span>
   <span className="ij-postoffice-open">拆开来信 <IslandIcon name="arrow-right" size={16}/></span>
  </a>
  <div className="ij-postoffice-meter" aria-hidden="true"><span style={{width:(elapsed/ROTATE_MS*100)+"%"}}/></div>
 </Card>;
}

export const IslandCircleView: React.FC<IslandCircleViewProps> = ({stats,sources,articles,initialSource="all",centerItems,shareEnabled=false})=>{
 const [query,setQuery]=useState("");
 const [selectedSource,setSelectedSource]=useState<string>(initialSource==="own"||sources.some(s=>String(s.friend_id)===initialSource)?initialSource:"all");
 const [page,setPage]=useState(1);
 const filtered=useMemo(()=>{
  const q=query.trim().toLowerCase();
  return articles.filter(a=>{
   if(selectedSource==="own"&&!a.is_own_site)return false;
   if(selectedSource!=="all"&&selectedSource!=="own"&&String(a.friend_id??"")!==selectedSource)return false;
   return !q||a.title.toLowerCase().includes(q)||(a.summary||"").toLowerCase().includes(q)||(a.friend_name||a.author||"").toLowerCase().includes(q);
  });
 },[articles,selectedSource,query]);
 const current=Math.min(page,Math.max(1,Math.ceil(filtered.length/PAGE_SIZE)));
 const paged=filtered.slice((current-1)*PAGE_SIZE,current*PAGE_SIZE);
 useEffect(()=>{if(!shareEnabled)return;const target=chatItemTarget("circle",location.hash);const idx=articles.findIndex(a=>chatItemAnchor("circle",a.id)===target);if(idx>=0){setQuery("");setSelectedSource("all");setPage(Math.floor(idx/PAGE_SIZE)+1);const timer=setTimeout(()=>scrollToChatItem(target),120);return()=>clearTimeout(timer)}},[shareEnabled,articles]);
 const changeSource=(id:string)=>{setSelectedSource(id);setPage(1)};
 const own=articles.filter(a=>a.is_own_site).length;
 const modules:Record<string,React.ReactNode>={
  "center-circle-hero":<div className="ij-postoffice-hero" data-center-card="circle-hero">
   <div className="ij-postoffice-hero-copy"><span className="ij-postoffice-eyebrow">ISLAND POST OFFICE · 岛屿邮局</span><h1><IslandIcon name="circle" size={28}/>海岛朋友圈</h1><p>在岛屿的邮局里，收集好友博客寄来的每一封新信。</p><div className="ij-postoffice-hero-meta"><span><b>{stats.subscribed_friends}</b> 好友订阅</span><span><b>{stats.total_articles}</b> 封来信</span><span><b>+{stats.recent_week_articles}</b> 近 7 日</span></div></div>
   <div className="ij-postoffice-hero-travel"><span className="ij-postoffice-postmark" aria-hidden="true"><IslandIcon name="sailboat" size={30}/><b>POST</b><small>ISLAND</small></span>{shareEnabled&&<ChatPublicSharePicker page={{kind:"circle",title:"海岛朋友圈",url:"/circle/"}} items={articles.map(a=>({kind:"circle",title:a.title,url:chatItemUrl("circle",a.id),description:a.friend_name||undefined}))}/>}<a href="/friends/" className="ij-postoffice-link"><IslandIcon name="friends" size={15}/>友人账 <IslandIcon name="arrow-right" size={15}/></a></div>
  </div>,
  "center-circle-random":<RandomLetter articles={articles}/>,
  "center-circle-filter":<div id="ij-circle-results" className="ij-postoffice-filter" data-center-card="circle-toolbar">
   <div className="ij-postoffice-filter-head"><span className="ij-postoffice-label"><IslandIcon name="folder" size={18}/>来信档案</span><div className="ij-comment-inputs"><Input aria-label="搜索朋友圈文章" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder="搜索标题、摘要或博主名" allowClear onClear={()=>{setQuery("");setPage(1)}} prefix={<IslandIcon name="search" size={16}/>}/></div></div>
   <div className="ij-postoffice-folders" aria-label="按好友筛选">
    <button className="ij-source-filter" type="button" aria-pressed={selectedSource==="all"} onClick={()=>changeSource("all")}>全部 <b>{articles.length}</b></button>
    {own>0&&<button className="ij-source-filter" type="button" aria-pressed={selectedSource==="own"} onClick={()=>changeSource(selectedSource==="own"?"all":"own")}>本站主理人 <b>{own}</b></button>}
    {sources.map(s=><button key={s.friend_id} className="ij-source-filter" type="button" aria-pressed={selectedSource===String(s.friend_id)} onClick={()=>changeSource(selectedSource===String(s.friend_id)?"all":String(s.friend_id))}>{s.avatar&&<Avatar size={17} src={s.avatar} alt=""/>}{s.name} <b>{s.article_count}</b></button>)}
   </div>
  </div>,
  "center-circle-list":<><div className="ij-postoffice-section-head"><span className="ij-postoffice-label"><IslandIcon name="notebook" size={20}/>友圈来信 <b>{filtered.length}</b></span><small>{query?"搜索结果":"按发布时间收录"}</small></div>
   {!paged.length?<Card type="dashed" className="ij-widget-card"><NoData variant="search" size="small" title="暂无匹配的友圈文章"/></Card>:<div className="ij-post-grid ij-postoffice-grid">
    {paged.map(art=><a id={chatItemAnchor("circle",art.id)} key={art.id||art.link} className="ij-postoffice-entry" href={safeHref(art.link)} target={art.is_own_site?undefined:"_blank"} rel={art.is_own_site?undefined:"noopener noreferrer"}>
     <Card pattern="none" className="ij-post-card ij-postoffice-letter" data-tone={tone(art)} data-center-card="circle-article" data-center-card-instance={art.centerCardInstance}>
      <Sender article={art}/>
      <h3 className="ij-post-title">{art.title}</h3>
      <p className="ij-post-excerpt">{art.summary||"点击阅读好友博客原文。"}</p>
      <footer className="ij-postoffice-letter-foot"><span>{art.is_own_site?"本站文章":"好朋友的来信"}</span><span>阅读全文 <IslandIcon name="arrow-right" size={15}/></span></footer>
     </Card>
    </a>)}
   </div>}</>,
  "center-circle-pagination":filtered.length>PAGE_SIZE?<div className="ij-postoffice-pager" data-center-card="circle-pagination"><Pagination total={filtered.length} current={current} pageSize={PAGE_SIZE} variant="teal" showTotal onChange={setPage}/></div>:null,
 };
 return <div className="ij-postoffice">{orderIslandCenterModules(centerItems,Object.keys(modules)).map(id=><div key={id} data-island-center-module={id} style={{display:"contents"}}>{modules[id]}</div>)}</div>;
};