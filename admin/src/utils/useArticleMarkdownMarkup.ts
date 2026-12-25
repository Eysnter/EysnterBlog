import {useEffect,useRef,useState} from 'react';
import DOMPurify from 'dompurify';
import {articlePreviewSanitizerOptions,sanitizeInlineSpanStyle,resolveArticlePreviewImage,approvedArticleImageOrigins,type ArticleMarkdownRenderOptions,type ArticleMarkdownReply,type ArticleMarkdownRequest} from './articleMarkdownPreviewProtocol';

const SAFE_STYLE=/^(?:height|width|min-width|max-width|min-height|max-height|vertical-align|top|left|right|bottom|margin(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left))?|font-size|line-height|border-(?:top|bottom)-width|color|background-color|text-align)$/i;
const SAFE_VALUE=/^(?:[-+]?\d*\.?\d+(?:px|em|rem|ex|%|pt)?|[a-z]+|#[0-9a-f]{3,8}|rgba?\([\d.,%\s]+\))$/i;
/** Images are inert descriptors until the isolated, credentialless receiver validates them. */
export function privateArticleMarkup(source:string,options:ArticleMarkdownRenderOptions={publicOrigin:'https://blog.eysnter.cn',allowOwnedImages:true,deferImageLoads:true}):string{
 const first=DOMPurify.sanitize(source,{...articlePreviewSanitizerOptions,FORBID_TAGS:[...articlePreviewSanitizerOptions.FORBID_TAGS.filter(tag=>tag!=='button'),'use','image','foreignObject','animate','animateTransform','set','svg-image','a'],FORBID_ATTR:[...articlePreviewSanitizerOptions.FORBID_ATTR,'src','href','xlink:href','srcset','ping','download','target','nonce','background']});
 const t=document.createElement('template');t.innerHTML=first;
 for(const e of t.content.querySelectorAll('*')){
  if(e.tagName==='BUTTON'){
   const tab=e.classList.contains('m3-option-group__tab')&&/^\d{1,2}$/.test(e.getAttribute('data-studio-tab')||'')&&e.closest('.m3-option-group[data-studio-tabs]');
   const file=e.classList.contains('m3-code-tree__file-btn')&&/^\d{1,2}$/.test(e.getAttribute('data-file-target')||'')&&e.closest('.m3-code-tree');
   const inline=e.classList.contains('md-preview-inline-toggle')&&['note','spoiler'].includes(e.getAttribute('data-studio-inline')||'')&&e.parentElement?.matches('.md-preview-content-note,.md-preview-spoiler');
   if(!tab&&!file&&!inline){e.replaceWith(document.createTextNode(e.textContent||''));continue}
   e.setAttribute('type','button');e.removeAttribute('name');e.removeAttribute('value');
  }

  if(e.tagName==='IMG'){const raw=e.getAttribute('data-preview-src')||'',resolved=e.classList.contains('md-preview-safe-image')?resolveArticlePreviewImage(raw,options):null;if(!resolved||resolved.url!==raw){const placeholder=document.createElement('span');placeholder.className='md-preview-image-placeholder';placeholder.textContent='🖼 '+(e.getAttribute('alt')||'图片')+' · 未自动加载';e.replaceWith(placeholder);continue}e.setAttribute('data-preview-src',resolved.url);e.setAttribute('data-preview-image-kind',resolved.kind);e.setAttribute('loading','lazy');e.setAttribute('decoding','async');e.setAttribute('referrerpolicy','no-referrer');e.removeAttribute('src');}

  const sourceStart=e.getAttribute('data-source-start')||'',sourceEnd=e.getAttribute('data-source-end')||'';
  if(!/^[1-9]\d{0,5}$/.test(sourceStart)||!/^[1-9]\d{0,5}$/.test(sourceEnd)||Number(sourceStart)>Number(sourceEnd)||Number(sourceEnd)>300001){e.removeAttribute('data-source-start');e.removeAttribute('data-source-end');}
  for(const a of [...e.attributes]){
   const k=a.name.toLowerCase();
   if(k==='style'){
    const safe=e.tagName==="SPAN"&&e.classList.contains("md-preview-inline-span")?sanitizeInlineSpanStyle(a.value):a.value.split(';').flatMap(p=>{const i=p.indexOf(':');if(i<0)return[];const key=p.slice(0,i).trim(),v=p.slice(i+1).trim();return SAFE_STYLE.test(key)&&SAFE_VALUE.test(v)?[key+':'+v]:[]}).join(';');
    if(safe)e.setAttribute('style',safe);else e.removeAttribute('style');continue;
   }
   if(k.startsWith('on')||/^(?:src|srcdoc|srcset|href|xlink:href|action|formaction|target|ping|poster|background|nonce|download|autofocus|autoplay|contenteditable|is|form)$/.test(k))e.removeAttribute(a.name);
  }
 }
 return t.innerHTML;
}
interface MarkupState{source:string;policyKey?:string;html:string;ready:boolean;truncated?:boolean;error?:boolean}
export function useArticleMarkdownMarkup(markdown:string,enabled=true,imageOrigins:readonly string[]=[]){
 const approved=approvedArticleImageOrigins([...imageOrigins]);const policyKey=JSON.stringify(approved);
 const [state,setState]=useState<MarkupState>({source:'',html:'',ready:!markdown});
 const worker=useRef<Worker|null>(null),latest=useRef<ArticleMarkdownRequest|null>(null),seq=useRef(0),mounted=useRef(false),fallbackRef=useRef<(r:ArticleMarkdownRequest)=>void>(()=>{});
 useEffect(()=>{
  mounted.current=true;
  const finish=(reply:ArticleMarkdownReply)=>{const request=latest.current;if(!mounted.current||!request||request.seq!==reply.seq)return;
   if(reply.error){setState({source:request.markdown,html:'',policyKey:JSON.stringify(request.options.approvedImageOrigins??[]),ready:true,error:true});return}
   try{setState({source:request.markdown,html:privateArticleMarkup(reply.html,request.options),policyKey:JSON.stringify(request.options.approvedImageOrigins??[]),ready:true,truncated:reply.truncated})}
   catch{setState({source:request.markdown,html:'',policyKey:JSON.stringify(request.options.approvedImageOrigins??[]),ready:true,error:true})}
  };
  const fallback=async(request:ArticleMarkdownRequest)=>{if(request.markdown.length>40_000){finish({seq:request.seq,html:'',truncated:false,error:true});return}
   try{const {renderArticleMarkdown}=await import('./articleMarkdownRenderer');if(latest.current?.seq===request.seq)finish({seq:request.seq,...renderArticleMarkdown(request.markdown,request.options)})}catch{finish({seq:request.seq,html:'',truncated:false,error:true})}
  };
  let w:Worker|null=null;
  try{w=new Worker(new URL('./articleMarkdownPreview.worker.ts',import.meta.url),{type:'module'});worker.current=w;w.onmessage=(e:MessageEvent<ArticleMarkdownReply>)=>finish(e.data);w.onerror=()=>{w?.terminate();worker.current=null;const r=latest.current;if(r)void fallback(r)}}catch{worker.current=null}
  fallbackRef.current=r=>void fallback(r);
  return()=>{mounted.current=false;worker.current=null;w?.terminate();fallbackRef.current=()=>{}};
 },[]);
 useEffect(()=>{
  if(!enabled)return;
  const request:ArticleMarkdownRequest={seq:++seq.current,markdown,options:{publicOrigin:(location.hostname==='127.0.0.1'||location.hostname==='localhost')?'http://'+location.hostname+':13471':'https://blog.eysnter.cn',allowPublicImages:true,allowOwnedImages:true,allowExternalLinks:false,approvedImageOrigins:JSON.parse(policyKey),deferImageLoads:true}};
  latest.current=request;if(!markdown.trim()){setState({source:markdown,html:'',policyKey,ready:true});return}
  const id=window.setTimeout(()=>{if(!mounted.current||latest.current?.seq!==request.seq)return;
   if(worker.current){try{worker.current.postMessage(request);return}catch{worker.current.terminate();worker.current=null}}
   fallbackRef.current(request);
  },160);return()=>window.clearTimeout(id);
 },[markdown,enabled,policyKey]);
 return {...state,ready:state.source===markdown&&state.policyKey===policyKey&&state.ready};
}