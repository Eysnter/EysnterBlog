import { useEffect, useState } from 'react';
import { widgetType } from './islandCenterLayout';
import { getAvailableWidgetsForScope, CENTER_CARD_CATALOG, type PageWidgetId, type PageWidgetScope } from './pageWidgetsCatalog';
import { previewOrigin, safePreviewDocument, liveAppearanceDraft } from './appearanceLiveDocument';
import {trustedPreviewOrigin} from './previewOriginPolicy';
import { loadDeployedWidgetStudioPublicPreview } from './widgetStudioDeployedPreview';
import {designWidgetElements,designProfileStats} from './widgetStudioDesignMarkers';
import {PreviewMemoryCache,PUBLIC_PREVIEW_INVALIDATED} from './previewMemoryCache';

export interface PublicImageAsset { src:string; srcSet?:string; alt:string; }
export interface PublicWidgetContent { title:string; lines:string[]; rows:[string,string][]; image?:PublicImageAsset; fragment?:string; }
export interface PublicPostCard { title:string; description:string; meta:string[]; tags:string[]; pinned:boolean; cover?:PublicImageAsset; }
export interface PublicTocHeading { text:string; level:number; }
export type StudioSiteTheme='shirone'|'island-journal';
export interface NativeWidgetContext{htmlStart:string;bodyStart:string;styles:string;scope:PageWidgetScope;path:string;siteTheme?:StudioSiteTheme}
export interface WidgetStudioPublicData {
 origin:string;
 siteTheme?:StudioSiteTheme;
 paperPattern?:'dots'|'grid'|'grain'|'lined'|'cross'|'sprinkles'|'plain'|'starlight'|'cyber-dots'|'topography'|'geometric'|'sakura';
 headerDocument?:string;
 name:string;
 nav:{title:string;active:boolean;group:boolean}[];
 brandImage?:PublicImageAsset;
 profile:{name:string;bio:string;avatar?:PublicImageAsset;social:string[];stats:string[]};
 posts:PublicPostCard[];
 postLayout?:"list"|"grid";
 coverSide?:"left"|"right";
 theme?:{primary?:string;ink?:string;muted?:string;soft?:string;surface?:string;page?:string};
 banner?:{enabled:boolean;image?:PublicImageAsset;position?:string;dim?:number};
 widgets:Partial<Record<PageWidgetId,PublicWidgetContent>>;
 widgetContext?:NativeWidgetContext;
 tags:string[];
 categories:[string,string][];
 series:[string,string][];
 moments:[string,string][];
 stats:[string,string][];
 calendar:{month:string;week:string[];days:{text:string;active:boolean}[]};
 toc:PublicTocHeading[];
 announcement:string;
 articleTitle:string;
 centerLines:string[];
 centerDocument?:string;
}
export type WidgetStudioPublicPreview={status:'loading'|'ready'|'unavailable';data?:WidgetStudioPublicData};
const MAX_HTML=9_000_000;
// Design-only, public data is reused in memory. A fresh render is still
// requested immediately whenever a presentation field changes or data is invalidated.
const CACHE_TTL=90_000;
const cache=new PreviewMemoryCache<WidgetStudioPublicData>({ttl:CACHE_TTL,limit:8,maxBytes:32_000_000});
const TEMPLATE_VERSION='design-native-v4';
if(typeof window!=='undefined'){
 window.addEventListener(PUBLIC_PREVIEW_INVALIDATED,event=>cache.clear((event as CustomEvent<{reason?:string}>).detail?.reason==='mutation'));
 window.addEventListener('pagehide',()=>cache.clear());
 document.addEventListener('visibilitychange',()=>cache.clear());
}
const normalize=(value:string|null|undefined,max=160)=>String(value||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const txt=(e:Element|null|undefined,max=160)=>normalize(e?.textContent,max);
const unique=(arr:string[],max=50)=>[...new Set(arr.filter(Boolean))].slice(0,max);
const select=(r:ParentNode|undefined|null,s:string)=>r?.querySelector(s)??null;
const all=(r:ParentNode|undefined|null,s:string)=>Array.from(r?.querySelectorAll(s)??[]);
const texts=(r:ParentNode|undefined|null,s:string,max=50)=>unique(all(r,s).map(x=>txt(x)),max);
const trusted=()=>trustedPreviewOrigin(location.origin);

function safeAsset(value:string,origin:string):string {
 if(/^data:image\/(?:png|webp|jpeg|gif);base64,[A-Za-z0-9+/=]{1,600000}$/.test(value))return value;
 if(!value||value.length>1000||/[\u0000-\u001f\\]/.test(value)||/%(?:2f|5c|2e|0[0-9a-f])/i.test(value))return '';
 try{
  const u=new URL(value,origin);
  if(u.origin!==origin||u.username||u.password||u.search||u.hash)return '';
  const path=u.pathname;
  if(!/^\/(?:_astro|assets|images|media\/assets|uploads|static|wallpapers|banner|banners)\//.test(path))return '';
  return u.href;
 }catch{return ''}
}
function image(el:Element|null|undefined,origin:string):PublicImageAsset|undefined {
 if(!el)return;
 const src=safeAsset(el.getAttribute('src')||'',origin);
 const srcSet=(el.getAttribute('srcset')||'').split(',').slice(0,12).flatMap(candidate=>{
   const [url,descriptor,extra]=candidate.trim().split(/\s+/);
   const safe=safeAsset(url||'',origin);
   return safe&&!extra&&(!descriptor||/^\d+(?:\.\d+)?[wx]$/.test(descriptor))?[safe+(descriptor?' '+descriptor:'')]:[];
 }).join(', ');
 if(!src&&!srcSet)return;
 return {src:src||srcSet.split(/\s/)[0],...(srcSet?{srcSet}:{}),alt:normalize(el.getAttribute('alt'),120)};
}
function fixedLayout(scope:PageWidgetScope,selected:readonly string[],customIds:PageWidgetId[]=[],siteTheme:StudioSiteTheme='shirone') {
 // Stable catalog order avoids rebuilding when cards are reordered or docked.
 // Profile metadata is needed for the tiny shared header, even if not on the canvas.
 const ids=new Set([...selected,'profile']);
 const copies=siteTheme==='island-journal'?[...ids].filter(id=>widgetType(id)!==id).sort() as PageWidgetId[]:[];
 const items=[...getAvailableWidgetsForScope(scope,[],siteTheme).filter(meta=>ids.has(meta.id)).map(meta=>({id:meta.id,slot:'top' as const,...(meta.collapsible?{collapseAfter:50}:{})})),...[...customIds,...copies].filter(id=>ids.has(id)).sort().map(id=>({id,slot:'top' as const}))];
 return {left:items.filter((_,i)=>i%2===0),right:items.filter((_,i)=>i%2===1)};
}
/** The embedded CENTER viewport isn't the selected device viewport. Reapply
 * real desktop card geometry, while replacing JS-dependent 8px masonry tracks
 * with intrinsic grid rows inside this scriptless preview only. */
function centerPostLayoutStyle(device:Device,appearance:ReturnType<typeof projection>){
 const list='#post-list',card=list+' > .m3-blog-postcard',cover=card+' > .m3-blog-postcard__cover',body=card+' > .m3-blog-postcard__body',withCover=card+'.m3-blog-postcard--cover > .m3-blog-postcard__body';
 const base=`${list}{display:flex!important;flex-direction:column!important;gap:var(--m3e-space-4,16px)!important;grid-auto-rows:auto!important;} ${card}{min-width:0!important;min-height:0!important;width:100%!important;grid-column-start:auto!important;grid-row-end:auto!important;}`;
 if(device==='mobile')return '<style>'+base+` ${card}{flex-direction:column-reverse!important;} ${cover}{position:relative!important;inset:auto!important;width:auto!important;height:auto!important;aspect-ratio:2/1!important;} `+'</style>';
 const edge=appearance.layout.coverStyle==='full-height',inset=edge?'0':'0.75rem',part=edge?'30%':'28%',radius=edge?'0':'var(--shape-corner-s)';
 const fullSelector=list+'.m3e-post-list--cover-left > .m3-blog-postcard';
 const desktop=`${card}{flex-direction:column!important;} ${body}{padding:1.5rem 4.75rem 1.25rem 1.5rem!important;} ${withCover}{padding:1.5rem calc(${part} + 1.5rem) 1.25rem 1.5rem!important;} ${cover}{position:absolute!important;top:${inset}!important;right:${inset}!important;bottom:${inset}!important;left:auto!important;width:${part}!important;height:auto!important;aspect-ratio:auto!important;margin:0!important;border-radius:${radius}!important;} ${fullSelector} > .m3-blog-postcard__cover{left:${inset}!important;right:auto!important;} ${fullSelector}.m3-blog-postcard--cover > .m3-blog-postcard__body{padding-right:1.5rem!important;padding-left:calc(${part} + 1.5rem)!important;} ${card} > .m3-blog-postcard__enter{display:flex!important;}`;
 const grid=list+'.m3e-post-list--grid',gcard=grid+' > .m3-blog-postcard',gcover=gcard+' > .m3-blog-postcard__cover',gbody=gcard+' > .m3-blog-postcard__body';
 const threshold=appearance.layout.cardWidth==='compact'?'34rem':appearance.layout.cardWidth==='relaxed'?'48rem':'40rem';
 const gridStyle=`@container post-list-layout (min-width:${threshold}){${grid}{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(min(var(--post-card-min,20rem),calc(50% - 0.5rem)),1fr))!important;grid-auto-rows:auto!important;grid-auto-flow:row!important;align-items:start!important;gap:var(--m3e-space-4,16px)!important;} ${gcard}{flex-direction:column-reverse!important;} ${gcover}{position:relative!important;inset:auto!important;width:auto!important;height:auto!important;aspect-ratio:16/9!important;margin:${edge?'0':'var(--m3e-space-4) var(--m3e-space-4) 0'}!important;border-radius:${edge?'0':'var(--shape-corner-m)'}!important;} ${gbody}{padding:var(--m3e-space-5)!important;} ${gcard}:not(.m3-blog-postcard--cover) > .m3-blog-postcard__body{padding-right:4.75rem!important;} ${gcard} .m3-blog-postcard__arrow{display:none!important;}}`;
 return '<style>'+base+desktop+gridStyle+'</style>';
}
function layoutHTML(raw:string,template:HTMLTemplateElement,scope:PageWidgetScope,path:string,device:Device,appearance:ReturnType<typeof projection>){
 // Build an inert, exact-style central fragment and delegate its CSP/sanitization
 // to the same public appearance-preview document used by the detached preview.
 // The result is only ever assigned to a scriptless credentialless iframe.
 const container=select(template.content,'#swup-container');
 const special=!['home','post','default'].includes(scope);
 const center=special?select(container,'.wc3-center')??container:container;
 if(!center)return;
 const styles=all(template.content,'link[rel="stylesheet"],style').map(e=>e.outerHTML).join('');
 const htmlStart=raw.match(/<html\b[^>]*>/i)?.[0]||'<html>';
 const bodyStart=raw.match(/<body\b[^>]*>/i)?.[0]||'<body>';
 const context=special&&center!==container?'<div id="swup-container" data-current-page="'+scope+'"><div class="wc3-grid">'+center.outerHTML+'</div></div>':center.outerHTML;
 const reset='<style>html[data-appearance-preview],body{height:auto!important;width:100%!important;min-height:1px!important;margin:0!important;padding:0!important;background:transparent!important;overflow:auto!important;display:block!important;visibility:visible!important;content-visibility:visible!important}body::before,body::after{display:none!important}#main-grid,#main-content-column,#swup-container,.wc3-grid,.wc3-center{width:100%!important;max-width:none!important;min-width:0!important;margin:0!important;display:block!important;grid-template-columns:1fr!important;position:static!important;padding:0!important}#swup-container{min-height:0!important;height:auto!important;opacity:1!important;transform:none!important}html[data-appearance-preview]{scrollbar-gutter:stable}.wc3-center>*,#swup-container>*{max-width:100%!important}*{animation:none!important;transition:none!important}#floating-controls,.mascot-root,[data-mascot-stage]{display:none!important}</style>';
 const mobileCenter=device!=='desktop'?'<style>html[data-appearance-preview]{scrollbar-gutter:auto!important;scrollbar-width:none!important}html[data-appearance-preview] body{scrollbar-width:none!important}html[data-appearance-preview]::-webkit-scrollbar,html[data-appearance-preview] body::-webkit-scrollbar{display:none!important}</style>':'';
 // Native viewport media queries must follow the selected full device rather
 // than the width of the isolated center column.
 const island=appearance.theme.siteTheme==='island-journal';
 const deviceVisibility='html[data-appearance-preview][data-site-theme="island-journal"] .ij-center-analytics-host:not([data-hide-'+device+'="true"]){display:block!important}html[data-appearance-preview][data-site-theme="island-journal"] .ij-center-analytics-host[data-hide-'+device+'="true"]{display:none!important}';
 const islandCenter=island?'<style>'+deviceVisibility+'html[data-appearance-preview][data-site-theme="island-journal"],html[data-appearance-preview][data-site-theme="island-journal"] body{scrollbar-gutter:auto!important;scrollbar-width:none!important}html[data-appearance-preview][data-site-theme="island-journal"]::-webkit-scrollbar,html[data-appearance-preview][data-site-theme="island-journal"] body::-webkit-scrollbar{display:none!important}#swup-container.ij-col-main{display:flex!important;flex-direction:column!important;gap:20px!important;overflow:visible!important}'+(device==='mobile'?'.ij-post-grid{grid-template-columns:minmax(0,1fr)!important}.ij-featured-slide--with-cover{grid-template-columns:minmax(0,1fr)!important}.ij-featured-slide{padding:18px 46px 66px!important}.ij-article-sheet{padding:26px 24px 32px!important}':'html[data-ij-list="grid"] .ij-post-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}.ij-featured-slide--with-cover{grid-template-columns:220px minmax(0,1fr)!important}.ij-featured-slide{padding:22px 64px 52px!important}.ij-article-sheet{padding:34px 40px 42px!important}')+'</style>':'';
 return safePreviewDocument(htmlStart+'<head>'+styles+reset+mobileCenter+islandCenter+(!island&&select(container,'#post-list')?centerPostLayoutStyle(device,appearance):'')+'</head>'+bodyStart+'<main id="main-grid"><div id="main-content-column">'+context+'</div></main></body></html>',path);
}
/** Activate only a height-reporting script in the already sanitized design
 * center document. Neither arbitrary page scripts nor navigation are enabled. */
export function measuredCenterDocument(cleaned:string,nonce:string,channel:string,parentOrigin:string):string{
 if(!/^[a-f0-9]{32,64}$/.test(nonce)||!/^[a-f0-9]{32,64}$/.test(channel))throw Error('invalid center measurement nonce');
 if(!trustedPreviewOrigin(parentOrigin)||parentOrigin!==location.origin)throw Error('invalid preview parent');
 let matched=false;
 const withPolicy=cleaned.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/i,meta=>{
  if(!meta.includes("script-src 'none';"))return meta;
  matched=true;return meta.replace("script-src 'none';","script-src 'nonce-"+nonce+"'; script-src-attr 'none';");
 });
 const end=withPolicy.lastIndexOf('</body>');if(!matched||end<0)throw Error('center measurement policy unavailable');
 const shim=`(()=>{"use strict";const channel=${JSON.stringify(channel)},origin=${JSON.stringify(parentOrigin)},root=document.getElementById('swup-container');if(!root)return;let last=0,raf=0;const cards=[...root.querySelectorAll('[data-center-card]')],modules=[...root.querySelectorAll('[data-island-center-module]')];const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,80}$/.test(id);let selectedId=null;const mark=(id)=>{selectedId=id;for(const card of cards){const match=!!id&&!(id==='tags'&&card.closest('[data-island-center-module]')?.getAttribute('data-island-center-module')!==id)&&(id.includes('--')?card.getAttribute('data-center-card-instance')===id:card.getAttribute('data-center-card')===id);card.toggleAttribute('data-studio-center-selected',match);card.setAttribute('aria-pressed',String(match))}for(const module of modules){const match=!!id&&module.getAttribute('data-island-center-module')===id;module.toggleAttribute('data-studio-module-selected',match)}reportSelected()};const choose=(node)=>{const card=node instanceof Element?node.closest('[data-center-card]'):null;const module=node instanceof Element?node.closest('[data-island-center-module]')?.getAttribute('data-island-center-module'):null;const id=card?.getAttribute('data-center-card-instance')||card?.getAttribute('data-center-card')||module;if(!validId(id))return;parent.postMessage({type:'studio:center-select',channel,id,module:validId(module)?module:undefined},origin);};cards.forEach(card=>{card.style.cursor='pointer';card.tabIndex=0;card.removeAttribute('inert');card.setAttribute('role','button');card.setAttribute('aria-pressed','false');card.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target===card){e.preventDefault();e.stopPropagation();choose(card);}})});modules.forEach(module=>{const id=module.getAttribute('data-island-center-module');if(!validId(id))return;const surface=module.firstElementChild||module;surface.setAttribute('draggable','true');surface.addEventListener('dragstart',e=>{e.dataTransfer?.setData('application/x-blog-center-module',id);if(e.dataTransfer)e.dataTransfer.effectAllowed='move';parent.postMessage({type:'studio:center-drag',channel,id},origin)});surface.addEventListener('dragend',()=>parent.postMessage({type:'studio:center-drag',channel,id:''},origin));module.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('application/x-blog-center-module')||e.dataTransfer?.types.includes('application/x-blog-widget'))e.preventDefault()});module.addEventListener('drop',e=>{const moving=e.dataTransfer?.getData('application/x-blog-center-module')||e.dataTransfer?.getData('application/x-blog-widget');if(!validId(moving))return;e.preventDefault();e.stopPropagation();const target=e.target instanceof Element?e.target:surface;const rect=target.getBoundingClientRect();parent.postMessage({type:'studio:center-drop',channel,id:moving,target:id,after:e.clientY>rect.top+rect.height/2},origin)});});root.addEventListener('click',e=>choose(e.target),true);const collectRects=(el,depth=0)=>{if(depth>12||getComputedStyle(el).display==='none'||getComputedStyle(el).visibility==='hidden')return [];const r=el.getBoundingClientRect();if(r.width>0&&r.height>0)return [r];return [...el.children].flatMap(child=>collectRects(child,depth+1))};const rectFor=(el,id)=>{const rects=collectRects(el);if(!validId(id)||!rects.length)return null;const left=Math.min(...rects.map(r=>r.left)),right=Math.max(...rects.map(r=>r.right)),top=Math.min(...rects.map(r=>r.top)),bottom=Math.max(...rects.map(r=>r.bottom));return {id,x:Math.max(0,left+scrollX),y:Math.max(0,top+scrollY),width:Math.max(1,right-left),height:Math.max(1,bottom-top)}};let lastSelection='';const reportSelected=()=>{const id=selectedId;let matches=validId(id)&&id!=='tags'?cards.filter(card=>id.includes('--')?card.getAttribute('data-center-card-instance')===id:card.getAttribute('data-center-card')===id):[];if(!matches.length&&validId(id))matches=modules.filter(module=>module.getAttribute('data-island-center-module')===id);const rows=matches.map(el=>rectFor(el,id)).filter(Boolean).slice(0,80),signature=JSON.stringify(rows);if(signature!==lastSelection){lastSelection=signature;parent.postMessage({type:'studio:center-selection-boxes',channel,rows},origin)}};let lastRows='';const measure=(force=false)=>{raf=0;const rect=root.getBoundingClientRect(),h=Math.ceil(Math.max(rect.height,root.scrollHeight));if(!Number.isFinite(h)||h<1)return;const rows=modules.flatMap(module=>{const id=module.getAttribute('data-island-center-module'),rects=collectRects(module);if(!validId(id)||!rects.length)return [];const left=Math.min(...rects.map(r=>r.left)),right=Math.max(...rects.map(r=>r.right)),top=Math.min(...rects.map(r=>r.top)),bottom=Math.max(...rects.map(r=>r.bottom));return [{id,x:Math.max(0,left+scrollX),y:Math.max(0,top+scrollY),width:Math.max(1,right-left),height:Math.max(1,bottom-top)}]}).slice(0,45);reportSelected();const signature=JSON.stringify(rows);if(force||signature!==lastRows){lastRows=signature;parent.postMessage({type:'studio:center-module-boxes',channel,rows},origin)}if(!force&&h===last)return;last=h;parent.postMessage({type:'studio:center-height',channel,height:Math.min(100000,h)},origin)};const schedule=()=>{if(!raf)raf=setTimeout(()=>measure(),24)};window.addEventListener('message',event=>{const d=event.data;if(event.source!==parent||event.origin!==origin||d?.channel!==channel)return;if(d.type==='studio:center-height-request')measure(true);else if(d.type==='studio:center-selection-state'&&(d.id===null||(typeof d.id==='string'&&/^[a-z0-9-]{1,80}$/.test(d.id))))mark(d.id);else if(d.type==='studio:center-pointer'&&typeof d.x==='number'&&typeof d.y==='number'&&Number.isFinite(d.x)&&Number.isFinite(d.y)&&d.x>=0&&d.x<1&&d.y>=0&&d.y<1)choose(document.elementFromPoint(d.x*innerWidth,d.y*innerHeight))});const ro=new ResizeObserver(schedule);ro.observe(root);window.addEventListener('resize',schedule);window.addEventListener('load',schedule);document.addEventListener('load',schedule,true);if(document.fonts){document.fonts.ready.then(schedule);document.fonts.addEventListener('loadingdone',schedule)}measure();setTimeout(schedule,150);setTimeout(schedule,700)})()`;
 const script='<style>[data-center-card][data-studio-center-selected]{outline:2px solid #8964bd!important;outline-offset:-2px!important}html.dark [data-center-card][data-studio-center-selected]{outline-color:#c6a6ff!important}[data-studio-module-selected]>:first-child{outline:2px solid #8964bd!important;outline-offset:-2px!important}</style><script nonce="'+nonce+'">'+shim+'</script>';
 return withPolicy.slice(0,end)+script+withPolicy.slice(end);
}

// Render the original widget in its native selector context, without carrying
// any sibling, active script, network action, or authenticated admin DOM.
function widgetFragment(element:Element){
 let node=element.cloneNode(true) as Element;
 // Shared fallback widgets render their custom title with public hydration.
 // Apply that same safe text-only change to the scriptless Island design clone.
 if(node.matches('.ij-shared-widget[data-widget-custom-title]')){
  const title=node.getAttribute('data-widget-custom-title');
  const label=node.querySelector(".widget-layout__header span,.wc3-card h3,.wc3-card [class$='-widget-title'],.wc3-card [class$='-side-title'],.ae-card-title");
  if(title&&label)label.textContent=title;
 }
 const unhide=(e:Element)=>{if(e.hasAttribute('data-sidebar-pages')||e.hasAttribute('data-design-widget')){e.removeAttribute('data-sidebar-pages');e.removeAttribute('hidden');e.classList.remove('hidden')}};
 unhide(node);
 let ancestor=element.parentElement;
 for(let n=0;ancestor&&n<10;n++){
  if(['HTML','BODY','MAIN'].includes(ancestor.tagName)||ancestor.id==='main-grid')break;
  const shell=ancestor.cloneNode(false) as Element;unhide(shell);
  shell.append(node);node=shell;ancestor=ancestor.parentElement;
 }
 return node.outerHTML;
}
export function nativeWidgetDocument(context:NativeWidgetContext,fragment:string){
 const {htmlStart,bodyStart,styles,scope,path}=context;
 const reset='<style>html[data-appearance-preview],body{height:auto!important;width:100%!important;min-height:1px!important;margin:0!important;padding:0!important;background:transparent!important;overflow:auto!important;display:block!important;visibility:visible!important;content-visibility:visible!important}body::before,body::after{display:none!important}#main-grid,#main-content-column,#swup-container,.wc3-grid,.wc3-col,#content-wrapper,.wc3-top-group,.wc3-sticky-group,.wc3-sticky-slot,#sidebar,#sidebar-secondary,.sidebar-top,.sidebar-sticky,.sidebar-widget,[data-sidebar-group]{width:100%!important;max-width:none!important;min-width:0!important;margin:0!important;display:block!important;grid-template-columns:1fr!important;position:static!important;top:auto!important;max-height:none!important;overflow:visible!important;visibility:visible!important;opacity:1!important;content-visibility:visible!important;contain:none!important;padding:0!important;gap:0!important}#swup-container{min-height:0!important;opacity:1!important;transform:none!important}.wc3-card,widget-layout{margin:0!important;max-width:100%!important}widget-layout{display:block!important}*{animation:none!important;transition:none!important}.fr-my-avatar{object-fit:contain!important;object-position:center!important}</style>';
 // Strip only the page/column geometry from cloned Island ancestors. Native
 // cards retain their actual theme styles, padding, tape and border.
 const islandReset=context.siteTheme==='island-journal'?'<style>html[data-appearance-preview][data-site-theme="island-journal"],html[data-appearance-preview][data-site-theme="island-journal"] body{scrollbar-gutter:auto!important;scrollbar-width:none!important;overflow:hidden!important}html[data-appearance-preview][data-site-theme="island-journal"]::-webkit-scrollbar,html[data-appearance-preview][data-site-theme="island-journal"] body::-webkit-scrollbar{display:none!important}.ij-stage,.ij-col-left,.ij-col-right,.ij-col-flow,.ij-col-sticky,[data-design-widget]{box-sizing:border-box!important;width:100%!important;max-width:none!important;min-width:0!important;margin:0!important;padding:0!important;gap:0!important;position:static!important;top:auto!important;display:block!important;overflow:visible!important;visibility:visible!important;grid-template-columns:1fr!important}.ij-widget-card{box-sizing:border-box!important;width:100%!important;max-width:none!important;margin:0!important}.ij-tape-wrap{width:100%!important;box-sizing:border-box!important;overflow:visible!important}</style>':'';
 return safePreviewDocument(htmlStart+'<head>'+styles+reset+islandReset+'</head>'+bodyStart+'<main id="main-grid" data-current-page="'+scope+'">'+fragment+'</main></body></html>',path);
}
/** Fixed, nonce-authorized layout and tag-highlight program. Public content never supplies
 * code, selectors or event handlers. The opaque frame has no same-origin
 * access to the authenticated admin document, and only numeric geometry
 * and tag hover coordinates are accepted from the exact parent window+origin. */
function measuredWidgetShim(channel:string,parentOrigin:string){
 const literal=(value:string)=>JSON.stringify(value).replace(/</g,'\\u003c');
 return `(()=>{
 "use strict";
 const TOKEN=${literal(channel)},PARENT_ORIGIN=${literal(parentOrigin)},MAX=16000,LIMIT=35;
 const slotMap=new Map();
 const layerRoot=document.body.querySelector(":scope > main#main-grid");
 for(const el of layerRoot?.children||[]){
  const id=el.getAttribute("data-studio-native-slot");
  if(id&&/^(?:[a-z][a-z0-9-]{0,50}|custom:[a-z0-9_-]{1,32})$/.test(id)&&!slotMap.has(id)&&slotMap.size<LIMIT)slotMap.set(id,el);
 }
 function cardFor(slot){
  const wrapper=slot.querySelector("[data-design-widget]")||slot;
  // Prefer the actually painted border-box instead of a transparent widget-layout.
  if(wrapper.matches(".ij-widget-card,.m3-profile,.wc3-card,.m3-card,.wpc-card"))return wrapper;
  return wrapper.querySelector(".ij-widget-card,.m3-profile,.wc3-card,.wpc-card")||wrapper.querySelector(".m3-card")||wrapper.querySelector("widget-layout")||(wrapper!==slot?wrapper:slot.firstElementChild);
 }
 const cards=new Map([...slotMap].map(([id,slot])=>[id,cardFor(slot)]));
 let placements=new Map(),lastSeq=0,raf=0,lastReport="";
 const finite=(value)=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=MAX;
 let tagHover=null;
 function setTagHover(next){
  if(tagHover===next)return;
  if(tagHover)tagHover.removeAttribute("data-studio-tag-hover");
  tagHover=next;
  if(next)next.setAttribute("data-studio-tag-hover","");
 }
 function hitTag(x,y){
  if(!finite(x)||!finite(y))return null;
  for(const [id,slot] of slotMap){
  if((id!=="tags"&&!/^tags-copy-[0-9a-f]{16}$/.test(id))||!placements.has(id))continue;
  if(!slot||slot.style.visibility!=="visible")continue;
  // Fixed, bounded tag-only hit-test; no public-supplied selectors or code.
  for(const tag of Array.from(slot.querySelectorAll(".ij-tag-cloud > .ij-sticker-tag")).slice(0,50)){
   const box=tag.getBoundingClientRect();
   if(box.width>0&&box.height>0&&x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom)return tag;
  }
  }
  return null;
 }
 function emit(message){parent.postMessage({channel:TOKEN,version:1,...message},PARENT_ORIGIN)}
 // Opaque, staged/off-screen frames can suspend requestAnimationFrame. A short
 // timer ensures the geometry handshake can finish before they are painted.
 function schedule(){if(!raf)raf=setTimeout(measure,16)}
 function measure(){
  raf=0;
  const rows=[];
  for(const [id,box] of placements){
   const slot=slotMap.get(id),card=cards.get(id);
   if(!slot||!card)continue;
   const bounds=card.getBoundingClientRect(),base=slot.getBoundingClientRect();
   // The painted primary card fixes the alignment, but its in-flow siblings (e.g.
   // analytics link and demo caption) belong to the same draggable widget.
   // The slot border-box spans all natural-flow content; off-flow chart tooltips
   // and other transient overlays do not inflate it.
   const contentHeight=Math.max(bounds.height,base.bottom-bounds.top);
   if(!finite(bounds.width)||!finite(bounds.height)||!finite(contentHeight)||bounds.width<1||contentHeight<1||Math.abs(bounds.width-box.width)>2){slot.style.visibility="hidden";continue;}
   const dx=bounds.left-base.left,dy=bounds.top-base.top;
   if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)>500||Math.abs(dy)>500){slot.style.visibility="hidden";continue;}
   const left=(box.x-dx)+"px",top=(box.y-dy)+"px";
   if(slot.style.left!==left)slot.style.left=left;
   if(slot.style.top!==top)slot.style.top=top;
   slot.style.visibility="visible";
   rows.push({id,width:bounds.width,height:contentHeight});
  }
  const rem=Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  const gap=document.documentElement.dataset.siteTheme==="island-journal"?18:rem;
  const key=JSON.stringify([lastSeq,rows,rem,gap]);
  if(key!==lastReport){lastReport=key;emit({type:"measure",seq:lastSeq,rows,rem,gap})}
 }
 const observer=new ResizeObserver(schedule);
 for(const [id,card] of cards){if(card)observer.observe(card);const slot=slotMap.get(id);if(slot&&slot!==card)observer.observe(slot)}
 document.addEventListener("load",schedule,true);
 window.addEventListener("resize",schedule);
 if(document.fonts)document.fonts.ready.then(schedule).catch(()=>{});
 window.addEventListener("message",event=>{
  if(event.source!==parent||event.origin!==PARENT_ORIGIN)return;
  const data=event.data;
  if(!data||data.channel!==TOKEN||data.version!==1)return;
  if(data.type==="tag-hover"){
   if(data.x===null&&data.y===null){setTagHover(null);return;}
   if(!finite(data.x)||!finite(data.y))return;
   setTagHover(hitTag(data.x,data.y));return;
  }
  if(data.type!=="layout"||!Number.isSafeInteger(data.seq)||data.seq<=lastSeq||!Array.isArray(data.slots)||data.slots.length>LIMIT)return;
  const next=new Map();
  for(const box of data.slots){
   if(!box||!slotMap.has(box.id)||next.has(box.id)||!finite(box.x)||!finite(box.y)||!finite(box.width)||box.width<1||box.x+box.width>MAX)return;
   next.set(box.id,{x:box.x,y:box.y,width:box.width});
  }
  for(const [id,slot] of slotMap){
   const box=next.get(id);
   if(!box){slot.style.display="none";slot.style.visibility="hidden";continue;}
   const old=placements.get(id);
   if(!old||old.width!==box.width)slot.style.visibility="hidden";
   slot.style.display="block";
   slot.style.left=box.x+"px";slot.style.top=box.y+"px";slot.style.width=box.width+"px";
  }
  setTagHover(null);placements=next;lastSeq=data.seq;schedule();
 });
 emit({type:"hello"});
})();`;
}

/** Scriptless SSR sanitizer is applied FIRST. Only this fixed local shim receives
 * a per-document cryptographic nonce; inline/source scripts and event handlers
 * from the public response are never copied. Do not use allow-same-origin. */
export function measuredWidgetDocument(context:NativeWidgetContext,fragment:string,nonce:string,channel:string,parentOrigin:string):string{
 if(!/^[a-f0-9]{32,64}$/.test(nonce)||!/^[a-f0-9]{32,64}$/.test(channel))throw Error('invalid measurement nonce');
 if(!trustedPreviewOrigin(parentOrigin)||parentOrigin!==location.origin)throw Error('invalid preview parent');
 const style='<style>html[data-appearance-preview],body{overflow:hidden!important;background:transparent!important} [data-studio-native-slot]{position:absolute;display:none;visibility:hidden;box-sizing:border-box;min-width:0;height:auto!important;overflow:visible!important;pointer-events:none!important} [data-studio-native-slot] widget-layout,[data-studio-native-slot] .wc3-card,[data-studio-native-slot] .m3-profile,[data-studio-native-slot] .wpc-card{width:100%!important;max-width:none!important;box-sizing:border-box!important;margin:0!important}[data-studio-native-slot="calendar"] .m3-calendar__panel{height:0!important;overflow:hidden!important}</style>';
 const cleaned=nativeWidgetDocument(context,style+fragment);
 let matched=false;
 const withPolicy=cleaned.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/i,meta=>{
  if(!meta.includes("script-src 'none';"))return meta;
  matched=true;
  return meta.replace("script-src 'none';","script-src 'nonce-"+nonce+"'; script-src-attr 'none';");
 });
 const end=withPolicy.lastIndexOf('</body>');
 if(!matched||end<0)throw Error('measurement policy unavailable');
 const script='<script nonce="'+nonce+'">'+measuredWidgetShim(channel,parentOrigin)+'</script>';
 return withPolicy.slice(0,end)+script+withPolicy.slice(end);
}

