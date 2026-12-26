import { Avatar, Card } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import { IslandChartBox } from "./IslandDataVisuals";
import type { IslandDedicatedData } from "./types";
import type { ChartTooltipMode } from "@utils/page-widgets";
import "./island-circle-postoffice.css";

type Circle=NonNullable<IslandDedicatedData["circle"]>;
export function CirclePulse({circle,title,preview,tooltipMode}:{circle?:Circle;title?:string;preview:boolean;tooltipMode?:ChartTooltipMode}){
 const points=circle?.dailyCounts||[];
 const metrics=[{n:circle?.totalArticles??0,label:"收录文章",icon:"book"},{n:circle?.subscribedFriends??0,label:"活跃源",icon:"friends"},{n:circle?.totalFriends??0,label:"友链数",icon:"link"}] as const;
 return <Card pattern="none" className="ij-widget-card ij-circle-pulse">
  <div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name="activity" size={19}/><span>{title||"友圈脉搏统计"}</span></span><span className="ij-circle-week">近7日 <b>+{circle?.recentWeekArticles??0}</b></span></div>
  <div className="ij-circle-ledger">{metrics.map(m=><div key={m.label}><IslandIcon name={m.icon} size={16}/><strong>{m.n.toLocaleString("zh-CN")}</strong><small>{m.label}</small></div>)}</div>
  <div className="ij-circle-chart-label"><span><i/> 来信数量</span><small>月度来信 · 近6个月</small></div>
  {points.length>0?<IslandChartBox className="ij-circle-pulse-chart" type="area" smooth={false} min={0} compact isPreview={preview} tooltipMode={tooltipMode} height={180} legend={false} categories={points.map(b=>b.label)} series={[{name:"来信数量",data:points.map(b=>b.count),color:"#428c70"}]}/>:<p className="ij-postoffice-empty">暂无来信统计</p>}
  {circle?.lastSyncAt&&<p className="ij-circle-sync">最近同步 {circle.lastSyncAt.replace("T"," ").slice(0,16)}</p>}
 </Card>
}
export function CircleActiveBloggers({circle,title,limit=5}:{circle?:Circle;title?:string;limit?:number}){
 const rows=[...(circle?.sources||[])].filter(r=>r.count>0).sort((a,b)=>b.count-a.count||(b.latest||"").localeCompare(a.latest||"")||a.name.localeCompare(b.name)).slice(0,Math.max(1,limit));
 return <Card pattern="none" className="ij-widget-card ij-circle-rank">
  <div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name="trophy" size={19}/><span>{title||"近期活跃博主"}</span></span><span className="ij-circle-rank-note">来信榜</span></div>
  {!rows.length?<p className="ij-postoffice-empty">暂无活跃排行</p>:<ol className="ij-circle-rank-list">{rows.map((row,idx)=><li key={row.id??row.name}>
   <a href={row.id!=null?"/circle/?source="+encodeURIComponent(String(row.id))+"#ij-circle-results":"/circle/"} className="ij-circle-rank-row" title={row.name+" · "+row.count+"篇"}>
    <span className={"ij-circle-medal is-rank-"+(idx+1)} aria-label={"第"+(idx+1)+"名"}>{idx+1}</span>
    <span className="ij-circle-blog-avatar"><Avatar size={30} src={row.avatar||undefined} alt={row.name}>{row.name.slice(0,1)}</Avatar></span>
    <span className="ij-circle-blog-identity"><b>{row.name}</b><small>{row.latest?"最近 "+row.latest:"更新日期未知"}</small></span>
    <strong className="ij-circle-blog-count">{row.count}<small> 篇</small></strong>
   </a>
  </li>)}</ol>}
 </Card>
}