/** Runtime override for isolated local test or the same-site HTTPS websocket.
 * Never copy a visitor-supplied token/query into this address. */
const loopback=(host:string)=>["127.0.0.1","localhost","[::1]"].includes(host);
function cleanHttpsOrigin(value?:string):URL|undefined{
 if(!value)return undefined;
 try{const u=new URL(value);if(u.protocol==="https:"&&u.pathname==="/"&&!u.search&&!u.hash&&!u.username&&!u.password)return u;}catch{}
 return undefined;
}
/** Owner handoff accepts only one exact deployment origin. For loopback, the
 * incoming raw Host must match the normalized server port, preserving whether
 * the browser used localhost or 127.0.0.1. No query/header-selected remote host. */
export function chatAdminOrigin(page:URL,rawHost:string|null,publicOrigin?:string,adminOverride?:string):string{
 const publicHTTPS=cleanHttpsOrigin(publicOrigin);
 if(!publicHTTPS&&page.protocol==="http:"&&loopback(page.hostname)){
  if(rawHost&&/^(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]{1,5})?$/.test(rawHost)){
   const host=new URL("http://"+rawHost);
   if(loopback(host.hostname)&&host.port===page.port)return "http://"+host.hostname+":15173";
  }else if(!rawHost)return "http://"+page.hostname+":15173";
 }
 return cleanHttpsOrigin(adminOverride)?.origin||"https://admin.eysnter.cn";
}
export function chatSocketUrl(page:URL,override?:string,publicOrigin?:string):string{
 // In a production TLS ingress Astro can normalise Request.url to localhost.
 // The deployment's trusted public origin selects WSS; never infer it from
 // arbitrary Host / X-Forwarded-* headers.
 page=cleanHttpsOrigin(publicOrigin)??page;
 const local=loopback(page.hostname)&&page.protocol==="http:";
 const fallback=local?"ws://127.0.0.1:18001/public/chat/ws":"/api/chat/ws";
 if(!override)return fallback;
 if(override==="/api/chat/ws")return override;
 try{
  const u=new URL(override);
  if(u.username||u.password||u.search||u.hash)return fallback;
  if(local&&loopback(u.hostname)&&["ws:","wss:"].includes(u.protocol)&&u.pathname==="/public/chat/ws")return u.href;
  if(u.protocol==="wss:"&&u.host===page.host&&u.pathname==="/api/chat/ws")return u.href;
 }catch{}
 return fallback;
}
