/** The worker receives only draft body and public image policy, never login data. */
export interface ArticleMarkdownRenderOptions { publicOrigin:string;allowPublicImages?:boolean;allowExternalLinks?:boolean;allowOwnedImages?:boolean;approvedImageOrigins?:string[];deferImageLoads?:boolean }
export interface ArticleMarkdownRequest {
  seq:number;
  markdown:string;
  options:ArticleMarkdownRenderOptions;
}
export interface ArticleMarkdownReply {
  seq:number;
  html:string;
  truncated:boolean;
  error?:boolean;
}
/** Shared options for the browser sanitizer and regression fixture. */
export const articlePreviewSanitizerOptions={
 USE_PROFILES:{html:true,mathMl:true,svg:true,svgFilters:false},
 FORBID_TAGS:['script','style','iframe','frame','object','embed','applet','base','meta','link','form','button','textarea','select','video','audio','source','picture'],
 FORBID_ATTR:['srcset','poster','formaction','action','autofocus'],
 ADD_ATTR:['target','rel','referrerpolicy','loading','decoding','aria-disabled','disabled','checked','open','data-preview-language','data-admonition'],
 ALLOW_DATA_ATTR:true,
 SANITIZE_DOM:true,
};

/** Author inline formatting only. Generated KaTeX styles have their own local
 * rendering path; no arbitrary user CSS is admitted by this validator. */
