import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, CalendarDays, ChevronDown, ChevronRight, CloudSun, Home, Link2, Menu, Music2, Pin, Search, User, X, Text as TextIcon, Image as ImageIcon } from 'lucide-react';
import { WIDGET_BG_GRADIENT_PRESETS, PAGE_SCOPE_LIST, resolveWidgetCatalogEntry, type CustomWidgetDef, type PageWidgetItem, type PageWidgetScope } from '../utils/pageWidgetsCatalog';
import { previewOrigin } from '../utils/appearanceLiveDocument';
import type { PublicImageAsset, PublicPostCard, PublicWidgetContent, WidgetStudioPublicData, WidgetStudioPublicPreview } from '../utils/widgetStudioPublicPreview';
import { useWidgetStudioPublicPreview, measuredCenterDocument } from '../utils/widgetStudioPublicPreview';
import {usePublicMiniAvatar} from '../utils/usePublicMiniAvatar';
import {mountWorkbenchFrame,usePreferTrustedWorkbenchFrame} from '../utils/opaqueFrameViewport';
import './WidgetStudioContent.css';
export { useWidgetStudioPublicPreview };
export type { WidgetStudioPublicPreview };
type SidebarDraft={profileCardStyle?:string;tagChipStyle?:string;tagSortMode?:string;announcementClosable?:boolean;socialLinks?:{icon?:string;name?:string}[]};
type ArticleDraft={tocStyle?:string;tocBadgeStyle?:string;tocDepth?:number;tocMaxDepth?:number;tocDefaultExpand?:string;tocShowToolbar?:boolean;tocIndicatorMode?:string;tocShowNumbers?:boolean};
type Draft={sidebar?:SidebarDraft;article?:ArticleDraft;layout?:{listMode?:string;coverPosition?:string};theme?:{siteTheme?:'shirone'|'island-journal';wallpaperMode?:string;fullscreenLayout?:'classic'|'hero';overlayOpacity?:number;overlayBlur?:number;overlayCardOpacity?:number;fullscreenBlurRampEnable?:boolean};fonts?:{baseFontSize?:number;cardTitleSize?:number};banner?:{desktopImages?:string[];mobileImages?:string[];homeTextEnable?:boolean;homeTitle?:string;homeSubtitles?:string[];wavesEnable?:boolean}};
type Device='desktop'|'tablet'|'mobile';
const themeStyle=(data?:WidgetStudioPublicData)=>data?.theme?Object.fromEntries(Object.entries({'--wsp-primary':data.theme.primary,'--wsp-ink':data.theme.ink,'--wsp-muted':data.theme.muted,'--wsp-soft':data.theme.soft,'--wsp-bg':data.theme.surface,'--wsp-page':data.theme.page}).filter(([,v])=>!!v)):undefined;
const draftTextStyle=(data:WidgetStudioPublicData|undefined,draft:Draft):CSSProperties=>{
 const base=Number(draft.fonts?.baseFontSize),title=Number(draft.fonts?.cardTitleSize);
 return {...themeStyle(data),...(Number.isFinite(base)&&base>=12&&base<=24?{'--wsp-font-size':base+'px'}:{}),...(Number.isFinite(title)&&title>=12&&title<=36?{'--wsp-heading-size':title+'px'}:{})} as CSSProperties;
};
interface WidgetProps{item:PageWidgetItem;scope:PageWidgetScope;appearance?:unknown;customWidgets?:CustomWidgetDef[];preview?:WidgetStudioPublicPreview}
const EMPTY:WidgetStudioPublicPreview={status:'unavailable'};
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const credentialless=()=>typeof HTMLIFrameElement!=='undefined'&&'credentialless' in HTMLIFrameElement.prototype;
/** Even local image requests run inside a credentialless opaque iframe; no admin cookies/token. */
function PublicImage({asset,origin,alt,position='center',fit='cover'}:{asset?:PublicImageAsset;origin:string;alt:string;position?:'top'|'center'|'bottom';fit?:'cover'|'contain'}){
 const ref=useRef<HTMLIFrameElement>(null);
 useLayoutEffect(()=>{
   const frame=ref.current;if(!frame||!asset)return;frame.setAttribute('credentialless','');
   const policy="default-src 'none'; script-src 'none'; connect-src 'none'; frame-src 'none'; style-src 'unsafe-inline'; img-src "+['_astro','assets','images','media/assets','uploads','static','wallpapers','banner','banners'].map(path=>origin+'/'+path+'/').join(' ')+" data:; base-uri 'none'; form-action 'none'";
   frame.srcdoc='<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+esc(policy)+'"><meta name="referrer" content="no-referrer"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}img{display:block;width:100%;height:100%;object-fit:'+fit+';object-position:'+position+'}</style></head><body><img alt="'+esc(alt)+'" src="'+esc(asset.src)+'"'+(asset.srcSet?' srcset="'+esc(asset.srcSet)+'" sizes="100vw"':'')+' referrerpolicy="no-referrer"></body></html>';
 },[asset?.src,asset?.srcSet,origin,alt,position,fit]);
 return asset&&credentialless()?<iframe key={JSON.stringify([asset.src,asset.srcSet,origin,alt,position,fit])} ref={ref} sandbox="" referrerPolicy="no-referrer" allow="autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'" className="wsp-public-image" title={alt} aria-hidden="true" tabIndex={-1}/>:<span className="wsp-image-empty"><ImageIcon size={24}/></span>;
}
// Keep the last painted center document visible until the replacement sends a
// validated height message. Keyed frames preserve their actual DOM and loading
// state when promoted; rapid draft edits cancel only the staging frame.
function PreviewFrame({doc,height,centerSelected,onCenterSelect,area='center'}:{doc:string;height:number;centerSelected?:string|null;onCenterSelect?:(id:string)=>void;area?:'center'|'header'|'clock'}){
 const seq=useRef(0);
 const [layers,setLayers]=useState<{active:{id:number;doc:string};staging?:{id:number;doc:string}}>(()=>({active:{id:seq.current++,doc}}));
 useLayoutEffect(()=>{setLayers(old=>old.active.doc===doc?(old.staging?{active:old.active}:old):old.staging?.doc===doc?old:{active:old.active,staging:{id:seq.current++,doc}})},[doc]);
 return <div className={area==='center'?'wsp-center-stack':'wsp-aux-stack'}>{[layers.active,...(layers.staging?[layers.staging]:[])].map(layer=><PreviewFrameLayer key={layer.id} doc={layer.doc} height={height} area={area} staging={layer.id!==layers.active.id} centerSelected={centerSelected} onCenterSelect={onCenterSelect} onPaint={()=>setLayers(old=>old.staging?.id===layer.id?{active:old.staging}:old)}/>)}</div>;
}
function PreviewFrameLayer({doc,height,centerSelected,onCenterSelect,staging,onPaint,area}:{doc:string;height:number;centerSelected?:string|null;onCenterSelect?:(id:string)=>void;staging:boolean;onPaint:()=>void;area:'center'|'header'|'clock'}){
 const ref=useRef<HTMLIFrameElement>(null);const preferTrusted=usePreferTrustedWorkbenchFrame();const selectRef=useRef(onCenterSelect);selectRef.current=staging?undefined:onCenterSelect;const paintRef=useRef(onPaint);paintRef.current=onPaint;
 const selectedRef=useRef(centerSelected);selectedRef.current=centerSelected;
 const selectionSender=useRef<(()=>void)|null>(null);
 useLayoutEffect(()=>{selectionSender.current?.()},[centerSelected]);
 useLayoutEffect(()=>{
  const el=ref.current;if(!el)return;
  el.setAttribute('credentialless','');
  el.style.removeProperty('--wsp-center-measured-height');delete el.dataset.centerMeasured;
  const makeSecret=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
  let channel:string,nonce:string,rendered:string;
  try{channel=makeSecret();nonce=makeSecret();rendered=measuredCenterDocument(doc,nonce,channel,location.origin)}catch{el.setAttribute('sandbox','');const loaded=()=>paintRef.current();el.addEventListener('load',loaded,{once:true});el.srcdoc=doc;return()=>el.removeEventListener('load',loaded);}
  const mount=mountWorkbenchFrame(el,{html:rendered,nonce,channel,preferTrusted,fallback:'blob'});
  const syncSelection=()=>{const id=selectedRef.current;mount.post({type:'studio:center-selection-state',channel,id:typeof id==='string'&&/^[a-z0-9-]{1,80}$/.test(id)?id:null})};selectionSender.current=syncSelection;
  let painted=false,paintRaf=0;const onMessage=(event:MessageEvent)=>{
   if(!mount.matches(event))return;
   const data=event.data;if(data?.type==='studio:center-select'&&data.channel===channel&&typeof data.id==='string'&&/^[a-z0-9-]{1,80}$/.test(data.id)){selectRef.current?.(data.id);return;}if(!data||data.type!=='studio:center-height'||data.channel!==channel||typeof data.height!=='number'||!Number.isFinite(data.height)||data.height<1||data.height>100000)return;
   const next=Math.min(12000,Math.ceil(data.height))+'px';if(el.style.getPropertyValue('--wsp-center-measured-height')!==next)el.style.setProperty('--wsp-center-measured-height',next);el.dataset.centerMeasured='true';syncSelection();
   if(!painted){painted=true;paintRaf=requestAnimationFrame(()=>{paintRaf=requestAnimationFrame(()=>paintRef.current())});}
  };
  window.addEventListener('message',onMessage);
  // Chromium can route a genuine pointer click to the outer iframe element
  // instead of its document under canvas zoom. The frame resolves the hit
  // itself using its own viewport; normal inner clicks never bubble here.
  const forwardClick=(event:MouseEvent)=>{if(!event.isTrusted||event.target!==el||!selectRef.current)return;const rect=el.getBoundingClientRect();if(rect.width<=0||rect.height<=0)return;const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>=1||y<0||y>=1)return;mount.post({type:'studio:center-pointer',channel,x,y})};
  el.addEventListener('click',forwardClick);
  const ask=()=>{if(el.isConnected)mount.post({type:'studio:center-height-request',channel})};
  el.addEventListener('load',ask);const timers=[80,350,1000,2500,5000].map(delay=>window.setTimeout(ask,delay));
  return()=>{if(selectionSender.current===syncSelection)selectionSender.current=null;cancelAnimationFrame(paintRaf);window.removeEventListener('message',onMessage);el.removeEventListener('click',forwardClick);el.removeEventListener('load',ask);timers.forEach(timer=>window.clearTimeout(timer));mount.dispose()};
 },[doc,preferTrusted]);
 return <iframe ref={ref} className={area==='center'?(staging?"wsp-center-staging":"wsp-live-center"):(staging?'wsp-aux-staging':'wsp-native-'+area)} aria-hidden={staging||area!=='center'||undefined} title={area==='center'?'公开页面内容预览':area==='header'?'站点导航设计预览':'海岛时钟设计预览'} sandbox="allow-scripts" referrerPolicy="no-referrer" tabIndex={staging||area!=='center'?-1:0} allow="autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'; clipboard-read 'none'; clipboard-write 'none'" style={{height:`var(--wsp-center-measured-height, ${height}px)`}}/>;
}
function Heading({title,close}:{title:string;close?:boolean}){return <div className="wsp-heading"><i/><b>{title}</b>{close&&<X size={16}/>}</div>}
function EmptyNote({status,text}:{status?:WidgetStudioPublicPreview['status'];text?:string}){return <p className="wsp-empty-note">{status==='loading'?'正在读取公开页面…':status==='unavailable'?'未取得公开内容 · 布局可继续调整':text||'暂无公开内容'}</p>}
function Rows({rows,count=6}:{rows:[string,string][];count?:number}){return rows.length?<><div className="wsp-rows">{rows.slice(0,count).map(([s,v],i)=><div className="wsp-row" key={s+i}><span>{s}</span>{v&&<span>{v}</span>}</div>)}</div>{rows.length>count&&<div className="wsp-more"><ChevronDown size={12}/> 更多</div>}</>:<EmptyNote text="暂无公开条目"/>}
function TagPreview({data,style='shirone',sort='shirone',count=6}:{data:WidgetStudioPublicData;style?:string;sort?:string;count?:number}){
 let tags=[...data.tags];
 if(sort==='alpha')tags.sort((a,b)=>{const x=/^[A-Za-z0-9]/.test(a),y=/^[A-Za-z0-9]/.test(b);return x!==y?(x?-1:1):a.localeCompare(b,'zh-Hans-CN',{sensitivity:'base',numeric:true})});
 if(sort==='shirone')tags.sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase()));
 if(sort==='smart-pack')tags.sort((a,b)=>a.length-b.length);
 return <><Heading title="标签"/>{tags.length?<><div className={'wsp-tags wsp-tag-'+style}>{tags.slice(0,count).map(s=><span key={s}>{s}</span>)}</div>{tags.length>count&&<div className="wsp-more">查看全部标签 ›</div>}</>:<EmptyNote text="暂无公开标签"/>}</>;
}
/** Offline SVG glyphs from the same packages used by the frontend.
 * Font Awesome 7 Free by Fonticons Inc. (CC BY 4.0), Material Symbols by Google (Apache 2.0),
 * distributed in @iconify-json/fa7-brands and @iconify-json/material-symbols. */
