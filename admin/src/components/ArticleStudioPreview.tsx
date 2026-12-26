import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useWidgetStudioPublicPreview,type WidgetStudioPublicData} from '../utils/widgetStudioPublicPreview';
import {useArticleMarkdownMarkup} from '../utils/useArticleMarkdownMarkup';
import {useArticleMermaidDiagrams} from '../utils/articleMermaidSandbox';
import {articleStudioMermaidReceiver,articleStudioMermaidCss} from './articleStudioMermaidReceiver';
import {safePreviewDocument,previewOrigin} from '../utils/appearanceLiveDocument';
import {trustedPreviewOrigin} from '../utils/previewOriginPolicy';
import {mountWorkbenchFrame,usePreferTrustedWorkbenchFrame} from '../utils/opaqueFrameViewport';
import {approvedArticleImageOrigins,resolveArticlePreviewImage} from '../utils/articleMarkdownPreviewProtocol';

import {articleStudioTocCss,articleStudioTocReceiver} from './articleStudioToc';
import {articleStudioAdvancedReceiver} from './articleStudioAdvancedReceiver';
import nativeMarkdownCss from './articleStudioNativeMarkdown.css?raw';
import {articleCodeHighlightCss} from '../utils/articleCodeHighlight';
import {articleStudioImageReceiver} from './articleStudioImageReceiver';
import {articleStudioScrollSyncReceiver} from './articleStudioScrollSync';
import {articleReadingStats} from '../utils/articleReadingStats';
import {articleStudioSeedAppearance,useArticleStudioAdminPalette} from './articleStudioAdminPalette';
import './ArticleStudioPreview.css';

