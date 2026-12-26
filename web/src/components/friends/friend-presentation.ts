import type { FriendHealthInfo } from "../../utils/sections";

type FriendState = {visibility_status?: string; health?: FriendHealthInfo|null};
export function friendBlocked(friend:FriendState):boolean {
 return friend.visibility_status==="temporarily_unavailable"||friend.health?.status==="offline";
}
export function healthLabel(health?:FriendHealthInfo|null):string {
 if(!health||health.stale||health.status==="unknown")return "未检测";
 if(health.status==="blocked")return "无法验证";
 if(health.status==="restricted")return "访问受限";
 if(health.status==="offline")return "暂未连通";
 if(health.latency_ms!=null)return health.latency_ms+" ms";
 return health.status==="slow"?"较慢":"正常";
}
export function healthTitle(health?:FriendHealthInfo|null):string {
 const label=healthLabel(health);
 return health?.checked_at?label+" · 服务端探测 "+health.checked_at.replace("T"," ").slice(0,16)+" UTC":label+" · 等待后台探测";
}
export function clickLabel(visitor?:number,owner?:number):string {
 if(visitor==null||owner==null)return "—";
 return String(visitor+owner);
}
export function clickTitle(visitor?:number,owner?:number):string {
 return visitor==null||owner==null?"暂无记录":`访客 ${visitor} 次 · 站主 ${owner} 次`;
}
const recentClicks=new Map<number,number>();
export function trackFriendClick(id:number):void{
 if(typeof document==="undefined"||document.documentElement.hasAttribute("data-appearance-preview")||!Number.isSafeInteger(id)||id<=0)return;
 if(navigator.doNotTrack==="1"||(navigator as Navigator&{globalPrivacyControl?:boolean}).globalPrivacyControl)return;
 if(!globalThis.crypto?.randomUUID)return;
 const now=Date.now();if(now-(recentClicks.get(id)||0)<1500)return;
 recentClicks.set(id,now);
 const body=JSON.stringify({link_id:id,event_id:crypto.randomUUID()});
 void fetch("/api/friends/click",{method:"POST",headers:{"Content-Type":"application/json"},body,keepalive:true}).catch(()=>{});
}