const SOCIAL_GLYPHS:Record<string,{viewBox:string;paths:string[]}>={"fa7-brands:bilibili":{"viewBox":"0 0 640 640","paths":["M552.6 168.1c16.7 18.1 24.4 39.7 23.3 65.7v202.4c-.4 26.4-9.2 48.1-26.5 65.1c-17.2 17-39.1 25.9-65.5 26.7H156c-26.4-.8-48.2-9.8-65.3-27.2s-26-40.3-26.7-68.6V233.8c.8-26 9.7-47.6 26.7-65.7c17.1-16.3 38.8-25.3 65.3-26.1h29.4L160 116.2c-5.7-5.7-8.6-13-8.6-21.8s2.9-16.1 8.6-21.8s13-8.6 21.9-8.6s16.1 2.9 21.9 8.6l73.3 69.4h88l74.5-69.4c6.1-5.7 13.6-8.6 22.4-8.6s16.1 2.9 21.9 8.6c5.7 5.7 8.6 13 8.6 21.8s-2.9 16.1-8.6 21.8L458.6 142h29.3c26.4.8 48 9.8 64.7 26.1m-38.8 69.7c-.4-9.6-3.7-17.4-10.7-23.5c-5.2-6.1-14-9.4-22.7-9.8H160c-9.6.4-17.4 3.7-23.6 9.8c-6.1 6.1-9.4 13.9-9.8 23.5v194.4c0 9.2 3.3 17 9.8 23.5s14.4 9.8 23.6 9.8h320.4c9.2 0 17-3.3 23.3-9.8s9.7-14.3 10.1-23.5zm-264.3 42.7c6.3 6.3 9.7 14.1 10.1 23.2V337c-.4 9.2-3.7 16.9-9.8 23.2c-6.2 6.3-14 9.5-23.6 9.5s-17.5-3.2-23.6-9.5s-9.4-14-9.8-23.2v-33.3c.4-9.1 3.8-16.9 10.1-23.2s13.2-9.6 23.3-10c9.2.4 17 3.7 23.3 10m191.5 0c6.3 6.3 9.7 14.1 10.1 23.2V337c-.4 9.2-3.7 16.9-9.8 23.2s-14 9.5-23.6 9.5s-17.4-3.2-23.6-9.5c-7-6.3-9.4-14-9.7-23.2v-33.3c.3-9.1 3.7-16.9 10-23.2s14.1-9.6 23.3-10c9.2.4 17 3.7 23.3 10"]},"fa7-brands:pixiv":{"viewBox":"0 0 640 640","paths":["M192 96c-53 0-96 43-96 96v256c0 53 43 96 96 96h256c53 0 96-43 96-96V192c0-53-43-96-96-96zm77.7 217.3c0 33.2 26.9 60.2 60.2 60.2c33.2 0 60.1-27 60.1-60.2s-26.9-60.1-60.1-60.1c-33.3 0-60.2 26.9-60.2 60.1m-54.6 138.5c-.3-.8-.5-1.7-.5-2.6V204.9c0-1.8.7-3.6 2-4.9s3-2 4.9-2h16.9c1.2 0 2.3.3 3.3.8s1.9 1.3 2.5 2.3l14 21.8c19.7-15.6 44.5-25 71.6-25c63.6 0 115.2 51.6 115.2 115.2s-51.5 115.4-115.2 115.4c-22 0-42.6-6.2-60.1-16.9v37.6c0 .9-.2 1.8-.5 2.6s-.9 1.6-1.5 2.2s-1.4 1.1-2.2 1.5s-1.7.5-2.6.5h-41.3c-.9 0-1.8-.2-2.6-.5s-1.6-.9-2.2-1.5s-1.1-1.4-1.5-2.2z"]},"fa7-brands:github":{"viewBox":"0 0 640 640","paths":["M280.5 426.5c-66-8-112.5-55.5-112.5-117c0-25 9-52 24-70c-6.5-16.5-5.5-51.5 2-66c20-2.5 47 8 63 22.5c19-6 39-9 63.5-9s44.5 3 62.5 8.5c15.5-14 43-24.5 63-22c7 13.5 8 48.5 1.5 65.5c16 19 24.5 44.5 24.5 70.5c0 61.5-46.5 108-113.5 116.5c17 11 28.5 35 28.5 62.5v52c0 15 12.5 23.5 27.5 17.5C505 523.5 576 433 576 321c0-141.5-115-257-256.5-257S64 179.5 64 321c0 111 70.5 203 165.5 237.5c13.5 5 26.5-4 26.5-17.5v-40c-7 3-16 5-24 5c-33 0-52.5-18-66.5-51.5c-5.5-13.5-11.5-21.5-23-23c-6-.5-8-3-8-6c0-6 10-10.5 20-10.5c14.5 0 27 9 40 27.5c10 14.5 20.5 21 33 21s20.5-4.5 32-16c8.5-8.5 15-16 21-21"]},"fa7-brands:twitter":{"viewBox":"0 0 640 640","paths":["M523.4 215.7c.3 4.5.3 9.1.3 13.6c0 138.7-105.6 298.6-298.6 298.6c-59.5 0-114.7-17.2-161.1-47.1c8.4 1 16.6 1.3 25.3 1.3c49.1 0 94.2-16.6 130.3-44.8c-46.1-1-84.8-31.2-98.1-72.8c6.5 1 13 1.6 19.8 1.6c9.4 0 18.8-1.3 27.6-3.6c-48.1-9.7-84.1-52-84.1-103v-1.3c14 7.8 30.2 12.7 47.4 13.3c-28.3-18.8-46.8-51-46.8-87.4c0-19.5 5.2-37.4 14.3-53c51.7 63.7 129.3 105.3 216.4 109.8c-1.6-7.8-2.6-15.9-2.6-24c0-57.8 46.8-104.9 104.9-104.9c30.2 0 57.5 12.7 76.7 33.1c23.7-4.5 46.5-13.3 66.6-25.3c-7.8 24.4-24.4 44.8-46.1 57.8c21.1-2.3 41.6-8.1 60.4-16.2c-14.3 20.8-32.2 39.3-52.6 54.3"]},"fa7-brands:x-twitter":{"viewBox":"0 0 640 640","paths":["M453.2 112h70.6L369.6 288.2L551 528H409L297.7 382.6L170.5 528H99.8l164.9-188.5L90.8 112h145.6l100.5 132.9zm-24.8 373.8h39.1L215.1 152h-42z"]},"fa7-brands:steam":{"viewBox":"0 0 640 640","paths":["M568 320c0 137-111.2 248-248.4 248c-113.8 0-209.6-76.3-239-180.4l95.2 39.3c6.4 32.1 34.9 56.4 68.9 56.4c39.2 0 71.9-32.4 70.2-73.5l84.5-60.2c52.1 1.3 95.8-40.9 95.8-93.5c0-51.6-42-93.5-93.7-93.5s-93.7 42-93.7 93.5v1.2L248.6 343c-15.5-.9-30.7 3.4-43.5 12.1L72 300.1C82.2 172.4 189.1 72 319.6 72C456.8 72 568 183 568 320M227.7 448.3l-30.5-12.6c5.6 11.6 15.3 20.8 27.2 25.8c26.9 11.2 57.8-1.6 69-28.4c5.4-13 5.5-27.3.1-40.3S278 369.6 265 364.2c-12.9-5.4-26.7-5.2-38.9-.6l31.5 13c19.8 8.2 29.2 30.9 20.9 50.7c-8.3 19.9-31 29.2-50.8 21m173.8-254.5c34.4 0 62.3 27.9 62.3 62.3s-27.9 62.3-62.3 62.3s-62.3-27.9-62.3-62.3s27.9-62.3 62.3-62.3m.1 109c25.8 0 46.8-21 46.8-46.8s-21-46.8-46.8-46.8s-46.8 21-46.8 46.8s21 46.8 46.8 46.8"]},"fa7-brands:qq":{"viewBox":"0 0 640 640","paths":["M530.1 484.4c-11.5 1.4-44.9-52.7-44.9-52.7c0 31.3-16.1 72.2-51 101.8c16.8 5.2 54.8 19.2 45.8 34.4c-7.3 12.3-125.5 7.9-159.6 4c-34.1 3.8-152.3 8.3-159.6-4c-9-15.2 28.9-29.2 45.8-34.4c-34.9-29.5-51.1-70.4-51.1-101.8c0 0-33.3 54.1-44.9 52.7c-5.4-.6-12.4-29.6 9.3-99.7c10.3-33 22-60.5 40.1-105.8c-3.1-116.9 45.2-215 160.3-215c113.7 0 163.2 96.1 160.3 215c18.1 45.2 29.9 72.9 40.1 105.8c21.8 70.1 14.7 99.1 9.3 99.7z"]},"fa7-brands:weixin":{"viewBox":"0 0 640 640","paths":["M417.2 231.6c6.4 0 12.6.3 18.8 1.1C419.4 154.3 335.3 96 239.7 96C132.5 96 45 168.8 45 261.4c0 53.4 29.3 97.5 77.9 131.6l-19.3 58.6l68-34.1c24.4 4.8 43.8 9.7 68.2 9.7c6.2 0 12.1-.3 18.3-.8c-4-12.9-6.2-26.6-6.2-40.8c-.1-84.9 72.9-154 165.3-154m-104.5-52.9c14.5 0 24.2 9.7 24.2 24.4c0 14.5-9.7 24.2-24.2 24.2c-14.8 0-29.3-9.7-29.3-24.2c.1-14.7 14.6-24.4 29.3-24.4m-136.4 48.6c-14.5 0-29.3-9.7-29.3-24.2c0-14.8 14.8-24.4 29.3-24.4c14.8 0 24.4 9.7 24.4 24.4c0 14.6-9.6 24.2-24.4 24.2M595 383.4c0-77.9-77.9-141.3-165.4-141.3c-92.7 0-165.4 63.4-165.4 141.3S337 524.7 429.6 524.7c19.3 0 38.9-5.1 58.6-9.9l53.4 29.3l-14.8-48.6C566 466.1 595 427.2 595 383.4m-219.1-24.5c-9.7 0-19.3-9.7-19.3-19.6c0-9.7 9.7-19.3 19.3-19.3c14.8 0 24.4 9.7 24.4 19.3c0 10-9.7 19.6-24.4 19.6m107.1 0c-9.7 0-19.3-9.7-19.3-19.6c0-9.7 9.7-19.3 19.3-19.3c14.5 0 24.4 9.7 24.4 19.3c.1 10-9.9 19.6-24.4 19.6"]},"fa7-brands:telegram":{"viewBox":"0 0 640 640","paths":["M320 72C183 72 72 183 72 320s111 248 248 248s248-111 248-248S457 72 320 72m115 168.7c-3.7 39.2-19.9 134.4-28.1 178.3c-3.5 18.6-10.3 24.8-16.9 25.4c-14.4 1.3-25.3-9.5-39.3-18.7c-21.8-14.3-34.2-23.2-55.3-37.2c-24.5-16.1-8.6-25 5.3-39.5c3.7-3.8 67.1-61.5 68.3-66.7c.2-.7.3-3.1-1.2-4.4s-3.6-.8-5.1-.5c-2.2.5-37.1 23.5-104.6 69.1c-9.9 6.8-18.9 10.1-26.9 9.9c-8.9-.2-25.9-5-38.6-9.1c-15.5-5-27.9-7.7-26.8-16.3c.6-4.5 6.7-9 18.4-13.7c72.3-31.5 120.5-52.3 144.6-62.3c68.9-28.6 83.2-33.6 92.5-33.8c2.1 0 6.6.5 9.6 2.9c2 1.7 3.2 4.1 3.5 6.7c.5 3.2.6 6.5.4 9.8z"]},"fa7-brands:discord":{"viewBox":"0 0 640 640","paths":["M524.5 133.8c-.2-.3-.4-.6-.8-.7c-38.1-17.5-78.4-30-119.7-37.1c-.4-.1-.8 0-1.1.1s-.6.4-.8.8c-5.5 9.9-10.5 20.2-14.9 30.6c-44.6-6.8-89.9-6.8-134.4 0c-4.5-10.5-9.5-20.7-15.1-30.6c-.2-.3-.5-.6-.8-.8s-.7-.2-1.1-.2c-41.3 7.1-81.6 19.6-119.7 37.1c-.3.1-.6.4-.8.7c-76.2 113.8-97.1 224.9-86.9 334.5c0 .3.1.5.2.8s.3.4.5.6c44.4 32.9 94 58 146.8 74.2c.4.1.8.1 1.1 0s.7-.4.9-.7c11.3-15.4 21.4-31.8 30-48.8c.1-.2.2-.5.2-.8s0-.5-.1-.8s-.2-.5-.4-.6s-.4-.3-.7-.4c-15.8-6.1-31.2-13.4-45.9-21.9c-.3-.2-.5-.4-.7-.6s-.3-.6-.3-.9s0-.6.2-.9s.3-.5.6-.7c3.1-2.3 6.2-4.7 9.1-7.1c.3-.2.6-.4.9-.4s.7 0 1 .1c96.2 43.9 200.4 43.9 295.5 0c.3-.1.7-.2 1-.2s.7.2.9.4c2.9 2.4 6 4.9 9.1 7.2c.2.2.4.4.6.7s.2.6.2.9q0 .45-.3.9t-.6.6c-14.7 8.6-30 15.9-45.9 21.8c-.2.1-.5.2-.7.4s-.3.4-.4.7s-.1.5-.1.8s.1.5.2.8c8.8 17 18.8 33.3 30 48.8c.2.3.6.6.9.7s.8.1 1.1 0c52.9-16.2 102.6-41.3 147.1-74.2c.2-.2.4-.4.5-.6s.2-.5.2-.8c12.3-126.8-20.5-236.9-86.9-334.5zm-302 267.7c-29 0-52.8-26.6-52.8-59.2s23.4-59.2 52.8-59.2c29.7 0 53.3 26.8 52.8 59.2c0 32.7-23.4 59.2-52.8 59.2m195.4 0c-29 0-52.8-26.6-52.8-59.2s23.4-59.2 52.8-59.2c29.7 0 53.3 26.8 52.8 59.2c0 32.7-23.2 59.2-52.8 59.2"]},"fa7-brands:youtube":{"viewBox":"0 0 640 640","paths":["M581.7 188.1c-6.2-23.7-24.8-42.3-48.3-48.6C490.9 128 320.1 128 320.1 128s-170.8 0-213.4 11.5c-23.5 6.3-42 24.9-48.3 48.6C47 231 47 320.4 47 320.4s0 89.4 11.4 132.3c6.3 23.6 24.8 41.5 48.3 47.8C149.3 512 320.1 512 320.1 512s170.8 0 213.4-11.5c23.5-6.3 42-24.2 48.3-47.8c11.4-42.9 11.4-132.3 11.4-132.3s0-89.4-11.4-132.3zM264.2 401.6V239.2l142.7 81.2z"]},"fa7-brands:weibo":{"viewBox":"0 0 640 640","paths":["M471 241.6c7.6-24-13.4-46.8-37.4-41.7c-22 4.8-28.8-28.1-7.1-32.8c50.1-10.9 92.3 37.1 76.5 84.8c-6.8 21.2-38.8 10.8-32-10.3M278.8 510.7C172.5 510.7 64 459.3 64 374.4c0-44.3 28-95.4 76.3-143.7C240 131 343.5 129.8 313.9 225c-4 13.1 12.3 5.7 12.3 6c79.5-33.6 140.5-16.8 114 51.4c-3.7 9.4 1.1 10.9 8.3 13.1c135.7 42.3 34.8 215.2-169.7 215.2m143.7-146.3c-5.4-55.7-78.5-94-163.4-85.7c-84.8 8.6-148.8 60.3-143.4 116s78.5 94 163.4 85.7c84.8-8.6 148.8-60.3 143.4-116M411.9 99.1c-25.9 5.6-16.8 43.7 8.3 38.3c72.3-15.2 134.8 52.8 111.7 124c-7.4 24.2 29.1 37 37.4 12c31.9-99.8-55.1-195.9-157.4-174.3m-78.5 311c-17.1 38.8-66.8 60-109.1 46.3c-40.8-13.1-58-53.4-40.3-89.7c17.7-35.4 63.1-55.4 103.4-45.1c42 10.8 63.1 50.2 46 88.5m-86.3-30c-12.9-5.4-30 .3-38 12.9c-8.3 12.9-4.3 28 8.6 34c13.1 6 30.8.3 39.1-12.9c8-13.1 3.7-28.3-9.7-34m32.6-13.4c-5.1-1.7-11.4.6-14.3 5.4c-2.9 5.1-1.4 10.6 3.7 12.9c5.1 2 11.7-.3 14.6-5.4c2.8-5.2 1.1-10.9-4-12.9"]},"fa7-brands:zhihu":{"viewBox":"0 0 640 640","paths":["M170.5 212.1v217.5h23.4l7.7 26.4l42-26.4h49.5V212.1H170.4zM268.3 406h-27.9l-27.9 17.5l-5.1-17.5h-11.9V235.7h72.8zm-118.5-94.3H97.5c1.7-27.1 2.2-51.6 2.2-73.5h51.2s2-22.6-8.6-22.3H53.8c3.5-13.1 7.9-26.7 13.1-40.7c0 0-24.1 0-32.3 21.6c-3.4 8.9-13.2 43.1-30.7 78.1c5.9-.6 25.4-1.2 36.8-22.2c2.1-5.9 2.5-6.7 5.1-14.5h28.9c0 10.5-1.2 66.9-1.7 73.4H20.7c-11.7 0-15.6 23.6-15.6 23.6h65.6c-4.4 49.9-28 91.9-70.8 125.1c20.5 5.9 40.9-.9 51-9.9c0 0 23-20.9 35.6-69.3l54 64.9s7.9-26.9-1.2-40c-7.6-8.9-28.1-33.1-36.8-41.8L87.9 376c4.4-14 7-27.6 7.9-40.7h61.6s-.1-23.6-7.6-23.6m412-1.6c20.8-25.6 45-58.6 45-58.6s-18.6-14.8-27.4-4.1c-6 8.2-36.8 48.2-36.8 48.2l19.2 14.4zm-150-59.1c-9-8.2-25.9 2.1-25.9 2.1s39.5 55 41.1 57.4l19.5-13.7s-25.7-37.6-34.7-45.9zM640 322.4c-19.8 0-130.9.9-131.1.9v-101q7.2 0 22.8-1.2c40.9-2.4 70.1-4 87.8-4.8c0 0 12.2-27.2-.6-33.4c-3.1-1.2-23.2 4.6-23.2 4.6s-165.2 16.5-232.4 18c1.6 8.8 7.6 17.1 15.8 19.6c13.3 3.5 22.7 1.7 49.2.9c24.8-1.6 43.7-2.4 56.5-2.4v99.8H351.3s2.8 22.3 25.5 22.9h107.9v70.9c0 14-11.2 22-24.5 21.1c-14.1.1-26.1-1.1-41.7-1.8c2 4 6.3 14.4 19.3 21.8c9.9 4.8 16.2 6.6 26 6.6c29.6 0 45.7-17.3 44.9-45.3v-73.3h122.4c9.7 0 8.7-23.8 8.7-23.8z"]},"material-symbols:mail-rounded":{"viewBox":"0 0 24 24","paths":["M4 20q-.825 0-1.412-.587T2 18V6q0-.825.588-1.412T4 4h16q.825 0 1.413.588T22 6v12q0 .825-.587 1.413T20 20zm8.263-7.212q.137-.038.262-.113L19.6 8.25q.2-.125.3-.312t.1-.413q0-.5-.425-.75T18.7 6.8L12 11L5.3 6.8q-.45-.275-.875-.012T4 7.525q0 .25.1.438t.3.287l7.075 4.425q.125.075.263.113t.262.037t.263-.037"]},"material-symbols:rss-feed-rounded":{"viewBox":"0 0 24 24","paths":["M3.588 20.413Q3 19.825 3 19t.588-1.412T5 17t1.413.588T7 19t-.587 1.413T5 21t-1.412-.587M18.5 21q-.65 0-1.088-.475T16.9 19.4q-.275-2.425-1.312-4.537T12.9 11.1T9.138 8.413T4.6 7.1q-.65-.075-1.125-.512T3 5.5t.45-1.062t1.075-.363q3.075.275 5.763 1.563t4.737 3.337t3.338 4.738t1.562 5.762q.05.625-.363 1.075T18.5 21m-6 0q-.625 0-1.075-.437T10.85 19.5q-.225-1.225-.787-2.262T8.65 15.35t-1.888-1.412T4.5 13.15q-.625-.125-1.062-.575T3 11.5q0-.65.45-1.075t1.075-.325q1.825.25 3.413 1.063t2.837 2.062t2.063 2.838t1.062 3.412q.1.625-.325 1.075T12.5 21"]}};
const SOCIAL_ALIASES:Record<string,string>={'bilibili':'fa7-brands:bilibili','pixiv':'fa7-brands:pixiv','github':'fa7-brands:github','twitter':'fa7-brands:twitter','x (twitter)':'fa7-brands:x-twitter','x':'fa7-brands:x-twitter','steam':'fa7-brands:steam','qq':'fa7-brands:qq','微信 wechat':'fa7-brands:weixin','wechat':'fa7-brands:weixin','telegram':'fa7-brands:telegram','discord':'fa7-brands:discord','youtube':'fa7-brands:youtube','微博 weibo':'fa7-brands:weibo','知乎 zhihu':'fa7-brands:zhihu','电子邮箱 email':'material-symbols:mail-rounded','rss 订阅':'material-symbols:rss-feed-rounded'};
function SocialGlyph({name,icon}:{name?:string;icon?:string}){
 const glyph=SOCIAL_GLYPHS[icon||SOCIAL_ALIASES[(name||'').toLowerCase()]||''];
 return glyph?<svg viewBox={glyph.viewBox} width="18" height="18" fill="currentColor" aria-hidden="true">{glyph.paths.map((d,i)=><path d={d} key={i}/>)}</svg>:<Link2 size={17}/>;
}
function ProfileSemantic({data,sidebar={},forcedStyle}:{data:WidgetStudioPublicData;sidebar?:SidebarDraft;forcedStyle?:string}){
 const style=forcedStyle||sidebar.profileCardStyle||'shirone',profile=data.profile;
 const links:{name?:string;icon?:string}[]=sidebar.socialLinks??profile.social.map(name=>({name}));
 return <div className={'wsp-profile wsp-profile-'+style}><div className="wsp-avatar">{profile.avatar?<PublicImage asset={profile.avatar} origin={data.origin} alt="站主头像" fit="contain"/>:<User size={38}/>}</div><div className="wsp-profile-copy"><strong className="wsp-profile-name">{profile.name||data.name||'站主资料'}</strong><i/>{profile.bio&&<small>{profile.bio}</small>}</div>{links.length>0&&<div className="wsp-social">{links.map((x,i)=><span title={x.name} key={i}><SocialGlyph name={x.name} icon={x.icon}/></span>)}</div>}{style==='reference'&&profile.stats.length>0&&<div className="wsp-profile-stats">{profile.stats.map((x,i)=><span key={i}>{x}</span>)}</div>}</div>;
}
/** Responsive style samples of Profile.astro. Render at the tile's *actual*
 * dimensions: transformed subframes can show only part of the avatar on Chromium.
 * Render the actual public portrait as an ordinary raster; nested frame
 * painting can also disappear during mobile scrolling. */