function islandHeaderDocument(template:HTMLTemplateElement,context:NativeWidgetContext){
 const header=select(template.content,'.ij-header-shell');
 if(!header)return;
 const reset='<style>html[data-appearance-preview],html[data-appearance-preview] body.ij-body{background:transparent!important;height:auto!important;min-height:1px!important;margin:0!important;padding:0!important;overflow:hidden!important;scrollbar-gutter:auto!important;scrollbar-width:none!important}html[data-appearance-preview]::-webkit-scrollbar,html[data-appearance-preview] body::-webkit-scrollbar{display:none!important}#swup-container{display:flow-root!important;padding:0 0 8px!important;margin:0!important;min-height:0!important;max-width:none!important;box-sizing:border-box!important;width:100%!important}.ij-header-shell{position:static!important;margin:12px auto 0!important}*{animation:none!important;transition:none!important}</style>';
 return safePreviewDocument(context.htmlStart+'<head>'+context.styles+reset+'</head>'+context.bodyStart+'<div id="swup-container">'+header.outerHTML+'</div></body></html>',context.path);
}
function islandThemePalette(mode:Mode,accent:string):NonNullable<WidgetStudioPublicData['theme']>{
 // Native CSS token values for the surrounding canvas and temporary fallback.
 // Painted center/sidebar/header fragments use the real linked theme CSS.
 const dark=mode==='dark';
 const colors:Record<string,[string,string,string,string]>={
  mint:['#19c8b9','#36d8c9','#e6f9f6','rgba(54,216,201,.14)'],
  peach:['#e8778c','#f792a5','#fde8ec','rgba(247,146,165,.16)'],
  amber:['#df922d','#f6b756','#fdf2dd','rgba(246,183,86,.16)'],
  matcha:['#5ea565','#82cc89','#e7f4e8','rgba(130,204,137,.16)'],
  lavender:['#8c72d6','#b29df0','#efeafd','rgba(178,157,240,.16)'],
 };
 const [light,night,soft,nightSoft]=colors[accent]||colors.mint;
 return dark?{primary:night,ink:'#f0e5d1',muted:'#b8aa92',soft:nightSoft,surface:'#24211b',page:'#1a1814'}:{primary:light,ink:'#794f27',muted:'#94846c',soft,surface:'#fcfaf2',page:'#f6f3e7'};
}
function genericCard(el:Element,origin:string):PublicWidgetContent{
 const title=txt(select(el,'h2,h3,h4,.widget-layout__header span,.ij-widget-head-title,[class$="-widget-title"],[class$="-side-title"]'),80);
 const rows:[string,string][]=[];
 for(const label of all(el,'.m3-site-stats__label,[class$="-lbl"],[class$="-label"],[class$="-name"]')){
  const p=label.parentElement;
  if(!p)continue;
  const metric=select(p,'.m3-site-stats__value,[class$="-num"],[class$="-value"],[class$="-count"],strong,[class$="-badge"]');
  const name=txt(label,80),value=txt(metric,40);
  if(name&&value&&name!==value&&!rows.some(r=>r[0]===name&&r[1]===value))rows.push([name,value]);
  if(rows.length>=8)break;
 }
 // Only bounded displayed text from SSR elements, not scripts, input values,
 // hrefs, or arbitrary JSON/data attributes.
 const lines=unique(all(el,'p,li,h3,h4,[class$="-title"],[class$="-desc"],[class$="-text"],[class$="-info"],[class$="-name"]').map(e=>txt(e,150)).filter(v=>v&&v!==title),10);
 if(!lines.length&&!rows.length){
  const text=txt(el,200);if(text&&text!==title)lines.push(text);
 }
 return {title,rows,lines,image:image(select(el,'img'),origin)};
}
function categoryRows(el:Element|null):[string,string][]{
 return all(el,'.m3-blog-categorylist__name').flatMap(name=>{
  const label=txt(name,80),number=txt(select(name.parentElement,'.m3-blog-categorylist__badge'),32);
  return label?[[label,number] as [string,string]]:[];
 }).slice(0,50);
}
/** Estimate from the native rendered rows, not the truncated generic text summary. */
function parsePublicHTML(raw:string,path:string,scope:PageWidgetScope,mode:Mode,appearance:ReturnType<typeof projection>,device:Device):WidgetStudioPublicData{
 const origin=previewOrigin();
 const siteTheme:StudioSiteTheme=appearance.theme.siteTheme==='island-journal'?'island-journal':'shirone';
 const island=siteTheme==='island-journal';
 if(raw.length>MAX_HTML)throw Error('preview too large');
 const template=document.createElement('template');template.innerHTML=raw;
 // All traversal stays disconnected from the authenticated admin document.
 // The central iframe is prepared with the existing stringent sanitizer.
 const centerDocument=layoutHTML(raw,template,scope,path,device,appearance);
 const styles=all(template.content,'link[rel="stylesheet"],style').map(e=>e.outerHTML).join('');
 const widgetContext:NativeWidgetContext={styles,scope,path,siteTheme,htmlStart:raw.match(/<html\b[^>]*>/i)?.[0]||'<html>',bodyStart:raw.match(/<body\b[^>]*>/i)?.[0]||'<body>'};
 const root=template.content,navbar=select(root,island?'.ij-header-shell':'#navbar');
 const headerDocument=island?islandHeaderDocument(template,widgetContext):undefined;
 const brand=select(navbar,island?'.ij-brand':'a[href="/"],a[href="https://blog.eysnter.cn/"],div > a.group');
 const profile=(island?select(root,'[data-design-widget=profile]'):null)??select(root,'[data-design-widget=profile] .m3-profile')??select(root,'.m3-profile--reference')??select(root,'.m3-profile')??select(root,'.wpc-avatar-wrap')?.parentElement;
 const profileName=txt(select(profile,'.ij-profile-name,.m3-profile__name,.wpc-name,.m3-profile--minimal .truncate'),120)||txt(select(brand,'span.text-lg'),120)||txt(brand,120);
 const name=txt(select(brand,'span.text-lg'),120)||txt(brand,120)||profileName;
 const nav=all(navbar,island?'.ij-nav-desktop .ij-nav-pill':'.top-app-bar__nav-group > .top-app-bar__nav-link').map(e=>({title:txt(e,40),active:e.classList.contains(island?'is-active':'top-app-bar__nav-link--active'),group:e.tagName==='BUTTON'})).filter(row=>row.title).slice(0,12);
 const posts=all(root,island?'#swup-container .ij-post-card':'#swup-container .m3-blog-postcard,article.m3-blog-postcard').slice(0,10).map(post=>({
   title:txt(select(post,'.ij-post-title,.m3-blog-postcard__title'),200),
   description:txt(select(post,'.ij-post-excerpt,.m3-blog-postcard__desc'),300),
   meta:unique(all(post,'.ij-post-date,.m3-blog-postmeta__item, .m3-blog-postcard__plain-meta > span, .m3-blog-postcard__plain-meta > a').map(x=>txt(x,80)),5),
   tags:unique(texts(post,'.m3-blog-postcard__tags a,.m3-blog-postcard__tags .m3-chip',12).map(value=>value.replace(/^\s*(?:#\s*)+/,'').trim()),12),
   pinned:Boolean(select(post,'.m3-blog-postcard__pin')),
   cover:image(select(post,'.ij-post-cover-wrap img,.m3-blog-postcard__cover img'),origin),
 })).filter(card=>card.title);
 const requested=appearance.pageWidgets[scope];
 const requestedIds=[...(requested?.left??[]),...(requested?.right??[])].map(item=>item.id);
 const widgetElements=designWidgetElements(root,requestedIds);
 const widgets:Partial<Record<PageWidgetId,PublicWidgetContent>>={};
 for(const [id,element] of Object.entries(widgetElements)){
  if(!element)continue;
  const key=id as PageWidgetId, card=genericCard(element,origin);
  // Preserve the original native markup and scoped styles; sanitization is
  // independent of text fallback. Cards are inert inside credentialless frames.
    const fragment=widgetFragment(element);
  widgets[key]={...card,fragment};
 }
 for(const e of all(template.content,'script,noscript,style,link,iframe,object,embed,audio,video,template,svg'))e.remove();
 const tagSource=widgetElements.tags??Object.entries(widgetElements).find(([id])=>widgetType(id)==='tags')?.[1];
 const tags=texts(tagSource,'.m3-blog-taglist a,.m3-blog-taglist .m3-chip,.ij-tag-cloud .ij-sticker-tag',50);
 const categories=categoryRows(widgetElements.categories??null),series=categoryRows(widgetElements.series??null);
 const moments=all(widgetElements['latest-moments'],'.lm-item').flatMap(item=>{const value=txt(select(item,'.lm-text'),150);return value?[[value,txt(select(item,'.lm-time'),50)] as [string,string]]:[]}).slice(0,50);
 const stats=all(widgetElements.stats,'.m3-site-stats__row').map(row=>[txt(select(row,'.m3-site-stats__label'),60),txt(select(row,'.m3-site-stats__value'),40)] as [string,string]).filter(pair=>pair[0]&&pair[1]);
 const announcement=txt(select(widgetElements.announcement,'.announcement-content,.announcement-wrapper .custom-md,.announcement-wrapper'),500);
 const tocElements=all(widgetElements.toc,'.eysnter-toc-text,.toc-link,.toc-title');
 let toc=tocElements.flatMap(e=>{const label=txt(e,120);if(!label)return [];let n=e.parentElement;let level=1;while(n&&n!==widgetElements.toc){if(n.classList.contains('eysnter-toc-sub-list'))level++;n=n.parentElement}return [{text:label,level:Math.min(6,level)}]}).slice(0,50);
 const calendarEl=widgetElements.calendar;
 const calendarDays=all(calendarEl,'.m3-calendar__grid > *').flatMap(e=>{const text=txt(e,12);if(!text&&e.classList.contains('m3-calendar__blank'))return [{text:'',active:false}];if(!/^\d{1,2}$/.test(text))return [];return [{text,active:e.classList.contains('m3-calendar__day--has-posts')}]}).slice(0,42);
 const calendar={month:txt(select(calendarEl,'.m3-calendar__title'),70),week:['一','二','三','四','五','六','日'],days:calendarDays};
 const center=select(root,'#swup-container');
 if(!toc.length&&scope==='post')toc=all(center,'article h2,article h3,article h4,article h5,article h6').map(e=>({text:txt(e,120),level:Math.max(1,Number(e.tagName.slice(1))-1)})).filter(h=>h.text).slice(0,50);
 const postList=select(root,'.m3e-post-list,[class*="m3e-post-list--"]');
 const postLayout=postList?.classList.contains('m3e-post-list--grid')?'grid' as const:'list' as const;
 const coverSide=postList?.classList.contains('m3e-post-list--cover-left')?'left' as const:'right' as const;
 const palette=(mode==='dark'?raw.match(/:root\.dark\{[^}]*--mc-primary:[^}]*\}/):raw.match(/:root\{[^}]*--mc-primary:[^}]*\}/))?.[0]||'';
 const color=(key:string)=>palette.match(new RegExp('--mc-'+key+':(#[0-9a-fA-F]{6})[;}]'))?.[1];
 const islandTheme=islandThemePalette(mode,String(appearance.island.accent||'mint'));
 const rootStyle=raw.match(/<html\b[^>]*?\bstyle="([^"]*)"/i)?.[1]||"";
 const islandColor=(role:string)=>rootStyle.match(new RegExp("--ijp-"+role+"-"+mode+":(#[0-9a-fA-F]{6})(?:;|$)"))?.[1];
 const dynamicIsland={primary:islandColor('primary'),ink:islandColor('ink'),muted:islandColor('soft'),soft:islandColor('primarySoft'),surface:islandColor('paper'),page:islandColor('page')};
 const theme=island?(dynamicIsland.primary?{...islandTheme,...dynamicIsland}:islandTheme):{primary:color('primary'),ink:color('on-surface'),muted:color('on-surface-variant'),soft:color('primary-container'),surface:color('surface'),page:color('surface-container-lowest')||color('surface')};
 const requestedPaper=appearance.island.paperPattern;
 const paperPattern:WidgetStudioPublicData['paperPattern']=island?(['dots','grid','grain','lined','cross','sprinkles','plain','starlight','cyber-dots','topography','geometric','sakura'].includes(String(requestedPaper))?requestedPaper as WidgetStudioPublicData['paperPattern']:'dots'):undefined;
 // Design renderer explicitly verifies the current local static asset before
 // marking it valid. Missing marker, failed paths, external/remote uploads are
 // absent rather than represented by an I/O placeholder or reserved height.
 const verifiedBanner=select(root,'#banner-wrapper[data-design-banner-valid="true"] img.banner-stage__image--front[data-design-banner-valid="true"]');
 const bannerImage=verifiedBanner?image(verifiedBanner,origin):undefined;
 const banner={enabled:appearance.theme.wallpaperMode==='banner'||raw.includes('data-wallpaper-mode="banner"'),image:bannerImage,position:String(appearance.banner.position||'center'),dim:appearance.banner.dimEnable===true&&typeof appearance.banner.dimOpacity==='number'?Math.max(0,Math.min(1,appearance.banner.dimOpacity)):0};

 const articleTitle=txt(select(center,'article h1,h1'),200);
 const centerLines=unique(all(select(center,'.wc3-center')??center,'h1,h2,h3,p').map(e=>txt(e,180)),12);
 return {origin,siteTheme,paperPattern,headerDocument,name,nav,brandImage:image(select(brand,'img'),origin),profile:{name:profileName,bio:txt(select(profile,'.ij-profile-bio,.m3-profile__bio,.wpc-bio,.m3-profile--minimal .line-clamp-2'),180),avatar:image(select(profile,'.ij-polaroid img,img.m3-profile__ref-avatar,img.m3-profile__round-avatar,.m3-profile__avatar-link img,img.wpc-avatar,img[alt="Profile Image of the Author"]'),origin),social:unique(all(profile,'a[title],a[aria-label]').filter(e=>!e.querySelector('img')).map(e=>normalize(e.getAttribute('title')||e.getAttribute('aria-label'),40)),8),stats:designProfileStats(root).length?designProfileStats(root):texts(profile,'.m3-profile__ref-stats span:not([aria-hidden="true"])',6)},posts,postLayout,coverSide,theme,banner,widgets,widgetContext,tags,categories,series,moments,stats,calendar,toc,announcement,articleTitle,centerLines,centerDocument};
}
type Device='desktop'|'tablet'|'mobile';
type Mode='light'|'dark';
function projection(appearance:unknown,scope:PageWidgetScope,articleOnly=false){
 const draft=liveAppearanceDraft(appearance);
 const siteTheme:StudioSiteTheme=draft.theme.siteTheme==='island-journal'?'island-journal':'shirone';
  const customIds=Array.isArray(draft.customWidgets)?draft.customWidgets.map(w=>String((w as Record<string,unknown>).id||'')).filter((id):id is PageWidgetId=>/^custom:[a-z0-9_-]{1,32}$/.test(id)):[];
  const supplied=(siteTheme==='island-journal'&&draft.islandPageWidgets?.[scope]?draft.islandPageWidgets[scope]:draft.pageWidgets[scope]) as {left?:{id:string;collapseAfter?:number;cardBg?:Record<string,unknown>;visibility?:Record<string,unknown>;customTitle?:string;defaultCollapsed?:boolean;surfaceStyle?:string;chartTooltipMode?:string;clockStyle?:string;minHeight?:number;recentStyle?:string;recentMode?:string}[];right?:{id:string;collapseAfter?:number;cardBg?:Record<string,unknown>;visibility?:Record<string,unknown>;customTitle?:string;defaultCollapsed?:boolean;surfaceStyle?:string;chartTooltipMode?:string;clockStyle?:string;minHeight?:number;recentStyle?:string;recentMode?:string}[]}|undefined;
 const current=[...(supplied?.left||[]),...(supplied?.right||[])];
 const legacyClock=siteTheme==='island-journal'&&(draft.islandPageWidgets?.[scope] as Record<string,unknown>|undefined)?.clockPlacementVersion!==1&&draft.island.showHudClock!==false&&!current.some(item=>item.id==='island-clock');
 if(legacyClock)current.push({id:'island-clock',clockStyle:typeof draft.island.clockStyle==='string'?draft.island.clockStyle:'digital'});
 const layout=articleOnly?{left:[],right:[]}:fixedLayout(scope,current.map(item=>item.id),customIds,siteTheme);
 const islandCenter=siteTheme==='island-journal'&&Array.isArray((draft.islandPageWidgets?.[scope] as Record<string,unknown>|undefined)?.center)?{center:(draft.islandPageWidgets[scope] as Record<string,unknown>).center}:{};
 const scopes=CENTER_CARD_CATALOG.filter(card=>card.scope===scope).map(card=>card.id);
 const scopeBackgrounds=(value:unknown)=>Object.fromEntries(Object.entries((value||{}) as Record<string,unknown>).filter(([id])=>scopes.some(base=>id===base||id===base+':dark'||id.startsWith(base+'--'))));
const activeBackgrounds=scopeBackgrounds(draft.layout.centerCardBackgrounds);
const activeIsland:Record<string,unknown>={...draft.island,...(Object.hasOwn(draft.island,"centerCardBackgrounds")?{centerCardBackgrounds:scopeBackgrounds(draft.island.centerCardBackgrounds)}:{}),...(Object.hasOwn(draft.island,"centerCardMinHeights")?{centerCardMinHeights:scopeBackgrounds(draft.island.centerCardMinHeights)}:{})};
 for(const item of [...layout.left,...layout.right]){
  const found=current.find(candidate=>candidate.id===item.id);
  if(found&&typeof found.collapseAfter==='number')(item as Record<string,unknown>).collapseAfter=Math.max(1,Math.min(50,found.collapseAfter));
  if(found&&found.cardBg)(item as Record<string,unknown>).cardBg=found.cardBg;
  if(found&&found.visibility)(item as Record<string,unknown>).visibility=found.visibility;
  if(found&&found.customTitle)(item as Record<string,unknown>).customTitle=found.customTitle;
  if(found&&found.defaultCollapsed)(item as Record<string,unknown>).defaultCollapsed=true;
  if(found&&found.surfaceStyle)(item as Record<string,unknown>).surfaceStyle=found.surfaceStyle;
  if(found&&found.chartTooltipMode)(item as Record<string,unknown>).chartTooltipMode=found.chartTooltipMode;
  if(found&&found.minHeight)(item as Record<string,unknown>).minHeight=found.minHeight;
  if(found&&found.recentStyle)(item as Record<string,unknown>).recentStyle=found.recentStyle;
  if(found&&found.recentMode)(item as Record<string,unknown>).recentMode=found.recentMode;
  if(found&&found.id==='island-clock'&&found.clockStyle)(item as Record<string,unknown>).clockStyle=found.clockStyle;
 }
 // Sample only selected sidebar widgets using the actual SSR renderer, while
 // the canvas applies the draft positions itself. Use reference presentation for
 // the source profile so name/signature/avatar/stats can be reused in every skin.
 return {
  theme:{...draft.theme,siteTheme} as typeof draft.theme & {siteTheme:StudioSiteTheme},island:siteTheme==='island-journal'?activeIsland:{},banner:draft.banner,layout:{...draft.layout,centerCardBackgrounds:activeBackgrounds,...(Object.hasOwn(draft.layout,"centerCardMinHeights")?{centerCardMinHeights:scopeBackgrounds(draft.layout.centerCardMinHeights)}:{})} as Record<string,unknown>,fonts:draft.fonts,
  sidebar:{...draft.sidebar,enable:!articleOnly,arrangement:'dual',side:'left',profileCardStyle:draft.sidebar.profileCardStyle||'reference',tagChipStyle:draft.sidebar.tagChipStyle||'shirone',tagSortMode:draft.sidebar.tagSortMode||'count',announcementClosable:draft.sidebar.announcementClosable??true},
  article:{...draft.article,tocStyle:draft.article.tocStyle||'tree',tocDepth:draft.article.tocDepth||6,tocDefaultExpand:draft.article.tocDefaultExpand||'all',tocShowToolbar:draft.article.tocShowToolbar??true},
  pageWidgets:{[scope]:layout},
  islandPageWidgets:{[scope]:{...layout,...islandCenter,clockPlacementVersion:1}},
  customWidgets:draft.customWidgets.filter(def=>current.some(item=>item.id===(def as Record<string,unknown>).id))
 };
}
async function load(scope:PageWidgetScope,signal:AbortSignal,appearance:ReturnType<typeof projection>,device:Device,effectiveMode?:Mode):Promise<WidgetStudioPublicData>{
 if(!trusted())return loadDeployedWidgetStudioPublicPreview(scope,signal);
 const selected=appearance.theme.defaultMode;
 const mode=effectiveMode||(selected==='dark'||selected==='light'?selected:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
 // Design fixture is mandatory; never fall back to rendering live friend's data
 // from an older renderer, nor send credentials, raw draft text or admin data.
 const response=await fetch(previewOrigin()+'/_appearance-preview/',{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({page:scope,purpose:'design',siteTheme:appearance.theme.siteTheme,mode,viewport:device==='desktop'?'desktop':'mobile',appearance})});
 if(!response.ok)throw Error('preview unavailable');
 const json=await response.json();
 if(json.purpose!=='design'||typeof json.html!=='string'||typeof json.path!=='string'||!/^\/(?!\/)/.test(json.path)||!/(?:data-appearance-preview-purpose=["']design["'])/.test(json.html))throw Error('bad design preview');
 const renderedIsland=/<html\b[^>]*\bdata-site-theme=["']island-journal["']/i.test(json.html);
 if(renderedIsland!==(appearance.theme.siteTheme==='island-journal'))throw Error('preview theme mismatch');
 return parsePublicHTML(json.html,json.path,scope,mode,appearance,device);
}
export function useWidgetStudioPublicPreview(scope:PageWidgetScope,appearance?:unknown,device:Device='desktop',enabled=true,effectiveMode?:Mode,articleOnly=false):WidgetStudioPublicPreview{
 const projected=projection(appearance,scope,articleOnly);
 const selected=projected.theme.defaultMode;
 const mode=effectiveMode||(selected==='dark'||selected==='light'?selected:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
 const serialized=JSON.stringify(projected);
 const family=JSON.stringify([TEMPLATE_VERSION,location.origin,previewOrigin(),scope,device,mode,articleOnly,projected.theme.siteTheme]);
 const key=family+':'+serialized;
 const [revision,bump]=useState(0);
 const [state,setState]=useState<{family:string;key:string;generation:number;expires:number;preview:WidgetStudioPublicPreview}>();
 useEffect(()=>enabled?cache.subscribe(retain=>{setState(old=>retain&&old?.preview.data?{...old,generation:cache.generation,expires:0,preview:{status:'loading',data:old.preview.data}}:undefined);bump(n=>n+1)}):undefined,[enabled]);
 useEffect(()=>{
  if(!enabled||document.visibilityState==="hidden")return;
  const generation=cache.generation;
  let alive=true,release=()=>{},expiry:ReturnType<typeof setTimeout>|undefined,refresh:ReturnType<typeof setTimeout>|undefined;
  const update=(data:WidgetStudioPublicData,expires:number)=>{
   if(!alive||generation!==cache.generation)return;
   clearTimeout(expiry);clearTimeout(refresh);
   setState({family,key,generation,expires,preview:{status:'ready',data}});
   expiry=setTimeout(()=>bump(n=>n+1),Math.max(1,expires-Date.now()+5));
   // Refresh before hard expiry while the active, already-valid frame remains.
   refresh=setTimeout(()=>request(true),Math.max(100,expires-Date.now()-5000));
  };
  const request=(refreshing=false)=>{
   if(!alive||generation!==cache.generation||document.visibilityState==='hidden')return;
   release();
   const lease=cache.acquire(key,signal=>load(scope,signal,JSON.parse(serialized),device,mode),refreshing);
   release=lease.release;
   void lease.promise.then(data=>update(data,cache.peek(key)?.expires??Date.now()+CACHE_TTL)).catch(()=>{
    if(alive&&generation===cache.generation&&!refreshing)setState(old=>old?.family===family&&old.generation===generation&&old.preview.data?{...old,preview:{status:'loading',data:old.preview.data}}:{family,key,generation,expires:0,preview:{status:'unavailable'}})
   });
  };
  const cached=cache.peek(key);
  let timer:ReturnType<typeof setTimeout>|undefined;
  if(cached){update(cached.data,cached.expires)}
  else{
   setState(old=>old?.family===family&&old.generation===generation&&old.preview.data?old:{family,key,generation,expires:0,preview:{status:'loading'}});
   // Keep the previous complete design-only snapshot until the latest render succeeds.
   timer=setTimeout(()=>request(),220);
  }
  return ()=>{alive=false;clearTimeout(timer);clearTimeout(expiry);clearTimeout(refresh);release()};
 },[scope,key,family,serialized,device,enabled,mode,revision]);
 if(!enabled)return {status:'unavailable'};
 // Render-time cache hit avoids a loading frame when returning to a page.
 const cached=cache.peek(key);
 if(cached)return {status:'ready',data:cached.data};
 if(state?.family!==family||state.generation!==cache.generation)return {status:'loading'};
 if(state.preview.status==='unavailable'&&state.key===key)return state.preview;
 if(state.expires<=Date.now()&&!state.preview.data)return {status:'loading'};
 return state.key===key?state.preview:{status:'loading',data:state.preview.data};
}



