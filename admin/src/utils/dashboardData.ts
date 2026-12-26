type Timestamp=string|null|undefined;
const p=(n:number)=>String(n).padStart(2,"0");
/** Calendar uses the viewer's local day. Date-only fields are already civil dates;
 * full ISO timestamps (including offsets) must pass through Date. */
export function localDayKey(value:Timestamp|Date):string{
 if(!value)return "";
 if(typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)){
  const parsed=new Date(value+"T00:00:00Z");
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value?value:"";
 }
 const date=value instanceof Date?value:new Date(value);
 if(!Number.isFinite(date.getTime()))return "";
 return date.getFullYear()+"-"+p(date.getMonth()+1)+"-"+p(date.getDate());
}
export function shanghaiDayKey(value:Date):string{
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(value);
 const part=(type:string)=>parts.find(x=>x.type===type)?.value;
 return part("year")+"-"+part("month")+"-"+part("day");
}
export function countOrNull(value:unknown):number|null{
 return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0?value:null;
}
export function articleDashboardCounts(result:unknown):{posts:number|null;publishedPosts:number|null}{
 const r=result as {total?:unknown;stats?:{total?:unknown;public?:unknown}}|null|undefined;
 const total=countOrNull(r?.stats?.total)??countOrNull(r?.total);
 const publicCount=countOrNull(r?.stats?.public);
 return {posts:total,publishedPosts:publicCount!==null&&total!==null&&publicCount<=total?publicCount:null};
}
export function publishPercentage(total:number|null,published:number|null):number|null{
 if(total===null||published===null||published>total)return null;
 return total===0?0:Math.round(published/total*100);
}
export function dashboardNumber(value:number|null):string|number{return value??"—"}
/** With descending created-date pages, dates strictly newer than the oldest
 * returned item are complete; the cutoff date itself may be partial. */
export function calendarMayBeIncomplete(day:string,loaded:readonly string[]|null,total:number|null):boolean{
 if(loaded===null||total===null)return true;
 if(loaded.some(value=>!value))return true;
 if(total<=loaded.length)return false;
 const earliest=[...loaded].sort()[0];
 return !earliest||day<=earliest;
}
