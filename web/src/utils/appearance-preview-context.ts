/**
 * Admin's local appearance preview uses async request context; the draft never
 * becomes a module/global default and is never sent to the content database.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import {sanitizeCenterCardBackgrounds,sanitizeCenterCardMinHeights} from "./page-widgets";

type PublicAppearance = Record<string, unknown>;
export type PreviewMode = "light" | "dark";
export interface AppearancePreviewContext {
 draft: PublicAppearance;
 mode: PreviewMode;
 viewport: "desktop" | "mobile";
 scope: string;
 purpose?: "live" | "design";
 siteTheme?: "shirone" | "island-journal";
 feedEmpty?: boolean;
 profile?: Promise<unknown>;
}
const previewStorage = new AsyncLocalStorage<AppearancePreviewContext>();
export function activeAppearancePreview() { return previewStorage.getStore(); }
export function runAppearancePreview<T>(context: AppearancePreviewContext, callback: () => T): T { return previewStorage.run(context, callback); }

function object(value:unknown):PublicAppearance {
 return value !== null && typeof value==="object" && !Array.isArray(value) ? value as PublicAppearance : {};
}
function mergeScope(base:PublicAppearance, draft:PublicAppearance):PublicAppearance {
 const result:PublicAppearance={...base};
 for (const [key,value] of Object.entries(draft)) {
   result[key] = value !== null && typeof value==="object" && !Array.isArray(value)
     ? {...object(base[key]),...object(value)} : value;
 }
 return result;
}
/** Profile stays public; each preview has its own appearance clone. */
export function appearanceForPreview(saved:unknown, preview:AppearancePreviewContext):PublicAppearance {
 const result=mergeScope(object(saved),preview.draft);
 // The "default" editor uses a generic page, not a different page's "home" configuration.
 result.theme={...object(result.theme),defaultMode:preview.mode};
 result.extras={...object(result.extras),fabEnable:false,rightClickMode:"native",contextMenuEnable:false,cursorPreset:"default",cursorCustomUrl:"",mascot:{enable:false}};
 return result;
}

