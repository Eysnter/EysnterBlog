import type { APIRoute } from "astro";
import { randomBytes } from "node:crypto";

export const prerender = false;

const HOSTS = new Set(["127.0.0.1", "localhost"]);
const LOCAL_ADDRESS = /^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/;
const noStore = {
 "Cache-Control": "private, no-store, max-age=0",
 "Content-Type": "text/html; charset=utf-8",
 "X-Content-Type-Options": "nosniff",
 "X-Robots-Tag": "noindex, nofollow",
 "Referrer-Policy": "no-referrer",
};
const IMAGE_PATHS = ["_astro", "assets", "images", "media/assets", "uploads", "static", "wallpapers", "banner", "banners"];
const STYLE_PATHS = ["_astro", "shell-styles"];
const FONT_PATHS = ["_astro", "fonts", "assets", "media/assets"];
const sources = (origin: string, paths: string[]) => paths.map(path => origin + "/" + path + "/");

// One static broker. Its only input is the trusted admin's already-sanitized
// public template, over postMessage. Article text is never sent to this route.
function broker(parentOrigin: string, frontOrigin: string, nonce: string): string {
 return `(()=>{"use strict";
 const parentOrigin=${JSON.stringify(parentOrigin)},frontOrigin=${JSON.stringify(frontOrigin)},nonce=${JSON.stringify(nonce)};
 const imagePaths=${JSON.stringify(sources(frontOrigin, IMAGE_PATHS))},stylePaths=${JSON.stringify(sources(frontOrigin, STYLE_PATHS))},fontPaths=${JSON.stringify(sources(frontOrigin, FONT_PATHS))};
 let installed=false;
 const singleton=(list,value)=>Array.isArray(list)&&list.length===1&&list[0]===value;
 const explicitHttps=value=>{
  try{
   const u=new URL(value);
   if(u.protocol!=="https:"||u.origin!==value||u.username||u.password||u.port||u.search||u.hash)return false;
   const h=u.hostname.toLowerCase();
   const blocked=["localhost","local","localdomain","lan","home","home.arpa","internal","intranet","corp","test","invalid","example","onion","arpa","nip.io","sslip.io","xip.io","localtest.me","lvh.me","vcap.me","localhost.direct","traefik.me"];
   return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$/.test(h)&&!blocked.some(s=>h===s||h.endsWith("."+s))&&!/(?:^|[.\\-])(?:127[.\\-]0[.\\-]0[.\\-]1|192[.\\-]168|169[.\\-]254|10[.\\-]0[.\\-]0)(?:[.\\-]|$)/.test(h);
  }catch{return false}
 };
 const noSource=(list,allowed)=>Array.isArray(list)&&list.length>0&&(
  singleton(list,"'none'")||(!list.includes("'none'")&&list.every(allowed))
 );
 function checkPolicy(raw){
  const directives=new Map();
  for(const declaration of raw.split(";")){
   const tokens=declaration.trim().split(/\\s+/).filter(Boolean);if(!tokens.length)continue;
   const name=tokens.shift().toLowerCase();
   if(directives.has(name)||!["default-src","script-src","script-src-attr","connect-src","frame-src","object-src","form-action","base-uri","img-src","font-src","style-src","media-src","worker-src"].includes(name))return false;
   directives.set(name,tokens);
  }
  for(const name of ["default-src","script-src-attr","frame-src","form-action"])if(!singleton(directives.get(name),"'none'"))return false;
  for(const name of ["object-src","media-src","worker-src"])if(directives.has(name)&&!singleton(directives.get(name),"'none'"))return false;
  if(!singleton(directives.get("script-src"),"'nonce-"+nonce+"'"))return false;
  if(!(singleton(directives.get("base-uri"),"'none'")||singleton(directives.get("base-uri"),frontOrigin)))return false;
  return noSource(directives.get("style-src"),x=>x==="'unsafe-inline'"||stylePaths.includes(x))&&
   noSource(directives.get("font-src"),x=>x==="data:"||fontPaths.includes(x))&&
   noSource(directives.get("img-src"),x=>x==="data:"||x==="blob:"||imagePaths.includes(x)||explicitHttps(x))&&
   noSource(directives.get("connect-src"),x=>explicitHttps(x)||imagePaths.includes(x));
 }
 function sameFrontAsset(raw,allowed){
  try{const u=new URL(raw,frontOrigin);return u.origin===frontOrigin&&!u.username&&!u.password&&!u.search&&!u.hash&&allowed.some(prefix=>u.href.startsWith(prefix))}catch{return false}
 }
 function checkDocument(html){
  // Template contents are inert: inspecting rejected content does not execute
  // code, load images, or activate nested browsing contexts.
  if(typeof html!=="string"||html.length>9000000||html.length<100||!/^<!doctype html>\\s*<html\\b/i.test(html))return false;
  const head=html.match(/<head(?:\\s[^>]*)?>([\\s\\S]*?)<\\/head\\s*>/i);
  if(!head||!/^\\s*<meta\\s+charset=(?:"utf-8"|'utf-8'|utf-8)\\s*\\/?>\\s*<meta\\s+http-equiv=(?:"Content-Security-Policy"|'Content-Security-Policy')\\s+content=/i.test(head[1]))return false;
  const t=document.createElement("template");t.innerHTML=html;
  const nodes=t.content.querySelectorAll("*"),meta=Array.from(t.content.querySelectorAll("meta[http-equiv]"));
  if(meta.length!==1||meta[0].getAttribute("http-equiv").toLowerCase()!=="content-security-policy"||!checkPolicy(meta[0].getAttribute("content")||""))return false;
  const scripts=t.content.querySelectorAll("script");
  if(scripts.length!==1||scripts[0].hasAttribute("src")||scripts[0].getAttribute("type")||
      (scripts[0].nonce||scripts[0].getAttribute("nonce"))!==nonce||!scripts[0].textContent.trim())return false;
  const bases=t.content.querySelectorAll("base");
  if(bases.length>1)return false;
  for(const el of nodes){
   const name=el.localName.toLowerCase();
   if(["iframe","frame","frameset","object","embed","portal","fencedframe","template","audio","video","track","canvas","foreignobject","animate","animatetransform","set"].includes(name))return false;
   // The public appearance sanitizer retains inert forms for their design,
   // never active form actions. The response CSP additionally forbids all.
   if(name==="form"&&!el.hasAttribute("inert"))return false;
   if(name==="link"&&(el.getAttribute("rel")!=="stylesheet"||!sameFrontAsset(el.getAttribute("href")||"",stylePaths)))return false;
   if(name==="base"){
    try{const u=new URL(el.getAttribute("href")||"",frontOrigin);if(u.origin!==frontOrigin||u.username||u.password||u.search||u.hash||el.hasAttribute("target"))return false}catch{return false}
   }
   for(const a of el.attributes){
    const k=a.name.toLowerCase();
    if(k.startsWith("on")||["srcdoc","action","formaction","target","ping","download","is","contenteditable"].includes(k))return false;
    if(k==="nonce"&&name!=="script")return false;
    if((k==="href"||k==="xlink:href")&&!["link","base"].includes(name)&&!(name==="use"&&/^#[\\w:.-]+$/.test(a.value)))return false;
    if(k==="src"&&name!=="img")return false;
   }
  }
  return true;
 }
 function receive(e){
  if(installed||e.source!==parent||e.origin!==parentOrigin)return;
  const d=e.data;
  if(!d||d.type!=="workbench-frame:install"||d.version!==1||d.nonce!==nonce||typeof d.channel!=="string"||! /^[a-f0-9]{32,64}$/.test(d.channel))return;
  if(!checkDocument(d.html)){
   parent.postMessage({type:"workbench-frame:rejected",version:1,nonce,channel:d.channel},parentOrigin);
   return;
  }
  installed=true;window.removeEventListener("message",receive);
  document.open();document.write(d.html);document.close();
 }
 window.addEventListener("message",receive);
 parent.postMessage({type:"workbench-frame:ready",version:1,nonce},parentOrigin);
 })()`;
}

