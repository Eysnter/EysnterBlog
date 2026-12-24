import { useCallback, useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { articlePreviewSanitizerOptions, type ArticleMarkdownRequest, type ArticleMarkdownReply } from '../utils/articleMarkdownPreviewProtocol';
import 'katex/dist/katex.min.css';
import './ArticleMarkdownPreview.css';

function publicPreviewOptions(){
  const local=(location.hostname==='localhost'||location.hostname==='127.0.0.1')&&(import.meta.env.DEV||location.port==='15173');
  if(local)return {publicOrigin:'http://'+location.hostname+':13471',allowPublicImages:true};
  let origin='https://blog.eysnter.cn';
  try {
    const configured=import.meta.env.VITE_PUBLIC_BLOG_ORIGIN;
    if(configured){const url=new URL(configured);if(url.protocol==='https:'&&!url.username&&!url.password)origin=url.origin}
  }catch{/* use project's public origin */}
  // On a deployed backend, never map to a visitor's local network and don't
  // automatically contact a separate public domain. Cross-origin images use a placeholder.
  return {publicOrigin:origin,allowPublicImages:origin===location.origin};
}
interface PreviewState{
 source:string;
 html:string;
 truncated:boolean;
 error?:'parse'|'worker';
}
const FALLBACK_LIMIT=40_000;

export default function ArticleMarkdownPreview({markdown}:{markdown:string}){
 const workerRef=useRef<Worker|null>(null);
 const latest=useRef<ArticleMarkdownRequest|null>(null);
 const mounted=useRef(false);
 const nextSeq=useRef(0);
 const dispatchedSeq=useRef(0);
 const [preview,setPreview]=useState<PreviewState|null>(null);

 const finish=useCallback((reply:ArticleMarkdownReply)=>{
   const request=latest.current;
   if(!mounted.current||!request||reply.seq!==request.seq)return; // discard stale results
   try{
     if(reply.error){setPreview({source:request.markdown,html:'',truncated:false,error:'parse'});return}
     // The worker is an optimization, not a trust boundary. Clean on the UI
     // thread, preserving vetted KaTeX math and generated image widths.
     const html=DOMPurify.sanitize(reply.html,articlePreviewSanitizerOptions);
     setPreview({source:request.markdown,html,truncated:reply.truncated});
   }catch{setPreview({source:request.markdown,html:'',truncated:false,error:'parse'})}
 },[]);

 const fallback=useCallback(async(request:ArticleMarkdownRequest)=>{
   if(!mounted.current||latest.current?.seq!==request.seq)return;
   // Keep the no-Worker case conservative: never synchronously parse a giant
   // article on the editing thread. Small drafts can still preview offline.
   if(request.markdown.length>FALLBACK_LIMIT){
     setPreview({source:request.markdown,html:'',truncated:false,error:'worker'});return;
   }
   try{
     const {renderArticleMarkdown}=await import('../utils/articleMarkdownRenderer');
     if(!mounted.current||latest.current?.seq!==request.seq)return;
     finish({seq:request.seq,...renderArticleMarkdown(request.markdown,request.options)});
   }catch{finish({seq:request.seq,html:'',truncated:false,error:true});}
 },[finish]);

 useEffect(()=>{
   mounted.current=true;
   let instance:Worker|null=null;
   try{
     instance=new Worker(new URL('../utils/articleMarkdownPreview.worker.ts',import.meta.url),{type:'module'});
     workerRef.current=instance;
     instance.onmessage=(event:MessageEvent<ArticleMarkdownReply>)=>finish(event.data);
     instance.onerror=()=>{
       if(workerRef.current!==instance)return;
       instance?.terminate();workerRef.current=null;
       const request=latest.current;
       if(request&&dispatchedSeq.current===request.seq)void fallback(request);
     };
   }catch{workerRef.current=null}
   return ()=>{
     mounted.current=false;
     instance?.terminate();
     if(workerRef.current===instance)workerRef.current=null;
   };
 },[finish,fallback]);

 useEffect(()=>{
   const request:ArticleMarkdownRequest={seq:++nextSeq.current,markdown,options:publicPreviewOptions()};
   latest.current=request;
   if(!markdown.trim())return;
   const id=window.setTimeout(()=>{
     if(!mounted.current||latest.current?.seq!==request.seq)return;
     dispatchedSeq.current=request.seq;
     const worker=workerRef.current;
     if(worker){
       try{worker.postMessage(request);return}
       catch{worker.terminate();workerRef.current=null}
     }
     void fallback(request);
   },160);
   return ()=>window.clearTimeout(id);
 },[markdown,fallback]);

 if(!markdown.trim())return <div className="article-markdown-preview article-markdown-preview-empty">在左侧开始编写正文，这里会显示文章预览。</div>;
 const busy=preview?.source!==markdown;
 return <section className="article-markdown-preview" aria-label="Markdown 正文预览" data-preview-ready={Boolean(preview&&!preview.error&&!busy)} aria-busy={busy}>
   {!preview?<div className="article-markdown-preview-notice" role="status">正在排版正文预览…</div>:preview.error?<div className="article-markdown-preview-notice" role="status">{preview.error==='worker'?'当前浏览器无法后台排版长文。原始正文未修改，可继续编辑。':'正文预览暂未完成，请继续编辑或检查 Markdown 格式。'}</div>:<div className="article-markdown-preview-prose" dangerouslySetInnerHTML={{__html:preview.html}}/>}
   {preview?.truncated&&<div role="status" className="article-markdown-preview-notice">正文过长，此处显示前 30 万字符。原始文章内容未被修改。</div>}
 </section>;
}
