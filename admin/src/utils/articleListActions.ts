export async function runArticleBatch(ids:readonly number[],action:(id:number)=>Promise<unknown>) {
 const succeeded:number[]=[],failed:number[]=[];
 // Serial actions avoid overloading storage and preserve per-ID outcomes.
 for(const id of new Set(ids)){try{await action(id);succeeded.push(id)}catch{failed.push(id)}}
 return {succeeded,failed};
}
const tags=(value:string)=>value.split(/[,，;；]/).map(x=>x.trim()).filter(Boolean);
export function mergeArticleTags(existing:string|null|undefined,entered:string,mode:'add'|'replace') {
 return [...new Set([...(mode==='add'?tags(existing||''):[]),...tags(entered)])].join(',');
}
export function canReorderArticles(filters:{sort?:string;status?:string;search?:string;category?:string;subcategory?:string;tag?:string;year?:number;date_from?:string;date_to?:string;pinned?:boolean}) {
 return (!filters.sort||filters.sort==='default')&&(!filters.status||filters.status==='all')&&!filters.search&&!filters.category&&!filters.subcategory&&!filters.tag&&!filters.year&&!filters.date_from&&!filters.date_to&&filters.pinned===undefined;
}
