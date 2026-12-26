import {trustedPreviewOrigin} from './previewOriginPolicy';
import {sanitizeCenterCardBackgrounds,sanitizeCenterCardMinHeights} from './pageWidgetsCatalog';
export const previewOrigin=()=>trustedPreviewOrigin(location.origin)??location.origin;
type Dict=Record<string,unknown>;
const object=(v:unknown):Dict=>v&&typeof v==='object'&&!Array.isArray(v)?v as Dict:{};
const scalar=(v:unknown)=>typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=300;
const pick=(v:unknown,keys:string)=>Object.fromEntries(keys.split(' ').filter(k=>scalar(object(v)[k])).map(k=>[k,object(v)[k]]));
const textUrl=(v:unknown):string=>{
  if(typeof v!=='string'||v.length>1000||/[\\\u0000-\u001f]/.test(v)||!v.trim())return '';
  try{const u=new URL(v,previewOrigin());if(u.origin!==previewOrigin()||u.username||u.password||u.search||u.hash)return '';
    if(u.pathname.startsWith('/api/v1/proxy/oss/site_images/'))return '/media/assets/'+u.pathname.slice('/api/v1/proxy/oss/'.length).replace(/\/$/,'')+'/';
    return /^\/(?:[_]astro|shell-styles|media\/assets|assets|images|fonts|uploads|static|wallpapers|banner|banners)\//.test(u.pathname)?u.pathname:'';
  }catch{return ''}
};
/** Send only public presentation fields to the locally bound renderer, never auth,
 * admin settings, external links, cursor scripts or untrusted remote asset URLs. */
