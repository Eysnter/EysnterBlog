import { activeAppearancePreview } from "./appearance-preview-context";
import { requestProfile } from "./preview";

export interface VisitTotals {
 days:number;timezone:string;pageviews:number;visitors:number;sessions:number;averageDuration:number;through:string|null;
}
export type VisitStatsState={kind:"demo"|"ready";totals:VisitTotals}|{kind:"disabled"|"unavailable"|"preview"};
const demo:VisitStatsState={kind:"demo",totals:{days:30,timezone:"Asia/Shanghai",pageviews:2486,visitors:931,sessions:1258,averageDuration:76,through:null}};
const cache=new WeakMap<Request,Promise<VisitStatsState>>();
export function validateVisitTotals(raw:unknown):VisitStatsState{
 if(!raw||typeof raw!=="object")return {kind:"unavailable"};
 const v=raw as Record<string,unknown>;
 if(v.enabled!==true||v.publicEnabled!==true)return {kind:"disabled"};
 const {pageviews,visitors,sessions,averageDuration}=v;
 if(![pageviews,visitors,sessions].every(n=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0)||typeof averageDuration!=="number"||!Number.isFinite(averageDuration)||averageDuration<0||v.days!==30||v.timezone!=="Asia/Shanghai")return {kind:"unavailable"};
 const through=typeof v.through==="string"&&v.through.length<=50&&Number.isFinite(Date.parse(v.through))?v.through:null;
 return {kind:"ready",totals:{days:30,timezone:"Asia/Shanghai",pageviews:pageviews as number,visitors:visitors as number,sessions:sessions as number,averageDuration,through}};
}
export function readVisitStats(request:Request):Promise<VisitStatsState>{
 const preview=activeAppearancePreview();
 if(preview)return Promise.resolve(preview.purpose==="design"?demo:{kind:"preview"});
 const cached=cache.get(request);if(cached)return cached;
 const value=(async():Promise<VisitStatsState>=>{
  try{
   const profile=await requestProfile(request) as {visitAnalytics?:{enabled?:boolean;publicEnabled?:boolean}};
   if(profile.visitAnalytics?.enabled!==true||profile.visitAnalytics?.publicEnabled!==true)return {kind:"disabled"};
   const origin=process.env.BLOG_API_ORIGIN||"http://127.0.0.1:18001";
   const res=await fetch(origin+"/api/v1/visit-analytics/public",{cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(2500),...(process.env.BLOG_PUBLIC_ORIGIN?{headers:{Origin:process.env.BLOG_PUBLIC_ORIGIN}}:{})});
   return res.ok?validateVisitTotals(await res.json()):{kind:"unavailable"};
  }catch{return {kind:"unavailable"}}
 })();
 cache.set(request,value);return value;
}
