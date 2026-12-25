export type VisitAnalyticsDays=7|30|90;
export interface VisitSettings {enabled:boolean;publicEnabled:boolean;performanceEnabled?:boolean;articlePublicEnabled?:boolean;dashboardEnabled?:boolean}
export interface VisitTrend {date:string;pageviews:number;visitors:number;sessions:number}
export interface VisitBreakdown {name:string;count:number}
export interface VisitSummary extends VisitSettings {
 days:VisitAnalyticsDays;timezone:'Asia/Shanghai';
 pageviews:number;visitors:number;sessions:number;averageDuration:number;
 online?:number;bounceRate?:number|null;completedSessions?:number;
 entries?:VisitBreakdown[];exits?:VisitBreakdown[];countries?:VisitBreakdown[];provinces?:VisitBreakdown[];geoAvailable?:boolean;
 pathTransitions?:{from:string;to:string;count:number}[];
 articles?:{id:number;path:string;title:string;pageviews:number;visitors:number}[];
 trend:VisitTrend[];pages:VisitBreakdown[];sources:VisitBreakdown[];devices:VisitBreakdown[];browsers:VisitBreakdown[];
}
const record=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const count=(v:unknown):number=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)throw Error('Invalid count');return v};
const duration=(v:unknown):number=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw Error('Invalid duration');return v};
export function validateVisitSettings(v:unknown):VisitSettings{
 const obj=record(v);
 if(typeof obj.enabled!=='boolean'||typeof obj.publicEnabled!=='boolean'||(!obj.enabled&&obj.publicEnabled))throw Error('Invalid settings');
 const optional:Partial<VisitSettings>={};
 for(const key of ['performanceEnabled','articlePublicEnabled','dashboardEnabled'] as const){if(obj[key]!==undefined){if(typeof obj[key]!=='boolean'||(!obj.enabled&&obj[key]))throw Error('Invalid settings');if((key==='articlePublicEnabled'||key==='dashboardEnabled')&&obj[key]&&!obj.publicEnabled)throw Error('Invalid settings');optional[key]=obj[key];}}
 return {enabled:obj.enabled,publicEnabled:obj.publicEnabled,...optional};
}
function rows(v:unknown):VisitBreakdown[]{
 if(!Array.isArray(v)||v.length>500)throw Error('Invalid rows');
 return v.map(item=>{const row=record(item);if(typeof row.name!=='string'||row.name.length>1000)throw Error('Invalid row');return{name:row.name,count:count(row.count)}});
}
export function validateVisitSummary(v:unknown,days:VisitAnalyticsDays):VisitSummary{
 const obj=record(v),settings=validateVisitSettings(obj);
 if(obj.days!==days||obj.timezone!=='Asia/Shanghai'||!Array.isArray(obj.trend)||obj.trend.length>days)throw Error('Invalid period');
 const seen=new Set<string>();
 const trend=obj.trend.map(item=>{
  const r=record(item),date=r.date;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||seen.has(date))throw Error('Invalid date');
  seen.add(date);return{date,pageviews:count(r.pageviews),visitors:count(r.visitors),sessions:count(r.sessions)};
 }).sort((a,b)=>a.date.localeCompare(b.date));
 const optional:Partial<VisitSummary>={};
 if(obj.online!==undefined)optional.online=count(obj.online);
 if(obj.completedSessions!==undefined)optional.completedSessions=count(obj.completedSessions);
 if(obj.bounceRate!==undefined){if(obj.bounceRate!==null&&(typeof obj.bounceRate!=='number'||!Number.isFinite(obj.bounceRate)||obj.bounceRate<0||obj.bounceRate>100))throw Error('Invalid bounce rate');optional.bounceRate=obj.bounceRate as number|null}
 for(const key of ['entries','exits','countries','provinces'] as const){if(obj[key]!==undefined)optional[key]=rows(obj[key]);}
 if(typeof obj.geoAvailable==='boolean')optional.geoAvailable=obj.geoAvailable;
 if(Array.isArray(obj.pathTransitions)){optional.pathTransitions=obj.pathTransitions.map(item=>{const r=record(item);if(typeof r.from!=='string'||typeof r.to!=='string')throw Error('Invalid path');return {from:r.from,to:r.to,count:count(r.count)}})}
 if(Array.isArray(obj.articles)){optional.articles=obj.articles.map(item=>{const r=record(item);if(typeof r.path!=='string'||typeof r.title!=='string')throw Error('Invalid article');return{id:count(r.id),path:r.path,title:r.title,pageviews:count(r.pageviews),visitors:count(r.visitors)}})}
 return {...settings,...optional,days,timezone:'Asia/Shanghai',pageviews:count(obj.pageviews),visitors:count(obj.visitors),sessions:count(obj.sessions),averageDuration:duration(obj.averageDuration),trend,pages:rows(obj.pages),sources:rows(obj.sources),devices:rows(obj.devices),browsers:rows(obj.browsers)};
}
export function formatVisitDuration(seconds:number){
 const total=Math.round(seconds),hours=Math.floor(total/3600),mins=Math.floor(total%3600/60),secs=total%60;
 return (hours?hours+'小时':'')+(mins?mins+'分':'')+secs+'秒';
}
