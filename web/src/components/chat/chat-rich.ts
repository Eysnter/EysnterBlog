import MarkdownIt from "markdown-it";
const md=new MarkdownIt({html:false,linkify:true,breaks:true,typographer:false});
md.disable("image");
const defaultLink=md.renderer.rules.link_open;
md.renderer.rules.link_open=(tokens,idx,options,env,self)=>{
 const t=tokens[idx],href=t.attrGet("href")||"";
 if(!safeChatLink(String(href)))t.attrSet("href","#");
 t.attrSet("target","_blank");t.attrSet("rel","nofollow noopener noreferrer");
 return defaultLink?defaultLink(tokens,idx,options,env,self):self.renderToken(tokens,idx,options);
};
export function safeChatLink(url:string){return !/[\u0000-\u001f\\]/.test(url)&&(/^https?:\/\/[^/\s]/i.test(url)||/^\/(?!\/)/.test(url)||/^#[\w-]+$/.test(url));}
export function renderChatMarkdown(value:string){return md.render(value.slice(0,12000));}
export type ChatShare={kind:"article"|"music"|"moment"|"friend"|"circle",title:string,url:string,description?:string};
export const SHARE_TAG="[EYS:share] ";
export function parseChatShare(value:string):ChatShare|null{
 if(!value.startsWith(SHARE_TAG)||value.length>3500)return null;
 try{const data=JSON.parse(value.slice(SHARE_TAG.length));if(!["article","music","moment","friend","circle"].includes(data.kind)||typeof data.title!=="string"||!data.title.trim()||data.title.length>120||typeof data.url!=="string"||!/^\/(?!\/)/.test(data.url)||!safeChatLink(data.url)||data.url.length>500||data.description&&typeof data.description!=="string")return null;
 if(data.url.includes("?")||/%(?:2e|2f|5c|00)/i.test(data.url)||/(?:^|\/)\.{1,2}(?:\/|$)/.test(data.url))return null;const normalized=new URL(data.url,"https://chat.invalid");if(normalized.origin!=="https://chat.invalid"||normalized.search)return null;const path=normalized.pathname.replace(/^\/zh(?=\/)/,"");
 if(data.kind==="article"&&!/^\/(?:posts|articles)\//.test(path))return null;
 if(data.kind==="music"&&!/^\/(?:music|music-room)(?:\/|$)/.test(path))return null;
 if(data.kind==="moment"&&!/^\/(?:moments|moment)(?:\/|$)/.test(path))return null;
 if(data.kind==="friend"&&!/^\/(?:friends|friend)(?:\/|$)/.test(path))return null;
 if(data.kind==="circle"&&!/^\/circle(?:\/|$)/.test(path))return null;
 return {kind:data.kind,title:data.title,url:data.url,description:data.description?.slice(0,200)}}catch{return null}
}

