import Prism,{type PrismToken} from '../vendor/prism/prism-local.mjs';

export interface CodeHastNode {
 type:string; value?:string; tagName?:string; children?:CodeHastNode[];
 properties?:Record<string,unknown>;
}
const text=(value:string):CodeHastNode=>({type:'text',value});
const el=(tagName:string,children:CodeHastNode[],properties:Record<string,unknown>={}):CodeHastNode=>({type:'element',tagName,children,properties});
const MAX_HIGHLIGHT=48_000,MAX_LINES=1500;
const alias:Record<string,string>={js:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',mts:'typescript',cts:'typescript',py:'python',ps1:'powershell',sh:'bash',shell:'bash',shellsession:'shell-session',yml:'yaml',html:'markup',xml:'markup',svg:'markup',md:'markdown',rs:'rust',cxx:'cpp',h:'c',dockerfile:'docker'};
const safeClass=(value:string)=>/^[a-z0-9-]{1,48}$/i.test(value)?'md-code-'+value.toLowerCase():'';
function markedLines(meta:string,max:number):Set<number>{
 const marked=new Set<number>();
 for(const m of meta.slice(0,2000).matchAll(/\{([\d,\s-]+)\}/g)){
  for(const part of m[1].split(',').slice(0,100)){
   const n=part.trim().match(/^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/);if(!n)continue;
   const start=Math.max(1,Number(n[1])),end=Math.min(max,Number(n[2]||n[1]));
   for(let k=start;k<=end;k++)marked.add(k);
  }
 }
 return marked;
}
/** Tokenizes inert code text synchronously; no language code is evaluated. */
export function highlightArticleCode(source:string,language:string,meta=''):CodeHastNode[]{
 const normalized=source.replace(/\r\n?/g,'\n').replace(/\n$/,'');
 const lang=language.toLowerCase(),key=alias[lang]||lang;
 const codeClasses=['md-code-content',...(/^[a-z0-9_+-]{1,32}$/.test(lang)?['language-'+lang]:[])];
 const lines=normalized.split('\n');
 const grammar=/^[a-z0-9-]{1,40}$/.test(key)&&Object.hasOwn(Prism.languages,key)?Prism.languages[key]:undefined;
 const enabled=Boolean(grammar)&&normalized.length<=MAX_HIGHLIGHT&&lines.length<=MAX_LINES&&lines.every(l=>l.length<=2500);
 if(lines.length>MAX_LINES)return [el('code',[text(normalized)],{className:codeClasses})];
 let tokens:(string|PrismToken)[]=[normalized];
 if(enabled){try{tokens=Prism.tokenize(normalized,grammar)}catch{/* safe plain source fallback */}}
 const rows:CodeHastNode[][]=[[]];
 function add(value:string,classes:string[]){
  const segments=value.split('\n');
  for(let i=0;i<segments.length;i++){
   if(i>0)rows.push([]);
   if(segments[i])rows[rows.length-1].push(classes.length?el('span',[text(segments[i])],{className:['md-code-token',...classes]}):text(segments[i]));
  }
 }
 function visit(node:string|PrismToken,classes:string[],depth=0){
  if(typeof node==='string'){add(node,classes);return}
  const next=[...classes,safeClass(node.type),...(Array.isArray(node.alias)?node.alias:node.alias?[node.alias]:[]).map(safeClass)].filter(Boolean);
  const children=Array.isArray(node.content)?node.content:[node.content];
  if(depth>48)throw new Error('Token nesting limit');
  for(const child of children)visit(child,next,depth+1);
 }
 try{for(const token of tokens)visit(token,[])}catch{rows.splice(0,rows.length,[]);add(normalized,[])}
 const marked=markedLines(meta,rows.length);
 const numberMode=/\bhideLineNumbers\b/i.test(meta)?'hide':/\bshowLineNumbers\b/i.test(meta)?'show':'auto';
 const children:CodeHastNode[]=[];
 rows.forEach((row,i)=>{
  if(i>0)children.push(text('\n'));
  children.push(el('span',row,{className:['md-code-line',...(marked.has(i+1)?['md-code-line-marked']:[])],dataLine:String(i+1)}));
 });
 return [el('code',children,{className:codeClasses,dataNumberMode:numberMode})];
}
/** Safe constant stylesheet injected into the private sandbox. GitHub-style
 * contrast palette follows document dark class; no authored CSS or URLs. */
export const articleCodeHighlightCss=
'.md-preview-code{overflow-x:auto!important}.md-preview-code .md-code-content{display:block!important;white-space:pre!important;min-width:max-content;background:transparent!important;padding:0!important;font:inherit!important;color:inherit!important}.md-preview-code .md-code-line{display:inline-block;min-width:100%;min-height:1em;white-space:pre;line-height:inherit}.md-preview-code .md-code-line::before{content:attr(data-line);display:var(--md-code-line-numbers,inline-block);width:3ch;margin-inline-end:1em;text-align:end;color:var(--on-surface-variant,#667085);opacity:.72;user-select:none}.md-preview-code [data-number-mode="hide"] .md-code-line::before{display:none}.md-preview-code [data-number-mode="show"] .md-code-line::before{display:inline-block}.md-preview-code .md-code-line-marked{background:color-mix(in srgb,var(--primary,#73548c) 15%,transparent);box-shadow:inset 3px 0 var(--primary,#73548c)}'+
'.md-preview-code{--md-token-comment:#6e7781;--md-token-keyword:#cf222e;--md-token-string:#0a3069;--md-token-number:#0550ae;--md-token-function:#8250df;--md-token-type:#953800;--md-token-tag:#116329;--md-token-operator:#cf222e;--md-token-property:#0550ae}.dark .md-preview-code{--md-token-comment:#8b949e;--md-token-keyword:#ff7b72;--md-token-string:#a5d6ff;--md-token-number:#79c0ff;--md-token-function:#d2a8ff;--md-token-type:#ffa657;--md-token-tag:#7ee787;--md-token-operator:#ff7b72;--md-token-property:#79c0ff}'+
'.md-preview-code :is(.md-code-comment,.md-code-prolog,.md-code-doctype,.md-code-cdata){color:var(--md-token-comment)!important;font-style:italic}.md-preview-code :is(.md-code-keyword,.md-code-atrule,.md-code-important){color:var(--md-token-keyword)!important}.md-preview-code :is(.md-code-string,.md-code-char,.md-code-attr-value,.md-code-regex,.md-code-url){color:var(--md-token-string)!important}.md-preview-code :is(.md-code-number,.md-code-boolean,.md-code-constant,.md-code-symbol){color:var(--md-token-number)!important}.md-preview-code :is(.md-code-function,.md-code-method){color:var(--md-token-function)!important}.md-preview-code :is(.md-code-class-name,.md-code-builtin,.md-code-namespace){color:var(--md-token-type)!important}.md-preview-code :is(.md-code-tag,.md-code-selector,.md-code-inserted){color:var(--md-token-tag)!important}.md-preview-code :is(.md-code-operator,.md-code-deleted){color:var(--md-token-operator)!important}.md-preview-code :is(.md-code-property,.md-code-attr-name,.md-code-variable){color:var(--md-token-property)!important}';
