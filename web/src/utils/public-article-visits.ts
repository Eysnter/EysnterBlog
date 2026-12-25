import { activeAppearancePreview } from "./appearance-preview-context";
import { normalizeVisitArticleIds, validateArticleVisits, type ArticleVisitMetrics } from "./article-visit-metrics";
type Flags={visitAnalytics?:{enabled?:boolean;publicEnabled?:boolean;articlePublicEnabled?:boolean}};
/** Called only with IDs already read from the ordinary public article endpoint. No design-preview requests. */
export async function readPublicArticleVisits(ids:readonly unknown[],profile:Flags|null|undefined):Promise<Map<number,ArticleVisitMetrics>>{
 const normalized=normalizeVisitArticleIds(ids);
 if(activeAppearancePreview()||!normalized.length||profile?.visitAnalytics?.enabled!==true||profile.visitAnalytics.publicEnabled!==true||profile.visitAnalytics.articlePublicEnabled!==true)return new Map();
 try{
  const origin=process.env.BLOG_API_ORIGIN||"http://127.0.0.1:18001";
  const endpoint=new URL("/api/v1/visit-analytics/public/articles",origin);
  endpoint.searchParams.set("ids",normalized.join(","));
  const response=await fetch(endpoint,{cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(2000),...(process.env.BLOG_PUBLIC_ORIGIN?{headers:{Origin:process.env.BLOG_PUBLIC_ORIGIN}}:{})});
  return response.ok?validateArticleVisits(await response.json(),normalized):new Map();
 }catch{return new Map()}
}
