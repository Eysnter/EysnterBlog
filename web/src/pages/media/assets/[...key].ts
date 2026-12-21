import type { APIRoute } from "astro";
import { publicOrigin } from "@utils/sections";
export const prerender = false;
export const GET: APIRoute = async ({params})=>{
 const key=params.key||"";
 if(!/^(site_images|link-images|anime-covers|diaries)\//.test(key)||key.includes("..")||key.includes("\\"))return new Response(null,{status:404});
 const response=await fetch(publicOrigin+"assets/"+key.split("/").map(encodeURIComponent).join("/"),{redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!response.ok)return new Response(null,{status:response.status});
 return new Response(response.body,{headers:{"Content-Type":response.headers.get("content-type")||"application/octet-stream","X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}});
};
