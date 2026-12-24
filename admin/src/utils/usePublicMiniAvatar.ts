import {useEffect,useState} from 'react';
import {previewOrigin} from './appearanceLiveDocument';

const LIMIT=2*1024*1024;
const cache=new Map<string,Promise<string>>();
const INLINE=/^data:image\/(?:webp|png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/i;
function bytesMime(b:Uint8Array):string|undefined{
 const head=Array.from(b.subarray(0,12),v=>String.fromCharCode(v)).join('');
 if(head.startsWith('RIFF')&&head.slice(8,12)==='WEBP')return 'image/webp';
 if(head.startsWith('GIF87a')||head.startsWith('GIF89a'))return 'image/gif';
 if([137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png';
 if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
}
async function loadImage(src:string,origin:string):Promise<string>{
 if(src.length<=600020&&INLINE.test(src))return src;
 if(origin!==previewOrigin()||src.length>1200)throw Error('unavailable');
 const asset=new URL(src,origin);
 if(asset.origin!==origin||asset.username||asset.password||asset.search||asset.hash)throw Error('unavailable');
 let url:string;
 // For a published uploaded portrait use the same public image resource
 // behind the admin origin (the normal blog rewrites its identical OSS key).
 const own=asset.pathname.match(/^\/media\/assets\/(site_images\/profile\/[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g|gif))\/?$/i);
 if(own)url=new URL('/api/v1/proxy/oss/'+own[1],location.origin).href;
 else if(/^\/(?:_astro|assets|images|static)\/[a-zA-Z0-9_./-]+\.(?:webp|png|jpe?g|gif)$/i.test(asset.pathname))url=asset.href;
 else throw Error('unavailable');
 const res=await fetch(url,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
 if(!res.ok||!res.body||Number(res.headers.get('content-length'))>LIMIT)throw Error('unavailable');
 const chunks:Uint8Array<ArrayBuffer>[]=[];let n=0;const reader=res.body.getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)break;if((n+=value.length)>LIMIT){await reader.cancel();throw Error('unavailable')}chunks.push(new Uint8Array(value))}}finally{reader.releaseLock()}
 const mime=chunks.length?bytesMime(new Uint8Array(await new Blob(chunks).slice(0,12).arrayBuffer())):undefined;
 if(!mime)throw Error('unavailable');
 return new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(String(fr.result));fr.onerror=()=>reject(Error('unavailable'));fr.readAsDataURL(new Blob(chunks,{type:mime}))});
}
/** Single shared anonymous read for the four tiles. No raw markup, external
 * URL, user token or cookie is accepted; only bounded decoded raster input. */
export function usePublicMiniAvatar(src?:string,origin?:string){
 const key=origin&&src?origin+'|'+src:'';
 const [state,setState]=useState({key:'',uri:''});
 useEffect(()=>{
  if(!key||!src||!origin)return;
  let alive=true;let request=cache.get(key);
  if(!request){
   request=loadImage(src,origin);cache.set(key,request);
   if(cache.size>3)cache.delete(cache.keys().next().value!);
   void request.catch(()=>{if(cache.get(key)===request)cache.delete(key)});
  }
  void request.then(uri=>{if(alive)setState({key,uri})},()=>{if(alive)setState({key,uri:''})});
  return()=>{alive=false};
 },[key,src,origin]);
 return state.key===key?state.uri:'';
}
