import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Eye, PanelRightClose, ArrowLeftRight, RotateCw, X } from 'lucide-react';
import { liveAppearanceDraft, previewOrigin, safePreviewDocument } from '../utils/appearanceLiveDocument';
import {trustedPreviewOrigin} from '../utils/previewOriginPolicy';
import {PUBLIC_PREVIEW_INVALIDATED} from '../utils/previewMemoryCache';
import styles from './AppearanceLivePreview.css?inline';
import './AppearanceLivePreview.css';

const pages={home:'首页',post:'文章详情（最近发布）',default:'关于',friends:'友人账',circle:'朋友圈',music:'音乐馆',skills:'技能',dashboard:'站点仪表盘'};
const devices={desktop:{w:1366,h:820,label:'桌面'},tablet:{w:820,h:1024,label:'平板'},mobile:{w:390,h:844,label:'手机'}};
type Device=keyof typeof devices;type Page=keyof typeof pages;type Mode='auto'|'light'|'dark';type SiteThemePreview='auto'|'shirone'|'island-journal';
type Snapshot={doc:string;path:string;device:Device;seq:number;family:string};
function SnapshotFrame({shot}:{shot:Snapshot}){
 const box=useRef<HTMLDivElement>(null),frame=useRef<HTMLIFrameElement>(null),[space,setSpace]=useState(570);
 useLayoutEffect(()=>{const el=box.current;if(!el)return;const watch=new ResizeObserver(()=>setSpace(Math.max(10,el.clientWidth-2)));watch.observe(el);setSpace(Math.max(10,el.clientWidth-2));return()=>watch.disconnect()},[]);
 useLayoutEffect(()=>{const el=frame.current;if(!el)return;el.setAttribute('credentialless','');el.srcdoc=shot.doc},[shot.doc]);
 const {w,h}=devices[shot.device],scale=Math.min(space/w,1);
 return <div className="alp-surface" ref={box} data-preview-device={shot.device}><div className="alp-display" style={{width:w*scale,height:h*scale}}><iframe ref={frame} title="真实博客只读预览" sandbox="" referrerPolicy="no-referrer" allow="autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'; clipboard-read 'none'; clipboard-write 'none'" data-appearance-live-frame="" data-preview-path={shot.path} style={{width:w,height:h,transform:'scale('+scale+')'}}/></div></div>
}
/** A named popup contains only the shell we create. The blog HTML always goes into a
 * scriptless opaque-origin credentialless iframe, never the authenticated admin DOM. */