type Device='desktop'|'tablet'|'mobile';
type Theme='light'|'dark';
type Zoom='fit'|'device'|'1';
export interface ArticleStudioPreviewProps{
 title:string;body:string;description?:string;category?:string;tags?:string[];date?:string;cover?:string;showCover?:boolean;
 device?:Device;theme?:Theme;followAdminTheme?:boolean;zoom?:Zoom;previewWidth?:number;approvedImageOrigins?:string[];appearance?:unknown;active?:boolean;onSaveShortcut?:()=>void;onEscapeShortcut?:()=>void;syncEnabled?:boolean;syncTarget?:{line:number;sequence:number};onSyncLocation?:(line:number)=>void;tocOpen?:boolean;onTocOpenChange?:(open:boolean)=>void;onTocNavigate?:(line:number)=>void;
}
type PublicRecord=Record<string,unknown>;
const record=(v:unknown):PublicRecord=>v&&typeof v==='object'&&!Array.isArray(v)?v as PublicRecord:{};
const widths={desktop:1440,tablet:820,mobile:390};
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(18)),v=>v.toString(16).padStart(2,'0')).join('');
const text=(v:unknown,n=1000)=>typeof v==='string'?v.slice(0,n):'';
const trusted=()=>trustedPreviewOrigin(location.origin);
const credentialless=()=>typeof HTMLIFrameElement!=='undefined'&&'credentialless' in HTMLIFrameElement.prototype;
const css='html[data-article-studio-document],html[data-article-studio-document] body{background:var(--page-bg)!important;margin:0!important;min-height:100%!important;overflow:auto!important}.article-studio-main{width:min(100%,var(--page-width,96rem));box-sizing:border-box;margin:auto;padding:clamp(8px,1.4vw,18px);display:block}.article-studio-center{min-width:0;width:100%;max-width:calc(var(--appearance-article-max-width,820px) + 4.5rem);margin-inline:auto}.article-studio-center article{overflow-wrap:anywhere}.article-studio-center [data-article-studio-title]{min-width:0;overflow-wrap:anywhere}.article-studio-center [data-article-studio-meta]{overflow-wrap:anywhere}.article-studio-center [data-article-studio-body]{min-width:0;overflow-wrap:anywhere}.article-studio-center [data-article-studio-body] .md-preview-code,.article-studio-center [data-article-studio-body] .md-preview-table-scroll{overflow-x:auto;max-width:100%}.article-studio-center [data-article-studio-body] .md-preview-code{background:var(--surface-container-low);color:var(--on-surface,#273042)!important;border:1px solid var(--outline-variant);border-radius:10px;padding:1em}.article-studio-center [data-article-studio-body] .md-preview-code code{color:inherit!important;background:none!important;white-space:pre;font-family:var(--font-mono,monospace)!important}.article-studio-center [data-article-studio-body] .md-preview-code code *{white-space:pre;font-family:inherit}.article-studio-center [data-article-studio-body] .md-preview-code::before{content:attr(data-preview-language);display:block;color:var(--on-surface-variant,#555c6a);font-size:.75em;font-weight:600;margin-bottom:.5em}.article-studio-center [data-article-studio-body] .md-preview-image-placeholder{display:inline-block;background:var(--surface-container-low);border:1px dashed var(--outline-variant);border-radius:8px;padding:.45em .7em;color:var(--on-surface-variant)}.article-studio-center [data-article-studio-body] .md-preview-image-retry,.article-studio-center [data-article-studio-cover] .md-preview-image-retry{margin-inline-start:.55rem;border:1px solid var(--outline-variant);border-radius:7px;background:transparent;color:var(--primary,#775b92);font:inherit;padding:3px 7px;cursor:pointer;min-height:28px}@media(pointer:coarse),(max-width:600px){.article-studio-center .md-preview-image-retry{min-height:44px}}.article-studio-center [data-article-studio-body] .md-preview-admonition-heading{display:flex!important;align-items:center;gap:var(--m3e-space-3,.75em);min-width:0;word-break:normal;overflow-wrap:break-word;color:var(--m3-admonition-accent);font:var(--m3e-type-title-medium)}.article-studio-center [data-article-studio-body] .md-preview-admonition-heading::before{content:"";display:block;width:var(--m3e-space-2,.5em);height:var(--m3e-space-2,.5em);flex:0 0 var(--m3e-space-2,.5em);border-radius:50%;background:var(--m3-admonition-accent)}.article-studio-cover{padding:1.5rem;text-align:center;background:var(--surface-container-low);color:var(--on-surface-variant);border:1px dashed var(--outline-variant);border-radius:var(--shape-corner-m,12px);margin-bottom:1.5rem}.article-studio-cover[hidden]{display:none!important}.article-studio-cover:has(img){padding:0;border:0;background:transparent}.article-studio-cover img,.article-studio-center [data-article-studio-body] img.md-preview-safe-image{max-width:100%;height:auto;display:block;margin-inline:auto;border-radius:var(--shape-corner-m,12px)}.article-studio-empty{color:var(--on-surface-variant);padding:1.5rem 0}.article-studio-center .post-card article{max-width:var(--appearance-article-max-width,820px);margin-inline:auto}';
const fallbackCss='html{--page-bg:#f1f2f6;--card-bg:#fff;--surface-container-low:#f4f4f6;--outline-variant:#d6d8e0;--on-surface-variant:#555c6a;--primary:#76548e;color:#232936;font:16px/1.75 system-ui,sans-serif}html.dark{--page-bg:#1e2030;--card-bg:#292c3b;--surface-container-low:#353747;--outline-variant:#515569;--on-surface-variant:#c4c8d4;--primary:#cda7e6;color:#eee}.post-card{box-sizing:border-box;background:var(--card-bg);border-radius:16px;padding:clamp(18px,4vw,36px)}h1{font-size:2rem;line-height:1.3}h2{font-size:1.6rem}h3{font-size:1.25rem}h1,h2,h3{overflow-wrap:anywhere}pre{overflow:auto}code{font-family:monospace}table{border-collapse:collapse;max-width:100%}td,th{padding:.35rem;border:1px solid var(--outline-variant)}blockquote{border-left:4px solid var(--primary);padding-left:1rem}';
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function usePublicAppearance(provided:unknown,enabled:boolean){
 const [state,setState]=useState<{done:boolean;value:unknown}>({done:false,value:undefined});
 useEffect(()=>{if(!enabled||provided!==undefined||state.done)return;const controller=new AbortController();let live=true;
   fetch('/api/v1/site-config/public',{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal})
    .then(async r=>{if(!r.ok)throw Error('unavailable');const d=record(await r.json());if(live)setState({done:true,value:d.appearance_settings??{}})})
    .catch(()=>{if(live)setState({done:true,value:{}})});
   return()=>{live=false;controller.abort()};
 },[enabled,provided,state.done]);
 return provided!==undefined?{done:true,value:provided}:state;
}
/** The public seed contains styles and DOM structure only; no draft is inserted until the local receiver runs. */
function template(data:WidgetStudioPublicData|undefined,appearance:unknown,theme:Theme,nonce:string,channel:string,imageOrigins:string[],publicImageOrigin:string,adminPaletteCss=''){
 let actual=Boolean(data?.centerDocument&&trusted()&&credentialless());
 const raw=actual?data!.centerDocument!:'';
 const htmlStart=raw.match(/<html\b[^>]*>/i)?.[0]||'<html class="'+(theme==='dark'?'dark':'')+'">';
 const head=raw.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1]||'';
 const bodyStart=raw.match(/<body\b[^>]*>/i)?.[0]||'<body>';
 const bodyRaw=raw.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1]||'';
 const t=document.createElement('template');t.innerHTML=bodyRaw;
 let article=t.content.querySelector('.post-card article,article.ij-article-sheet,article[data-revision]');
 if(!article){actual=false;t.innerHTML='<main><div class="post-card"><article><div class="text-xs opacity-65"><span></span> <span></span></div><h1><span></span><span></span></h1><p class="mb-6 text-sm opacity-75"></p><div class="prose custom-md markdown-content"></div></article></div></main>';article=t.content.querySelector('article')!}
 const island=article.matches('.ij-article-sheet');
 const card=article.closest('.post-card')??(island?article:article.parentElement!);
 const h=article.querySelector('h1')!,title=h.querySelector('span:last-child')??h;
 title.textContent='';title.setAttribute('data-article-studio-title','');
 const counts=article.querySelector(':scope > div:first-child div:first-child')??article.querySelector(':scope > div:first-child');
 const spans=[...counts?.querySelectorAll('span')??[]];
 const wordSpan=island?spans.find(e=>e.textContent?.includes('字符')):spans[0],readSpan=island?spans.find(e=>e.textContent?.includes('分钟')):spans[1];
 if(island)for(const span of spans)if(span!==wordSpan&&span!==readSpan)span.remove();
 if(wordSpan){wordSpan.textContent='';wordSpan.setAttribute('data-article-studio-words','')}
 if(readSpan){readSpan.textContent='';readSpan.setAttribute('data-article-studio-read','')}
 const metadata=article.querySelector(':scope > p')??document.createElement('p');
 if(!metadata.parentElement)h.after(metadata);metadata.textContent='';metadata.setAttribute('data-article-studio-meta','');
 if(island&&metadata instanceof HTMLElement)metadata.style.cssText='color:var(--ij-ink-soft);font-size:12.5px;font-weight:700;margin:0 0 18px';
 const prose=article.querySelector('.markdown-content,.custom-md')??document.createElement('div');
 if(!prose.parentElement)article.append(prose);
 prose.innerHTML='';prose.classList.add('custom-md','markdown-content');prose.setAttribute('data-article-studio-body','');
 // Drop the seed cover, seed-only outdated status, and sample article-specific
 // recommendation text. Keep share and copyright structure, but clear seed title/date.
 for(const child of [...article.children]){
  if(child===h||child===metadata||child===prose||child===article.firstElementChild)continue;
  if(child.className?.toString().includes('license-block-bg')||(island&&child.textContent?.includes('许可协议：')&&child.querySelector(':scope > strong'))){
   const licenseTitle=child.querySelector(island?':scope > strong':'div:first-child');
   if(licenseTitle){licenseTitle.setAttribute('data-article-studio-license-title','');licenseTitle.textContent=''}
   for(const span of child.querySelectorAll('span'))if(/(?:发布|发布时)日期：|发布时间：/.test(span.textContent??'')){span.textContent='发布时间：';span.setAttribute('data-article-studio-license-date','')}
   continue;
  }
  child.remove();
 }
 const cover=document.createElement('div');cover.className='article-studio-cover';cover.setAttribute('data-article-studio-cover','');cover.hidden=true;cover.textContent='封面图 · 草稿图片不会自动联网加载';prose.before(cover);
 const mains=document.createElement('div');mains.className='article-studio-main';
 const center=document.createElement('main');center.className='article-studio-center';center.append(card);
 mains.append(center);
 const content='<style>'+css+articleStudioTocCss+nativeMarkdownCss+articleCodeHighlightCss+articleStudioMermaidCss+(island?'html[data-article-studio-document][data-site-theme="island-journal"]{--page-bg:var(--ij-page-bg);--appearance-article-max-width:var(--ij-article-limit,820px)}':'')+(record(record(appearance).article).showLineNumbers===false?':root{--md-code-line-numbers:none}':'')+(actual?'':fallbackCss)+adminPaletteCss+'</style>'+mains.outerHTML;
 let clean=actual?safePreviewDocument(htmlStart.replace(/>$/,' data-article-studio-document="true">')+'<head>'+head+'</head>'+bodyStart+content+'</body></html>','/'):'<!doctype html><html data-article-studio-document="true" class="'+(theme==='dark'?'dark':'')+'"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; connect-src \'none\'; style-src \'unsafe-inline\'; img-src \'none\'; font-src \'none\'; frame-src \'none\'; form-action \'none\'; base-uri \'none\';"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'+content+'</body></html>';
 // Exact author-provided draft strings are sent by postMessage only, never in this document or its URLs.
 const tocAppearance=record(record(appearance).article);
 const tocCfg={style:tocAppearance.tocStyle==="shirone"?"shirone":"tree",depth:typeof tocAppearance.tocDepth==="number"?Math.min(6,Math.max(1,Math.round(tocAppearance.tocDepth))):6,badge:["number","dot","minimal"].includes(String(tocAppearance.tocBadgeStyle))?String(tocAppearance.tocBadgeStyle):"layered",expand:["first","collapsed"].includes(String(tocAppearance.tocDefaultExpand))?String(tocAppearance.tocDefaultExpand):"all",autoExpand:tocAppearance.tocAutoExpand!==false,toolbar:tocAppearance.tocShowToolbar!==false};
 const script=receiver(nonce,channel,location.origin,tocCfg,imageOrigins,publicImageOrigin);
 const localImgSources=["_astro","assets","images","static","uploads","media/assets"].map(path=>publicImageOrigin+"/"+path+"/").join(" ");
 clean=clean.replace(/img-src [^;]*;/,match=>match.replace("'none'","").replace(/;$/," https://img.eysnter.cn blob: "+localImgSources+" "+imageOrigins.filter(v=>v.startsWith("https://")).join(" ")+";"));
 if(imageOrigins.length)clean=clean.replace("connect-src 'none';","connect-src "+imageOrigins.join(" ")+";");
 clean=clean.replace("script-src 'none';","script-src 'nonce-"+nonce+"'; script-src-attr 'none';");
 return {html:clean.replace('</body>',script+'</body>'),actual};
}
/** Small trusted nonce program; no external script or evaluation. All incoming data
 * uses textContent and a strictly bounded inert template with all resource URLs removed. */
