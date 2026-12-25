import {useEffect,useMemo,useRef,useState} from 'react';
import bundleUrl from '../assets/vendor/mermaid-12.4.1.js.gz?url';
import {isSafeArticleMermaidSource,sanitizeArticleMermaidSvg} from './articleMermaidPolicy';
import {mountWorkbenchFrame,type WorkbenchFrameMount} from './opaqueFrameViewport';

interface Graph {index:number;source:string}
export interface ArticleMermaidResult extends Graph {svg:string}
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(18)),x=>x.toString(16).padStart(2,'0')).join('');
let bundlePromise:Promise<string>|undefined;
/** Requests only a fixed, vendored library asset. No graph source or author data. */
function mermaidBundle(){
 if(!bundlePromise)bundlePromise=(async()=>{
  const asset=new URL(bundleUrl,location.origin);
  if(asset.origin!==location.origin||asset.search||asset.hash||!asset.pathname.endsWith('.gz'))throw Error('invalid asset');
  const response=await fetch(asset.href,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'force-cache'});
  if(!response.ok||!response.body)throw Error('Mermaid unavailable');
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(bytes.byteLength!==5757583)throw Error('invalid Mermaid bundle');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!=='9b5293fd4b93ee841010d1089147c585d2a29a7f9605070d2a0d8d3c32f90820')throw Error('invalid Mermaid bundle');
  const text=new TextDecoder().decode(bytes);if(/<\/script/i.test(text))throw Error('invalid script boundary');return text;
 })().catch(error=>{bundlePromise=undefined;throw error});return bundlePromise;
}
function frameHtml(bundle:string,nonce:string,channel:string){
 const policy="default-src 'none'; script-src 'nonce-"+nonce+"'; script-src-attr 'none'; connect-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; media-src 'none'; worker-src 'none';";
 // The diagram is never included in this document. Only the library and fixed receiver are installed.
 const script=bundle+'\n;(()=>{const channel='+JSON.stringify(channel)+',origin='+JSON.stringify(location.origin)+';const safe=('+isSafeArticleMermaidSource.toString()+'),sanitize=('+sanitizeArticleMermaidSvg.toString()+');let busy=false,pending=null;const host=document.getElementById("graph-host");const send=(type,extra={})=>parent.postMessage({type,channel,...extra},origin);const m=globalThis.mermaid;async function run(){if(busy)return;busy=true;while(pending){const d=pending;pending=null;let results=[],total=0;try{m.initialize({startOnLoad:false,securityLevel:"strict",suppressErrorRendering:true,htmlLabels:false,flowchart:{htmlLabels:false},theme:d.theme==="dark"?"dark":"default",maxTextSize:10000,maxEdges:150,secure:["secure","securityLevel","startOnLoad","maxTextSize","maxEdges","htmlLabels","theme","flowchart"]});for(const g of d.graphs.slice(0,20)){if(pending)break;if(!Number.isSafeInteger(g.index)||g.index<0||g.index>1000||!safe(g.source))continue;try{host.replaceChildren();const parsed=await m.parse(g.source,{suppressErrors:true});if(!parsed)continue;const out=await m.render("draft-diagram-"+d.seq+"-"+g.index,g.source,host);const svg=sanitize(out.svg);if(svg&&total+svg.length<=5000000){total+=svg.length;results.push({index:g.index,source:g.source,svg})}}catch{}finally{host.replaceChildren()}}}catch{}if(!pending)send("mermaid:result",{seq:d.seq,results})}busy=false}window.addEventListener("message",e=>{const d=e.data;if(e.source!==parent||e.origin!==origin||!d||d.channel!==channel||d.type!=="mermaid:render"||!Number.isSafeInteger(d.seq)||!Array.isArray(d.graphs)||d.graphs.length>20)return;pending=d;void run()});send("mermaid:ready")})()';
 return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="referrer" content="no-referrer"></head><body><div id="graph-host"></div><script nonce="'+nonce+'">'+script+'</script></body></html>';
}
class GraphSandbox {
 private frame:HTMLIFrameElement|null=null;private mount:WorkbenchFrameMount|null=null;private ready:Promise<void>|null=null;private disposed=false;private seq=0;
 private finish:((items:ArticleMermaidResult[])=>void)|null=null;private timer=0;private channel=random();
 private receiver:((event:MessageEvent)=>void)|null=null;private rejectReady:((error:Error)=>void)|null=null;
 private start(){if(this.ready)return this.ready;this.ready=(async()=>{
  const bundle=await mermaidBundle();if(this.disposed)throw Error('disposed');
  const frame=document.createElement('iframe');this.frame=frame;
  frame.title='本地图表隔离渲染器';frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('credentialless','');frame.referrerPolicy='no-referrer';frame.setAttribute('allow',"autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'");
  frame.style.cssText='position:fixed;left:-20000px;top:0;width:1000px;height:600px;pointer-events:none;visibility:hidden;border:0';document.body.append(frame);
  const nonce=random();const mount=mountWorkbenchFrame(frame,{html:frameHtml(bundle,nonce,this.channel),nonce,channel:this.channel,preferTrusted:true,fallback:'srcdoc'});this.mount=mount;
  await new Promise<void>((resolve,reject)=>{
   this.rejectReady=reject;this.timer=window.setTimeout(()=>reject(Error('Mermaid frame unavailable')),16000);
   this.receiver=(event:MessageEvent)=>{if(!mount.matches(event))return;const m=event.data;
    if(m.type==='mermaid:ready'){clearTimeout(this.timer);this.rejectReady=null;resolve();return}
    if(m.type==='mermaid:result'&&m.seq===this.seq&&Array.isArray(m.results)&&this.finish){const finish=this.finish;this.finish=null;clearTimeout(this.timer);finish(m.results.slice(0,20).flatMap((r:ArticleMermaidResult)=>{if(!r||!Number.isSafeInteger(r.index)||!isSafeArticleMermaidSource(r.source))return [];const svg=sanitizeArticleMermaidSvg(r.svg);return svg?[{index:r.index,source:r.source,svg}]:[]}))}};
   window.addEventListener('message',this.receiver);
  });
 })();return this.ready}
 async render(graphs:Graph[],theme:'light'|'dark'):Promise<ArticleMermaidResult[]>{
  const seq=++this.seq;if(this.finish){clearTimeout(this.timer);this.finish([]);this.finish=null;}
  try{await this.start()}catch{this.dispose();return []}if(this.disposed||seq!==this.seq)return [];
  return new Promise(resolve=>{this.finish=resolve;this.timer=window.setTimeout(()=>{this.finish=null;this.dispose();resolve([])},12000);this.mount?.post({type:'mermaid:render',channel:this.channel,seq,graphs,theme})});
 }
 dispose(){if(this.disposed)return;this.disposed=true;clearTimeout(this.timer);this.rejectReady?.(Error('Mermaid frame disposed'));this.rejectReady=null;this.finish?.([]);this.finish=null;if(this.receiver)window.removeEventListener('message',this.receiver);this.mount?.dispose();this.frame?.remove();this.frame=null}
 get closed(){return this.disposed}
}
export function useArticleMermaidDiagrams(html:string,theme:'light'|'dark',enabled:boolean){
 const graphs=useMemo(()=>{if(!enabled||!html.includes('data-studio-mermaid'))return [];const t=document.createElement('template');t.innerHTML=html;return Array.from(t.content.querySelectorAll('pre.md-preview-mermaid code[data-studio-mermaid]')).slice(0,20).flatMap((code,index)=>{const source=code.textContent||'';return isSafeArticleMermaidSource(source)?[{index,source}]:[]})},[html,enabled]);
 const key=JSON.stringify([theme,graphs]);
 const sandbox=useRef<GraphSandbox|null>(null),[state,setState]=useState<{key:string;results:ArticleMermaidResult[];version:number}>({key:'',results:[],version:0});
 useEffect(()=>()=>{sandbox.current?.dispose();sandbox.current=null},[]);
 useEffect(()=>{if(!enabled||!graphs.length){sandbox.current?.dispose();sandbox.current=null;return}let live=true;const ctrl=sandbox.current&&!sandbox.current.closed?sandbox.current:new GraphSandbox();sandbox.current=ctrl;const timer=window.setTimeout(()=>{void ctrl.render(graphs,theme).then(results=>{if(live)setState(old=>({key,results,version:old.version+1}))})},180);return()=>{live=false;clearTimeout(timer)}},[key,enabled]);
 return state.key===key?state:{key,results:[],version:0};
}
