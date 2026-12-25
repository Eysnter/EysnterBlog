import {useEffect,useState} from 'react';
import {trustedPreviewOrigin} from './previewOriginPolicy';

type OriginInfo=Pick<Location,'protocol'|'hostname'|'port'|'origin'>;
const hex=/^[a-f0-9]{32,64}$/;
const maxDocument=9_000_000;
/**
 * Chromium's mobile emulation can give an opaque subframe a viewport of
 * CSS width / devicePixelRatio. A separately-originated local, credentialless
 * frame avoids the compositor defect. Never enable this mode for srcdoc
 * on the authenticated admin origin or for an arbitrary deployment URL.
 */
export function trustedWorkbenchOrigin(location:OriginInfo,supported:boolean,dpr:number,width:number,coarse:boolean):string|null{
 if(!supported||!Number.isFinite(dpr)||dpr<=0||!Number.isFinite(width)||width<=0)return null;
 const front=trustedPreviewOrigin(location.origin);
 if(!front||front===location.origin)return null;
 try{const parsed=new URL(location.origin);if(parsed.protocol!==location.protocol||parsed.hostname!==location.hostname||parsed.port!==location.port)return null;}catch{return null}
 // Production's strict parent CSP requires the isolated public broker at every DPI.
 if(location.origin==='https://admin.eysnter.cn')return front;
 return dpr>1.2&&(coarse||width<=1024)?front:null;
}
function preference(){
 if(typeof window==='undefined'||typeof HTMLIFrameElement==='undefined')return null;
 return trustedWorkbenchOrigin(window.location,'credentialless' in HTMLIFrameElement.prototype,window.devicePixelRatio||1,window.innerWidth,window.matchMedia?.('(pointer:coarse)')?.matches??false);
}
export function usePreferTrustedWorkbenchFrame(){
 const [enabled,setEnabled]=useState(()=>!!preference());
 useEffect(()=>{
  let density:MediaQueryList|undefined;
  const update=()=>{setEnabled(!!preference());density?.removeEventListener?.('change',update);density=window.matchMedia?.('(resolution: '+(window.devicePixelRatio||1)+'dppx)');density?.addEventListener?.('change',update)};
  const pointer=window.matchMedia?.('(pointer:coarse)');
  update();window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update);pointer?.addEventListener?.('change',update);
  return()=>{window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update);pointer?.removeEventListener?.('change',update);density?.removeEventListener?.('change',update)};
 },[]);
 return enabled;
}
/** Rewrite only the two expected nonce tokens. The rest of the bounded,
 * sanitized HTML and fixed script is byte-for-byte unchanged. */
export function rewriteWorkbenchNonce(html:string,previous:string,next:string):string|null{
 if(!hex.test(previous)||!hex.test(next)||typeof html!=='string'||html.length>maxDocument)return null;
 const policy="script-src 'nonce-"+previous+"';",script='nonce="'+previous+'"';
 if(html.split(policy).length!==2||html.split(script).length!==2)return null;
 return html.replace(policy,"script-src 'nonce-"+next+"';").replace(script,'nonce="'+next+'"');
}
interface FrameOptions{
 html:string;nonce:string;channel:string;preferTrusted:boolean;fallback:'blob'|'srcdoc';
}
export interface WorkbenchFrameMount{
 matches:(event:MessageEvent)=>boolean;
 post:(data:Record<string,unknown>)=>void;
 origin:()=>string;
 dispose:()=>void;
}
export function mountWorkbenchFrame(frame:HTMLIFrameElement,options:FrameOptions):WorkbenchFrameMount{
 let disposed=false,expected='null',ready=false,bootstrapping=false,installed=false,timer=0,navigation=0,blob:string|undefined;
 const front=options.preferTrusted?preference():null;
 const clear=()=>{if(timer){window.clearTimeout(timer);timer=0}};
 const safeChannel=hex.test(options.channel);
 function matches(event:MessageEvent){
  const d=event.data;
  if(disposed||!safeChannel||event.source!==frame.contentWindow||event.origin!==expected||!d||d.channel!==options.channel||typeof d.type!=='string')return false;
  // Bootstrap cannot get a draft before the actual fixed receiver proves it has the channel.
  ready=true;frame.dataset.workbenchTransport=expected==='null'?'opaque':'trusted';clear();return true;
 }
 function opaque(){
  if(disposed)return;
  clear();ready=false;bootstrapping=false;installed=false;expected='null';frame.dataset.workbenchTransport='opaque';
  if(navigation)window.clearTimeout(navigation);
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('credentialless','');
  // Never assign srcdoc or a parent-origin Blob with allow-same-origin enabled.
  if(options.fallback==='blob'){
   frame.removeAttribute('srcdoc');if(blob)URL.revokeObjectURL(blob);blob=URL.createObjectURL(new Blob([options.html],{type:'text/html'}));
   navigation=window.setTimeout(()=>{if(!disposed)frame.src=blob!},0);
  }else{
   frame.srcdoc=options.html;
  }
 }
 function receive(event:MessageEvent){
  const d=event.data;
  if(disposed||event.source!==frame.contentWindow||!d||typeof d!=='object')return;
  if(bootstrapping&&front&&event.origin===front&&d.type==='workbench-frame:ready'&&d.version===1&&typeof d.nonce==='string'&&hex.test(d.nonce)&&!installed&&safeChannel){
   const html=rewriteWorkbenchNonce(options.html,options.nonce,d.nonce);
   if(!html){opaque();return}
   installed=true;expected=front;clear();
   frame.contentWindow?.postMessage({type:'workbench-frame:install',version:1,nonce:d.nonce,channel:options.channel,html},front);
   timer=window.setTimeout(opaque,4500);return;
  }
  if(bootstrapping&&front&&event.origin===front&&(d.type==='workbench-frame:error'||d.type==='workbench-frame:rejected')&&d.channel===options.channel){opaque();return}
  matches(event);
 }
 window.addEventListener('message',receive);
 frame.setAttribute('credentialless','');
 if(front&&safeChannel){
  bootstrapping=true;expected=front;frame.dataset.workbenchTransport='trusted-pending';
  // Navigate only a fixed, genuinely different local origin. A failed handshake
  // never receives the article draft and falls back to the original opaque path.
  frame.removeAttribute('srcdoc');
  frame.setAttribute('sandbox','allow-scripts allow-same-origin');
  navigation=window.setTimeout(()=>{if(!disposed){frame.src=front+'/_workbench-frame/';timer=window.setTimeout(opaque,3500)}},0);
 }else opaque();
 return {
  matches,
  post(data){if(!disposed&&ready&&data.channel===options.channel)frame.contentWindow?.postMessage(data,expected==='null'?'*':expected)},
  origin:()=>expected,
  dispose(){disposed=true;ready=false;clear();if(navigation)window.clearTimeout(navigation);window.removeEventListener('message',receive);if(blob)URL.revokeObjectURL(blob)}
 };
}