const inlineColors=new Set('transparent currentcolor black silver gray grey white maroon red purple fuchsia green lime olive yellow navy blue teal aqua orange aliceblue antiquewhite aquamarine azure beige bisque blanchedalmond blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgrey darkgreen darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen gainsboro ghostwhite gold goldenrod greenyellow honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgrey lightgreen lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow limegreen linen magenta mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite oldlace olivedrab orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue rebeccapurple rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna skyblue slateblue slategray slategrey snow springgreen steelblue tan thistle tomato turquoise violet wheat whitesmoke yellowgreen'.split(' '));
const inlineNumber=/^(?:\d{1,3}(?:\.\d{1,3})?|\.\d{1,3})$/;
function boundedNumber(value:string,max:number,min=0){return inlineNumber.test(value)&&Number(value)>=min&&Number(value)<=max}
function channel(value:string){return value.endsWith('%')?boundedNumber(value.slice(0,-1),100):boundedNumber(value,255)}
function alpha(value:string){return value.endsWith('%')?boundedNumber(value.slice(0,-1),100):boundedNumber(value,1)}
function inlineColor(value:string):boolean{
 if(inlineColors.has(value)||/^#(?:[a-f0-9]{3}|[a-f0-9]{4}|[a-f0-9]{6}|[a-f0-9]{8})$/.test(value))return true;
 const m=value.match(/^(rgb|rgba)\(([0-9.,% /]+)\)$/);if(!m)return false;
 const body=m[2].trim();
 if(body.includes(',')){const xs=body.split(',').map(x=>x.trim());return xs.length===(m[1]==='rgba'?4:3)&&xs.slice(0,3).every(channel)&&(xs.length===3||alpha(xs[3]));}
 const split=body.split('/').map(x=>x.trim());if(split.length>2)return false;const xs=split[0].split(/ +/);return xs.length===3&&xs.every(channel)&&(split.length===1||alpha(split[1]));
}
function inlineLength(v:string,limits:Record<string,number>,mins:Record<string,number>={}){
 if(v==='0'&&!Object.keys(mins).length)return true;
 const m=v.match(/^((?:\d{1,3}(?:\.\d{1,3})?|\.\d{1,3}))(px|rem|em|%)$/);
 return !!m&&Object.hasOwn(limits,m[2])&&boundedNumber(m[1],limits[m[2]],mins[m[2]]??0);
}
function lengths(v:string,limits:Record<string,number>){const xs=v.split(/ +/);return xs.length>=1&&xs.length<=4&&xs.every(x=>inlineLength(x,limits))}
function decorationLine(v:string){const xs=v.split(/ +/);return v==='none'||xs.length>0&&xs.length<=3&&new Set(xs).size===xs.length&&xs.every(x=>['underline','line-through','overline'].includes(x));}
const decorationStyles=new Set(['solid','double','dotted','dashed','wavy']);
function decorationShorthand(value:string){
 const tokens=value.match(/rgba?\([^()]*\)|[^ ]+/g);if(!tokens||tokens.join(' ')!==value)return false;
 const lines:string[]=[];let style=false,color=false,thickness=false;
 for(const token of tokens){
  if(['none','underline','line-through','overline'].includes(token)){lines.push(token);continue}
  if(decorationStyles.has(token)&&!style){style=true;continue}
  if(inlineColor(token)&&!color){color=true;continue}
  if(!thickness&&(['auto','from-font'].includes(token)||inlineLength(token,{px:8,rem:.5,em:.5,'%':50}))){thickness=true;continue}
  return false;
 }
 return decorationLine(lines.join(' '));
}
/** Validates the entire style attribute; canonical formatting only, never partial CSS. */
export function sanitizeInlineSpanStyle(raw:string):string|null{
 if(typeof raw!=='string'||!raw.trim()||raw.length>800||/[\u0000-\u001f\\@!{}<>]/.test(raw)||/\/\*|\*\//.test(raw))return null;
 const result=new Map<string,string>();
 for(const declaration of raw.split(';')){
  if(!declaration.trim())continue;
  const match=declaration.match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);if(!match)return null;
  let key=match[1].toLowerCase(),value=match[2].toLowerCase().replace(/ +/g,' ').trim();if(!value||result.size>=16)return null;
  if(key==='background')key='background-color';
  let allowed=false;
  switch(key){
   case 'color':case 'background-color':case 'text-decoration-color':allowed=inlineColor(value);break;
   case 'font-weight':allowed=/^(?:[1-9]00|normal|bold|bolder|lighter)$/.test(value);break;
   case 'font-style':allowed=/^(?:normal|italic|oblique)$/.test(value);break;
   case 'font-size':allowed=inlineLength(value,{px:48,em:3,rem:3,'%':300},{px:8,em:.5,rem:.5,'%':50});break;
   case 'padding':allowed=lengths(value,{px:48,em:2,rem:2,'%':10});break;
   case 'border-radius':allowed=lengths(value,{px:64,em:4,rem:4,'%':100});break;
   case 'text-decoration-line':allowed=decorationLine(value);break;
   case 'text-decoration':allowed=decorationShorthand(value);break;
   case 'text-decoration-style':allowed=decorationStyles.has(value);break;
   case 'text-decoration-thickness':allowed=['auto','from-font'].includes(value)||inlineLength(value,{px:8,rem:.5,em:.5,'%':50});break;
   case 'text-underline-offset':allowed=value==='auto'||inlineLength(value,{px:12,rem:.75,em:.75,'%':75});break;
  }
  if(!allowed)return null;result.set(key,value);
 }
 return result.size?[...result].map(([k,v])=>k+':'+v).join(';'):null;
}

export type ArticlePreviewImageKind='owned'|'local'|'third-party';
export interface ArticlePreviewImage {url:string;kind:ArticlePreviewImageKind}
const OWNED_IMAGE_ORIGIN='https://img.eysnter.cn';
/** Reject IP literals, local/special-use names, common public-IP-to-local DNS
 * services and non-default ports. Client validation is not a DNS resolver;
 * explicit approvals must only be issued for public DNS origins. */
export function approvedArticleImageOrigin(raw:string):string|null{
 try{const u=new URL(raw);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash)return null;
  const h=u.hostname.toLowerCase();if(h.endsWith('.')||! /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h))return null;
  const blocked=['localhost','local','localdomain','lan','home','home.arpa','internal','intranet','corp','test','invalid','example','onion','arpa','nip.io','sslip.io','xip.io','localtest.me','lvh.me','vcap.me','localhost.direct','traefik.me','127.0.0.1'];
  if(blocked.some(s=>h===s||h.endsWith('.'+s))||/(?:^|[.\-])(?:127[.\-]0[.\-]0[.\-]1|192[.\-]168|169[.\-]254|10[.\-]0[.\-]0)(?:[.\-]|$)/.test(h))return null;
  return u.origin;
 }catch{return null}
}
export function approvedArticleImageOrigins(origins:readonly string[]|undefined){return [...new Set((origins??[]).slice(0,24).map(approvedArticleImageOrigin).filter((v):v is string=>!!v))]}
function normalizedPublicImageOrigin(raw:string){
 try{const u=new URL(raw);if(u.origin===raw&&(u.origin==='https://blog.eysnter.cn'||u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.port==='13471'))return u.origin}catch{}
 return 'https://blog.eysnter.cn';
}
export function resolveArticlePreviewImage(raw:string,options:ArticleMarkdownRenderOptions):ArticlePreviewImage|null{
 if(typeof raw!=='string'||!raw||raw.length>1600||/[\u0000-\u0020\u007f\\]/.test(raw)||/%(?:25|2e|2f|5c|0[0-9a-f]|7f)/i.test(raw)||raw.includes('..'))return null;
 const origin=normalizedPublicImageOrigin(options.publicOrigin);
 try{const u=new URL(raw,origin+'/');if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname==='/')return null;
  if(options.allowOwnedImages===true&&u.origin===OWNED_IMAGE_ORIGIN)return {url:u.href,kind:'owned'};
  if(options.allowPublicImages===true){
   let path=u.pathname;const localPreview=origin.startsWith('http://'),localHosts=u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname);
   const ownBlog=localPreview&&u.origin==='https://blog.eysnter.cn';
   if(u.origin===origin||localPreview&&localHosts&&u.port==='13471'||ownBlog||localPreview&&localHosts&&u.port==='18001'&&path.startsWith('/api/v1/proxy/oss/')){
    if(path.startsWith('/api/v1/proxy/oss/')){const key=path.slice('/api/v1/proxy/oss/'.length);if(!/^(site_images|link-images|anime-covers|diaries)\//.test(key))return null;path='/media/assets/'+key.replace(/\/$/,'')+'/';}
    const bare=path.replace(/\/$/,'');
    if(!/^\/(?:_astro|assets|images|static|uploads|media\/assets)\/[A-Za-z0-9_%./\-~]+$/.test(bare)||! /\.(?:png|jpe?g|gif|webp|avif|bmp|svg|ico)$/i.test(bare))return null;
    if(bare.startsWith('/media/assets/')&&!/^\/media\/assets\/(?:site_images|link-images|anime-covers|diaries)\//.test(bare))return null;
    return {url:origin+path,kind:'local'};
   }
  }
  if(!/^https?:\/\//i.test(raw)||!approvedArticleImageOrigin(u.origin)||!approvedArticleImageOrigins(options.approvedImageOrigins).includes(u.origin))return null;
  return {url:u.href,kind:'third-party'};
 }catch{return null}
}