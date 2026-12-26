import type { APIRoute } from "astro";
import { handleChatProxy } from "@utils/chat-proxy";
export const prerender=false;
export const ALL:APIRoute=({request,params})=>handleChatProxy(request,params.path,process.env.BLOG_API_ORIGIN||"http://127.0.0.1:18001",fetch,process.env.BLOG_PUBLIC_ORIGIN);
