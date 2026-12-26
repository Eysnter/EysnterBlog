const apiOrigin = process.env.BLOG_API_ORIGIN || "http://127.0.0.1:18001";
import {getCategoryUrl} from "./url-utils";
import {siteConfig} from "../config/siteConfig";
import { activeAppearancePreview, appearanceForPreview } from "./appearance-preview-context";
import { designFeed } from "./design-preview-fixtures";
export interface Article {
 updated:string; id:number; slug:string; title:string; published:string; tags:string[]; category:string;
 description:string; pinned:boolean; image:string; raw_image?:string; show_cover?:boolean; words:number; revision:string; body:string;
}

export async function readArticles(id = "") {
 try {
  const response = await fetch(apiOrigin+"/articles"+id, {cache:"no-store",signal:AbortSignal.timeout(5000)});
  if(response.status===404) return null;
  if(response.ok) return await response.json();
 } catch {}
 throw new Error("Article service unavailable");
}

export function unavailable(status:number) {
 return new Response(status===404?"文章不存在":"文章服务暂不可用",{status,headers:{"Cache-Control":"no-store","Content-Type":"text/plain;charset=utf-8"}});
}

export async function readProfile(request?:Request):Promise<{
 site_name:string;
 site_icon?:string;
 site_announcement?:string;
 site_signature?:string;
 profile_image?:string;
 appearance_settings?:Record<string, unknown>;
 visitAnalytics?:{enabled?:boolean;publicEnabled?:boolean;articlePublicEnabled?:boolean;performanceEnabled?:boolean;eventKeys?:string[]};
}> {
 const headers=new Headers();
 // Server-owned deployment origin selects this site; never trust a browser-supplied Origin.
 if(process.env.BLOG_PUBLIC_ORIGIN)headers.set("origin",process.env.BLOG_PUBLIC_ORIGIN);
 if(request && !activeAppearancePreview()){
  headers.set("x-blog-page",encodeURI(new URL(request.url).pathname).slice(0,500));
  headers.set("user-agent",request.headers.get("user-agent")||"");
  const address=process.env.BLOG_PUBLIC_ORIGIN && request.headers.get("x-forwarded-for");
  if(address && /^[a-fA-F0-9.:]+$/.test(address)) headers.set("x-forwarded-for",address);
 }
 const res=await fetch(apiOrigin+"/api/v1/site-config/public",{headers,cache:"no-store",signal:AbortSignal.timeout(3000)});
 if(!res.ok) throw new Error("Site config unavailable");
 const profile=await res.json();
 if(typeof profile.site_name!=="string"||!profile.site_name.trim())profile.site_name=siteConfig.title;
 if (profile.site_announcement) {
  profile.site_announcement = profile.site_announcement
   .replace(/<\/?br\s*\/?>/gi, "\n")
   .replace(/\r\n?/g, "\n")
   .trim();
 }
 for(const key of ["profile_image","site_icon"]){
  const src=typeof profile[key]==="string"?profile[key]:"";
  if(key==="profile_image"&&src==="/images/default-profile.png")continue;
  const asset=src.split("/api/v1/proxy/oss/")[1];
  profile[key]=asset?.startsWith("site_images/") ? "/media/assets/"+asset+"/" : /^https:\/\//.test(src)?src:undefined;
 }
 return profile;
}

export async function archivePosts(request:Request,feed=false) {
 const entries:Article[]=[...await requestArticles(request)];
 if(feed) entries.sort((a,b)=>b.updated.localeCompare(a.updated));
 else entries.sort((a,b)=>Date.parse(b.published)-Date.parse(a.published));
 return entries.map(p=>({slug:p.slug,url:"/posts/"+p.slug+"/",data:{...p,published:new Date(p.published)}}));
}

const profiles = new WeakMap<Request, ReturnType<typeof readProfile>>();
export function requestProfile(request: Request): ReturnType<typeof readProfile> {
 const preview=activeAppearancePreview();
 if(preview){
  preview.profile ??= readProfile().then(profile=>({...profile,appearance_settings:appearanceForPreview(profile.appearance_settings,preview)}));
  return preview.profile as ReturnType<typeof readProfile>;
 }
 let value=profiles.get(request);
 if(!value) {
  value=readProfile(request);
  profiles.set(request,value);
 }
 return value;
}

const lists = new WeakMap<Request,Promise<Article[]>>();
export function requestArticles(request: Request):Promise<Article[]> {
 let value=lists.get(request);
 if(!value){
  value=readArticles().then(posts=>{
   if(!Array.isArray(posts)) throw new Error("Invalid public article list");
   const context=activeAppearancePreview(); if(context?.purpose==="design"){context.feedEmpty=posts.length===0;return designFeed(posts)}
   return posts;
  });
  lists.set(request,value);
 }
 return value;
}

export async function articleIndex(request:Request) {
 const [posts, profile]=await Promise.all([requestArticles(request), requestProfile(request).catch(()=>null)]);
 const tags=new Map<string,number>(), categories=new Map<string,number>();
 let words=0, earliest=Infinity, latest=0, totalPosts=0;
 for(const p of posts){
  if(p.tags.length) totalPosts++;
  for(const t of new Set(p.tags)) tags.set(t,(tags.get(t)??0)+1);
  const category=p.category.trim();
  categories.set(category,(categories.get(category)??0)+1);
  words+=p.words;
  earliest=Math.min(earliest,Date.parse(p.published));
  latest=Math.max(latest,Date.parse(p.updated),Date.parse(p.published));
 }
 const rawStart = (profile?.appearance_settings as { extras?: { siteStartDate?: string } } | undefined)?.extras?.siteStartDate;
 const startMs = rawStart && /^\d{4}-\d{2}-\d{2}$/.test(rawStart) ? Date.parse(`${rawStart}T00:00:00Z`) : Date.UTC(2025,2,20);
 return {
  tags:Array.from(tags,([name,count])=>({name,count})),totalPosts,
  categories:Array.from(categories,([name,count])=>({name:name||"未分类",count,url:getCategoryUrl(name)})),
  stats:{posts:posts.length,words,tags:tags.size,categories:categories.size,
   days:Math.max(1,Math.floor((Date.now()-(Number.isFinite(startMs)?startMs:Date.UTC(2025,2,20)))/86400000)),lastActivity:latest?new Date(latest).toISOString():null}
 };
}