function receiver(nonce:string,channel:string,origin:string,tocCfg:Record<string,unknown>,imageOrigins:string[],publicImageOrigin:string){
 const code='(()=>{const channel='+JSON.stringify(channel)+',origin='+JSON.stringify(origin)+';const tocCfg='+JSON.stringify(tocCfg)+';const imageOrigins='+JSON.stringify(imageOrigins)+',publicImageOrigin='+JSON.stringify(publicImageOrigin)+',credentiallessSupported='+JSON.stringify(credentialless())+';'+articleStudioTocReceiver+';'+articleStudioImageReceiver+';'+articleStudioAdvancedReceiver+';'+articleStudioMermaidReceiver+';const q=s=>document.querySelector(s);let last=0;const send=(type,extra={})=>parent.postMessage({type,channel,...extra},origin);'+articleStudioScrollSyncReceiver+';const text=(el,v)=>{if(el)el.textContent=v};function safeStyle(e,v){if(v.length>2048||["url","expression","@"].some(x=>v.toLowerCase().includes(x))||v.includes(String.fromCharCode(92)))return false;const inline=e.tagName==="SPAN"&&e.classList.contains("md-preview-inline-span");return v.split(";").filter(p=>p.trim()).every(p=>{const i=p.indexOf(":");if(i<0)return false;const k=p.slice(0,i).trim().toLowerCase(),x=p.slice(i+1).trim().toLowerCase();if(inline)return /^(color|background-color|font-weight|font-style|font-size|padding|border-radius|text-decoration|text-decoration-line|text-decoration-style|text-decoration-color|text-decoration-thickness|text-underline-offset)$/.test(k)&&/^[a-z0-9#.,% +\\-]+$/.test(x.replace(/rgba?\\([0-9.,% /]+\\)/g,"rgb"));return /^(height|width|min-width|max-width|min-height|max-height|vertical-align|top|left|right|bottom|margin(-top|-right|-bottom|-left)?|padding(-top|-right|-bottom|-left)?|font-size|line-height|border-(top|bottom)-width|color|background-color|text-align)$/.test(k)&&/^(?:[-+]?\\d*\\.?\\d+(?:px|em|rem|ex|%|pt)?|[a-z]+|#[0-9a-f]{3,8}|rgba?\\([\\d.,% ]+\\))$/.test(x)})}function apply(d){if(!Number.isSafeInteger(d.seq)||d.seq<=last||typeof d.html!=="string"||d.html.length>4000000||typeof d.title!=="string"||d.title.length>1000||typeof d.meta!=="string"||d.meta.length>2000||typeof d.date!=="string"||d.date.length>100||typeof d.description!=="string"||d.description.length>2000||!Number.isSafeInteger(d.words)||d.words<0||!Number.isSafeInteger(d.minutes)||d.minutes<1||typeof d.cover!=="boolean")return;last=d.seq;const top=scrollY,left=scrollX;const body=q("[data-article-studio-body]");if(!body)return;text(q("[data-article-studio-title]"),d.title||"未命名文章");text(q("[data-article-studio-meta]"),d.meta);text(q("[data-article-studio-license-title]"),d.title||"未命名文章");text(q("[data-article-studio-license-date]"),"发布时间："+(d.date||"待发布"));text(q("[data-article-studio-words]"),"📝 "+d.words+" 字符");text(q("[data-article-studio-read]"),"⏱ "+d.minutes+" 分钟");const cover=q("[data-article-studio-cover]");if(cover){cover.hidden=!d.cover;const coverUrl=typeof d.coverImage==="string"?d.coverImage:"";const safe=d.cover&&safeDraftImage(coverUrl);const coverKey=String(d.cover)+":"+coverUrl;if(cover.dataset.lastCover!==coverKey){cover.dataset.lastCover=coverKey;cover.replaceChildren();if(safe){const img=document.createElement("img");img.alt="文章封面";img.className="md-preview-safe-image";cover.append(img);startDraftImage(img,safe)}else cover.textContent="封面图 · 图片未批准或不可安全加载"}}body.setAttribute("aria-label",d.description?"文章正文；摘要："+d.description:"文章正文");const changed=body.dataset.patchId!==d.markupId;if(changed){syncBeforePatch();const t=document.createElement("template");t.innerHTML=d.html;for(const e of t.content.querySelectorAll("script,style,link,meta,base,iframe,frame,object,embed,portal,image,use,foreignObject,animate,animateTransform,set,video,audio,source,picture,form"))e.remove();for(const e of t.content.querySelectorAll("*"))for(const a of [...e.attributes]){const k=a.name.toLowerCase();if((k==="data-source-start"||k==="data-source-end")&&(!/^[1-9][0-9]{0,6}$/.test(a.value)||Number(a.value)>1000000)||k.startsWith("on")||/^(src|srcdoc|srcset|href|xlink:href|action|formaction|target|ping|poster|background|nonce|download|contenteditable|form|is)$/.test(k)||k==="style"&&!safeStyle(e,a.value))e.removeAttribute(a.name)}sanitizeAdvancedControls(t.content);const advancedState=saveAdvancedState(body);disposeMermaidPreviewImages();body.replaceChildren(t.content);restoreAdvancedState(body,advancedState);activateDraftImages(body);attachMermaidPreviewImages(body,d.mermaids);if(!d.html){const p=document.createElement("p");p.className="article-studio-empty";p.textContent=d.error?"暂时无法排版正文":"开始编写正文即可看到预览。";body.append(p)}body.dataset.patchId=d.markupId;renderToc(body);}window.scrollTo(left,top);if(changed)syncAfterPatch();send("article-studio:applied",{seq:last})}window.addEventListener("message",e=>{const d=e.data;if(e.source===parent&&e.origin===origin&&d&&d.channel===channel){if(d.type==="article-studio:patch")apply(d);else if(d.type==="article-studio:sync-target")syncTarget(d);else if(d.type==="article-studio:toc-target"&&typeof d.open==="boolean")setTocOpen(d.open,false,false)}});window.addEventListener("keydown",e=>{if(e.isTrusted&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"){e.preventDefault();send("article-studio:save-shortcut")}else if(e.isTrusted&&e.key==="Escape"){if(tocOpen){e.preventDefault();setTocOpen(false,true)}else send("article-studio:escape-shortcut")}});send("article-studio:ready")})()';
 return '<script nonce="'+esc(nonce)+'">'+code+'</script>';
}

