import { defineMiddleware } from "astro:middleware";
import { GET as getWorkbenchFrame } from "./pages/_workbench-frame";
import { activeAppearancePreview, projectAppearanceDraft, runAppearancePreview } from "@utils/appearance-preview-context";
import { readArticles } from "@utils/preview";
import { DESIGN_ARTICLE_SLUG } from "@utils/design-preview-fixtures";
import { inlineAppearancePreviewFonts } from "@utils/appearance-preview-fonts";

const ROUTE="/_appearance-preview";
const ORIGINS=new Set(["http://127.0.0.1:15173","http://localhost:15173"]);
const HOSTS=new Set(["127.0.0.1","localhost"]);
const PAGES:Record<string,string>={home:"/",default:"/about/",friends:"/friends/",circle:"/circle/",music:"/music/",skills:"/skills/",dashboard:"/dashboard/"};
const MAX_BYTES=64*1024;
const MAX_HTML=8*1024*1024;
const endpoint=(pathname:string)=>pathname===ROUTE||pathname===ROUTE+"/";
const localAddress=(address:string)=>/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(address);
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
 // Astro skips underscore-prefixed page files. The local-only broker is
 // deliberately dispatched here, just like the appearance preview endpoint.
 if(context.url.pathname==="/_workbench-frame"||context.url.pathname==="/_workbench-frame/"){
  if(context.request.method!=="GET")return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store"}});
  return getWorkbenchFrame(context);
 }

 if(!endpoint(context.url.pathname)||activeAppearancePreview())return next();
 const request=context.request,origin=request.headers.get("origin")||"";
 let local=false;try{local=localAddress(context.clientAddress)}catch{}
 // This is intentionally only an admin local-development feature. Do not honor forwarding headers.
 if(!local||!HOSTS.has(context.url.hostname)||!ORIGINS.has(origin)||request.headers.has("forwarded")||request.headers.has("x-forwarded-for")||request.headers.has("x-forwarded-host")||request.headers.has("authorization")||request.headers.has("cookie")||process.env.BLOG_PUBLIC_ORIGIN)return reply({error:"preview unavailable"},403);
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
  // Astro's request rewrite re-renders the genuine page; ALS scopes the profile override to this call,
  // including all nested SSR components and concurrently arriving preview/live requests.
  return await runAppearancePreview({draft,mode,viewport,scope:page,purpose},async()=>{
   const rewriteRequest=new Request(new URL(path,context.url.origin),{method:"GET",headers:{Accept:"text/html"}});
   const response=await context.rewrite(rewriteRequest);
   if(response.status!==200||!response.headers.get("content-type")?.includes("text/html"))return reply({error:"public page unavailable"},purpose==="design"&&response.status===503?503:502,origin);
   const html=await response.text();
   if(html.length>MAX_HTML||!html.includes("data-appearance-preview="))return reply({error:"preview render unavailable"},502,origin);
   return reply({html:inlineAppearancePreviewFonts(html,MAX_HTML),path,purpose},200,origin);
  });
 }catch(error){
  if(error instanceof Error&&error.message==="size")return reply({error:"preview draft too large"},413,origin);
  return reply({error:"could not render preview"},400,origin);
 }
});
