import type { PageWidgetScope } from './pageWidgetsCatalog';
import type { WidgetStudioPublicData, PublicPostCard } from './widgetStudioPublicPreview';

const object=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const clean=(v:unknown,max=160)=>typeof v==='string'
  ?v.replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max)
  :'';
const tags=(value:unknown)=>typeof value==='string'?[...new Set(value.split(/[,，]/).map(x=>clean(x,50)).filter(Boolean))].slice(0,12):[];
const date=(value:unknown)=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)?value.slice(0,10):'';
async function readPublic(path:string,signal:AbortSignal):Promise<unknown>{
 const url=new URL(path,location.origin);
 if(url.origin!==location.origin)throw Error('preview unavailable');
 // Do not use the authenticated admin API client or send any credentials.
 const response=await fetch(url.href,{method:'GET',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal,headers:{Accept:'application/json'}});
 if(!response.ok)throw Error('public preview unavailable');
 const type=response.headers.get('content-type')||'';
 if(!type.toLowerCase().includes('application/json'))throw Error('invalid public preview');
 const length=Number(response.headers.get('content-length')||0);
 if(length>2_500_000)throw Error('public preview too large');
 const body=await response.text();
 if(body.length>2_500_000)throw Error('public preview too large');
 return JSON.parse(body);
}

/** Published-site summary only for non-loopback admin deployments. No renderer,
 * authenticated content/detail endpoints, images, remote links, metadata objects
 * or draft/private records are imported. Other page-specific scopes deliberately
 * fail so the UI can say the real content is unavailable. */
export async function loadDeployedWidgetStudioPublicPreview(scope:PageWidgetScope,signal:AbortSignal):Promise<WidgetStudioPublicData>{
 if(scope!=='home'&&scope!=='default')throw Error('page preview unavailable');
 const [siteRaw,listRaw]=await Promise.all([
   readPublic('/api/v1/site-config/public',signal),
   readPublic('/api/v1/public-preview-summary?limit=10',signal)
 ]);
 const site=object(siteRaw),list=object(listRaw);
 if(!Array.isArray(list.files)||typeof site.site_name!=='string')throw Error('invalid public preview');
 const name=clean(site.site_name,100);
 const posts:PublicPostCard[]=[];
 for(const raw of list.files.slice(0,10)){
   const p=object(raw);
   // Canonical public summary contract explicitly includes both visibility and encryption.
   // Fail closed for missing/ambiguous flags and never inspect arbitrary metadata.
   if(p.is_public!==true||p.encrypted!==false)continue;
   const title=clean(p.title,200);if(!title)continue;
   const words=typeof p.word_count==='number'&&Number.isSafeInteger(p.word_count)&&p.word_count>=0
      ?p.word_count+' 字':'';
   posts.push({title,description:clean(p.description,240),meta:[date(p.published),clean(p.category,80),words].filter(Boolean),tags:tags(p.tags),pinned:p.pinned===true});
 }
 return {
   origin:location.origin,name,nav:[],
   profile:{name,bio:clean(site.site_signature,180),social:[],stats:[]},
   posts,widgets:{},
   tags:[...new Set(posts.flatMap(p=>p.tags))].slice(0,50),
   categories:[],series:[],moments:[],stats:[],
   calendar:{month:'',week:[],days:[]},
   toc:[],announcement:clean(site.site_announcement,500),articleTitle:'',centerLines:[]
 };
}