export default function ArticleStudioPreview({title,body,description='',category='',tags=[],date='',cover='',showCover=true,device='desktop',theme,followAdminTheme=true,zoom='fit',previewWidth=0,approvedImageOrigins,appearance,active=true,onSaveShortcut,onEscapeShortcut,syncEnabled=false,syncTarget,onSyncLocation,tocOpen,onTocOpenChange,onTocNavigate}:ArticleStudioPreviewProps){
 const [started,setStarted]=useState(active);useEffect(()=>{if(active)setStarted(true)},[active]);
 const wantsTrusted=usePreferTrustedWorkbenchFrame();
 const publicConfig=usePublicAppearance(appearance,started);
 const adminPalette=useArticleStudioAdminPalette();
 const configuredTheme=record(record(publicConfig.value).theme).defaultMode;
 const effectiveTheme:Theme=followAdminTheme?adminPalette.theme:theme??(configuredTheme==='light'||configuredTheme==='dark'?configuredTheme:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
 // Editing retains the existing clean article geometry; final preview requests the site's native theme.
 const seedAppearance=useMemo(()=>articleStudioSeedAppearance(publicConfig.value,followAdminTheme),[publicConfig.value,followAdminTheme]);
 const seed=useWidgetStudioPublicPreview('post',seedAppearance,device,started&&publicConfig.done,effectiveTheme,true);
 const adminPaletteCss=followAdminTheme?adminPalette.css:'';
 const imageOriginsKey=JSON.stringify(approvedArticleImageOrigins(approvedImageOrigins));
 const imageOrigins=useMemo(()=>JSON.parse(imageOriginsKey) as string[],[imageOriginsKey]);
 const preferTrusted=wantsTrusted&&imageOrigins.every(origin=>origin.startsWith("https://"));
 const publicImageOrigin=trusted()?previewOrigin():'https://blog.eysnter.cn';
 const markup=useArticleMarkdownMarkup(body,started,imageOrigins);
 const mermaid=useArticleMermaidDiagrams(markup.html,effectiveTheme,started);
 const host=useRef<HTMLDivElement>(null),frame=useRef<HTMLIFrameElement>(null);
 const [box,setBox]=useState({width:700,height:600}),[acknowledged,setAcknowledged]=useState(0);
 useLayoutEffect(()=>{const el=host.current;if(!el)return;const measure=()=>{if(el.clientWidth>0&&el.clientHeight>0)setBox(b=>b.width===el.clientWidth&&b.height===el.clientHeight?b:{width:el.clientWidth,height:el.clientHeight})};measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[]);
 const waitingForSeed=seed.status==='loading'&&!seed.data;
 const doc=useMemo(()=>{if(!started||!publicConfig.done||waitingForSeed)return null;const nonce=random(),channel=random();try{return {...template(seed.data,publicConfig.value,effectiveTheme,nonce,channel,imageOrigins,publicImageOrigin,adminPaletteCss),channel,nonce}}catch{return {...template(undefined,publicConfig.value,effectiveTheme,nonce,channel,imageOrigins,publicImageOrigin,adminPaletteCss),channel,nonce}}},[started,publicConfig.done,publicConfig.value,seed.data,waitingForSeed,effectiveTheme,imageOrigins,publicImageOrigin,preferTrusted,adminPaletteCss]);
 const lastHtml=useRef<string|null>(null),markupSeq=useRef(0),seq=useRef(0);
 if(markup.ready&&lastHtml.current!==markup.html){lastHtml.current=markup.html;markupSeq.current++}
 const meta=[text(date,100),text(category,250),Array.isArray(tags)?tags.slice(0,35).map(t=>text(t,50)).filter(Boolean).join(' / '):''].filter(Boolean).join(' · ');
 const reading=useMemo(()=>articleReadingStats(body),[body]);
 const payload=useMemo(()=>({type:'article-studio:patch',seq:++seq.current,html:(lastHtml.current??'').slice(0,4_000_000),markupId:String(markupSeq.current)+(markup.error?":error":":ok")+":"+String(mermaid.version),mermaids:mermaid.results,title:text(title,1000),meta:text(meta,2000),date:text(date,100),description:text(description,2000),words:reading.characters,minutes:reading.minutes,cover:Boolean(showCover&&cover&&record(record(publicConfig.value).layout).globalCoverDisplay!=='hide'),coverImage:resolveArticlePreviewImage(cover,{publicOrigin:publicImageOrigin,allowOwnedImages:true,allowPublicImages:true,approvedImageOrigins:imageOrigins})?.url||"",error:!!markup.error}),[title,meta,date,description,reading,cover,showCover,publicConfig.value,markup.ready,markup.html,markup.error,imageOrigins,publicImageOrigin,mermaid.version]);
 const payloadRef=useRef(payload);payloadRef.current=payload;
 const saveRef=useRef(onSaveShortcut);saveRef.current=onSaveShortcut;const escapeRef=useRef(onEscapeShortcut);escapeRef.current=onEscapeShortcut;
 const syncRef=useRef({syncEnabled,syncTarget,onSyncLocation});syncRef.current={syncEnabled,syncTarget,onSyncLocation};
 const tocRef=useRef({tocOpen,onTocOpenChange,onTocNavigate});tocRef.current={tocOpen,onTocOpenChange,onTocNavigate};
 const loaded=useRef(false);
 const mounted=useRef<ReturnType<typeof mountWorkbenchFrame>|null>(null);
 const send=()=>{if(doc&&loaded.current)mounted.current?.post({...payloadRef.current,channel:doc.channel})};
 const sendToc=()=>{if(doc&&loaded.current&&typeof tocRef.current.tocOpen==="boolean")mounted.current?.post({type:"article-studio:toc-target",channel:doc.channel,open:tocRef.current.tocOpen})};
 const sendSync=()=>{if(doc&&loaded.current){const {syncEnabled:enabled,syncTarget:target}=syncRef.current;mounted.current?.post({type:"article-studio:sync-target",channel:doc.channel,enabled,line:target?.line,sequence:target?.sequence})}};
 useLayoutEffect(()=>{
  const node=frame.current;if(!node||!doc)return;loaded.current=false;setAcknowledged(0);node.setAttribute('credentialless','');
  const mount=mountWorkbenchFrame(node,{html:doc.html,nonce:doc.nonce,channel:doc.channel,preferTrusted,fallback:'srcdoc'});
  mounted.current=mount;
  const receive=(e:MessageEvent)=>{const m=e.data;if(mounted.current!==mount||!mount.matches(e)||!m||m.channel!==doc.channel)return;
   if(m.type==='article-studio:ready'){loaded.current=true;send();sendSync();sendToc()}
   if(m.type==='article-studio:applied'&&m.seq===payloadRef.current.seq)setAcknowledged(m.seq);
   if(m.type==='article-studio:toc-open'&&typeof m.open==='boolean')tocRef.current.onTocOpenChange?.(m.open);
   if(m.type==='article-studio:toc-navigate'&&Number.isSafeInteger(m.line)&&m.line>=1&&m.line<=1000000){if(tocRef.current.onTocNavigate)tocRef.current.onTocNavigate(m.line);else if(syncRef.current.syncEnabled)syncRef.current.onSyncLocation?.(m.line)}
   if(m.type==='article-studio:sync-location'&&syncRef.current.syncEnabled&&Number.isFinite(m.line)&&m.line>=1&&m.line<=1000000)syncRef.current.onSyncLocation?.(m.line);
   if(m.type==='article-studio:save-shortcut')saveRef.current?.();
   if(m.type==='article-studio:escape-shortcut')escapeRef.current?.();
  };
  window.addEventListener('message',receive);return()=>{window.removeEventListener('message',receive);loaded.current=false;if(mounted.current===mount)mounted.current=null;mount.dispose()};
 },[doc,preferTrusted]);
 useEffect(()=>{send()},[payload,doc]);
 useEffect(()=>{sendSync()},[syncEnabled,syncTarget?.line,syncTarget?.sequence,doc]);
 useEffect(()=>{sendToc()},[tocOpen,doc]);
 const widthLimit=Number.isFinite(previewWidth)&&previewWidth>0?Math.max(320,Math.min(1920,Math.round(previewWidth))):Infinity;
 const visibleWidth=Math.min(box.width,widthLimit);
 const logical=zoom==='fit'?Math.min(widths[device],Math.max(1,visibleWidth)):widths[device];
 const scale=zoom==='device'?Math.min(1,visibleWidth/logical):1;
 const visibleHeight=Math.max(300,box.height);
 return <div ref={host} className="article-studio-preview" data-article-studio-preview data-article-studio-ready={!!doc&&acknowledged===payload.seq&&markup.ready} data-article-studio-template={doc?.actual?'real':'fallback'} data-article-studio-color-mode={followAdminTheme?'admin':'blog'} data-article-studio-zoom={zoom} data-article-studio-width={previewWidth}>
  {!doc?<div className="article-studio-status" role="status">正在准备真实文章版式…</div>:<>
   {!doc.actual&&<div className="article-studio-status" role="status">真实前台模板暂不可用 · 本地安全排版</div>}
   {markup.truncated&&<div className="article-studio-status">正文过长，预览前 30 万字符。</div>}
   <div className="article-studio-viewport" data-adaptive={zoom==="fit"} style={zoom==="fit"?{width:"100%",maxWidth:Math.min(widths[device],widthLimit),height:"100%"}:{width:zoom==="1"?Math.min(logical,widthLimit):logical*scale,height:visibleHeight,...(zoom==="1"&&widthLimit<logical?{overflow:"auto"}:{})}}>
    <iframe ref={frame} data-article-studio-frame title="本地文章版式预览" sandbox="allow-scripts" referrerPolicy="no-referrer" allow="autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'" style={zoom==="fit"?{width:"100%",height:"100%",transform:"none"}:{width:logical,height:visibleHeight/scale,transform:'scale('+scale+')'}}/>
   </div></>}
 </div>
}