export function ProfileStyleThumbnail({value,preview}:{value:string;preview:WidgetStudioPublicPreview}){
 const data=preview.data,profile=data?.profile;
 const hero=profile?.avatar;const raster=usePublicMiniAvatar(hero?.src,data?.origin);
 if(!data||!profile)return <span className="pf-mini-state"><User size={20}/>{preview.status==='unavailable'?'资料暂不可用':'正在载入资料'}</span>;
 const kind=['reference','witchcat','minimal'].includes(value)?value:'shirone';
 const owner=profile.name||data.name||'站主资料';
 return <span className={'pf-mini pf-mini--'+kind} data-profile-thumbnail={kind} style={themeStyle(data)}>
  <span className="pf-mini-avatar" data-mini-profile-avatar="">
   {raster&&hero?<img className="pf-mini-img" data-public-avatar-src={hero.src} src={raster} alt={owner+'的公开头像'} decoding="sync" draggable={false}/>:<User size={22} aria-label="暂无可显示的公开头像"/>}
  </span>
  <span className="pf-mini-copy">
   <strong className="pf-mini-name" data-mini-profile-name="">{owner}</strong>
   {(kind==='reference'||kind==='shirone')&&<i className="pf-mini-accent"/>}
   {profile.bio&&<span className="pf-mini-bio">{profile.bio}</span>}
  </span>
  {!!profile.social.length&&<span className="pf-mini-links">{profile.social.slice(0,6).map((name,i)=><span key={name+i} title={name}><SocialGlyph name={name}/></span>)}</span>}
  {kind==='reference'&&profile.stats.length>0&&<span className="pf-mini-stats" data-mini-profile-stats="">{profile.stats.map((stat,i)=><span key={stat+i}>{stat}</span>)}</span>}
 </span>;
}
export function ProfileAvatarThumbnail({preview}:{preview:WidgetStudioPublicPreview}){
 const data=preview.data;
 return data?.profile.avatar?<PublicImage asset={data.profile.avatar} origin={data.origin} alt="站主头像" fit="contain"/>:<User size={14}/>;
}

