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

type Marker='mark'|'ins'|'del';
type MetaValue={key:string;kind:'range'|'string'|'regex'|'word';value:string};
const markers:Record<string,Marker>={'':'mark',mark:'mark',ins:'ins',add:'ins',del:'del',rem:'del'};
/** Parse only EC's bounded metadata forms, without eval or arbitrary options. */
function metaValues(meta:string):MetaValue[]{
 const source=meta.slice(0,2000),out:MetaValue[]=[];
 let i=0;
 while(i<source.length&&out.length<80){
  while(/\s/.test(source[i]||'')&&i<source.length)i++;
  if(i>=source.length)break;
  const start=i;let key='';
  const named=source.slice(i).match(/^([A-Za-z][\w-]*)\s*=\s*/);
  if(named){key=named[1].toLowerCase();i+=named[0].length}
  const open=source[i];
  if(['{','"',"'",'/'].includes(open)){
   const end=open==='{'?'}':open;let j=i+1,escaped=false,quote='';
   for(;j<source.length;j++){
    const c=source[j];if(escaped){escaped=false;continue}if(c==='\\'){escaped=true;continue}
    if(open==='{'){if(quote){if(c===quote)quote='';continue}if(c==='"'||c==="'"){quote=c;continue}}
    if(c===end)break;
   }
   if(j>=source.length)break;
   let value=source.slice(i+1,j);i=j+1;
   if(open==='/'&&source[i]==='i'){value+='\u0000i';i++}
   out.push({key,kind:open==='{'?'range':open==='/'?'regex':'string',value});continue;
  }
  const word=source.slice(i).match(/^\S+/)?.[0]||'';i+=word.length;
  if(word)out.push({key:key||word.toLowerCase(),kind:'word',value:key?word:'true'});
  if(i<=start)i++;
 }
 return out;
}
function option(options:MetaValue[],key:string):string|undefined{
 return options.filter(o=>o.key===key&&(o.kind==='word'||o.kind==='string')).at(-1)?.value;
}
function booleanOption(options:MetaValue[],key:string,fallback:boolean):boolean{
 const v=option(options,key);return v===undefined?fallback:v.toLowerCase()==='false'?false:v.toLowerCase()==='true'?true:fallback;
}
const safeTitle=(v:string)=>v.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,160);
export function articleCodePresentation(language:string,meta=''):Record<string,unknown>{
 const options=metaValues(meta);
 const title=safeTitle(option(options,'title')||'');
 const rawFrame=option(options,'frame')?.toLowerCase()||'auto';
 const frame=['code','terminal','none'].includes(rawFrame)?rawFrame:/^(?:bash|sh|shell|shellsession|shell-session|zsh|fish|powershell|ps1|cmd|console|ansi)$/.test(language.toLowerCase())&&!/\.[a-z0-9]{1,8}$/i.test(title)?'terminal':'code';
 return {dataCodeTitle:title,dataCodeFrame:frame,dataCodeWrap:booleanOption(options,'wrap',true)?'true':'false',dataCodePreserveIndent:booleanOption(options,'preserveindent',true)?'true':'false'};
}
function rangeNumbers(raw:string,max:number):{lines:number[];label:string}{
 let value=raw,label='';
 const named=value.match(/^\s*(["'])(.*?)\1\s*:\s*/);
 if(named){label=safeTitle(named[2]);value=value.slice(named[0].length)}
 const nums=new Set<number>();
 for(const part of value.split(',').slice(0,100)){
  const m=part.trim().match(/^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/);if(!m)continue;
  const start=Math.max(1,Number(m[1])),end=Math.min(max,Number(m[2]||m[1]));
  for(let k=start;k<=end;k++)nums.add(k);
 }
 return {lines:[...nums].sort((a,b)=>a-b),label};
}
type InlineMark={from:number;to:number;kind:Marker};
/** Deliberately restricted regex language: no lookaround, backreferences,
 * groups, alternation or flags; max one unbounded repeat.
 * Bounded line/source/match counts prevent pathological authored work. */
function safeRegex(raw:string):RegExp|null{
 const insensitive=raw.endsWith('\u0000i'),pattern=insensitive?raw.slice(0,-2):raw;
 if(insensitive||!pattern||pattern.length>128||/[\u0000-\u001f]/.test(pattern))return null;
 let repeat=0,optional=0,inClass=false,escaped=false;
 for(let i=0;i<pattern.length;i++){
  const c=pattern[i];
  if(escaped){if(/[1-9k]/.test(c))return null;escaped=false;continue}
  if(c==='\\'){escaped=true;continue}
  if(inClass){if(c===']')inClass=false;continue}
  if(c==='['){inClass=true;continue}
  if(c==='|')return null;
  if(c==='('||c===')')return null;
  
  if(c==='+'||c==='*'){if(++repeat>1)return null;continue}
  if(c==='?'){if(++optional>2)return null;continue}
  if(c==='{'||c==='}')return null;
 }
 if(escaped||inClass)return null;
 try{return new RegExp(pattern,insensitive?'gi':'g')}catch{return null}
}
function inlineMarks(line:string,options:MetaValue[]):InlineMark[]{
 if(line.length>1024)return [];
 const out:InlineMark[]=[];
 for(const o of options.filter(o=>Object.hasOwn(markers,o.key)&&(o.kind==='string'||o.kind==='regex')).slice(0,12)){
  const kind=markers[o.key];
  if(o.kind==='string'){
   const needle=o.value.replace(/\\(["'\\])/g,'$1');if(!needle||needle.length>160)continue;
   for(let pos=0,count=0;count<80&&pos<=line.length;count++){const i=line.indexOf(needle,pos);if(i<0)break;out.push({from:i,to:i+needle.length,kind});pos=i+needle.length}
  }else{
   const rx=safeRegex(o.value);if(!rx)continue;
   for(let count=0;count<80;count++){
    const m=rx.exec(line);if(!m)break;
    if(m[0].length){const selected=m[1]||m[0],offset=m[1]?m[0].indexOf(m[1]):0;if(offset>=0)out.push({from:m.index+offset,to:m.index+offset+selected.length,kind})}
    else rx.lastIndex=Math.max(rx.lastIndex+1,m.index+1);
   }
  }
 }
 return out.slice(0,160);
}
function decorateInline(row:CodeHastNode[],marks:InlineMark[]):CodeHastNode[]{
 if(!marks.length)return row;
 const out:CodeHastNode[]=[];let offset=0;
 for(const token of row){
  const raw=token.type==='text'?token.value||'':token.children?.[0]?.value||'';
  const points=new Set([0,raw.length]);
  for(const m of marks){if(m.from>offset&&m.from<offset+raw.length)points.add(m.from-offset);if(m.to>offset&&m.to<offset+raw.length)points.add(m.to-offset)}
  const cuts=[...points].sort((a,b)=>a-b);
  for(let j=1;j<cuts.length;j++){
   const a=cuts[j-1],b=cuts[j];
   const kind=marks.filter(m=>m.from<offset+b&&m.to>offset+a).at(-1)?.kind;
   const child=token.type==='text'?text(raw.slice(a,b)):{...token,children:[text(raw.slice(a,b))]};
   out.push(kind?el('span',[child],{className:['md-code-inline-'+kind]}):child)
  }
  offset+=raw.length;
 }
 return out;
}
function ansiRows(source:string):CodeHastNode[][]{
 const rows:CodeHastNode[][]=[[]];let fg='',bg='',bold=false,italic=false,underline=false;
 function append(value:string){
  const classes=[fg,bg,bold?'md-code-ansi-bold':'',italic?'md-code-ansi-italic':'',underline?'md-code-ansi-underline':''].filter(Boolean);
  value.split('\n').forEach((s,i)=>{if(i)rows.push([]);if(s)rows[rows.length-1].push(classes.length?el('span',[text(s)],{className:classes}):text(s))})
 }
 let start=0;
 for(const m of source.matchAll(/(?:\x1b\[|\u009b)([0-9;]{0,100})m/g)){
  append(source.slice(start,m.index));
  const codes=m[1]?m[1].split(';').map(Number):[0];
  for(let i=0;i<codes.length;i++){
   const k=codes[i];
   if(k===0){fg=bg='';bold=italic=underline=false}
   else if(k===1)bold=true;else if(k===3)italic=true;else if(k===4)underline=true;else if(k===22)bold=false;else if(k===23)italic=false;else if(k===24)underline=false;
   else if(k===39)fg='';else if(k===49)bg='';
   else if(k>=30&&k<=37||k>=90&&k<=97)fg='md-code-ansi-fg-'+k;
   else if(k>=40&&k<=47||k>=100&&k<=107)bg='md-code-ansi-bg-'+k;
   // Unsupported extended palettes are skipped atomically, never interpreted
   // as markup, terminal programs or style strings.
   else if(k===38||k===48){if(codes[i+1]===5)i+=2;else if(codes[i+1]===2)i+=4}
  }
  start=(m.index||0)+m[0].length;
 }
 append(source.slice(start));return rows;
}
/** Tokenizes inert local code text; metadata only modifies safe presentation. */
export function highlightArticleCode(source:string,language:string,meta=''):CodeHastNode[]{
 const normalized=source.replace(/\r\n?/g,'\n').replace(/\n$/,'');
 const options=metaValues(meta);
 const lang=language.toLowerCase(),actualLang=lang==='diff'?(option(options,'lang')||'diff').toLowerCase():lang,key=alias[actualLang]||actualLang;
 const codeClasses=['md-code-content',...(/^[a-z0-9_+-]{1,32}$/.test(lang)?['language-'+lang]:[])];
 const lines=normalized.split('\n');
 const grammar=/^[a-z0-9-]{1,40}$/.test(key)&&Object.hasOwn(Prism.languages,key)?Prism.languages[key]:undefined;
 const enabled=Boolean(grammar)&&normalized.length<=MAX_HIGHLIGHT&&lines.length<=MAX_LINES&&lines.every(l=>l.length<=2500);
 if(lines.length>MAX_LINES)return [el('code',[text(normalized)],{className:codeClasses})];
 let tokens:(string|PrismToken)[]=[normalized];
 if(enabled){try{tokens=Prism.tokenize(normalized,grammar)}catch{/* safe plain source fallback */}}
 const rows:CodeHastNode[][]=lang==='ansi'&&normalized.length<=MAX_HIGHLIGHT?ansiRows(normalized):[[]];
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
 if(lang!=='ansi'||normalized.length>MAX_HIGHLIGHT){try{for(const token of tokens)visit(token,[])}catch{rows.splice(0,rows.length,[]);add(normalized,[])}}
 const lineMarkers=new Map<number,{kind:Marker;label:string}>();
 for(const o of options)if(o.kind==='range'&&Object.hasOwn(markers,o.key)){
  const {lines:nums,label}=rangeNumbers(o.value,rows.length);
  nums.forEach((n,i)=>lineMarkers.set(n,{kind:markers[o.key],label:i===0||nums[i-1]!==n-1?label:''}));
 }
 if(lang==='diff'||booleanOption(options,'usediffsyntax',false))lines.forEach((line,i)=>{if(/^[+-](?![+-])/.test(line))lineMarkers.set(i+1,{kind:line[0]==='+'?'ins':'del',label:''})});
 const rawStart=option(options,'startlinenumber')||option(options,'start'),start=rawStart&&/^\d{1,5}$/.test(rawStart)?Math.max(1,Number(rawStart)):1;
 const numberMode=booleanOption(options,'hidelineNumbers'.toLowerCase(),false)||!booleanOption(options,'showlinenumbers',true)?'hide':option(options,'showlinenumbers')!==undefined?'show':lang==='shellsession'||lang==='shell-session'?'hide':'auto';
 const collapsed=new Set<number>();
 for(const o of options)if(o.kind==='range'&&o.key==='collapse')for(const n of rangeNumbers(o.value,rows.length).lines)collapsed.add(n);
 const preserve=booleanOption(options,'preserveindent',true);
 const children:CodeHastNode[]=[];let inlineBudget=4000;
 function rowAt(i:number){
  const raw=rows[i].map(n=>n.value||n.children?.[0]?.value||'').join('');
  const marker=lineMarkers.get(i+1);
  const marks=normalized.length<=20000&&inlineBudget>0?inlineMarks(raw,options).slice(0,inlineBudget):[];inlineBudget-=marks.length;const row=decorateInline(rows[i],marks);
  const cls=['md-code-line',...(marker?['md-code-line-marked','md-code-line-'+marker.kind]:[])];
  const indent=preserve?Math.min(48,raw.match(/^\s*/)?.[0].replace(/\t/g,'    ').length||0):0;
  return el('span',row,{className:cls,dataLine:String(start+i),...(marker?.label?{dataCodeLabel:marker.label}:{}),...(indent?{dataCodeIndent:String(indent)}:{})});
 }
 for(let i=0;i<rows.length;i++){
  if(i>0)children.push(text('\n'));
  if(!collapsed.has(i+1)){children.push(rowAt(i));continue}
  let end=i;while(end+1<rows.length&&collapsed.has(end+2))end++;
  const hidden:CodeHastNode[]=[];for(let n=i;n<=end;n++){if(n>i)hidden.push(text('\n'));hidden.push(rowAt(n))}
  const count=end-i+1;
  children.push(el('details',[el('summary',[],{className:['md-code-collapse-summary'],dataCodeCollapseLabel:count+' 行已折叠',ariaLabel:'展开或折叠 '+count+' 行代码'}),...hidden],{className:['md-code-collapse'],dataCodeCollapseStyle:['github','collapsible-start','collapsible-end','collapsible-auto'].includes(option(options,'collapsestyle')||'')?option(options,'collapsestyle'):'github'}));i=end;
 }
 const presentation=articleCodePresentation(language,meta);
 return [el('code',children,{className:codeClasses,dataNumberMode:numberMode,...presentation})];
}
/** Safe constant stylesheet injected into the private sandbox. GitHub-style
 * contrast palette follows document dark class; no authored CSS or URLs. */
export const articleCodeHighlightCss=
'.md-preview-code{overflow-x:auto!important}.md-preview-code .md-code-content{display:block!important;white-space:pre!important;min-width:max-content;background:transparent!important;padding:0!important;font:inherit!important;color:inherit!important}.md-preview-code .md-code-line{display:inline-block;min-width:100%;min-height:1em;white-space:pre;line-height:inherit}.md-preview-code .md-code-line::before{content:attr(data-line);display:var(--md-code-line-numbers,inline-block);width:3ch;margin-inline-end:1em;text-align:end;color:var(--on-surface-variant,#667085);opacity:.72;user-select:none}.md-preview-code [data-number-mode="hide"] .md-code-line::before{display:none}.md-preview-code [data-number-mode="show"] .md-code-line::before{display:inline-block}.md-preview-code .md-code-line-marked{background:color-mix(in srgb,var(--primary,#73548c) 15%,transparent);box-shadow:inset 3px 0 var(--primary,#73548c)}'+
'.md-preview-code{--md-token-comment:#6e7781;--md-token-keyword:#cf222e;--md-token-string:#0a3069;--md-token-number:#0550ae;--md-token-function:#8250df;--md-token-type:#953800;--md-token-tag:#116329;--md-token-operator:#cf222e;--md-token-property:#0550ae}.dark .md-preview-code{--md-token-comment:#8b949e;--md-token-keyword:#ff7b72;--md-token-string:#a5d6ff;--md-token-number:#79c0ff;--md-token-function:#d2a8ff;--md-token-type:#ffa657;--md-token-tag:#7ee787;--md-token-operator:#ff7b72;--md-token-property:#79c0ff}'+
'.md-preview-code :is(.md-code-comment,.md-code-prolog,.md-code-doctype,.md-code-cdata){color:var(--md-token-comment)!important;font-style:italic}.md-preview-code :is(.md-code-keyword,.md-code-atrule,.md-code-important){color:var(--md-token-keyword)!important}.md-preview-code :is(.md-code-string,.md-code-char,.md-code-attr-value,.md-code-regex,.md-code-url){color:var(--md-token-string)!important}.md-preview-code :is(.md-code-number,.md-code-boolean,.md-code-constant,.md-code-symbol){color:var(--md-token-number)!important}.md-preview-code :is(.md-code-function,.md-code-method){color:var(--md-token-function)!important}.md-preview-code :is(.md-code-class-name,.md-code-builtin,.md-code-namespace){color:var(--md-token-type)!important}.md-preview-code :is(.md-code-tag,.md-code-selector,.md-code-inserted){color:var(--md-token-tag)!important}.md-preview-code :is(.md-code-operator,.md-code-deleted){color:var(--md-token-operator)!important}.md-preview-code :is(.md-code-property,.md-code-attr-name,.md-code-variable){color:var(--md-token-property)!important}'+'\n/* EC-like frame and marker presentation: only fixed selectors and colors. */\n.md-preview-code[data-code-title]:not([data-code-title=""])::before{content:attr(data-code-title)!important}\n.md-preview-code[data-code-frame="terminal"]::before{content:attr(data-preview-language)!important;padding-inline-start:3.1em!important;background-image:radial-gradient(circle at .55em 50%,#ec6a5e 0 .24em,transparent .27em),radial-gradient(circle at 1.2em 50%,#f4bf4f 0 .24em,transparent .27em),radial-gradient(circle at 1.85em 50%,#61c554 0 .24em,transparent .27em)}\n.md-preview-code[data-code-frame="terminal"][data-code-title]:not([data-code-title=""])::before{content:attr(data-code-title)!important}\n.md-preview-code[data-code-frame="none"]::before{display:none!important}\n.md-preview-code{--md-mark-bg:color-mix(in srgb,#8250df 16%,transparent);--md-mark-border:#8250df;--md-ins-bg:color-mix(in srgb,#1a7f37 16%,transparent);--md-ins-border:#1a7f37;--md-del-bg:color-mix(in srgb,#cf222e 16%,transparent);--md-del-border:#cf222e}\n.dark .md-preview-code{--md-mark-bg:color-mix(in srgb,#d2a8ff 18%,transparent);--md-mark-border:#d2a8ff;--md-ins-bg:color-mix(in srgb,#56d364 18%,transparent);--md-ins-border:#56d364;--md-del-bg:color-mix(in srgb,#ff7b72 18%,transparent);--md-del-border:#ff7b72}\n.md-preview-code .md-code-line-mark{background:var(--md-mark-bg);box-shadow:inset 3px 0 var(--md-mark-border)}\n.md-preview-code .md-code-line-ins{background:var(--md-ins-bg);box-shadow:inset 3px 0 var(--md-ins-border)}\n.md-preview-code .md-code-line-del{background:var(--md-del-bg);box-shadow:inset 3px 0 var(--md-del-border)}\n.md-preview-code .md-code-line[data-code-label]::after{content:attr(data-code-label);display:inline-block;margin-inline-start:1ch;padding:0 .3em;border-radius:3px;background:var(--md-mark-border);color:#fff;font-size:.75em;white-space:nowrap!important}\n.md-preview-code .md-code-line-ins[data-code-label]::after{background:var(--md-ins-border)}\n.md-preview-code .md-code-line-del[data-code-label]::after{background:var(--md-del-border)}\n.md-preview-code :is(.md-code-inline-mark,.md-code-inline-ins,.md-code-inline-del){border-radius:.16em;outline:1px solid var(--md-mark-border);background:var(--md-mark-bg)}\n.md-preview-code .md-code-inline-ins{outline-color:var(--md-ins-border);background:var(--md-ins-bg)}\n.md-preview-code .md-code-inline-del{outline-color:var(--md-del-border);background:var(--md-del-bg)}\n.md-preview-code [data-code-wrap="true"]{min-width:0!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important}\n.md-preview-code [data-code-wrap="true"] .md-code-line{box-sizing:border-box;min-width:100%!important;max-width:100%;white-space:pre-wrap!important;overflow-wrap:anywhere!important}\n.md-preview-code [data-code-wrap="true"] .md-code-line *{white-space:inherit!important;overflow-wrap:anywhere!important}\n.md-preview-code [data-code-wrap="true"][data-code-preserve-indent="true"] .md-code-line[data-code-indent]{padding-inline-start:calc(attr(data-code-indent type(<number>), 0) * 1ch);text-indent:calc(-1 * attr(data-code-indent type(<number>), 0) * 1ch)}\n.md-preview-code .md-code-collapse{display:block!important;margin:0;border:0;background:transparent;white-space:normal!important}\n.md-preview-code .md-code-collapse-summary{display:list-item!important;cursor:pointer;user-select:none;margin:0;padding:.1em .7em;border-block:1px solid color-mix(in srgb,var(--primary,#73548c) 24%,transparent);background:color-mix(in srgb,var(--primary,#73548c) 10%,transparent);color:var(--on-surface-variant,#667085);font-size:.83em;white-space:normal!important;list-style:disclosure-closed inside}\n.md-preview-code .md-code-collapse[open]>.md-code-collapse-summary{list-style-type:disclosure-open}\n.md-preview-code .md-code-collapse-summary::after{content:attr(data-code-collapse-label)}\n.md-preview-code .md-code-ansi-bold{font-weight:bold!important}.md-preview-code .md-code-ansi-italic{font-style:italic!important}.md-preview-code .md-code-ansi-underline{text-decoration:underline!important}\n.md-preview-code .md-code-ansi-fg-30{color:#24292f!important}.md-preview-code .md-code-ansi-bg-40{background-color:#24292f!important}.md-preview-code .md-code-ansi-fg-31{color:#cf222e!important}.md-preview-code .md-code-ansi-bg-41{background-color:#cf222e!important}.md-preview-code .md-code-ansi-fg-32{color:#1a7f37!important}.md-preview-code .md-code-ansi-bg-42{background-color:#1a7f37!important}.md-preview-code .md-code-ansi-fg-33{color:#9a6700!important}.md-preview-code .md-code-ansi-bg-43{background-color:#9a6700!important}.md-preview-code .md-code-ansi-fg-34{color:#0969da!important}.md-preview-code .md-code-ansi-bg-44{background-color:#0969da!important}.md-preview-code .md-code-ansi-fg-35{color:#8250df!important}.md-preview-code .md-code-ansi-bg-45{background-color:#8250df!important}.md-preview-code .md-code-ansi-fg-36{color:#0f766e!important}.md-preview-code .md-code-ansi-bg-46{background-color:#0f766e!important}.md-preview-code .md-code-ansi-fg-37{color:#d0d7de!important}.md-preview-code .md-code-ansi-bg-47{background-color:#d0d7de!important}.md-preview-code .md-code-ansi-fg-90{color:#57606a!important}.md-preview-code .md-code-ansi-bg-100{background-color:#57606a!important}.md-preview-code .md-code-ansi-fg-91{color:#ff7b72!important}.md-preview-code .md-code-ansi-bg-101{background-color:#ff7b72!important}.md-preview-code .md-code-ansi-fg-92{color:#56d364!important}.md-preview-code .md-code-ansi-bg-102{background-color:#56d364!important}.md-preview-code .md-code-ansi-fg-93{color:#e3b341!important}.md-preview-code .md-code-ansi-bg-103{background-color:#e3b341!important}.md-preview-code .md-code-ansi-fg-94{color:#79c0ff!important}.md-preview-code .md-code-ansi-bg-104{background-color:#79c0ff!important}.md-preview-code .md-code-ansi-fg-95{color:#d2a8ff!important}.md-preview-code .md-code-ansi-bg-105{background-color:#d2a8ff!important}.md-preview-code .md-code-ansi-fg-96{color:#39c5cf!important}.md-preview-code .md-code-ansi-bg-106{background-color:#39c5cf!important}.md-preview-code .md-code-ansi-fg-97{color:#f0f6fc!important}.md-preview-code .md-code-ansi-bg-107{background-color:#f0f6fc!important}';