export function liveAppearanceDraft(raw:unknown){
 const s=object(raw), t=pick(s.theme,'hue style spec defaultMode fixedHue wallpaperMode fullscreenLayout overlayOpacity overlayBlur overlayCardOpacity fullscreenBlurRampEnable textureEnable texturePreset textureOpacity textureMotion skinPreset siteTheme allowVisitorSiteThemeSwitch siteThemeVersion');
 const island=pick(s.island,'mobileMainFirst mobileCompactHero excludeFeatured innerWallpaperMode postCardMetaStyle postCardDensity postCardCoverFit postCardCoverRatio postCardCoverWidth postCardExcerptLines postCardTagLimit postCardShowTags postCardShowDate postCardShowCategory postCardShowStats pageWidthSingle pageWidthDual pageWidthSolo sidebarLeftWidth sidebarRightWidth articleMaxWidth columnGap pageSize listMode globalCoverDisplay showCategoryBar sidebarEnable sidebarArrangement sidebarSide accent paperPattern colorStyle textureOpacity textureMotion wallpaperStyle wallpaperNavPosition allowVisitorDisplaySettings referencePackEnabled homeCardStyle wallpaperWaves wallpaperStickers wallpaperScrollZoom wallpaperDim wallpaperGlassBlur wallpaperGlassOpacity cardPatternMode showWashiTape showTornEdge showHighlighter showHudClock clockStyle showHomeCarousel collapseEmptySidebars cursor chartTooltipMode profileCardStyle');
 const banner=pick(s.banner,'innerBannerMode position dimEnable dimOpacity wavesEnable homeTextEnable homeTitle typewriterEnable typewriterSpeed carouselEnable carouselInterval carouselAnimation');
 for(const k of ['desktopImages','mobileImages']){const a=object(s.banner)[k];if(Array.isArray(a))banner[k]=a.slice(0,18).map(textUrl).filter(Boolean)}
 const sub=object(s.banner).homeSubtitles;if(Array.isArray(sub))banner.homeSubtitles=sub.filter(x=>typeof x==='string'&&x.length<=250).slice(0,12);
 const layout=pick(s.layout,'mobileMainFirst pageWidthSingle pageWidthDual sidebarWidth articleMaxWidth topAppBarAlign progressStyle pageSize listMode coverPosition cardWidth globalCoverDisplay cardRadius cardHoverStyle coverStyle coverHoverTrigger showCoverCategoryBadge coverCategoryBadgeMode globalCardBorderHover cardTextHoverStyle cardMetaStyle showTitleAccentBar brandIconMode showCategoryBar dashboardDemoData');
 if(Array.isArray(object(s.layout).dashboardSections)){layout.dashboardSections=(object(s.layout).dashboardSections as unknown[]).slice(0,10).map(x=>pick(x,'id visible'))}
 layout.brandCustomIcon=textUrl(object(s.layout).brandCustomIcon);
 const fonts=pick(s.fonts,'cjkPreset cjkCustomName latinPreset latinCustomName monoPreset monoCustomName headingPreset headingWeight cardTitleSize baseFontSize articleLineHeight codeFontSize');
 for(const k of ['cjkCustomUrl','latinCustomUrl','monoCustomUrl'])fonts[k]=textUrl(object(s.fonts)[k]);
 if(Object.hasOwn(object(s.island),"fonts")){
   const rawFonts=object(object(s.island).fonts);
   const localFonts=pick(rawFonts,'cjkPreset cjkCustomName latinPreset latinCustomName monoPreset monoCustomName headingPreset headingWeight cardTitleSize baseFontSize articleLineHeight codeFontSize');
   for(const k of ['cjkCustomUrl','latinCustomUrl','monoCustomUrl'])localFonts[k]=textUrl(rawFonts[k]);
   island.fonts=localFonts;
 }
 const sidebar=pick(s.sidebar,'enable arrangement side profileCardStyle tagChipStyle tagSortMode announcementClosable');
 const article=pick(s.article,'entranceMotion codeLightTheme codeDarkTheme showLineNumbers lastUpdatedEnable lastUpdatedMinDays discoveryEnable relatedCount randomCount shareEnable licenseEnable tocStyle tocDepth tocBadgeStyle tocDefaultExpand tocIndicatorMode tocAutoExpand tocShowToolbar');
 const cleanCardBg=(rawBg:unknown)=>{
  const bg=object(rawBg);const m=bg.mode;const enabled=bg.enabled===false?{enabled:false}:{};
  if(m==='default'&&bg.enabled===false)return {mode:m,...enabled};
  if(m==='inherit'||m==='transparent')return {mode:m,...enabled};
  if(m!=='color'&&m!=='gradient'&&m!=='image')return undefined;
  if(m==='color')return {mode:'color',...enabled,color:typeof bg.color==='string'?bg.color.slice(0,40):'',opacity:typeof bg.opacity==='number'?bg.opacity:92};
  if(m==='gradient')return {mode:'gradient',...enabled,gradient:typeof bg.gradient==='string'?bg.gradient.slice(0,220):'sakura-mist',opacity:typeof bg.opacity==='number'?bg.opacity:95};
  const safeImg=textUrl(bg.imageUrl);
  if(!safeImg)return undefined;
  return {mode:'image',...enabled,imageUrl:safeImg,imagePos:bg.imagePos==='center'||bg.imagePos==='cover'||bg.imagePos==='left'?bg.imagePos:'right',...pick(bg,'imageX imageY scale blur mobileHide'),veilStrength:typeof bg.veilStrength==='number'?bg.veilStrength:72,opacity:typeof bg.opacity==='number'?bg.opacity:88};
 };
 const centerBackgrounds=(raw:unknown)=>Object.fromEntries(Object.entries(sanitizeCenterCardBackgrounds(raw)).flatMap(([id,bg])=>{const clean=bg?.mode==="default"&&(id.endsWith(":dark")||id.includes("--"))?{mode:"default",...(bg?.enabled===false?{enabled:false}:{})}:cleanCardBg(bg);return clean?[[id,clean]]:[]}));
 layout.centerCardBackgrounds=centerBackgrounds(object(s.layout).centerCardBackgrounds);
 if(Object.hasOwn(object(s.layout),"centerCardMinHeights"))layout.centerCardMinHeights=sanitizeCenterCardMinHeights(object(s.layout).centerCardMinHeights);
 if(Object.hasOwn(object(s.island),"centerCardMinHeights"))island.centerCardMinHeights=sanitizeCenterCardMinHeights(object(s.island).centerCardMinHeights);
 if(Object.hasOwn(object(s.island),"centerCardBackgrounds"))island.centerCardBackgrounds=centerBackgrounds(object(s.island).centerCardBackgrounds);
 if(Array.isArray(object(s.island).dashboardSections))island.dashboardSections=(object(s.island).dashboardSections as unknown[]).slice(0,10).map(x=>pick(x,'id visible'));
 const cleanWidgetConfig=(rawCfg:unknown)=>{
  const out:Dict={};
  for(const key of ['home','post','default','friends','circle','music','skills','dashboard']){
   const data=object(object(rawCfg)[key]);
   if(Array.isArray(data.left)&&Array.isArray(data.right))out[key]={...(data.clockPlacementVersion===1?{clockPlacementVersion:1}:{}),...Object.fromEntries(['left','right',...(Array.isArray(data.center)?['center']:[])].map(c=>[c,(data[c] as unknown[]).slice(0,45).map(x=>{const rec=object(x);const base=pick(x,'id slot collapseAfter customTitle defaultCollapsed surfaceStyle chartTooltipMode clockStyle minHeight recentStyle recentMode');const cardBg=cleanCardBg(rec.cardBg);const vis=object(rec.visibility);const hasVis=vis.desktop===false||vis.tablet===false||vis.mobile===false;return {...base,...(cardBg?{cardBg}:{}),...(hasVis?{visibility:{desktop:vis.desktop!==false,tablet:vis.tablet!==false,mobile:vis.mobile!==false}}:{})}})]))};
  }
  return out;
 };
 const pageWidgets=cleanWidgetConfig(s.pageWidgets);
 const islandPageWidgets=cleanWidgetConfig(s.islandPageWidgets);
 const customWidgets=Array.isArray(s.customWidgets)?(s.customWidgets as unknown[]).slice(0,24).map(x=>{const rec=object(x);return {...pick(rec,'id name kind content targetDate linkText'),imageUrl:textUrl(rec.imageUrl)}}):[];
 return {theme:t,island,banner,layout,fonts,article,sidebar,pageWidgets,islandPageWidgets,customWidgets};
}
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function rootAttrs(raw:string,tag:'html'|'body'){
 const match=raw.match(new RegExp('<'+tag+'\\b([^>]{0,18000})>','i'));if(!match)return '';
 const t=document.createElement('template');t.innerHTML='<div '+match[1]+'></div>';const el=t.content.firstElementChild;
 return [...el?.attributes??[]].filter(x=>/^(?:class|id|lang|dir|style|data-[\w-]+)$/.test(x.name)).map(x=>x.name+'="'+esc(x.value)+'"').join(' ');
}
function approvedAsset(value:string,kind:'image'|'css',origin:string){
 if(kind==='image'&&/^data:image\/(?:png|webp|jpeg|gif);base64,[A-Za-z0-9+/=]{1,600000}$/.test(value))return value;
 try{const u=new URL(value,origin);if(u.origin!==origin||u.username||u.password||u.search||u.hash)return '';
   if(kind==='css'?!/^\/(?:_astro|shell-styles)\/[\w.-]+\.css$/.test(u.pathname):!textUrl(u.href))return '';
   return u.href;
 }catch{return ''}
}
/** Parse into an inert template (no network or script evaluation); project a read-only
 * snapshot with a restrictive policy before any article markup reaches the frame. */
