import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { measuredWidgetDocument, type NativeWidgetContext, type WidgetStudioPublicData } from '../utils/widgetStudioPublicPreview';
import { widgetType } from '../utils/islandCenterLayout';
import { WIDGET_CATALOG_MAP, isCustomWidgetId, type PageWidgetId } from '../utils/pageWidgetsCatalog';
import {mountWorkbenchFrame,usePreferTrustedWorkbenchFrame} from '../utils/opaqueFrameViewport';

interface WidgetBox { id:PageWidgetId; x:number; y:number; width:number; height:number; }
interface LayerGeometry { width:number; height:number; boxes:WidgetBox[]; }
interface PaintBundle { channel:string;nonce:string;html:string; }
const widths=(g:LayerGeometry)=>JSON.stringify([Math.round(g.width),g.boxes.map(b=>[b.id,Math.round(b.width)]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]);
interface Props { gridRef:RefObject<HTMLDivElement|null>; data?:WidgetStudioPublicData; enabled?:boolean; onReady?:(ready:boolean)=>void; }
const ROOT_SELECTOR='.ws-card-visual .wsp-card[data-preview-widget][data-preview-render="ssr"]';
const MAX_BOXES=35,MAX_DIMENSION=16000;
const empty:LayerGeometry={width:0,height:0,boxes:[]};
const round=(n:number)=>Math.round(n*1000)/1000;
const supported=()=>typeof HTMLIFrameElement!=='undefined'&&'credentialless' in HTMLIFrameElement.prototype;
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=MAX_DIMENSION;
const px=(s:string)=>Number.parseFloat(s)||0;
function catalogId(id:unknown):id is PageWidgetId { return typeof id==='string'&&(Object.hasOwn(WIDGET_CATALOG_MAP,widgetType(id))||isCustomWidgetId(id)); }
function shells(grid:HTMLElement){
 const result=new Map<PageWidgetId,HTMLElement>();
 for(const node of grid.querySelectorAll<HTMLElement>(ROOT_SELECTOR)){
  const id=node.dataset.previewWidget;
  if(catalogId(id)&&!result.has(id))result.set(id,node);
 }
 return result;
}
function clearMeasurements(grid:HTMLElement){
 for(const node of grid.querySelectorAll<HTMLElement>('[data-native-measured],.wsp-card[data-preview-widget]')){
  node.style.removeProperty('--ws-native-height');
  delete node.dataset.nativeMeasured;
 }
 grid.style.removeProperty('--ws-native-card-gap');
}

/** CSS zoom is measured from the precise computed border-box, not a rounded
 * offsetWidth. A long page may otherwise accumulate positional drift. */
export function measureStudioWidgetLayer(grid:HTMLElement,data:WidgetStudioPublicData):LayerGeometry{
 const rect=grid.getBoundingClientRect(),style=getComputedStyle(grid);
 const borderX=px(style.borderLeftWidth)+px(style.borderRightWidth);
 const paddingX=px(style.paddingLeft)+px(style.paddingRight);
 const calculated=px(style.width)+(style.boxSizing==='border-box'?0:borderX+paddingX);
 const scale=calculated>0?rect.width/calculated:0;
 if(!Number.isFinite(scale)||scale<=0||rect.width<=0)return empty;
 const width=round(calculated-borderX);
 if(!finite(width)||width<1)return empty;
 const boxes:WidgetBox[]=[];
 for(const [id,node] of shells(grid)){
  if(!Object.hasOwn(data.widgets,id)||!data.widgets[id]?.fragment)continue;
  const box=node.getBoundingClientRect();
  if(box.width<1||!node.getClientRects().length)continue;
  const x=round((box.left-rect.left)/scale-px(style.borderLeftWidth));
  const y=round((box.top-rect.top)/scale-px(style.borderTopWidth));
  const w=round(box.width/scale),h=round(box.height/scale);
  if(![x,y,w,h].every(Number.isFinite)||w<1||h<0||x< -2||y< -2||x+w>MAX_DIMENSION||y+h>MAX_DIMENSION)continue;
  boxes.push({id,x:Math.max(0,x),y:Math.max(0,y),width:w,height:h});
  if(boxes.length===MAX_BOXES)break;
 }
 const height=boxes.length?Math.ceil(Math.max(1,...boxes.map(box=>box.y+Math.max(1,box.height)))):0;
 return finite(height)?{width,height,boxes}:empty;
}
function makeSecret(){
 return Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
}
/** Content identity deliberately excludes all geometry. Layout-only moves
 * update the existing document through its finite-numeric message protocol. */
function sourcePayload(context:NativeWidgetContext,data:WidgetStudioPublicData,ids:PageWidgetId[]){
 const fragments=ids.slice(0,MAX_BOXES).flatMap(id=>{
  if(!catalogId(id)||!/^(?:[a-z][a-z0-9-]{0,50}|custom:[a-z0-9_-]{1,32})$/.test(id))return [];
  const fragment=data.widgets[id]?.fragment;
  if(!fragment||fragment.length>1_000_000)return [];
  return ['<div data-studio-native-slot="'+id+'">'+fragment+'</div>'];
 }).join('');
 return fragments?JSON.stringify({context,fragments}):'';
}
function setPx(element:HTMLElement,key:'width'|'height',size:number){
 const value=Math.max(1,size)+'px';
 if(element.style[key]!==value)element.style[key]=value;
}

/** A single, opaque and credentialless native paint layer. The trusted shim
 * reports actual card geometry; parent React shells retain all drag/select
 * behavior and show their intrinsic semantic fallback until measured. */
export default function StudioWidgetLayer({gridRef,data,enabled=false,onReady}:Props){
 const frame=useRef<HTMLIFrameElement>(null);const preferTrusted=usePreferTrustedWorkbenchFrame();
 const [visibleIds,setVisibleIds]=useState<PageWidgetId[]>([]);
 const [ready,setReady]=useState(false);
 const [paintedBundle,setPaintedBundle]=useState<PaintBundle|null>(null);
 const paintedRef=useRef<{bundle:PaintBundle;widths:string}|null>(null);
 const latestGeometry=useRef<LayerGeometry>(empty);
 const latestData=useRef(data);
 const layoutSender=useRef<(() => void)|null>(null);
 const scheduleRef=useRef<(()=>void)|null>(null);
 const active=enabled&&Boolean(data?.widgetContext)&&supported();
 useLayoutEffect(()=>{latestData.current=data;scheduleRef.current?.()},[data]);

 useLayoutEffect(()=>{
  const grid=gridRef.current;
  if(!active||!grid||!latestData.current){latestGeometry.current=empty;setVisibleIds([]);setReady(false);paintedRef.current=null;setPaintedBundle(null);return;}
  let raf=0,observed=new Set<Element>();
  const ro=new ResizeObserver(schedule);
  function measure(){
   const currentData=latestData.current;if(!currentData)return;
   const snapshot=measureStudioWidgetLayer(grid!,currentData);
   latestGeometry.current=snapshot;
   // Old measurements are valid only at their original set of widths. Never
   // paint an old desktop overlay above a resized/mobile semantic fallback.
   if(paintedRef.current&&paintedRef.current.widths!==widths(snapshot)){
     const old=grid!.querySelector<HTMLElement>('[data-studio-widget-paint="'+paintedRef.current.bundle.channel+'"]');
     if(old)old.style.visibility="hidden";
     paintedRef.current=null;setPaintedBundle(null);setReady(false);clearMeasurements(grid!);grid!.dataset.studioLayerReady='false';
   }
   const ids=snapshot.boxes.map(box=>box.id).sort();
   setVisibleIds(prev=>prev.length===ids.length&&prev.every((id,i)=>id===ids[i])?prev:ids);
   if(frame.current&&snapshot.width&&snapshot.height){setPx(frame.current,'width',snapshot.width);setPx(frame.current,'height',snapshot.height)}
   layoutSender.current?.();
   const wanted=new Set<Element>([grid!,...grid!.querySelectorAll(ROOT_SELECTOR)]);
   for(const node of observed)if(!wanted.has(node)){ro.unobserve(node);observed.delete(node)}
   for(const node of wanted)if(!observed.has(node)){ro.observe(node);observed.add(node)}
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;measure()})}
  scheduleRef.current=schedule;
  const mo=new MutationObserver(schedule);
  mo.observe(grid,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden','data-preview-widget','data-preview-render','data-preview-scope']});
  const paper=grid.closest('.ws-paper');
  if(paper)mo.observe(paper,{attributes:true,attributeFilter:['class','style','hidden','data-single','data-device','data-disabled']});
  const viewport=grid.closest('.ws-viewport');
  if(viewport)ro.observe(viewport);
  window.addEventListener('resize',schedule);document.addEventListener('fullscreenchange',schedule);
  grid.dataset.studioLayerActive='true';measure();
  return()=>{cancelAnimationFrame(raf);ro.disconnect();mo.disconnect();window.removeEventListener('resize',schedule);document.removeEventListener('fullscreenchange',schedule);scheduleRef.current=null;clearMeasurements(grid);delete grid.dataset.studioLayerActive;delete grid.dataset.studioLayerReady;};
 },[active,gridRef]);

 const payload=useMemo(()=>active&&data?.widgetContext&&visibleIds.length?sourcePayload(data.widgetContext,data,visibleIds):'',[active,data,visibleIds]);
 const bundle=useMemo(()=>{
  if(!payload)return null;
  try{const {context,fragments}=JSON.parse(payload) as {context:NativeWidgetContext;fragments:string};const channel=makeSecret(),nonce=makeSecret();return {channel,nonce,html:measuredWidgetDocument(context,fragments,nonce,channel,location.origin)}}
  catch{return null}
 },[payload,preferTrusted]);

 useLayoutEffect(()=>{
  const grid=gridRef.current,el=frame.current;
  setReady(false);
  // Keep a measured, same-width, same-widget-set old layer visible while data
  // refreshes. A geometry/membership change uses immediate semantic fallback.
  if(grid&&!paintedRef.current){clearMeasurements(grid);grid.dataset.studioLayerReady='false'}
  if(!active||!grid||!el||!bundle){layoutSender.current=null;return}
  const mount=mountWorkbenchFrame(el,{html:bundle.html,nonce:bundle.nonce,channel:bundle.channel,preferTrusted,fallback:'blob'});
  let connected=false,seq=0,lastLayout='',lastHover='';
  const allowed=new Set(visibleIds);
  function sendLayout(){
   if(!connected||!el!.contentWindow)return;
   const slots=latestGeometry.current.boxes.filter(box=>allowed.has(box.id)).map(({id,x,y,width})=>({id,x,y,width}));
   const key=JSON.stringify(slots);
   if(key===lastLayout)return;
   clearTagHover();
   lastLayout=key;
   mount.post({channel:bundle!.channel,version:1,type:'layout',seq:++seq,slots});
  }
  layoutSender.current=sendLayout;
  // The overlay remains pointer-events:none; only presentation coordinates pass
  // through the existing authenticated transport. Parent shells still own all input.
  function clearTagHover(){
   if(!lastHover)return;lastHover='';
   mount.post({channel:bundle!.channel,version:1,type:'tag-hover',x:null,y:null});
  }
  function mirrorTagHover(event:PointerEvent){
   const target=event.target instanceof Element?event.target.closest<HTMLElement>('[data-studio-widget]'):null;
   if(!connected||!catalogId(target?.dataset.studioWidget)||widgetType(target.dataset.studioWidget)!=='tags'||!allowed.has(target.dataset.studioWidget)||event.buttons!==0||event.pointerType==='touch'||!target||!grid!.contains(target)||grid!.closest('[data-pointer-dragging=true]')||paintedRef.current?.bundle.channel!==bundle!.channel){clearTagHover();return;}
   const rect=el!.getBoundingClientRect();
   if(rect.width<=0||rect.height<=0){clearTagHover();return;}
   const x=round((event.clientX-rect.left)*px(el!.style.width)/rect.width),y=round((event.clientY-rect.top)*px(el!.style.height)/rect.height);
   if(!finite(x)||!finite(y)||x>px(el!.style.width)||y>px(el!.style.height)){clearTagHover();return;}
   const key=x+','+y;if(key===lastHover)return;lastHover=key;
   mount.post({channel:bundle!.channel,version:1,type:'tag-hover',x,y});
  }
  grid.addEventListener('pointermove',mirrorTagHover);
  grid.addEventListener('pointerleave',clearTagHover);
  grid.addEventListener('pointerdown',clearTagHover,true);
  const viewport=grid.closest('.ws-viewport');
  viewport?.addEventListener('scroll',clearTagHover,{passive:true});
  window.addEventListener('blur',clearTagHover);
  function receive(event:MessageEvent){
   if(!mount.matches(event))return;
   const msg=event.data;
   if(!msg||msg.channel!==bundle!.channel||msg.version!==1)return;
   if(msg.type==='hello'){connected=true;lastLayout='';sendLayout();return}
   if(msg.type!=='measure'||!connected||msg.seq!==seq||!Array.isArray(msg.rows)||msg.rows.length>MAX_BOXES)return;
   const boxes=new Map(latestGeometry.current.boxes.map(box=>[box.id,box]));
   const measured=new Map<PageWidgetId,{width:number;height:number}>();
   const nativeGap=typeof msg.gap==='number'?msg.gap:msg.rem;
   if(typeof nativeGap==='number'&&Number.isFinite(nativeGap)&&nativeGap>=8&&nativeGap<=40){
    const gap=round(nativeGap)+'px';if(grid!.style.getPropertyValue('--ws-native-card-gap')!==gap)grid!.style.setProperty('--ws-native-card-gap',gap);
   }
   for(const row of msg.rows){
    if(!row||!catalogId(row.id)||!allowed.has(row.id)||measured.has(row.id)||!finite(row.width)||!finite(row.height)||row.width<1||row.height<1)return;
    const box=boxes.get(row.id);if(box&&Math.abs(box.width-row.width)<=2)measured.set(row.id,{width:row.width,height:row.height});
   }
   const expected=latestGeometry.current.boxes.filter(box=>allowed.has(box.id)).length;
   // Invalid/unmeasurable slots are explicitly hidden by the child and retain their semantic fallback. A single such slot must not block the whole native layer.
   if(!expected||!measured.size){scheduleRef.current?.();return;}
   let painted=0;
   for(const [id,node] of shells(grid!)){
    const metric=measured.get(id);
    if(!metric){node.style.removeProperty('--ws-native-height');delete node.dataset.nativeMeasured;continue}
    const height=Math.ceil(metric.height*1000)/1000+'px';
    if(node.style.getPropertyValue('--ws-native-height')!==height)node.style.setProperty('--ws-native-height',height);
    if(node.dataset.nativeMeasured!=='true')node.dataset.nativeMeasured='true';
    painted++;
   }
   if(painted>0){paintedRef.current={bundle:bundle!,widths:widths(latestGeometry.current)};setPaintedBundle(bundle!);setReady(true);}
   scheduleRef.current?.();
  }
  window.addEventListener('message',receive);

  // The child initiates the handshake only after the nonce shim executes.
  // A failed/unsupported load produces no measure and the fallback stays visible.
  scheduleRef.current?.();
  return()=>{clearTagHover();grid.removeEventListener('pointermove',mirrorTagHover);grid.removeEventListener('pointerleave',clearTagHover);grid.removeEventListener('pointerdown',clearTagHover,true);viewport?.removeEventListener('scroll',clearTagHover);window.removeEventListener('blur',clearTagHover);window.removeEventListener('message',receive);if(layoutSender.current===sendLayout)layoutSender.current=null;mount.dispose();};
 },[active,bundle,gridRef,preferTrusted]); // visibleIds are already captured by the gateway bundle's content identity.

 useEffect(()=>{
  if(gridRef.current)gridRef.current.dataset.studioLayerReady=active&&Boolean(paintedRef.current)?'true':'false';
  onReady?.(Boolean(active&&paintedRef.current));
 },[active,ready,paintedBundle,gridRef,onReady]);

 if(!active||!bundle)return null;
 const geometry=latestGeometry.current;
 // Fresh document only when its actual sanitized content changes. Never
 // navigate an existing frame for a mere reposition, resize or reorder.
 return <>{(paintedBundle&&paintedBundle.channel!==bundle.channel?[paintedBundle,bundle]:[bundle]).map(layer=><iframe key={layer.channel} ref={layer.channel===bundle.channel?frame:undefined} data-studio-widget-layer={layer.channel===paintedBundle?.channel?"":undefined} data-studio-widget-paint={layer.channel} className="ws-native-widget-layer"
  aria-hidden="true" title="组件设计预览" tabIndex={-1} sandbox="allow-scripts" referrerPolicy="no-referrer"
  allow="autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'; clipboard-read 'none'; clipboard-write 'none'"
  style={{position:'absolute',left:0,top:0,width:Math.max(1,geometry.width),height:Math.max(1,geometry.height),border:0,margin:0,padding:0,background:'transparent',pointerEvents:'none',display:'block',visibility:layer.channel===paintedBundle?.channel?'visible':'hidden',overflow:'hidden',zIndex:1}}/>)}</>;
}