const GROUPS = {
 theme:"hue style spec defaultMode fixedHue wallpaperMode fullscreenLayout overlayOpacity overlayBlur overlayCardOpacity fullscreenBlurRampEnable textureEnable texturePreset textureOpacity textureMotion skinPreset siteTheme allowVisitorSiteThemeSwitch siteThemeVersion",
 island:"mobileMainFirst mobileCompactHero excludeFeatured innerWallpaperMode postCardMetaStyle postCardDensity postCardCoverFit postCardCoverRatio postCardCoverWidth postCardExcerptLines postCardTagLimit postCardShowTags postCardShowDate postCardShowCategory postCardShowStats pageWidthSingle pageWidthDual pageWidthSolo sidebarLeftWidth sidebarRightWidth articleMaxWidth columnGap pageSize listMode globalCoverDisplay showCategoryBar sidebarEnable sidebarArrangement sidebarSide accent paperPattern colorStyle textureOpacity textureMotion wallpaperStyle wallpaperNavPosition allowVisitorDisplaySettings referencePackEnabled homeCardStyle wallpaperWaves wallpaperStickers wallpaperScrollZoom wallpaperDim wallpaperGlassBlur wallpaperGlassOpacity cardPatternMode showWashiTape showTornEdge showHighlighter showHudClock clockStyle showHomeCarousel collapseEmptySidebars cursor chartTooltipMode profileCardStyle",
 banner:"innerBannerMode desktopImages mobileImages position dimEnable dimOpacity wavesEnable homeTextEnable homeTitle homeSubtitles typewriterEnable typewriterSpeed carouselEnable carouselInterval carouselAnimation",
 layout:"mobileMainFirst pageWidthSingle pageWidthDual sidebarWidth articleMaxWidth topAppBarAlign progressStyle pageSize listMode coverPosition cardWidth globalCoverDisplay cardRadius cardHoverStyle coverStyle coverHoverTrigger showCoverCategoryBadge coverCategoryBadgeMode globalCardBorderHover cardTextHoverStyle cardMetaStyle showTitleAccentBar brandIconMode brandCustomIcon showCategoryBar dashboardDemoData",
 sidebar:"enable arrangement side profileCardStyle tagChipStyle tagSortMode announcementClosable socialLinks widgets",
 fonts:"cjkPreset cjkCustomName cjkCustomUrl latinPreset latinCustomName latinCustomUrl monoPreset monoCustomName monoCustomUrl headingPreset headingWeight cardTitleSize baseFontSize articleLineHeight codeFontSize",
 article:"entranceMotion codeLightTheme codeDarkTheme showLineNumbers lastUpdatedEnable lastUpdatedMinDays discoveryEnable relatedCount randomCount shareEnable licenseEnable licenseName licenseUrl tocStyle tocDepth tocBadgeStyle tocDefaultExpand tocIndicatorMode tocAutoExpand tocShowToolbar",
} as const;
const SCOPE_KEYS=["default","home","post","friends","circle","music","skills","dashboard"];
const SAFE_ASSET_KEYS=new Set(["brandCustomIcon","cjkCustomUrl","latinCustomUrl","monoCustomUrl"]);
const plainString=(v:unknown,max=160)=>typeof v==="string"?v.slice(0,max).replace(/[\u0000-\u001f\u007f]/g,""):"";
const token=(v:unknown)=>typeof v==="string"&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(v)?v:undefined;
function asset(value:unknown):string {
 const raw=plainString(value,512).trim();
 if(!raw)return "";
 // Public local paths only. No arbitrary remote URLs, traversal, query tokens, or protocol relative paths.
 if(/^\/(?:media\/assets|assets|images|_astro|fonts|api\/v1\/proxy\/oss)\/[a-zA-Z0-9_./%\-~]+\/?$/.test(raw)&&!raw.includes("..")&&!/%(?:2e|2f|5c|0[0-9a-f])/i.test(raw))return raw;
 if(/^assets\/images\/[a-zA-Z0-9_.%~/-]+$/.test(raw)&&!raw.includes(".."))return raw;
 // Known public image CDN (never fetch credentials/query tokens).
 try{const u=new URL(raw);if(u.protocol==="https:"&&u.hostname==="img.eysnter.cn"&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash)return u.href;}catch{}
 return "";
}
function socialLinks(value:unknown):unknown {
 if(!Array.isArray(value))return undefined;
 return value.slice(0,20).flatMap(row=>{const v=object(row),name=plainString(v.name,50),icon=token(v.icon);if(!name||!icon)return [];return [{name,icon,url:"https://example.invalid/"}]});
}
function sidebarWidgets(value:unknown):unknown{
 if(!Array.isArray(value))return undefined;
 return value.slice(0,40).flatMap(row=>{
  const v=object(row),type=token(v.type);if(!type)return [];
  return [{type,enable:v.enable===true,column:v.column==="secondary"?"secondary":"primary",slot:v.slot==="sticky"?"sticky":"top",showOnPost:v.showOnPost===true,...(typeof v.collapseAfter==="number"&&Number.isFinite(v.collapseAfter)?{collapseAfter:Math.max(1,Math.min(50,Math.round(v.collapseAfter)))}:{})}];
 });
}
function widgetCardBg(value:unknown):PublicAppearance|undefined{
 const bg=object(value),mode=bg.mode;const enabled=bg.enabled===false?{enabled:false}:{};
 if(mode==="default"&&bg.enabled===false)return {mode,...enabled};
 if(mode==="inherit"||mode==="transparent")return {mode,...enabled};
 if(mode!=="color"&&mode!=="gradient"&&mode!=="image")return undefined;
 if(mode==="color"){
  const c=plainString(bg.color,40).trim();
  const color=/^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/.test(c)?c:"#fdf1f6";
  const opacity=typeof bg.opacity==="number"&&Number.isFinite(bg.opacity)?Math.max(15,Math.min(100,Math.round(bg.opacity))):92;
  return {mode:"color",...enabled,color,opacity};
 }
 if(mode==="gradient"){
  const g=plainString(bg.gradient,220).trim();
  const safe=/^[a-z0-9-]{1,40}$/.test(g)||(/^(?:linear|radial)-gradient\([^;{}<>\\]{6,220}\)$/.test(g)&&!/url\s*\(|expression|@import/i.test(g));
  const opacity=typeof bg.opacity==="number"&&Number.isFinite(bg.opacity)?Math.max(15,Math.min(100,Math.round(bg.opacity))):95;
  return {mode:"gradient",...enabled,gradient:safe?g:"sakura-mist",opacity};
 }
 const imageUrl=asset(bg.imageUrl);
 if(!imageUrl)return undefined;
 const imagePos=bg.imagePos==="center"||bg.imagePos==="cover"||bg.imagePos==="right"||bg.imagePos==="left"?bg.imagePos:"right";
 const veilStrength=typeof bg.veilStrength==="number"&&Number.isFinite(bg.veilStrength)?Math.max(0,Math.min(95,Math.round(bg.veilStrength))):72;
 const opacity=typeof bg.opacity==="number"&&Number.isFinite(bg.opacity)?Math.max(20,Math.min(100,Math.round(bg.opacity))):88;
 const extra:PublicAppearance={}; for(const [key,min,max] of [["imageX",0,100],["imageY",0,100],["scale",100,200],["blur",0,16]] as const){const n=bg[key];if(typeof n==="number"&&Number.isFinite(n))extra[key]=Math.max(min,Math.min(max,Math.round(n)));} if(bg.mobileHide===true)extra.mobileHide=true;
 return {mode:"image",...enabled,imageUrl,imagePos,veilStrength,opacity,...extra};
}
function pageWidgets(value:unknown):PublicAppearance{
 const result:PublicAppearance={};
 for(const key of SCOPE_KEYS){
  const scope=object(object(value)[key]); if(!Object.keys(scope).length)continue;
  const pair:PublicAppearance=scope.clockPlacementVersion===1?{clockPlacementVersion:1}:{};
  for(const col of ["left","right","center"]){
   if(!Array.isArray(scope[col]))continue;
   pair[col]=(scope[col] as unknown[]).slice(0,40).flatMap(row=>{
    const v=object(row),id=token(v.id);if(!id)return [];
    const cardBg=widgetCardBg(v.cardBg);
    const rawVis=object(v.visibility);
    const vis=rawVis.desktop===false||rawVis.tablet===false||rawVis.mobile===false?{desktop:rawVis.desktop!==false,tablet:rawVis.tablet!==false,mobile:rawVis.mobile!==false}:undefined;
    const customTitle=plainString(v.customTitle,40).trim();
    const surfaceStyle=v.surfaceStyle==="glass"||v.surfaceStyle==="borderless"||v.surfaceStyle==="flat"?v.surfaceStyle:undefined;
    const chartTooltipMode=v.chartTooltipMode==="docked"||v.chartTooltipMode==="floating"||v.chartTooltipMode==="corner"||v.chartTooltipMode==="smart"?v.chartTooltipMode:undefined;
    return [{id,slot:v.slot==="sticky"?"sticky":"top",...(typeof v.collapseAfter==="number"&&Number.isFinite(v.collapseAfter)?{collapseAfter:Math.max(1,Math.min(50,Math.round(v.collapseAfter)))}:{}),...(cardBg?{cardBg}:{}),...(typeof v.minHeight==="number"&&Number.isFinite(v.minHeight)&&v.minHeight>0?{minHeight:Math.max(80,Math.min(1200,Math.round(v.minHeight)))}:{}),...(id==="friend-rss-mini"&&(v.recentStyle==="cards"||v.recentStyle==="timeline")?{recentStyle:v.recentStyle}:{}),...(id==="friend-rss-mini"&&(v.recentMode==="scroll"||v.recentMode==="pagination")?{recentMode:v.recentMode}:{}),...(vis?{visibility:vis}:{}),...(customTitle?{customTitle}:{}),...(v.defaultCollapsed===true?{defaultCollapsed:true}:{}),...(surfaceStyle?{surfaceStyle}:{}),...(chartTooltipMode?{chartTooltipMode}:{}),...(id==='island-clock'&&['digital','analog','flip','lcd'].includes(String(v.clockStyle))?{clockStyle:v.clockStyle}:{})}];
   });
  }
  if(Array.isArray(pair.left)&&Array.isArray(pair.right))result[key]=pair;
 }
 return result;
}
export function projectAppearanceDraft(raw:unknown):PublicAppearance{
 const result:PublicAppearance={};
 const source=object(raw);
 for(const [group,keys] of Object.entries(GROUPS)){
  const input=object(source[group]),clean:PublicAppearance={};
  for(const key of keys.split(" ")){
   if(!Object.hasOwn(input,key))continue;
   const value=input[key];
   if(SAFE_ASSET_KEYS.has(key)){clean[key]=asset(value);continue}
   if(key==="desktopImages"||key==="mobileImages"){if(Array.isArray(value))clean[key]=value.slice(0,12).map(asset).filter(Boolean);continue}
   if(key==="homeSubtitles"){if(Array.isArray(value))clean[key]=value.slice(0,12).map(v=>plainString(v,150));continue}
   if(key==="socialLinks"){const s=socialLinks(value);if(s)clean[key]=s;continue}
   if(key==="widgets"){const s=sidebarWidgets(value);if(s)clean[key]=s;continue}
   if(key==="licenseUrl"){clean[key]="";continue}
   if(key==="homeTitle"||key==="licenseName"){clean[key]=plainString(value,150);continue}
   if(/CustomName$/.test(key)){clean[key]=plainString(value,50).replace(/[^a-zA-Z0-9_\-\p{L} ]/gu,"");continue}
   if(typeof value==="boolean"||typeof value==="number"&&Number.isFinite(value))clean[key]=value;
   else {const safe=token(value);if(safe!==undefined)clean[key]=safe}
  }
  if(Object.keys(clean).length)result[group]=clean;
 }
 if(Object.hasOwn(object(source.island),"fonts")){
   const islandFonts=projectAppearanceDraft({fonts:object(source.island).fonts}).fonts;
   if(islandFonts)result.island={...object(result.island),fonts:islandFonts};
 }
 if(Object.hasOwn(source,"pageWidgets"))result.pageWidgets=pageWidgets(source.pageWidgets);
 if(Object.hasOwn(source,"islandPageWidgets"))result.islandPageWidgets=pageWidgets(source.islandPageWidgets);
 if(Array.isArray(source.customWidgets)){
  result.customWidgets=source.customWidgets.slice(0,24).flatMap(entry=>{
   const w=object(entry),id=plainString(w.id,40).trim(),name=plainString(w.name,40).trim();
   if(!/^custom:[a-z0-9_-]{1,32}$/.test(id)||!name)return [];
   const kind=w.kind==="poster"||w.kind==="links"||w.kind==="countdown"?w.kind:"markdown";
   return [{id,name,kind,content:plainString(w.content,2000),imageUrl:asset(w.imageUrl),targetDate:/^\d{4}-\d{2}-\d{2}$/.test(plainString(w.targetDate,16))?plainString(w.targetDate,16):"",linkText:plainString(w.linkText,40)}];
  });
 }
 for(const branch of ["layout","island"] as const){
   const group=object(source[branch]);
   if(Object.hasOwn(group,"centerCardMinHeights"))result[branch]={...object(result[branch]),centerCardMinHeights:sanitizeCenterCardMinHeights(group.centerCardMinHeights)};
   if(Object.hasOwn(group,"centerCardBackgrounds")){
     result[branch]={...object(result[branch]),centerCardBackgrounds:Object.fromEntries(Object.entries(sanitizeCenterCardBackgrounds(group.centerCardBackgrounds)).flatMap(([id,bg])=>{const clean=bg?.mode==="default"&&(id.endsWith(":dark")||id.includes("--"))?{mode:"default",...(bg?.enabled===false?{enabled:false}:{})}:widgetCardBg(bg);return clean?[[id,clean]]:[]}))};
   }
   if(Array.isArray(group.dashboardSections)){
     const allowed=new Set(["metrics","trend","rhythm","activity","donuts","map"]);
     const cleanSections=group.dashboardSections.slice(0,10).flatMap(entry=>{const s=object(entry),id=token(s.id);return id&&allowed.has(id)?[{id,visible:s.visible!==false}]:[]});
     if(cleanSections.length)result[branch]={...object(result[branch]),dashboardSections:cleanSections};
   }
 }
 return result;
}