export default function AppearanceLivePreview({settings,triggerLabel="实时预览",initialSiteTheme="auto"}:{settings:unknown;triggerLabel?:string;initialSiteTheme?:SiteThemePreview}){
 const [open,setOpen]=useState(false),[popup,setPopup]=useState<Window|null>(null),[page,setPage]=useState<Page>('home'),[device,setDevice]=useState<Device>('desktop'),[mode,setMode]=useState<Mode>('auto'),[siteTheme,setSiteTheme]=useState<SiteThemePreview>(initialSiteTheme),[darkOS,setDarkOS]=useState(()=>matchMedia('(prefers-color-scheme:dark)').matches);
 useLayoutEffect(()=>{setSiteTheme(initialSiteTheme)},[initialSiteTheme]);
 const [shot,setShot]=useState<Snapshot|null>(null),[state,setState]=useState<'busy'|'ready'|'error'>('busy'),[problem,setProblem]=useState(''),[hint,setHint]=useState(''),[retry,setRetry]=useState(0),[min,setMin]=useState(false),[edge,setEdge]=useState<'left'|'right'>('right');
 const ref=useRef<HTMLButtonElement>(null),seq=useRef(0),popupRef=useRef<Window|null>(null),closeRef=useRef<HTMLButtonElement>(null);
 // The detached window is an admin control surface. Only its toolbar typography
 // follows local admin preferences; never inject these styles into the blog iframe.
 useLayoutEffect(()=>{
   if(!popup||popup.closed)return;
   const sync=()=>{if(!popup.closed)popup.document.documentElement.style.setProperty('--font-sans',getComputedStyle(document.documentElement).fontFamily)};
   sync();const observer=new MutationObserver(sync);
   observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-admin-font']});
   return ()=>observer.disconnect();
 },[popup]);
 const projection=useMemo(()=>open?JSON.stringify(liveAppearanceDraft(settings)):'',[settings,open]);
 const settingMode=(settings as {theme?:{defaultMode?:string}})?.theme?.defaultMode;
 const settingSiteTheme=(settings as {theme?:{siteTheme?:string}})?.theme?.siteTheme;
 const effective=mode!=='auto'?mode:settingMode==='dark'||settingMode==='light'?settingMode:darkOS?'dark':'light';
 const effectiveSiteTheme:'shirone'|'island-journal'=siteTheme!=='auto'?siteTheme:settingSiteTheme==='island-journal'?'island-journal':'shirone';
 const family=JSON.stringify([location.origin,previewOrigin(),page,device,effective,effectiveSiteTheme]);
 const shownShot=shot?.family===family?shot:null;
 useEffect(()=>{
   const invalidate=()=>{setShot(null);setRetry(v=>v+1)};
   window.addEventListener(PUBLIC_PREVIEW_INVALIDATED,invalidate);
   const visible=()=>{if(document.visibilityState==='visible')invalidate()};
   document.addEventListener('visibilitychange',visible);
   return()=>{window.removeEventListener(PUBLIC_PREVIEW_INVALIDATED,invalidate);document.removeEventListener('visibilitychange',visible)};
 },[]);
 useEffect(()=>{const m=matchMedia('(prefers-color-scheme:dark)');const f=()=>setDarkOS(m.matches);m.addEventListener('change',f);return()=>m.removeEventListener('change',f)},[]);
 useEffect(()=>()=>{try{popupRef.current?.close()}catch{/* window closed by owner */}},[]);
 useEffect(()=>{
   if(!open)return;
   const id=++seq.current,ac=new AbortController();let alive=true;
   if(!trustedPreviewOrigin(location.origin)){setState('error');setProblem('当前后台来源不支持实时预览。');return}
   if(!('credentialless' in HTMLIFrameElement.prototype)){setState('error');setProblem('当前浏览器不支持无凭据预览。请用支持此功能的 Chrome 或 Edge 打开本机后台。');return}
   setState('busy');setProblem('');
   const run=window.setTimeout(async()=>{let timeout=0;try{
      timeout=window.setTimeout(()=>ac.abort(),15000);
      const resp=await fetch(previewOrigin()+'/_appearance-preview/',{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:ac.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({purpose:'live',page,mode:effective,siteTheme:effectiveSiteTheme,viewport:device==='desktop'?'desktop':'mobile',appearance:JSON.parse(projection)})});
      if(!resp.ok)throw new Error(resp.status===404&&page==='post'?'没有可预览的已公开文章。':resp.status===403?'前台拒绝了当前后台来源。':'未取得预览页面（HTTP '+resp.status+'）。');
      const data=await resp.json();if(typeof data.html!=='string'||typeof data.path!=='string'||!/^\/(?!\/)/.test(data.path))throw new Error('前台返回了无效的预览页面。');
      const doc=safePreviewDocument(data.html,data.path);if(alive&&id===seq.current){setShot({doc,path:data.path,device,seq:id,family});setState('ready')}
   }catch(err){if(alive&&id===seq.current){setState('error');setProblem(ac.signal.aborted?'预览等待超时，请重试。':err instanceof Error&&err.message!=='Failed to fetch'?err.message:'无法连接本机前台。请确认 13471 正在运行。')}}finally{clearTimeout(timeout)}},300);
   return()=>{alive=false;clearTimeout(run);ac.abort()};
 },[open,projection,page,effective,device,family,retry]);
 function close(){setOpen(false);setMin(false);setShot(null);setProblem('');setHint('');if(popupRef.current){const p=popupRef.current;popupRef.current=null;setPopup(null);p.close()}ref.current?.focus()}
 function launch(){if(popup&&!popup.closed){popup.focus();return}const p=window.open('','_blank','popup,width=1030,height=870');if(!p){setHint('浏览器拦截了弹窗，仍可在这里预览。');return}
   p.opener=null;p.document.documentElement.lang='zh-CN';p.document.title='博客外观 · 实时预览';p.document.body.className='alp-host';p.document.body.replaceChildren();const st=p.document.createElement('style');st.textContent=styles;p.document.head.append(st);
   popupRef.current=p;setPopup(p);setMin(false);setHint('');
   p.addEventListener('pagehide',()=>{if(popupRef.current===p){popupRef.current=null;setPopup(null);setHint('预览已停靠回后台。')}},{once:true});p.focus();
 }
 useEffect(()=>{if(open&&!min&&!popup)closeRef.current?.focus({preventScroll:true})},[open,popup,min]);
 const panel=<section role="region" aria-label="博客外观实时预览" data-edge={edge} onKeyDown={e=>{if(e.key==='Escape'&&e.target===closeRef.current)close()}} className={'alp-panel'+(popup?' alp-detached':'')+(min?' alp-mini':'')}>
   <header className="alp-head"><span className="alp-eye"><Eye size={18}/></span><div><strong>实时预览</strong><small>真实博客 · 当前草稿</small></div>
    {!popup&&!min&&<button type="button" onClick={launch} title="独立窗口" aria-label="独立窗口"><ExternalLink size={16}/></button>}
    {!popup&&!min&&<button type="button" aria-label={edge==='right'?'停靠到左侧':'停靠到右侧'} title={edge==='right'?'停靠到左侧':'停靠到右侧'} onClick={()=>setEdge(v=>v==='right'?'left':'right')}><ArrowLeftRight size={16}/></button>}
    {!popup&&<button type="button" aria-label={min?'展开预览':'收起预览'} title={min?'展开预览':'收起预览'} onClick={()=>setMin(v=>!v)}><PanelRightClose size={16}/></button>}
    <button type="button" ref={closeRef} onClick={close} aria-label="关闭实时预览" title="关闭"><X size={17}/></button></header>
   {!min&&<><div className="alp-controls"><label>页面<select aria-label="预览页面" value={page} onChange={e=>setPage(e.target.value as Page)}>{Object.entries(pages).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label>风格<select aria-label="预览风格" value={siteTheme} onChange={e=>setSiteTheme(e.target.value as SiteThemePreview)}><option value="auto">跟随草稿</option><option value="shirone">Shirone 原版</option><option value="island-journal">海岛手账风</option></select></label>
   <label>设备<select aria-label="预览设备" value={device} onChange={e=>setDevice(e.target.value as Device)}>{Object.entries(devices).map(([id,v])=><option key={id} value={id}>{v.label} · {v.w}px</option>)}</select></label>
   <label>明暗<select aria-label="预览明暗" value={mode} onChange={e=>setMode(e.target.value as Mode)}><option value="auto">跟随草稿</option><option value="light">浅色</option><option value="dark">深色</option></select></label></div>
   {shownShot&&<SnapshotFrame shot={shownShot}/>}
   {!shownShot&&state==='busy'&&<div className="alp-placeholder">正在载入博客页面…</div>}
   {state==='error'&&<div className="alp-error" role="alert">{problem}{shownShot&&' 画面保留上一次成功的结果。'} <button type="button" onClick={()=>setRetry(x=>x+1)}><RotateCw size={12}/>重试</button></div>}
   <footer className="alp-foot"><span role="status"><i data-state={state}/>{state==='busy'?'正在更新':state==='ready'?'草稿已同步':'预览未更新'}{shownShot?' · '+shownShot.path:''}</span><small>只读 · 外部资源与脚本不加载</small></footer>{hint&&<div className="alp-hint" role="status">{hint}</div>}</>}
 </section>;
 return <><button type="button" ref={ref} className="wc-btn wc-btn-secondary" aria-expanded={open} onClick={()=>{if(popup){popup.focus();return}setMin(false);setOpen(true)}}><Eye size={15}/>{triggerLabel}</button>{open&&createPortal(panel,popup?.document.body??document.body)}</>
}


