import type { APIRoute } from "astro";
import { publicOrigin } from "@utils/sections";
export const prerender = false;
const buckets=new Map<string,{started:number;count:number}>();
export const POST: APIRoute = async ({ request, url, clientAddress }) => {
 const reject=()=>new Response(JSON.stringify({counted:false}),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(request.headers.get("dnt")==="1"||request.headers.get("sec-gpc")==="1")return reject();
 const origin=request.headers.get("origin");
 if(origin!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return reject();
 // Actual server peer only; deliberately never accept visitor-supplied XFF.
 const now=Date.now();const peer=clientAddress||"proxy";
 if(buckets.size>1024){for(const [key,value] of buckets)if(now-value.started>=60000)buckets.delete(key);}
 if(buckets.size>1024)return reject();
 const bucket=buckets.get(peer)||{started:now,count:0};
 if(now-bucket.started>=60000){bucket.started=now;bucket.count=0;}
 if(bucket.count>=240)return reject();
 bucket.count++;buckets.set(peer,bucket);
 try{
  const body=await request.text();
  if(body.length>256)return reject();
  const {link_id,event_id}=JSON.parse(body);
  if(!Number.isSafeInteger(link_id)||link_id<=0||typeof event_id!=="string"||!/^[0-9a-f-]{36}$/i.test(event_id))return reject();
  const response=await fetch(`${publicOrigin}friends/click`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({link_id,event_id}),signal:AbortSignal.timeout(3500)});
  return new Response(await response.text(),{status:response.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 }catch{return reject();}
};
