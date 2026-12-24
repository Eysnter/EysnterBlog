import { renderArticleMarkdown } from './articleMarkdownRenderer';
import type { ArticleMarkdownRequest, ArticleMarkdownReply } from './articleMarkdownPreviewProtocol';

// Vite emits this as its own same-origin module worker. It never uses DOM or
// executes the author's HTML/JS. DOMPurify remains the main-thread boundary.
const scope=globalThis as unknown as {
 onmessage:((event:MessageEvent<ArticleMarkdownRequest>)=>void)|null;
 postMessage:(value:ArticleMarkdownReply)=>void;
};
let waiting:ArticleMarkdownRequest|undefined;
let scheduled=false;
scope.onmessage=event=>{
 waiting=event.data;
 if(scheduled)return;
 scheduled=true;
 // Coalesce messages that arrived while a previous large parse was running.
 setTimeout(()=>{
   scheduled=false;
   const request=waiting;waiting=undefined;
   if(!request)return;
   try{
     const rendered=renderArticleMarkdown(request.markdown,request.options);
     scope.postMessage({seq:request.seq,...rendered});
   }catch{
     scope.postMessage({seq:request.seq,html:'',truncated:false,error:true});
   }
 },0);
};
