export type ArticleVisitMetrics={pageviews:number;visitors:number};
export const normalizeVisitArticleIds=(ids:readonly unknown[])=>[...new Set(ids.filter((id):id is number=>typeof id==="number"&&Number.isSafeInteger(id)&&id>0&&id<=9999999999))].slice(0,30);
const count=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
export function validateArticleVisits(raw:unknown,ids:readonly unknown[]):Map<number,ArticleVisitMetrics>{
 const result=new Map<number,ArticleVisitMetrics>();
 if(!raw||typeof raw!=="object")return result;
 const v=raw as Record<string,unknown>;
 if(v.enabled!==true||v.publicEnabled!==true||v.articlePublicEnabled!==true||v.days!==30||!Array.isArray(v.articles))return result;
 const requested=new Set(normalizeVisitArticleIds(ids));
 for(const row of v.articles){
  if(!row||typeof row!=="object"||!requested.has(row.id)||row.path!==`/posts/article-${row.id}/`||!count(row.pageviews)||!count(row.visitors)||row.visitors>row.pageviews)continue;
  result.set(row.id,{pageviews:row.pageviews,visitors:row.visitors});
 }
 return result;
}