export const GET: APIRoute = ({ request, url, clientAddress }) => {
 const headers = new Headers(noStore);
 // Astro's Node adapter may normalize context.url to localhost even when the
 // browser sent 127.0.0.1. Bind CSP and the exact parent origin to the actual
 // direct HTTP Host, never to a forwarding header or arbitrary hostname.
 const host = request.headers.get("host")?.match(/^(127\.0\.0\.1|localhost):(13471|13513)$/);
 // Only the local development frontend (and the isolated staging port).
 // Forwarding headers and credential-bearing requests never bootstrap.
 if (!host || process.env.BLOG_PUBLIC_ORIGIN || url.protocol !== "http:" || !HOSTS.has(url.hostname) ||
     !["13471", "13513"].includes(url.port) || url.search ||
     !LOCAL_ADDRESS.test(clientAddress || "") ||
     ["forwarded","x-forwarded-for","x-forwarded-host","authorization","cookie"].some(name => request.headers.has(name))) {
  return new Response("Not found", { status: 404, headers });
 }
 const frontOrigin = "http://" + host[1] + ":13471";
 const parentOrigin = "http://" + host[1] + ":15173";
 const nonce = randomBytes(24).toString("hex");
 const policy = [
  "default-src 'none'",
  "script-src 'nonce-" + nonce + "'",
  "script-src-attr 'none'",
  "style-src 'unsafe-inline' " + sources(frontOrigin, STYLE_PATHS).join(" "),
  "font-src data: " + sources(frontOrigin, FONT_PATHS).join(" "),
  "img-src https: data: blob: " + sources(frontOrigin, IMAGE_PATHS).join(" "),
  "connect-src https: " + sources(frontOrigin, IMAGE_PATHS).join(" "),
  "frame-src 'none'", "child-src 'none'", "object-src 'none'", "form-action 'none'",
  "base-uri " + frontOrigin, "media-src 'none'", "worker-src 'none'",
  "frame-ancestors " + parentOrigin,
 ].join("; ");
 headers.set("Content-Security-Policy", policy);
 return new Response('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>本地预览</title></head><body><script nonce="' + nonce + '">' + broker(parentOrigin, frontOrigin, nonce) + '</script></body></html>', { headers });
};
