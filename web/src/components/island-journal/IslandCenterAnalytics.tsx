import React,{useState} from "react";
import { Card, Tag, Title } from "animal-island-ui";
import {IslandActivityHeatmap,IslandRhythmHeatmap} from "./IslandDataVisuals";
import type {IslandCenterItem} from "@utils/island-center-layout";
import type {DashboardState,DashboardDays} from "@utils/public-analytics-dashboard";
import {widgetItemHostAttrs} from "@utils/widget-card-bg";
export interface IslandCenterAnalyticsData {
 state:DashboardState|null;
 days:DashboardDays;
 contentActivity:string[];
 articleCount:number;
 diaryCount:number;
}
/** Wide counterpart of the compact native sidebar cards. Both use identical heatmap primitives and report data. */
export function IslandCenterAnalytics({item,data}:{item:IslandCenterItem;data:IslandCenterAnalyticsData}){
 const {state,days,contentActivity,articleCount,diaryCount}=data;
 const report=state&&(state.kind==="ready"||state.kind==="demo")?state.report:null;
 const activity=item.id==="dash-activity";
 const [collapsed,setCollapsed]=useState(Boolean(item.defaultCollapsed));
 if(activity&&!report)return null;
 if(!activity&&item.id!=="dash-rhythm")return null;
 const title=item.customTitle||(activity?"海岛昼夜潮汐":"小岛集章手账簿");
 const timestamps=contentActivity.length?contentActivity:(report?.trend??[]).filter(r=>r.pageviews>0).map(r=>r.date+"T12:00:00Z");
 const {style,...attrs}=widgetItemHostAttrs(item);
 const css=Object.fromEntries(typeof style==="string"?style.split(";").filter(Boolean).map(pair=>{const i=pair.indexOf(":");return [pair.slice(0,i),pair.slice(i+1)]}):[]);
 return <div data-island-center-module={item.id} className="ij-widget-host ij-center-analytics-host" {...attrs} style={css as React.CSSProperties}>
  <Card pattern={activity?"default":"app-green"} className="ij-widget-card ij-dash-panel" data-center-card={activity?"dashboard-activity":"dashboard-rhythm"}>
    <div className="ij-dash-sec-head" {...(item.defaultCollapsed?{role:'button',tabIndex:0,'aria-expanded':!collapsed,onClick:()=>setCollapsed(v=>!v),onKeyDown:(event:React.KeyboardEvent)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setCollapsed(v=>!v)}},style:{cursor:'pointer'}}:{})}><div>
      <div className="ij-dash-kicker">{activity?"DAY & NIGHT TIDE":"JOURNAL STAMP BOOK"}</div>
      <div className="ij-dash-sec-title-row"><Title variant="tab" size="small" color="app-teal">{title}</Title>
      <Tag size="small" variant={activity?"soft":"solid"} color={activity?"app-blue":"app-green"}>{activity?`近 ${days} 天`:"持续盖章中"}</Tag></div>
      <p className="ij-dash-sec-desc">{activity?"观察旅人们偏爱在晨光、午后、黄昏还是星夜登上这座小岛":"每写下一篇手账、日记或上传一组回忆，就在日历上盖一枚小绿章"}</p>
    </div></div>
    {!collapsed&&(activity&&report?<IslandActivityHeatmap activity={report.activity} todayVisitors={report.trend.at(-1)?.visitors??0} days={days}/>:<IslandRhythmHeatmap timestamps={timestamps} articleCount={articleCount} diaryCount={diaryCount}/>)}
  </Card>
 </div>
}
