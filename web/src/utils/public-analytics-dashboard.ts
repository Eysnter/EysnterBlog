import { activeAppearancePreview } from "./appearance-preview-context";

export type DashboardDays = 7 | 30 | 90;
export type Rank = {name:string; count:number;href?:string};
export type Trend = {date:string;pageviews:number;visitors:number;sessions:number};
export type DashboardReport = {
 days:DashboardDays;pageviews:number;visitors:number;sessions:number;averageDuration:number;
 allTimePageviews:number;allTimeVisitors:number;previousPageviews:number;previousVisitors:number;
 online:number|null;bounceRate:number|null;trend:Trend[];pages:Rank[];sources:Rank[];
 devices:Rank[];browsers:Rank[];countries:Rank[];articles:{id:number;title:string;path:string;pageviews:number;visitors:number}[];
 geoAvailable:boolean;articlePublicEnabled:boolean;through:string|null;activity:{day:number;hour:number;count:number}[];
};
export type DashboardState = {kind:"ready"|"demo";report:DashboardReport} | {kind:"disabled"|"unavailable"|"preview"};
export function period(raw:string|null):DashboardDays{return raw==="7"?7:raw==="90"?90:30}
const number=(v:unknown):number=>{if(typeof v!=="number"||!Number.isFinite(v)||v<0)throw Error("Invalid metric");return v};
const count=(v:unknown):number=>{const n=number(v);if(!Number.isSafeInteger(n))throw Error("Invalid count");return n};
const record=(v:unknown):Record<string,unknown>=>{if(v===null||typeof v!=="object"||Array.isArray(v))throw Error("Invalid object");return v as Record<string,unknown>};
const arr=(v:unknown,max:number):unknown[]=>{if(!Array.isArray(v)||v.length>max)throw Error("Invalid rows");return v};
const label=(v:unknown,max=253):string=>{if(typeof v!=="string"||v.length>max)throw Error("Invalid label");return v};
const rank=(v:unknown):Rank[]=>arr(v,30).map(x=>{const r=record(x);return {name:label(r.name),count:count(r.count)}});
export function validateDashboard(raw:unknown,days:DashboardDays):DashboardState{
 try{
  const v=record(raw);
  if(v.enabled!==true||v.publicEnabled!==true||v.dashboardEnabled!==true)return {kind:"disabled"};
  if(v.days!==days||v.timezone!=="Asia/Shanghai")throw Error("Invalid range");
  const pageviews=count(v.pageviews),visitors=count(v.visitors);
  const report:DashboardReport={
   days,pageviews,visitors,sessions:count(v.sessions),averageDuration:number(v.averageDuration),
   allTimePageviews:v.allTimePageviews===undefined?pageviews:count(v.allTimePageviews),
   allTimeVisitors:v.allTimeVisitors===undefined?visitors:count(v.allTimeVisitors),
   previousPageviews:v.previousPageviews===undefined?0:count(v.previousPageviews),
   previousVisitors:v.previousVisitors===undefined?0:count(v.previousVisitors),
   online:v.online===null?null:count(v.online),bounceRate:v.bounceRate===null?null:number(v.bounceRate),
   trend:arr(v.trend,days).map(x=>{const r=record(x),date=label(r.date,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))throw Error("Invalid date");return {date,pageviews:count(r.pageviews),visitors:count(r.visitors),sessions:count(r.sessions)}}),
   pages:rank(v.pages),sources:rank(v.sources),devices:rank(v.devices),browsers:rank(v.browsers),countries:rank(v.countries),
   articles:arr(v.articles,30).map(x=>{const r=record(x),id=count(r.id),path=label(r.path);if(path!==`/posts/article-${id}/`||id<1)throw Error("Invalid article");return {id,path,title:label(r.title,1000),pageviews:count(r.pageviews),visitors:count(r.visitors)}}),
   activity:arr(v.activity,168).map(x=>{const r=record(x),day=count(r.day),hour=count(r.hour);if(day>6||hour>23)throw Error('Invalid hour');return {day,hour,count:count(r.count)}}),
   geoAvailable:v.geoAvailable===true,articlePublicEnabled:v.articlePublicEnabled===true,through:typeof v.through==="string"&&Number.isFinite(Date.parse(v.through))?v.through:null
  };
  if(report.trend.length!==days||new Set(report.trend.map(row=>row.date)).size!==days||(report.bounceRate??0)>100)throw Error("Invalid trend");
  return {kind:"ready",report};
 }catch{return {kind:"unavailable"}}
}
function designDemo(days:DashboardDays):DashboardState{
 const trend=Array.from({length:days},(_,i)=>{const date=new Date(Date.UTC(2026,0,1-days+i+1)).toISOString().slice(0,10);const pageviews=30+((i*17)%65);return {date,pageviews,visitors:Math.floor(pageviews*.46),sessions:Math.floor(pageviews*.58)}});
 const pv=trend.reduce((s,r)=>s+r.pageviews,0),uv=trend.reduce((s,r)=>s+r.visitors,0);
 return {kind:"demo",report:{days,pageviews:pv,visitors:uv,sessions:trend.reduce((s,r)=>s+r.sessions,0),allTimePageviews:pv*4+1280,allTimeVisitors:uv*3+420,previousPageviews:Math.round(pv*.86),previousVisitors:Math.round(uv*.91),averageDuration:88,online:6,bounceRate:42,trend,geoAvailable:true,articlePublicEnabled:true,through:null,activity:Array.from({length:168},(_,i)=>({day:Math.floor(i/24),hour:i%24,count:i%9===0?0:((i*7)%19)+3})),pages:[{name:"/",count:460},{name:"/archive/",count:138},{name:"/friends/",count:94},{name:"/music/",count:76}],sources:[{name:"direct",count:240},{name:"google.com",count:128},{name:"github.com",count:84},{name:"bilibili.com",count:48}],devices:[{name:"desktop",count:240},{name:"mobile",count:120},{name:"tablet",count:24}],browsers:[{name:"chrome",count:160},{name:"safari",count:70},{name:"edge",count:52},{name:"firefox",count:28}],countries:[{name:"中国",count:240},{name:"日本",count:60},{name:"新加坡",count:28}],articles:[]}};
}
const requestCache=new WeakMap<Request,Map<DashboardDays,Promise<DashboardState>>>();
export function readPublicDashboard(days:DashboardDays,request?:Request):Promise<DashboardState>{
 if(!request)return fetchDashboard(days);
 let cache=requestCache.get(request);if(!cache){cache=new Map();requestCache.set(request,cache)}
 let result=cache.get(days);if(!result){result=fetchDashboard(days);cache.set(days,result)}
 return result;
}
async function fetchDashboard(days:DashboardDays):Promise<DashboardState>{
 const preview=activeAppearancePreview();
 if(preview)return preview.purpose==="design"?designDemo(days):{kind:"preview"};
 try{
  const origin=process.env.BLOG_API_ORIGIN||"http://127.0.0.1:18001";
  const response=await fetch(origin+"/api/v1/visit-analytics/public/dashboard?days="+days,{cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(3500)});
  return response.ok?validateDashboard(await response.json(),days):{kind:"unavailable"};
 }catch{return {kind:"unavailable"}}
}
