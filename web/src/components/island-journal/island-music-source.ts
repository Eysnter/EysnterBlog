/** A media URL is distinct from a streaming service's song detail page. */
export function islandMediaSource(value?: string): string {
 const raw=String(value||"").trim();
 if(!raw||/^(?:javascript|data|blob):/i.test(raw))return "";
 if(/^https?:\/\//i.test(raw)){
  try{
   const url=new URL(raw);
   if(/(^|\.)music\.163\.com$/i.test(url.hostname)&&/^\/(?:song\/?|playlist\/?|album\/?)$/i.test(url.pathname))return "";
   if(/(^|\.)music\.163\.com$/i.test(url.hostname)&&url.hash.startsWith("#/"))return "";
   if(/(^|\.)y\.qq\.com$/i.test(url.hostname)&&/songDetail|\/song\//i.test(url.pathname))return "";
   if(/(^|\.)spotify\.com$/i.test(url.hostname)||/(^|\.)youtube\.com$/i.test(url.hostname)||/(^|\.)youtu\.be$/i.test(url.hostname))return "";
   return raw;
  }catch{return "";}
 }
 if(raw.startsWith("//"))return "";
 if(raw.startsWith("/"))return raw;
 if(/^[^:/]+\//.test(raw))return "/"+raw.replace(/^\.\//,"");
 return "";
}
export function islandTrackSource(track:{src?:string;url?:string}):string{
 return islandMediaSource(track.src)||islandMediaSource(track.url);
}
