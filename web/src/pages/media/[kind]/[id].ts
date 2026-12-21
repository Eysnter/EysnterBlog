import type { APIRoute } from "astro";
import {publicOrigin} from "@utils/sections";
export const prerender=false;
export const GET:APIRoute=async ({params})=>{
 const {kind,id}=params;
 if(!id||!/^\d+$/.test(id)||(kind!=="diary"&&kind!=="photo"))return new Response(null,{status:404});
 const response=await fetch(publicOrigin+"media/"+kind+"/"+id,{redirect:"error",signal:AbortSignal.timeout(15000)});
 return new Response(response.ok?response.body:null,{status:response.status,headers:{
 "Content-Type":response.headers.get("content-type")||"application/octet-stream",
 "X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store",
 }});
};
