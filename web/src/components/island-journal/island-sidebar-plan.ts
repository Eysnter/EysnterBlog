import type { PageWidgetLayout, PageWidgetScope } from "@utils/page-widgets";
import type { IslandWidgetPlacement, IslandSidebarData } from "./types";

type Side = "left" | "right";
const nativeIds = new Set<string>([
	"profile","announcement","music","weather","quote","time-progress","greeting-card","island-clock","toc",
	"categories","series","tags","stats","visit-stats","calendar","latest-moments","recent-comments",
	"friend-site-card","friend-rules","friend-stats","friend-rss-mini","friend-status","friend-tags",
	"circle-stats","circle-sources","circle-rank","circle-unsub",
	"music-overview","music-player","music-categories","music-playlists","music-recent",
	"skill-summary","skill-levels","skill-learning","skill-categories","skill-projects",
	"dash-status","dash-content","dash-today","dash-traffic","dash-activity","dash-popular",
	"dash-sources","dash-devices","dash-browsers","dash-regions","dash-rhythm",
]);
/** All 47 built-in widgets and custom widgets have native Island Journal implementations. */
export const isIslandNativeWidget = (id:string) => nativeIds.has(id) || id.startsWith("custom:");
export function resolveIslandSidebarPlan(layout: PageWidgetLayout, scope: PageWidgetScope, options: {
 design:boolean; enabled:boolean; arrangement:string; side:Side; collapseEmpty:boolean; clock:boolean; headings:boolean;
}):{left:IslandWidgetPlacement[]; right:IslandWidgetPlacement[]; hasLeft:boolean; hasRight:boolean} {
 const special = !["default","home","post"].includes(scope);
 const allowed=(side:Side)=> options.design || special || (options.enabled && (options.arrangement==="dual" || options.side===side));
 const seen=new Set<string>();
 const normalize=(side:Side)=>allowed(side)?layout[side].filter(item=>{
   if(seen.has(item.id)||item.id==="toc"&&(scope!=="post"||!options.headings))return false;
   seen.add(item.id);return true;
 }):[];
 const left:IslandWidgetPlacement[]=normalize("left"), right:IslandWidgetPlacement[]=normalize("right");
 // Clock is an explicitly configured theme decoration, not a surprise catalog member.
 if(options.clock && allowed("right"))right.unshift({id:"island-clock",slot:"top"});
 // Empty placement is authoritative. Collapse only if requested; disabled columns are absent.
 return {left,right,hasLeft:allowed("left")&&(!options.collapseEmpty||left.length>0),hasRight:allowed("right")&&(!options.collapseEmpty||right.length>0)};
}
/** Per-widget island hydration props: avoid serializing every list into every component. */
export function islandDataForItem(data:IslandSidebarData, item:IslandWidgetPlacement):IslandSidebarData{
 const id=item.id;
 const ded=data.dedicated;
 const scopedDedicated=ded?{
  siteUrl:ded.siteUrl,
  siteRss:ded.siteRss,
  ...(id.startsWith("friend-")&&ded.friends?{friends:ded.friends}:{}),
  ...((id.startsWith("circle-")||id==="friend-rss-mini")&&ded.circle?{circle:ded.circle}:{}),
  ...(id.startsWith("music-")&&ded.music?{music:ded.music}:{}),
  ...(id.startsWith("skill-")&&ded.skills?{skills:ded.skills}:{}),
  ...((id.startsWith("dash-")||id==="visit-stats")&&ded.analytics?{analytics:ded.analytics}:{}),
 }:undefined;
 return {...data,categories:id==="categories"?data.categories:[],tags:id==="tags"?data.tags:[],
 series:id==="series"?data.series:[],calendarEvents:id==="calendar"?data.calendarEvents:[],
 recentComments:id==="recent-comments"?data.recentComments:[],latestMoments:id==="latest-moments"?data.latestMoments:[],
 musicTracks:id==="music"||id==="music-player"?data.musicTracks:[],customWidgets:data.customWidgets.filter(w=>w.id===id),
 leftWidgets:[],rightWidgets:[],dedicated:scopedDedicated};
}
