/* Shared native web cursor adapter for the blog and its admin.
 * Original Chunyun sequence, durations and hotspots; sizes resampled locally.
 * No overlay, event cancellation, installer or operating-system changes.
 */
const ROOT=new URL('./',import.meta.url);
const ATTR='data-chunyun-active';
const CSS=`html[${ATTR}],html[${ATTR}] body,html[${ATTR}] body *{cursor:var(--chunyun-cursor,auto)!important}`;
const mouse=matchMedia('(hover: hover) and (pointer: fine)');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const staticPresets={'doll-classic':'doll-classic.png','doll-angel':'doll-angel-v2.png','doll-sakura':'doll-sakura.png'};
const aliases={
 auto:'default',default:'default',pointer:'pointer',text:'text','vertical-text':'text',help:'help',progress:'progress',wait:'wait','not-allowed':'not-allowed','no-drop':'not-allowed',
 move:'move',grab:'move',grabbing:'move','all-scroll':'move','n-resize':'ns-resize','s-resize':'ns-resize','ns-resize':'ns-resize','row-resize':'ns-resize',
 'e-resize':'ew-resize','w-resize':'ew-resize','ew-resize':'ew-resize','col-resize':'ew-resize','nw-resize':'nwse-resize','se-resize':'nwse-resize','nwse-resize':'nwse-resize',
 'ne-resize':'nesw-resize','sw-resize':'nesw-resize','nesw-resize':'nesw-resize',crosshair:'crosshair',cell:'crosshair','context-menu':'candidate',copy:'candidate',alias:'candidate','zoom-in':'crosshair','zoom-out':'crosshair',
};
export function resolveCursorState(el,computed){
 const explicit=el.closest?.('[data-cursor-state]')?.getAttribute('data-cursor-state');
 if(explicit&&(Object.hasOwn(aliases,explicit)||explicit==='candidate'||explicit==='handwriting'))return aliases[explicit]||explicit;
 if(el.closest?.(':disabled,[aria-disabled="true"]'))return 'not-allowed';
 const name=computed.trim().split(',').at(-1).trim();
 if(name==='none')return 'none';
 if(name!=='auto'&&name!=='default'&&Object.hasOwn(aliases,name))return aliases[name];
 if(el.closest?.('input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=password],input[type=tel],input[type=number],textarea,[contenteditable=true]'))return 'text';
 if(el.closest?.('[aria-busy=true]'))return 'progress';
 if(el.closest?.('a[href],button,summary,label[for],[role=button],[role=link],input[type=checkbox],input[type=radio],select'))return 'pointer';
 return Object.hasOwn(aliases,name)?aliases[name]:'default';
}
export function normalizeCursorSize(value){const n=Number(value);return Number.isFinite(n)&&n>0?Math.max(24,Math.min(64,Math.round(n/8)*8)):32;}
function safeImageUrl(value){
 if(typeof value!=="string"||!value.trim())return "";
 try{const u=new URL(value,location.href);return ['http:','https:'].includes(u.protocol)||u.protocol==='data:'&&u.href.startsWith('data:image/')?u.href:'';}catch{return '';}
}
let preset='default',cursorSize=32,customUrl='',manifest,loading,state='default',step=0,timer=0,enabled=false,generation=0,currentTarget=null,lastPoint=null,lastValue='';
let staticImage=null,staticUrl='';
const documents=new Map(),frames=new Map(),images=new Map(),scaled=new Map();
function clearTimer(){if(timer){clearTimeout(timer);timer=0;}}
function apply(value){
 lastValue=value;
 for(const doc of documents.keys()){
  const html=doc.documentElement;html.style.setProperty('--chunyun-cursor',value);
  html.dataset.eysnterCursorPreset=preset;html.dataset.eysnterCursorSize=String(cursorSize);
 }
}
function scaledCursor(img,url,width,height,hotspot,pixelArt){
 const ratio=cursorSize/Math.max(width,height);
 const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
 const x=Math.max(0,Math.min(w-1,Math.round(hotspot[0]*w/width))),y=Math.max(0,Math.min(h-1,Math.round(hotspot[1]*h/height)));
 if(w===width&&h===height)return{url,x,y};
 if(!img)return{url,x:hotspot[0],y:hotspot[1]};
 const key=url+'|'+w+'x'+h+'|'+pixelArt;
 let result=scaled.get(key);
 if(!result){
  try{
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=!pixelArt;ctx.drawImage(img,0,0,w,h);
   result=canvas.toDataURL('image/png');scaled.set(key,result);
   if(scaled.size>800)scaled.delete(scaled.keys().next().value);
  }catch{return{url,x:hotspot[0],y:hotspot[1]};}
 }
 return{url:result,x,y};
}
function cursorValue(f,fallback){return `url(${JSON.stringify(f.url)}) ${f.x} ${f.y}, ${fallback}`;}
function render(){
 clearTimer();if(!enabled||document.hidden)return;
 if(state==='none'){apply('none');return;}
 const fallback=state==='candidate'?'context-menu':state==='handwriting'?'auto':state;
 if(preset!=='chunyun'){
  if(state==='text'){apply('text');return;}
  if(!staticUrl){apply(fallback);return;}
  const f=scaledCursor(staticImage,staticUrl,staticImage?.naturalWidth||cursorSize,staticImage?.naturalHeight||cursorSize,[2,2],false);
  apply(cursorValue(f,fallback));return;
 }
 if(!manifest)return;
 const info=manifest.states[state]||manifest.states.default;
 if(reduced.matches)step=0;
 const f=info.frames[info.sequence[step]];
 const url=new URL(f.file,ROOT).href;
 const resized=scaledCursor(images.get(url),url,f.width,f.height,f.hotspot,true);
 apply(cursorValue(resized,fallback));
 if(!reduced.matches&&info.sequence.length>1)timer=setTimeout(()=>{step=(step+1)%info.sequence.length;render();},Math.max(16,info.delays[step]*1000/manifest.timebase));
}
function updateState(next){if(next===state&&lastValue)return;state=next;step=0;render();}
function detect(target){
 if(!enabled||!target||target.nodeType!==1)return;currentTarget=target;
 const doc=target.ownerDocument,html=doc.documentElement;html.removeAttribute(ATTR);
 let computed='auto';try{computed=doc.defaultView?.getComputedStyle(target).cursor||'auto';}finally{html.setAttribute(ATTR,'');}
 updateState(resolveCursorState(target,computed));
}
function attachDocument(doc){
 if(!doc?.documentElement||documents.has(doc))return;
 const style=doc.createElement('style');style.textContent=CSS;doc.head.append(style);
 const events=new AbortController(),options={capture:true,passive:true,signal:events.signal};
 const over=e=>{if(e.pointerType==='touch')return;lastPoint={doc,x:e.clientX,y:e.clientY};detect(e.target);};
 const move=e=>{if(e.pointerType==='touch')return;lastPoint={doc,x:e.clientX,y:e.clientY};if(e.target!==currentTarget)detect(e.target);};
 for(const type of ['pointerover','pointerdown','pointerup'])doc.addEventListener(type,over,options);
 doc.addEventListener('pointermove',move,options);
 doc.documentElement.setAttribute(ATTR,'');documents.set(doc,{style,events});
 if(lastValue)doc.documentElement.style.setProperty('--chunyun-cursor',lastValue);
}
function detachDocument(doc){
 const entry=documents.get(doc);if(!entry)return;
 entry.events.abort();entry.style.remove();doc.documentElement.removeAttribute(ATTR);
 doc.documentElement.style.removeProperty('--chunyun-cursor');delete doc.documentElement.dataset.eysnterCursorPreset;delete doc.documentElement.dataset.eysnterCursorSize;documents.delete(doc);
}
function attachMascotFrame(frame){
 if(!(frame instanceof HTMLIFrameElement))return;
 try{const u=new URL(frame.src,location.href);if(u.origin!==location.origin||u.pathname!=='/pio/langcore/frame.html')return;
  const doc=frame.contentDocument;if(!doc||doc.location.href==='about:blank')return;
  const prev=frames.get(frame);if(prev&&prev!==doc)detachDocument(prev);frames.set(frame,doc);attachDocument(doc);
 }catch{}
}
function syncFrames(){
 if(!enabled)return;for(const [frame,doc] of frames)if(!frame.isConnected){detachDocument(doc);frames.delete(frame);}
 document.querySelectorAll('iframe').forEach(attachMascotFrame);
}
function loadImage(url){
 if(images.has(url))return Promise.resolve(images.get(url));
 return new Promise((resolve,reject)=>{
  const img=new Image();if(new URL(url).origin!==location.origin&&!url.startsWith('data:'))img.crossOrigin='anonymous';
  img.onload=()=>{images.set(url,img);resolve(img);};img.onerror=()=>reject(Error('Cursor image unavailable'));img.src=url;
 });
}
async function load(){
 if(manifest)return manifest;
 if(!loading)loading=(async()=>{
  const response=await fetch(new URL('manifest.json',ROOT),{cache:'force-cache'});if(!response.ok)throw Error('cursor manifest '+response.status);
  const data=await response.json();if(data.version!==1||!data.states.default?.frames.length)throw Error('invalid cursor manifest');
  await Promise.all(Object.values(data.states).flatMap(s=>s.frames).map(f=>loadImage(new URL(f.file,ROOT).href)));
  manifest=data;return data;
 })().catch(e=>{loading=undefined;throw e;});
 return loading;
}
function disable(){document.documentElement.removeAttribute('data-cursor-bootstrap');enabled=false;clearTimer();for(const doc of [...documents.keys()])detachDocument(doc);frames.clear();lastValue='';currentTarget=null;lastPoint=null;}
async function sync(){
 const seq=++generation;clearTimer();
 if(!mouse.matches||preset==='default'){disable();return;}
 try{
  if(preset==='chunyun'){await load();}
  else{
   const url=preset==='custom'?safeImageUrl(customUrl):new URL('../'+staticPresets[preset],ROOT).href;
   let image=null;if(url){try{image=await loadImage(url);}catch{/* original-size fallback if external image disallows CORS */}}
   if(seq!==generation)return;staticUrl=url;staticImage=image;
  }
  if(seq!==generation||!mouse.matches)return;
  enabled=true;attachDocument(document);syncFrames();render();document.documentElement.removeAttribute('data-cursor-bootstrap');
  if(lastPoint?.doc?.defaultView)detect(lastPoint.doc.elementFromPoint(lastPoint.x,lastPoint.y));
 }catch(error){if(seq===generation){disable();console.warn('Chunyun cursor unavailable:',error);}}
}
export function setCursorMode(options={}){
 const next=options.preset;
 const normalized=next==='chunyun'||next==='custom'||next==='default'||Object.hasOwn(staticPresets,next)?next:'chunyun';
 if(normalized!==preset){state='default';step=0;lastValue='';currentTarget=null;}
 preset=normalized;cursorSize=normalizeCursorSize(options.size);customUrl=typeof options.customUrl==='string'?options.customUrl:'';
 return sync();
}
export function stopCursorMode(){preset='default';return sync();}
let savedCursorRequest=null,lastSavedCursorCheck=0;
function refreshSavedCursor(){
 if(!document.body?.dataset.cursorPreset||!mouse.matches||document.hidden)return;
 const now=Date.now();
 if(savedCursorRequest||now-lastSavedCursorCheck<750)return;
 lastSavedCursorCheck=now;
 savedCursorRequest=(async()=>{
  try{
   const response=await fetch('/api/cursor-settings/',{cache:'no-store'});
   if(!response.ok)return;
   const settings=await response.json();
   if(!settings||typeof settings.preset!=='string')return;
   const size=normalizeCursorSize(settings.size),url=typeof settings.customUrl==='string'?settings.customUrl:'';
   document.body.dataset.cursorPreset=settings.preset;
   document.body.dataset.cursorSize=String(size);
   document.body.dataset.cursorCustomUrl=url;
   if(settings.preset!==preset||size!==cursorSize||url!==customUrl)await setCursorMode({preset:settings.preset,size,customUrl:url});
  }catch{/* Keep the last known valid cursor if the local network is temporarily unavailable. */}
  finally{savedCursorRequest=null;}
 })();
}
if(!window.__eysnterCursorRuntime){
document.addEventListener('load',e=>{if(enabled)attachMascotFrame(e.target);},true);
document.addEventListener('swup:page:view',()=>{syncFrames();if(lastPoint?.doc?.defaultView)detect(lastPoint.doc.elementFromPoint(lastPoint.x,lastPoint.y));refreshSavedCursor();});
mouse.addEventListener('change',sync);
reduced.addEventListener('change',()=>{step=0;render();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimer();else{render();refreshSavedCursor();}});
window.addEventListener('focus',refreshSavedCursor);
window.addEventListener('pagehide',()=>{clearTimer();if(!document.body?.dataset.cursorPreset)disable();});
window.addEventListener('pageshow',e=>{if(e.persisted)void sync();});
window.__eysnterCursorRuntime={setCursorMode,stopCursorMode};
if(document.body?.dataset.cursorPreset)void setCursorMode({preset:document.body.dataset.cursorPreset,size:document.body.dataset.cursorSize,customUrl:document.body.dataset.cursorCustomUrl});


}
