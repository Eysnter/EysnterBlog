import type { PageWidgetItem, PageWidgetLayout, PageWidgetScope } from "./pageWidgetsCatalog";
export type IslandCenterItem=Omit<PageWidgetItem,"id">&{id:string};
// Existing IDs identify originals. Only these native renderers allow copies.
const copyPattern = /^(tags|dash-rhythm)-copy-[0-9a-f]{16}$/;
export function widgetType(id:string):string {
 return copyPattern.exec(id)?.[1] ?? id;
}
export function canCopyWidget(id:string):boolean {
 const type=widgetType(id);
 return type==="tags" || type==="dash-rhythm";
}
export function newWidgetCopyId(id:string):string {
 if(!canCopyWidget(id)) throw new Error("Unsupported widget copy");
 const bytes=crypto.getRandomValues(new Uint8Array(8));
 return widgetType(id)+"-copy-"+Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
}
type SectionPref={id:string;visible:boolean};
type Entry={id:string;name:string;scopes:readonly PageWidgetScope[];portable:boolean};
const module=(scope:PageWidgetScope,id:string,name:string):Entry=>({id,name,scopes:[scope],portable:false});
export const ISLAND_CENTER_REGISTRY:readonly Entry[]=[
 module("home","center-home-welcome","欢迎登岛"),
 module("home","center-home-featured","精选轮播"),
 module("home","center-home-posts","文章列表"),
 module("post","center-post-body","文章正文"),
 module("post","center-post-nav","上一篇 / 下一篇"),
 module("post","center-post-comments","文章评论"),
 module("dashboard","center-dashboard-hero","海岛观测站"),
 module("dashboard","center-dashboard-metrics","邮票概览"),
 module("dashboard","center-dashboard-trend","潮汐脉冲"),
 {id:"tags",name:"标签云",scopes:["home","dashboard"],portable:true},
 {id:"dash-rhythm",name:"小岛集章手账簿",scopes:["home","dashboard"],portable:true},
 {id:"dash-activity",name:"海岛昼夜潮汐",scopes:["home","dashboard"],portable:true},
 module("dashboard","center-dashboard-donuts","设备与访问来源"),
 module("dashboard","center-dashboard-map","访客地域分布"),
 module("dashboard","center-dashboard-popular","热门阅读"),
 module("dashboard","center-dashboard-footer","观测站结语"),
 module("friends","center-friends-hero","友人账标题"),
 module("friends","center-friends-site-card","本站名片"),
 module("friends","center-friends-filter","友链筛选"),
 module("friends","center-friends-list","友链列表"),
 module("friends","center-friends-apply","申请友链"),
 module("circle","center-circle-hero","友圈标题"),
 module("circle","center-circle-random","随机推荐"),
 module("circle","center-circle-filter","订阅筛选"),
 module("circle","center-circle-list","友圈文章"),
 module("circle","center-circle-pagination","友圈分页"),
 module("music","center-music-header","音乐馆标题"),
 module("music","center-music-playlists","歌单"),
 module("music","center-music-tracks","歌曲列表"),
 module("skills","center-skills-hero","技能概览"),
 module("skills","center-skills-radar","技能雷达"),
 module("skills","center-skills-filter","技能筛选"),
 module("skills","center-skills-list","技能列表"),
];
// Only variants with real native narrow and wide renderers are portable.
export function isIslandCenterPortable(id:string){return ISLAND_CENTER_REGISTRY.some(x=>x.id===widgetType(id)&&x.portable)}
export function islandCenterCatalog(scope:PageWidgetScope){return ISLAND_CENTER_REGISTRY.filter(x=>x.scopes.includes(scope))}
const dashboardModule:Record<string,string>={metrics:"center-dashboard-metrics",trend:"center-dashboard-trend",rhythm:"dash-rhythm",activity:"dash-activity",donuts:"center-dashboard-donuts",map:"center-dashboard-map"};
const defaults:SectionPref[]=["metrics","trend","rhythm","activity","donuts","map"].map(id=>({id,visible:true}));
function fresh(id:string):IslandCenterItem{return {id,slot:"top"};}
export function normalizeIslandCenterItems(raw:unknown,scope:PageWidgetScope,seen:Set<string>,clean?:(raw:Record<string,unknown>,id:string)=>IslandCenterItem):IslandCenterItem[]{
 const allowed=new Set(islandCenterCatalog(scope).map(x=>x.id)), out:IslandCenterItem[]=[];
 if(!Array.isArray(raw))return out;
 for(const row of raw.slice(0,45)){
  if(!row||typeof row!=="object")continue;
  const item=row as Record<string,unknown>,id=typeof item.id==="string"?item.id:"";
  if(!allowed.has(widgetType(id))||seen.has(id))continue;
  seen.add(id);out.push(clean?clean(item,id):fresh(id));
 }
 return out;
}
export function resolveIslandCenterItems(layout:PageWidgetLayout,scope:PageWidgetScope,sections?:readonly SectionPref[]):IslandCenterItem[]{
 const side=new Set([...layout.left,...layout.right].map(x=>x.id as string));
 if(Array.isArray(layout.center)){const explicit=layout.center.filter(item=>islandCenterCatalog(scope).some(x=>x.id===widgetType(item.id))&&!side.has(item.id));return scope==='post'&&!explicit.some(x=>x.id==='center-post-body')?[fresh('center-post-body'),...explicit]:explicit;}
 const ids=scope==="dashboard"?["center-dashboard-hero",...(sections??defaults).filter(x=>x.visible&&dashboardModule[x.id]).map(x=>dashboardModule[x.id]),"center-dashboard-popular","center-dashboard-footer"]:islandCenterCatalog(scope).filter(x=>!x.portable).map(x=>x.id);
 return [...new Set(ids)].filter(id=>!side.has(id)).map(fresh);
}
export function moveIslandCenterItem(layout:PageWidgetLayout,scope:PageWidgetScope,id:string,dest:"left"|"center"|"right",index:number,sections?:readonly SectionPref[]):PageWidgetLayout{
 const entry=islandCenterCatalog(scope).find(x=>x.id===widgetType(id));
 if(!entry||(dest!=="center"&&!entry.portable))return layout;
 const next={...layout,left:[...layout.left],right:[...layout.right],center:resolveIslandCenterItems(layout,scope,sections)};
 const from=(["left","center","right"] as const).find(c=>next[c].some(x=>x.id===id));
 if(!from&&widgetType(id)!==id)return layout;
 const at=from?next[from].findIndex(x=>x.id===id):-1;
 const value=from?next[from][at]:fresh(id);
 if(from){next[from].splice(at,1);if(from===dest&&at<index)index--;}
 const target=next[dest] as IslandCenterItem[];
 target.splice(Math.max(0,Math.min(index,target.length)),0,value);
 return next;
}
export function removeIslandCenterItem(layout:PageWidgetLayout,scope:PageWidgetScope,id:string,sections?:readonly SectionPref[]):PageWidgetLayout{
 if(id==='center-post-body')return layout;
 return {...layout,center:resolveIslandCenterItems(layout,scope,sections).filter(x=>x.id!==id)};
}