function CalendarPreview({data}:{data:WidgetStudioPublicData}){
 const c=data.calendar;
 return <><Heading title="文章日历"/>{c.days.length?<><div className="wsp-month">〈 {c.month||'本月'} 〉</div><div className="wsp-days">{c.week.map(x=><b key={x}>{x}</b>)}{c.days.map((day,i)=><span className={day.active?'wsp-hit':''} key={i}>{day.text}</span>)}</div></>:<EmptyNote text="日历数据由公开页面运行时加载"/>}<small className="wsp-subtle">发文标记以实际前台为准</small></>;
}
function Toc({data,article={}}:{data:WidgetStudioPublicData;article?:ArticleDraft}){
 const depth=article.tocMaxDepth??article.tocDepth??6;
 const headings=data.toc.filter(x=>x.level<=depth&&(article.tocDefaultExpand!=='collapsed'||x.level===1));
 return <><Heading title="文章目录"/>{article.tocShowToolbar!==false&&<div className="wsp-more">{article.tocDefaultExpand==='collapsed'?'展开全部':'折叠全部'} · {article.tocIndicatorMode==='single'?'当前章节':'阅读进度'}</div>}{headings.length?<div className={'wsp-toc wsp-toc-'+(article.tocStyle||'tree')}>{headings.map((h,i)=><div key={h.text+i} style={{paddingLeft:(h.level-1)*11}}><span className={'wsp-toc-badge '+(article.tocBadgeStyle||'layered')}>{article.tocShowNumbers===false||article.tocBadgeStyle==='dot'?'•':article.tocBadgeStyle==='minimal'?'':i+1}</span>{h.text}</div>)}</div>:<EmptyNote text="该公开文章暂无目录"/>}</>;
}
function GenericRealCard({id,source,data,customWidgets=[]}:{id:PageWidgetItem['id'];source?:PublicWidgetContent;data:WidgetStudioPublicData;customWidgets?:CustomWidgetDef[]}){
 const title=source?.title||resolveWidgetCatalogEntry(id,customWidgets).name,isMusic=id==='music'||id==='music-player',isWeather=id==='weather';
 return <><Heading title={title}/>{isMusic&&<div className="wsp-vinyl"><div>{source?.image?<PublicImage asset={source.image} origin={data.origin} alt="公开音乐封面"/>:<Music2 size={28}/>}</div></div>}{isWeather&&<div className="wsp-weather"><CloudSun size={30}/></div>}{source?.rows.length?<Rows rows={source.rows} count={7}/>:source?.lines.length?<div className="wsp-public-lines">{source.lines.slice(0,6).map((line,i)=><p key={i}>{line}</p>)}</div>:<EmptyNote text={isMusic?'暂无可显示的公开歌曲':isWeather?'天气定位需实际前台运行':'暂无公开数据'}/>}
 {isMusic&&<div className="wsp-music-controls">◀　▶　▶|</div>}</>;
}
function LiveCard({item,appearance,data,customWidgets=[]}:{item:PageWidgetItem;appearance:Draft;data:WidgetStudioPublicData;customWidgets?:CustomWidgetDef[]}){
 const meta=resolveWidgetCatalogEntry(item.id,customWidgets);
 const id=item.id,title=item.customTitle||meta.name,s=appearance.sidebar||{},count=item.collapseAfter??meta.defaultCollapseAfter??6;
 if(id.startsWith('custom:')){const def=customWidgets.find(w=>w.id===id);return <><Heading title={title}/><p className="wsp-note">{def?.content||'自定义自由卡片'}</p></>;}
 if(id==='time-progress')return <><Heading title={title}/><Rows rows={[['今日已过','55%'],['本月已过','80%'],['今年已过','98%']]} count={4}/></>;
 if(id==='greeting-card')return <><Heading title={title}/><p className="wsp-note">✨ 午后好！随昼夜与节气自动切换问候语</p></>;
 if(id==='profile')return <ProfileSemantic sidebar={s} data={data}/>;
 if(id==='tags')return <TagPreview data={data} style={s.tagChipStyle} sort={s.tagSortMode} count={count}/>;
 if(id==='toc')return <Toc data={data} article={appearance.article}/>;
 if(id==='announcement')return <><Heading title="公告" close={s.announcementClosable}/>{data.announcement?<p className="wsp-note">{data.announcement}</p>:<EmptyNote text="暂未发布公告"/>}</>;
 if(id==='calendar')return <CalendarPreview data={data}/>;
 if(id==='categories'||id==='series'||id==='latest-moments'){const rows=id==='categories'?data.categories:id==='series'?data.series:data.moments;return <><Heading title={title}/><Rows rows={rows} count={count}/></>}
 if(id==='stats')return <><Heading title={title}/><Rows rows={data.stats} count={12}/></>;
 if(id==='friend-site-card')return <><Heading title="本站友链名片"/><ProfileSemantic data={data} forcedStyle="minimal"/><div className="wsp-button">复制本站信息</div></>;
 return <GenericRealCard id={id} source={data.widgets[id]} data={data} customWidgets={customWidgets}/>;
}
export function WidgetPreview({item,scope,appearance,customWidgets=[],preview=EMPTY}:WidgetProps){
 const draft=(appearance||{}) as Draft,style=item.id==='profile'?draft.sidebar?.profileCardStyle??'shirone':item.id==='tags'?draft.sidebar?.tagChipStyle??'shirone':item.id==='toc'?draft.article?.tocStyle??'tree':undefined;
 const source=preview.data?.widgets[item.id],context=preview.data?.widgetContext,native=preview.status!=='unavailable'&&source?.fragment&&context&&credentialless();
 // This fallback has its own intrinsic box and stays visible until the rendered
 // document has actually laid out this card, including on unsupported browsers.
 const fallback=preview.data?<LiveCard item={item} appearance={draft} data={preview.data} customWidgets={customWidgets}/>:<><Heading title={item.customTitle||resolveWidgetCatalogEntry(item.id,customWidgets).name}/><EmptyNote status={preview.status}/></>;
 const fallbackCardBgStyle=():CSSProperties=>{
  const bg=item.cardBg;
  if(!bg||bg.mode==='default')return {};
  if(bg.mode==='color')return {'--wsp-wbg-color':bg.color||'#fdf1f6','--wsp-wbg-alpha':`${bg.opacity??92}%`} as CSSProperties;
  if(bg.mode==='gradient'){
   const preset=WIDGET_BG_GRADIENT_PRESETS.find(p=>p.id===bg.gradient);
   const darkMode=draft.theme?.wallpaperMode==='dark'||false;
   return {'--wsp-wbg-grad':preset?(darkMode?preset.dark:preset.light):(bg.gradient||WIDGET_BG_GRADIENT_PRESETS[0].light)} as CSSProperties;
  }
  if(bg.mode==='inherit'||bg.mode==='transparent')return {};
  const raw=(bg.imageUrl||'').trim();
  if(!raw)return {};
  const resolved=/^https?:\/\//i.test(raw)||raw.startsWith('/api/')?raw:`${previewOrigin()}${raw.startsWith('/')?raw:'/'+raw}`;
  return {
   '--wsp-wbg-image':`url("${resolved.replace(/["'\\)\n\r]/g,'')}")`,
   '--wsp-wbg-veil':`${bg.veilStrength??72}%`,
   '--wsp-wbg-opacity':String((bg.opacity??88)/100),
  } as CSSProperties;
 };
 return <div className="wsp-card" data-preview-widget={item.id} data-preview-scope={scope} data-preview-style={style} data-preview-count={item.collapseAfter} data-preview-status={preview.status} data-preview-render={native?'ssr':'fallback'} data-wbg-mode={!native&&item.cardBg&&item.cardBg.mode!=='default'?item.cardBg.mode:undefined} style={{...draftTextStyle(preview.data,draft),...(!native?fallbackCardBgStyle():{})}} aria-hidden="true">
  {native?<><div className="wsp-bound-fallback">{fallback}</div><div className="wsp-native-shell" data-shared-native-slot={item.id}/></>:fallback}
 </div>;
}
const TITLES:Record<PageWidgetScope,string>={default:'博客页面',home:'最新文章',post:'文章详情',friends:'友人账',circle:'朋友圈',music:'音乐馆',skills:'技能展示',dashboard:'站点仪表盘'};
function HomePost({item,data}:{item:PublicPostCard;data:WidgetStudioPublicData}){
 const cover=item.cover&&credentialless()?item.cover:undefined;
 return <article className={'wsp-post-card'+(cover?' has-cover':'')}><div className="wsp-post-copy"><h3 className="wsp-post-title"><i/>{item.pinned&&<Pin size={18}/>}<span>{item.title}</span></h3>{item.meta.length>0&&<div className="wsp-post-meta">{item.meta.slice(0,4).map((m,i)=><span key={i}>{i===0?<CalendarDays size={13}/>:i===1?<BookOpen size={13}/>:<TextIcon size={13}/>}<span>{m}</span></span>)}</div>}{item.description&&<p>{item.description}</p>}{item.tags.length>0&&<div className="wsp-post-tags">{item.tags.slice(0,8).map(t=><span key={t}># {t.replace(/^\s*(?:#\s*)+/,'')}</span>)}</div>}</div>{cover?<div className="wsp-post-cover"><PublicImage asset={cover} origin={data.origin} alt={item.title+'封面'}/></div>:<div className="wsp-post-enter"><ChevronRight size={21}/></div>}</article>;
}
export function PageContentPreview({scope,device='desktop',preview=EMPTY,appearance,centerSelected,onCenterSelect}:{scope:PageWidgetScope;device?:Device;preview?:WidgetStudioPublicPreview;appearance?:unknown;centerSelected?:string|null;onCenterSelect?:(id:string)=>void}){
 const data=preview.data,draft=(appearance||{}) as Draft,grid=(draft.layout?.listMode||data?.postLayout)==='grid'&&device==='desktop',left=(draft.layout?.coverPosition||data?.coverSide)==='left';
 const height=scope==='home'&&data?.posts.length?Math.min(3200,Math.max(680,(grid?Math.ceil(data.posts.length/2)*245:data.posts.length*195)+200)):device==='mobile'?1080:1350;
 return <div className="wsp-page-content" data-preview-scope={scope} data-preview-status={preview.status} data-preview-title={data?.articleTitle||data?.posts[0]?.title} style={themeStyle(data)}>
 {preview.status==='loading'&&data&&<span className="wsp-updating" role="status">正在更新设计预览…</span>}
 {!data?<div className="wsp-main-card"><h2>{TITLES[scope]}</h2><EmptyNote status={preview.status}/></div>:data.centerDocument&&credentialless()?<PreviewFrame doc={data.centerDocument} height={height} centerSelected={centerSelected} onCenterSelect={onCenterSelect}/>:scope==='home'||scope==='default'&&!data.centerDocument?data.posts.length?<div className={'wsp-home-posts'+(grid?' is-grid':'')+(left?' cover-left':'')} data-device={device}>{data.posts.map((item,i)=><HomePost item={item} data={data} key={item.title+i}/>)}</div>:<div className="wsp-main-card"><h2>{TITLES[scope]}</h2><EmptyNote text="暂无公开文章"/></div>:<div className="wsp-main-card"><h2 className="wsp-post-title">{data.articleTitle||TITLES[scope]}</h2>{data.centerLines.length?<div className="wsp-public-lines">{data.centerLines.map((line,i)=><p key={i}>{line}</p>)}</div>:<EmptyNote text="暂无设计预览内容"/>}</div>}
 </div>;
}
export function StudioWallpaper({device="desktop",scope="home",preview=EMPTY,appearance}:{device?:Device;scope?:PageWidgetScope;preview?:WidgetStudioPublicPreview;appearance?:unknown}){
 const data=preview.data, theme=(appearance as Draft|undefined)?.theme,mode=theme?.wallpaperMode;
 // Island paper belongs to the editor's outer canvas, not Shirone wallpaper overlays.
 if(theme?.siteTheme==='island-journal')return null;
 if(mode!=="overlay"&&!(mode==="fullscreen"&&theme?.fullscreenLayout==="hero"))return null;
 const position=data?.banner?.position==="top"?"top":data?.banner?.position==="bottom"?"bottom":"center";
 const usable=!!data?.banner?.image&&credentialless();
 return <div className="wsp-wallpaper-anchor" data-studio-wallpaper={mode} data-fullscreen-layout={theme?.fullscreenLayout||"classic"} data-home={scope==="home"} data-blur-ramp={theme?.fullscreenBlurRampEnable!==false} style={{"--wsp-wallpaper-opacity":mode==="overlay"?theme?.overlayOpacity??.8:1,"--wsp-wallpaper-blur":(theme?.overlayBlur??10)+"px","--wsp-wallpaper-card-alpha":Math.round((theme?.overlayCardOpacity??.6)*100)+"%"} as CSSProperties} data-device={device} data-wallpaper-source={usable?"local":"example"} aria-hidden="true"><div className="wsp-wallpaper">
 {usable&&data?.banner?.image?<PublicImage asset={data.banner.image} origin={data.origin} alt="本地背景图" position={position}/>:<svg viewBox="0 0 1000 680" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true"><rect width="1000" height="680" fill="#cddce1"/><circle cx="780" cy="160" r="92" fill="#f5ead0"/><path d="M0 495L185 236 381 478 586 182 826 487 1000 280V680H0Z" fill="#a3bab6"/><path d="M0 534L240 375 488 530 707 361 1000 500V680H0Z" fill="#789995"/><path d="M0 612Q260 486 500 606T1000 560V680H0Z" fill="#516c67"/></svg>}
 {mode==="fullscreen"&&scope==="home"&&!!data?.banner?.dim&&<i style={{opacity:data.banner.dim}}/>}{!usable&&<span className="wsp-wallpaper-sample">示意壁纸 · 未加载实际本地图</span>}
 </div></div>;
}
export function IslandClockPreview({preview=EMPTY}:{preview?:WidgetStudioPublicPreview}){
 const doc=preview.data?.islandClockDocument;
 return doc&&credentialless()?<div className="wsp-island-clock" aria-hidden="true"><PreviewFrame area="clock" doc={doc} height={125}/></div>:null;
}
export function StudioPageHeader({scope,device='desktop',preview=EMPTY,appearance}:{scope:PageWidgetScope;device?:Device;preview?:WidgetStudioPublicPreview;appearance?:unknown}){
 const data=preview.data,draft=(appearance||{}) as Draft;
 if(draft.theme?.siteTheme==='island-journal'){
  return <div className="wsp-island-header" data-preview-status={preview.status} aria-hidden="true">{data?.headerDocument&&credentialless()?<PreviewFrame area="header" doc={data.headerDocument} height={device==='desktop'?80:74}/>:<div className="wsp-island-header-placeholder">{data?.name||'海岛手账'} · {preview.status==='loading'?'正在读取导航…':'导航预览暂不可用'}</div>}</div>;
 }
 const mode=draft.theme?.wallpaperMode||'banner',classic=mode==='fullscreen'&&draft.theme?.fullscreenLayout!=='hero',hero=mode==='fullscreen'&&!classic,home=scope==='home';
 const showBanner=(mode==='banner'||classic)&&(home||device==='desktop');
 const showBannerOnPage=showBanner;
 const requestedBanner=(device==='desktop'?draft.banner?.desktopImages:draft.banner?.mobileImages)?.[0];
 let externallyBlocked=false;
 if(requestedBanner){try{const u=new URL(requestedBanner, data?.origin||location.origin);externallyBlocked=u.origin!==(data?.origin||location.origin)}catch{externallyBlocked=true}}
 const position=data?.banner?.position==='top'?'top':data?.banner?.position==='bottom'?'bottom':'center';
 return <div className="wsp-page-header" data-wallpaper-mode={mode} data-fullscreen-layout={draft.theme?.fullscreenLayout||"classic"} data-preview-status={preview.status} style={themeStyle(data)} aria-hidden="true">
 <div className="wsp-nav" data-device={device}>{device!=='desktop'&&<Menu size={21}/>}<div className="wsp-brand">{data?.brandImage?<div className="wsp-brand-image"><PublicImage asset={data.brandImage} origin={data.origin} alt="网站图标"/></div>:<i/>}<b className="wsp-brand-name">{data?.name||'博客设计预览'}</b></div>{device==='desktop'&&<div className="wsp-nav-links">{data?.nav.map((nav,i)=><span className={nav.active?'active':''} key={i}>{nav.title}{nav.group&&<ChevronDown size={12}/>}</span>)}</div>}<div className="wsp-nav-tools"><Search size={18}/></div></div>
 {showBannerOnPage&&!externallyBlocked&&data?.banner?.image&&<div className="wsp-banner" data-mode={mode} data-home={home} data-device={device} data-position={position}><PublicImage asset={data.banner.image} origin={data.origin} alt="本地背景图" position={position}/>{!!data?.banner?.dim&&<i style={{opacity:data.banner.dim}}/>}{scope==="home"&&draft.banner?.homeTextEnable&&<div className="wsp-banner-copy"><strong>{(draft.banner.homeTitle||data?.name||"").slice(0,150)}</strong>{draft.banner.homeSubtitles?.[0]&&<span>{draft.banner.homeSubtitles[0].slice(0,150)}</span>}</div>}{!home&&<div className="wsp-banner-copy"><strong>{(data.articleTitle||PAGE_SCOPE_LIST.find(s=>s.key===scope)?.label||"页面预览").slice(0,150)}</strong></div>}{classic&&home&&<span className="wsp-scroll-indicator"><ChevronDown size={26}/></span>}{draft.banner?.wavesEnable&&<div className="wsp-banner-wave" aria-hidden="true"/>}</div>}
 {hero&&home&&<div className="wsp-fullscreen-spacer" data-mode="fullscreen" data-fullscreen-layout="hero">{draft.banner?.homeTextEnable&&<div className="wsp-banner-copy"><strong>{(draft.banner.homeTitle||data?.name||"").slice(0,150)}</strong>{draft.banner.homeSubtitles?.[0]&&<span>{draft.banner.homeSubtitles[0].slice(0,150)}</span>}</div>}<span className="wsp-scroll-indicator"><ChevronDown size={26}/></span></div>}
 <div className="wsp-crumb"><Home size={12}/> <span>首页</span><span> / </span><span>{PAGE_SCOPE_LIST.find(s=>s.key===scope)?.label||'页面预览'}</span>{['home','post','friends','circle'].includes(scope)&&<span className="wsp-demo-label">设计示例</span>}</div>
 </div>;
}
