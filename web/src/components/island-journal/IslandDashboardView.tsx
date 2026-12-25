import React, { useEffect, useState } from "react";
import { Button, Card, Chart, CountUp, Divider, NoData, Tag, Title, type ChartSeries, type CardProps } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { DashboardDays, DashboardState, Rank } from "@utils/public-analytics-dashboard";
import type { DashboardSectionPref } from "@utils/appearance";

interface IslandDashboardViewProps {
 state: DashboardState;
 days: DashboardDays;
 siteName: string;
 uptimeDays: number;
 articleCount: number;
 diaryCount: number;
 totalWords: number;
 albumCount: number;
 photoCount: number;
 categories: { name: string; count: number }[];
 tags: { name: string; count: number }[];
 sections?: DashboardSectionPref[];
 sideWidgetIds?: string[];
 contentActivity?: string[];
 designPreview?: boolean;
}
const DEFAULT_SECTIONS: DashboardSectionPref[] = [
 {id:"metrics",visible:true},{id:"trend",visible:true},{id:"rhythm",visible:true},
 {id:"activity",visible:true},{id:"donuts",visible:true},{id:"map",visible:true},
];
const chartGrid = {display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,280px),1fr))",gap:18} as const;

export const IslandDashboardView: React.FC<IslandDashboardViewProps> = ({
 state,days,siteName,uptimeDays,articleCount,diaryCount,totalWords,albumCount,photoCount,categories,tags,
 sections=DEFAULT_SECTIONS,sideWidgetIds=[],contentActivity=[],designPreview=false,
}) => {
 const [mounted,setMounted]=useState(false);
 useEffect(()=>{setMounted(true)},[]);
 const report = state.kind==="ready"||state.kind==="demo" ? state.report : null;
 const sideSet = new Set(sideWidgetIds);
 const RankList = ({rows}:{rows:Rank[]}) => rows.length ? <div className="ij-cat-list">
   {rows.slice(0,8).map((row,i)=><div className="ij-cat-item" key={row.name+i}>
     <span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{row.name}</span>
     <Tag size="small" variant="soft" color="app-teal">{row.count.toLocaleString("zh-CN")}</Tag>
   </div>)}
 </div> : <NoData variant="simple" size="small" title="暂无统计记录"/>;
 const CardTitle=({children}:{children:React.ReactNode})=><div style={{marginBottom:10}}><Title variant="tab" size="small" color="app-teal">{children}</Title></div>;
 const metrics=report ? [
  {id:"dashboard-pageviews",label:"累计页面浏览",value:report.allTimePageviews,pattern:"app-yellow",icon:"sparkle"},
  {id:"dashboard-visitors",label:"累计独立访客",value:report.allTimeVisitors,pattern:"app-pink",icon:"friends"},
  {id:"dashboard-today-visitors",label:"今日访客",value:report.trend.at(-1)?.visitors??0,pattern:"app-green",icon:"sailboat"},
  {id:"dashboard-today-pageviews",label:"今日浏览",value:report.trend.at(-1)?.pageviews??0,pattern:"app-blue",icon:"feather"},
 ] as const : [
  {id:undefined,label:"公开手账总数",value:articleCount,pattern:"app-yellow",icon:"sparkle"},
  {id:undefined,label:"岛屿日记篇数",value:diaryCount,pattern:"app-pink",icon:"friends"},
  {id:undefined,label:"稳定航行天数",value:Math.max(1,uptimeDays),pattern:"app-green",icon:"sailboat"},
  {id:undefined,label:"累计创作字数",value:totalWords,pattern:"app-blue",icon:"feather"},
 ] as const;
 const showCharts=mounted && !designPreview;
 const renderRank=(id:string,title:string,rows:Rank[],pattern:CardProps["pattern"],kind:"ring"|"pie"="ring") => (
   <Card data-center-card={id} pattern={pattern} className="ij-widget-card" key={id}>
     <CardTitle>{title}</CardTitle>
     {showCharts && rows.length>0 ? <Chart type={kind} height={240} series={[{name:title,data:rows.slice(0,6).map(r=>({name:r.name,value:r.count}))}]} showLabels={true}/> : <RankList rows={rows}/>}
   </Card>
 );
 const dailyActivity=(contentActivity.length?contentActivity:(report?.trend??[]).filter(r=>r.pageviews>0).map(r=>r.date));
 const rhythmCounts=new Map<string,number>();
 for(const value of dailyActivity){const day=String(value).slice(0,10); rhythmCounts.set(day,(rhythmCounts.get(day)??0)+1);}
 const rhythmRows=Array.from(rhythmCounts.entries()).sort(([a],[b])=>a.localeCompare(b)).slice(-8).map(([name,count])=>({name,count}));
 const weekDays=["周一","周二","周三","周四","周五","周六","周日"];
 const activityRows=weekDays.map((name,day)=>({name,count:(report?.activity??[]).filter(row=>row.day===day).reduce((s,row)=>s+row.count,0)}));
 const chartTrend:ChartSeries[]=report?[{name:"页面浏览 (PV)",data:report.trend.map(r=>r.pageviews),color:"#19c8b9"},{name:"独立访客 (UV)",data:report.trend.map(r=>r.visitors),color:"#f59e0b"}]:[];
 const renderSection=(id:DashboardSectionPref["id"])=>{
  switch(id){
   case "metrics":return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,150px),1fr))",gap:14}}>
    {metrics.map(metric=><Card key={metric.label} data-center-card={metric.id} pattern={metric.pattern} className="ij-widget-card" style={{textAlign:"center"}}>
      <div style={{display:"flex",justifyContent:"center",marginBottom:6}}><IslandIcon name={metric.icon} size={22}/></div>
      {showCharts?<CountUp end={metric.value} isCounting duration={1.1} variant="island" size="middle" thousandsSeparator=","/>:<strong style={{fontSize:24,color:"var(--ij-ink-strong)"}}>{metric.value.toLocaleString("zh-CN")}</strong>}
      <div className="ij-stat-label">{metric.label}</div>
    </Card>)}
   </div>;
   case "trend":return report&&<Card pattern="default" className="ij-widget-card" data-center-card="dashboard-trend">
    <CardTitle>近 {days} 天海岛访问趋势</CardTitle>
    {showCharts?<Chart type="area" smooth={true} height={270} categories={report.trend.map(r=>r.date.slice(5))} series={chartTrend}/>:<RankList rows={report.trend.slice(-7).map(r=>({name:r.date,count:r.pageviews}))}/>}
   </Card>;
   case "rhythm":return <Card pattern="app-green" className="ij-widget-card" data-center-card="dashboard-rhythm">
     <CardTitle>创作更新节奏</CardTitle><RankList rows={rhythmRows}/>
   </Card>;
   case "activity":return report&&<Card pattern="default" className="ij-widget-card" data-center-card="dashboard-activity">
     <CardTitle>访问活跃度</CardTitle><RankList rows={activityRows}/>
   </Card>;
   case "donuts":return report&&<div style={chartGrid}>
      {!sideSet.has("dash-devices")&&renderRank("dashboard-devices","访客设备占比",report.devices,"app-pink")}
      {!sideSet.has("dash-browsers")&&renderRank("dashboard-browsers","浏览器偏好",report.browsers,"app-yellow","pie")}
      {!sideSet.has("dash-sources")&&renderRank("dashboard-sources","流量来源",report.sources,"app-green")}
   </div>;
   case "map":return report&&!sideSet.has("dash-regions")&&renderRank("dashboard-region","地域分布",report.countries,"app-blue");
  }
 };
	return (
		<div style={{ display: "grid", gap: 20 }}>
			{/* Torn-paper Telemetry Header */}
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<Card pattern="app-teal" className="ij-welcome-card" data-center-card="dashboard-hero">
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="compass" size={24} />
								<span>{siteName} · 海岛观测站</span>
							</h1>
							<p className="ij-welcome-sub">
								公开匿名统计与内容创作脉搏，采用 animal-island-ui 手绘图表实时呈现。
							</p>
						{state.kind === "demo" && <Tag size="small" variant="outlined" color="app-teal">设计示例 · 合成数据</Tag>}
						</div>
						<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
							{([7, 30, 90] as DashboardDays[]).map((d) => (
								<a key={d} href={`/dashboard/?range=${d}`}>
									<Button type={days === d ? "primary" : "default"} size="small">
										近 {d} 天
									</Button>
								</a>
							))}
						</div>
					</div>
				</Card>
			</div>

   {sections.filter(sec=>sec.visible).map(sec=><React.Fragment key={sec.id}>{renderSection(sec.id)}</React.Fragment>)}
   {!report&&<Card type="dashed" className="ij-widget-card" data-center-card="dashboard-empty">
      <NoData variant="default" size="small" title={state.kind === "disabled" ? "站点未开启公开访客统计" : "访客遥测数据暂不可用"} description="下方仍然展示公开内容统计。"/>
   </Card>}
   <div style={chartGrid}>
    <Card pattern="app-green" className="ij-widget-card"><CardTitle>手账分类分布</CardTitle>
    {showCharts&&categories.length>0?<Chart type="column" height={240} categories={categories.slice(0,8).map(c=>c.name)} series={[{name:"文章数",data:categories.slice(0,8).map(c=>c.count),color:"#82d5bb"}]} legend={false}/>:<RankList rows={categories}/>}
    </Card>
    {!report&&<Card pattern="app-pink" className="ij-widget-card"><CardTitle>热门标签分布</CardTitle><RankList rows={tags}/></Card>}
   </div>
   {report&&<>
    <Divider type="ocean-wave"/>
    {renderRank("dashboard-popular",report.articlePublicEnabled&&report.articles.length?"热门文章":"热门页面访问路径",report.articlePublicEnabled&&report.articles.length?report.articles.map(a=>({name:a.title,count:a.pageviews})):report.pages,"app-blue")}
   </>}
   <Card pattern="default" className="ij-widget-card" data-center-card="dashboard-footer">
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
     <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
      <Tag size="small" variant="soft" color="app-teal">公开手账 {articleCount} 篇</Tag>
      <Tag size="small" variant="soft" color="app-pink">岛屿日记 {diaryCount} 条</Tag>
      <Tag size="small" variant="soft" color="app-yellow">留影相簿 {albumCount} 册 · {photoCount} 张</Tag>
      <Tag size="small" variant="soft" color="app-green">航行 {Math.max(1,uptimeDays)} 天</Tag>
      <Tag size="small" variant="soft" color="app-blue">创作 {totalWords.toLocaleString("zh-CN")} 字</Tag>
      {report?.online!=null&&<Tag size="small" variant="solid" color="app-green">当前在线 {report.online} 人</Tag>}
     </div>
     {report&&<span style={{fontSize:12.5,fontWeight:700,color:"var(--ij-ink-soft)"}}>近 {days} 天浏览 {report.pageviews} · 访客 {report.visitors} · 平均停留 {Math.round(report.averageDuration)}s</span>}
    </div>
   </Card>
  </div>
 );
};
