/**
 * Admin's local appearance preview uses async request context; the draft never
 * becomes a module/global default and is never sent to the content database.
 */
import { AsyncLocalStorage } from "node:async_hooks";

type PublicAppearance = Record<string, unknown>;
export type PreviewMode = "light" | "dark";
export interface AppearancePreviewContext {
 draft: PublicAppearance;
 mode: PreviewMode;
 viewport: "desktop" | "mobile";
 scope: string;
 purpose?: "live" | "design";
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
 theme:"hue style spec defaultMode fixedHue wallpaperMode fullscreenLayout overlayOpacity overlayBlur overlayCardOpacity fullscreenBlurRampEnable textureEnable texturePreset textureOpacity textureMotion",
 banner:"desktopImages mobileImages position dimEnable dimOpacity wavesEnable homeTextEnable homeTitle homeSubtitles typewriterEnable typewriterSpeed carouselEnable carouselInterval carouselAnimation",
 layout:"pageWidthSingle pageWidthDual sidebarWidth articleMaxWidth topAppBarAlign progressStyle pageSize listMode coverPosition cardWidth globalCoverDisplay cardRadius cardHoverStyle coverStyle coverHoverTrigger showCoverCategoryBadge coverCategoryBadgeMode globalCardBorderHover cardTextHoverStyle cardMetaStyle showTitleAccentBar brandIconMode brandCustomIcon",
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
function pageWidgets(value:unknown):PublicAppearance{
 const result:PublicAppearance={};
 for(const key of SCOPE_KEYS){
  const scope=object(object(value)[key]); if(!Object.keys(scope).length)continue;
  const pair:PublicAppearance={};
  for(const col of ["left","right"]){
   if(!Array.isArray(scope[col]))continue;
   pair[col]=(scope[col] as unknown[]).slice(0,40).flatMap(row=>{
    const v=object(row),id=token(v.id);if(!id)return [];
    return [{id,slot:v.slot==="sticky"?"sticky":"top",...(typeof v.collapseAfter==="number"&&Number.isFinite(v.collapseAfter)?{collapseAfter:Math.max(1,Math.min(50,Math.round(v.collapseAfter)))}:{})}];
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
 if(Object.hasOwn(source,"pageWidgets"))result.pageWidgets=pageWidgets(source.pageWidgets);
 return result;
}
