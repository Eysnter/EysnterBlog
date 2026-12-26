import { defineMiddleware } from "astro:middleware";
import { GET as getWorkbenchFrame } from "./pages/_workbench-frame";
import { LOCAL_WORKBENCH_PARENTS, PUBLIC_WORKBENCH_PARENT, workbenchIngress } from "./utils/workbench-ingress";
import { activeAppearancePreview, projectAppearanceDraft, runAppearancePreview } from "@utils/appearance-preview-context";
import { readArticles } from "@utils/preview";
import { DESIGN_ARTICLE_SLUG } from "@utils/design-preview-fixtures";
import { inlineAppearancePreviewFonts, previewFontDelivery, absoluteAppearancePreviewFonts, workbenchAppearancePreviewFonts, serveWorkbenchFont, serveWorkbenchStylesheet, compactDesignPreviewHtml } from "@utils/appearance-preview-fonts";

const ROUTE="/_appearance-preview";
const ORIGINS=new Set([...LOCAL_WORKBENCH_PARENTS, PUBLIC_WORKBENCH_PARENT]);

const PAGES:Record<string,string>={home:"/",default:"/about/",friends:"/friends/",circle:"/circle/",music:"/music/",skills:"/skills/",dashboard:"/dashboard/"};
const MAX_BYTES=64*1024;
const MAX_HTML=8*1024*1024;
const endpoint=(pathname:string)=>pathname===ROUTE||pathname===ROUTE+"/";
function headers(origin?:string){const h=new Headers({"Cache-Control":"private, no-store, max-age=0","Vary":"Origin","Content-Type":"application/json; charset=utf-8","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"});if(origin&&ORIGINS.has(origin))h.set("Access-Control-Allow-Origin",origin);return h;}
function reply(payload:unknown,status:number,origin?:string){return new Response(JSON.stringify(payload),{status,headers:headers(origin)})}
async function readBody(request:Request):Promise<unknown>{
 const length=Number(request.headers.get("content-length")||0);
 if(length>MAX_BYTES)throw new Error("size");
 const reader=request.body?.getReader();if(!reader)throw new Error("body");
 let total=0;const chunks:Uint8Array[]=[];
 while(true){const {done,value}=await reader.read();if(done)break;if(value){total+=value.byteLength;if(total>MAX_BYTES){void reader.cancel();throw new Error("size")}chunks.push(value)}}
 const data=new Uint8Array(total);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength}
 return JSON.parse(new TextDecoder().decode(data));
}
export const onRequest=defineMiddleware(async(context,next)=>{
 const asset=serveWorkbenchFont(context.url.pathname,context.request.method)??serveWorkbenchStylesheet(context.url.pathname,context.request.method);if(asset)return asset;
 // Astro skips underscore-prefixed page files. The restricted broker is
 // deliberately dispatched here, just like the appearance preview endpoint.
 if(context.url.pathname==="/_workbench-frame"||context.url.pathname==="/_workbench-frame/"){
  if(context.request.method!=="GET")return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store"}});
  return getWorkbenchFrame(context);
 }

 if(!endpoint(context.url.pathname)||activeAppearancePreview())return next();
 const request=context.request,origin=request.headers.get("origin")||"";
 let address="";try{address=context.clientAddress}catch{}
 // Allow only the existing loopback or explicitly configured production pair.
 const ingress=workbenchIngress(request, context.url, address, process.env, "preview");
 if(!ingress)return reply({error:"preview unavailable"},403);
 if(request.method==="OPTIONS"){
  if(request.headers.get("access-control-request-method")!=="POST")return reply({error:"method not allowed"},405,origin);
  const requested=(request.headers.get("access-control-request-headers")||"").toLowerCase().split(",").map(v=>v.trim()).filter(Boolean);
  if(requested.some(v=>v!=="content-type"))return reply({error:"header not allowed"},403,origin);
  const h=headers(origin);h.set("Access-Control-Allow-Methods","POST, OPTIONS");h.set("Access-Control-Allow-Headers","Content-Type");return new Response(null,{status:204,headers:h});
 }
 if(request.method!=="POST")return reply({error:"method not allowed"},405,origin);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")||""))return reply({error:"json required"},415,origin);
 try{
  const raw=await readBody(request);
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return reply({error:"invalid payload"},400,origin);
  const body=raw as Record<string,unknown>;
  const page=typeof body.page==="string"?body.page:"";
  if(!Object.hasOwn(PAGES,page)&&page!=="post")return reply({error:"unknown page"},400,origin);
  if(body.mode!=="light"&&body.mode!=="dark")return reply({error:"invalid mode"},400,origin);
  if(!body.appearance||typeof body.appearance!=="object"||Array.isArray(body.appearance))return reply({error:"invalid appearance"},400,origin);
  if(body.purpose!==undefined&&body.purpose!=="live"&&body.purpose!=="design")return reply({error:"invalid purpose"},400,origin);
  const purpose=body.purpose==="design"?"design":"live";
  let path=PAGES[page];
  if(page==="post"&&purpose==="design"){path="/posts/"+DESIGN_ARTICLE_SLUG+"/";}
  else if(page==="post"){
   const articles=await readArticles();
   const post=Array.isArray(articles)?articles.find(item=>Number.isSafeInteger(item?.id)&&item.id>0&&item.id<=9999999999):null;
   if(!post)return reply({error:"no public article"},404,origin);
   path="/posts/article-"+post.id+"/";
  }
  const draft=projectAppearanceDraft(body.appearance);
  const mode=body.mode;
  const viewport=body.viewport==="mobile"?"mobile":"desktop";
  const siteTheme=body.siteTheme==="shirone"||body.siteTheme==="island-journal"?body.siteTheme:undefined;
  // Astro's request rewrite re-renders the genuine page; ALS scopes the profile override to this call,
  // including all nested SSR components and concurrently arriving preview/live requests.
  return await runAppearancePreview({draft,mode,viewport,scope:page,purpose,siteTheme},async()=>{
   const rewriteRequest=new Request(new URL(path,context.url.origin),{method:"GET",headers:{Accept:"text/html"}});
   const response=await context.rewrite(rewriteRequest);
   if(response.status!==200||!response.headers.get("content-type")?.includes("text/html"))return reply({error:"public page unavailable"},purpose==="design"&&response.status===503?503:502,origin);
   const fullHtml=await response.text();
   const html=purpose==='design'?compactDesignPreviewHtml(fullHtml):fullHtml;
   if(html.length>MAX_HTML||!html.includes("data-appearance-preview="))return reply({error:"preview render unavailable"},502,origin);
   // Production font URLs are public immutable assets, not per-draft payloads.
   const fonts=previewFontDelivery(ingress.frontOrigin,process.env);
   return reply({html:fonts==="public"?absoluteAppearancePreviewFonts(html):purpose==="design"?workbenchAppearancePreviewFonts(html,ingress.frontOrigin):inlineAppearancePreviewFonts(html,MAX_HTML),path,purpose},200,origin);
  });
 }catch(error){
  if(error instanceof Error&&error.message==="size")return reply({error:"preview draft too large"},413,origin);
  return reply({error:"could not render preview"},400,origin);
 }
});