export function safePreviewDocument(raw:string,path:string){
 const origin=trustedPreviewOrigin(location.origin);if(!origin)throw Error('untrusted preview origin');if(raw.length>9_000_000)throw Error('页面内容超过预览上限');
 const t=document.createElement('template');t.innerHTML=raw;
 for(const e of t.content.querySelectorAll('script,noscript,template,iframe,frame,frameset,object,embed,portal,meta,base,audio,video,track,canvas,foreignObject,animate,animateTransform,set,link:not([rel="stylesheet"]),[data-mascot-stage],#pio-container'))e.remove();
 const head:string[]=[];for(const e of t.content.querySelectorAll('link,style')){if(e.tagName==='STYLE'){head.push('<style>'+e.textContent!.replace(/<\/style/gi,'<\\/style')+'</style>')}else{const u=approvedAsset(e.getAttribute('href')||'','css',origin);if(u)head.push('<link rel="stylesheet" href="'+esc(u)+'">')}e.remove();}
 for(const e of t.content.querySelectorAll('*')){
   if(e.localName==='source'&&e.parentElement?.localName!=='picture'){e.remove();continue}
   for(const a of [...e.attributes]){
     const n=a.name.toLowerCase();
     if(n==='srcset'&&(e.localName==='source'||e.localName==='img')){
       const set=a.value.split(',').slice(0,16).flatMap(candidate=>{
         const [url,descriptor,extra]=candidate.trim().split(/\s+/),safe=approvedAsset(url||'','image',origin);
         return safe&&!extra&&(!descriptor||/^\d+(?:\.\d+)?[wx]$/.test(descriptor))?[safe+(descriptor?' '+descriptor:'')]:[];
       }).join(', ');
       if(set)e.setAttribute(n,set);else e.removeAttribute(n);continue
     }
     if(n==='src'&&e.localName==='img'){const url=approvedAsset(a.value,'image',origin);if(url)e.setAttribute(n,url);else e.removeAttribute(n);continue}
     if((n==='href'||n==='xlink:href')&&e.localName==='use'&&/^#[\w:.-]+$/.test(a.value))continue;
     if(n.startsWith('on')||/^(?:src|srcdoc|srcset|imagesrcset|href|xlink:href|action|formaction|target|ping|poster|background|autofocus|autoplay|download|nonce|http-equiv|form|is|props|component-url|renderer-url|contenteditable|tabindex)$/.test(n))e.removeAttribute(a.name);
   }
   if(e.localName==='img'){e.setAttribute('loading','eager');e.setAttribute('referrerpolicy','no-referrer')}
   if(['form','input','button','textarea','select','a'].includes(e.localName))e.setAttribute('inert','');
 }
 const sources=(paths:string[])=>paths.map(p=>origin+'/'+p+'/').join(' ');
 const img=sources(['_astro','assets','images','media/assets','uploads','static','wallpapers','banner','banners']),css=sources(['_astro','shell-styles']),font=sources(['_astro','fonts','assets','media/assets']);
 const policy="default-src 'none'; script-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri "+origin+"; img-src "+img+" data:; font-src "+font+" data:; style-src 'unsafe-inline' "+css+"; media-src 'none'; worker-src 'none'";
 const base=new URL(path.startsWith('/')&&!path.startsWith('//')?path:'/',origin);
 return '<!doctype html><html '+rootAttrs(raw,'html')+'><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+esc(policy)+'"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="'+esc(base.href)+'">'+head.join('')+'</head><body '+rootAttrs(raw,'body')+'>'+t.innerHTML+'</body></html>';
}
