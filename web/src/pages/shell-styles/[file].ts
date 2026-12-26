import type { APIRoute } from "astro";
import {serveWorkbenchStylesheet} from "../../utils/appearance-preview-fonts";
export const prerender=false;
const deliver:APIRoute=({request,url})=>serveWorkbenchStylesheet(url.pathname,request.method)??new Response("Not found",{status:404,headers:{"Cache-Control":"no-store"}});
export const GET=deliver;
export const HEAD=deliver;