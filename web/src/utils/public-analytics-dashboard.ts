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
export function localDemoDashboard(days:DashboardDays):DashboardState{
 const today=new Date();
 const trend=Array.from({length:days},(_,i)=>{
  const dt=new Date(today.getTime()-(days-1-i)*86400000+8*3600*1000);
  const date=dt.toISOString().slice(0,10);
  const wave=Math.round(Math.sin(i*0.52)*26+Math.cos(i*0.23)*18);
  const spike=(i===days-4?52:i===days-11?38:0);
  const pageviews=Math.max(24,62+wave+spike+((i*13)%19));
  return {date,pageviews,visitors:Math.max(10,Math.round(pageviews*0.44)),sessions:Math.max(12,Math.round(pageviews*0.56))};
 });
 const pv=trend.reduce((s,r)=>s+r.pageviews,0),uv=trend.reduce((s,r)=>s+r.visitors,0);
 const activity=Array.from({length:168},(_,i)=>{
  const day=Math.floor(i/24),hour=i%24;
  const base=hour>=21||hour<=1?16:hour>=14&&hour<=18?14:hour>=9&&hour<=12?9:hour>=2&&hour<=6?1:6;
  const weekend=day>=4?4:0;
  const count=Math.max(0,base+weekend+((day*7+hour*5)%9)-3);
  return {day,hour,count};
 });
 return {
  kind:"demo",
  report:{
   days,pageviews:pv,visitors:uv,sessions:trend.reduce((s,r)=>s+r.sessions,0),
   allTimePageviews:pv*4+1860,allTimeVisitors:uv*3+640,
   previousPageviews:Math.round(pv*0.86),previousVisitors:Math.round(uv*0.91),
   averageDuration:112,online:6,bounceRate:36,trend,geoAvailable:true,articlePublicEnabled:true,through:null,
   activity,
   pages:[{name:"/",count:468},{name:"/archive/",count:164},{name:"/friends/",count:118},{name:"/music/",count:92}],
   sources:[{name:"直接访问",count:268},{name:"GitHub",count:134},{name:"Google",count:96},{name:"Bilibili",count:58}],
   devices:[{name:"Desktop",count:264},{name:"Mobile",count:132},{name:"Tablet",count:28}],
   browsers:[{name:"Chrome",count:186},{name:"Edge",count:84},{name:"Safari",count:68},{name:"Firefox",count:32}],
   countries:[{name:"广东",count:124},{name:"北京",count:88},{name:"浙江",count:76},{name:"江苏",count:64},{name:"上海",count:52},{name:"四川",count:38}],
   articles:[
    {id:1,title:"海岛手账主题与 Astro SSR 实践记录",path:"/posts/article-1/",pageviews:192,visitors:88},
    {id:2,title:"用 animal-island-ui 打造治愈系数据可视化",path:"/posts/article-2/",pageviews:146,visitors:69},
    {id:3,title:"双主题架构隔离与后台可视画布设计",path:"/posts/article-3/",pageviews:118,visitors:54},
    {id:4,title:"从零部署 FastAPI + MySQL 个人博客",path:"/posts/article-4/",pageviews:95,visitors:42},
   ],
  },
 };
}
const requestCache=new WeakMap<Request,Map<string,Promise<DashboardState>>>();
export function readPublicDashboard(days:DashboardDays,request?:Request,options?:{useLocalDemo?:boolean}):Promise<DashboardState>{
 const host=request?new URL(request.url).hostname:"";
 const local=(!process.env.BLOG_PUBLIC_ORIGIN)&&["localhost","127.0.0.1","[::1]"].includes(host);
 const useLocalDemo=options?.useLocalDemo===true&&Boolean(activeAppearancePreview()||local);
 if(!request)return fetchDashboard(days,useLocalDemo);
 let cache=requestCache.get(request);if(!cache){cache=new Map();requestCache.set(request,cache)}
 const key=`${days}:${useLocalDemo?1:0}`;
 let result=cache.get(key);if(!result){result=fetchDashboard(days,useLocalDemo);cache.set(key,result)}
 return result;
}
async function fetchDashboard(days:DashboardDays,useLocalDemo=false):Promise<DashboardState>{
 const preview=activeAppearancePreview();
 if(preview)return preview.purpose==="design"||useLocalDemo?localDemoDashboard(days):{kind:"preview"};
 if(useLocalDemo)return localDemoDashboard(days);
 try{
  const origin=process.env.BLOG_API_ORIGIN||"http://127.0.0.1:18001";
  const response=await fetch(origin+"/api/v1/visit-analytics/public/dashboard?days="+days,{cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(3500)});
  return response.ok?validateDashboard(await response.json(),days):{kind:"unavailable"};
 }catch{return {kind:"unavailable"}}
}
