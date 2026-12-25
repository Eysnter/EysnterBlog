import { sanitizeInlineSpanStyle, resolveArticlePreviewImage, type ArticleMarkdownRenderOptions } from './articleMarkdownPreviewProtocol.ts';
import { unified } from 'unified';
import {renderArticleMarkdownTree} from './articleMarkdownTrees.ts';
import {renderAdvancedArticleBlock} from './articleMarkdownBlocks.ts';
import {highlightArticleCode,articleCodePresentation} from './articleCodeHighlight.ts';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkDirective from 'remark-directive';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';

/** Client-only subset of the public site's unified Remark pipeline. All rendering
 * uses AST nodes; no raw markup, filesystem includes or interactive embeds run. */
interface Node {
 type:string; name?:string; value?:string; tagName?:string; lang?:string; meta?:string; children?:Node[];
 attributes?:Record<string,unknown>; data?:Record<string,unknown>; properties?:Record<string,unknown>; position?:{start:{line:number;column?:number};end:{line:number;column?:number}};
}
type RenderOptions=ArticleMarkdownRenderOptions;
const headingPrefix='md-preview-heading-';
const NOTE_TYPES=new Set(['note','info','tip','important','warning','caution','details','admonition-details']);
const STATIC_BLOCKS:Record<string,string>={tabs:'选项卡',collapse:'折叠组',steps:'步骤',grid:'图片网格','file-tree':'文件树','code-tree':'代码树','field-group':'参数组',field:'参数',github:'GitHub 卡片',bilibili:'哔哩哔哩',youtube:'YouTube',acfun:'AcFun',artplayer:'视频播放器','audio-reader':'音频播放器'};
const MEDIA_DIRECTIVES=new Set(['github','bilibili','youtube','acfun','artplayer','audio-reader']);
const str=(v:unknown)=>typeof v==='string'?v:'';
const text=(value:string):Node=>({type:'text',value});
const mdNode=(type:string,hName:string,className:string[],children:Node[],properties:Record<string,unknown>={}):Node=>({type,data:{hName,hProperties:{className,...properties}},children});
const element=(tagName:string,children:Node[],properties:Record<string,unknown>={}):Node=>({type:'element',tagName,children,properties});
function textContent(node:Node):string {return node.value??node.children?.map(textContent).join('')??''}
// The public site validates these leaf directives in markdown/core/{bilibili,
// youtube,acfun,artplayer,video-preload}. Admin uses equivalent validation
// without importing its network/player runtime across the standalone build.
const VIDEO_PLATFORMS:Record<string,{label:string;key:string}>={
 bilibili:{label:'哔哩哔哩',key:'bvid'},
 youtube:{label:'YouTube',key:'id'},
 acfun:{label:'AcFun',key:'acid'},
 artplayer:{label:'ArtPlayer 视频',key:'src'},
};
function videoStaticPreview(name:string,node:Node):Node{
 const platform=VIDEO_PLATFORMS[name],attrs=node.attributes||{};
 const trim=(key:string)=>str(attrs[key]).trim();
 const id=trim(platform.key),title=trim('title'),preload=trim('preload').toLowerCase()||'none';
 const part=trim('p');
 let validId=false;
 if(name==='bilibili')validId=/^BV[1-9A-HJ-NP-Za-km-z]{10}$/.test(id);
 else if(name==='youtube')validId=/^[A-Za-z0-9_-]{11}$/.test(id);
 else if(name==='acfun')validId=/^ac[1-9]\d*$/i.test(id);
 else if(id.startsWith('/')&&!id.startsWith('//'))validId=true;
 else if(id){try{validId=new URL(id).protocol==='https:'}catch{/* invalid */}}
 const validPart=name!=='bilibili'||!part||(/^[1-9]\d*$/.test(part)&&Number.isSafeInteger(Number(part)));
 const errors:string[]=[];
 if(node.type!=='leafDirective'||node.name!==name||(node.children?.length||0)>0)errors.push('请使用独立的双冒号视频指令，不添加正文或标签');
 if(!id)errors.push('缺少 '+platform.key);
 else if(!validId)errors.push(platform.key+' 格式无效');
 if(!title)errors.push('缺少 title');
 if(!validPart)errors.push('分 P 参数 p 必须为正整数');
 if(preload!=='none'&&preload!=='auto')errors.push('preload 仅支持 none 或 auto');
 const valid=errors.length===0;
 // Never retain the media URL, provider ID or untrusted children in the
 // generated markup. Titles are text nodes only, never links or attributes.
 const shownTitle=title.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,200);
 const message=valid
  ? '写作预览不加载视频'
  : '参数不完整或无效：'+errors.join('；');
 return mdNode('blockquote','aside',['md-preview-video',...(!valid?['md-preview-video-invalid']:[])],[
  mdNode('blockquote','div',['md-preview-video-stage'],[
   mdNode('emphasis','span',['md-preview-video-icon'],[],{ariaHidden:'true'}),
   mdNode('emphasis','span',['md-preview-video-label'],[text(platform.label)]),
   mdNode('paragraph','p',['md-preview-video-message'],[text(message)]),
  ]),
  mdNode('paragraph','div',['md-preview-video-title'],[text(shownTitle||'未填写视频标题')]),
 ],{dataPreviewVideo:name,dataPreviewVideoValid:valid?'true':'false'});
}

interface LocalDefinitions {abbreviations:Map<string,string>;notes:Map<string,string[]>}
function normalizeSource(source:string){
 const definitions:LocalDefinitions={abbreviations:new Map(),notes:new Map()};
 const lines=source.replace(/\r\n?/g,'\n').split('\n');const out:string[]=[];let fence='';
 const quote=(v:string)=>v.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
 for(let i=0;i<lines.length;i++){
   let line=lines[i];
   const marker=line.match(/^\s{0,3}(\x60{3,}|~{3,})/)?.[1];
   if(marker){if(!fence)fence=marker;else if(marker[0]===fence[0]&&marker.length>=fence.length&&/^\s{0,3}([~\x60]{3,})\s*$/.test(line))fence='';out.push(line);continue;}
   if(fence){out.push(line);continue;}
   const abbr=line.match(/^\*\[([\p{L}\p{N}][\p{L}\p{N}._+-]{0,47})\]:[ \t]+(.+)$/u);
   if(abbr&&definitions.abbreviations.size<128){if(!definitions.abbreviations.has(abbr[1])){definitions.abbreviations.set(abbr[1],abbr[2].slice(0,1500));out.push('');continue;}}
   const note=line.match(/^\[\+([^\]\s"{}=]{1,48})\]:[ \t]*(.*)$/u);
   if(note&&definitions.notes.size<128){
    const parts=[note[2]];let j=i+1;while(j<lines.length&&/^(?:  |\t)/.test(lines[j])){parts.push(lines[j].replace(/^(?:  |\t)/,''));j++;}
    const content=parts.join('\n').trim();if(content){const previous=definitions.notes.get(note[1])||[];if(previous.length<8)definitions.notes.set(note[1],[...previous,content.slice(0,2000)]);out.push(...Array(j-i).fill(''));i=j-1;continue;}
   }
   const m=line.match(/^(\s{0,3}:{3,})\s*(note|info|tip|important|warning|caution|details)(?![\w-])(.*)$/i);
   if(m){const [,op,kind,tail]=m;const title=tail.trim();out.push(op+kind.toLowerCase()+(title&&!/^[\[{]/.test(title)?'{title="'+quote(title)+'"}':title));continue;}
   const collapse=line.match(/^(\s{0,3}:{3,})\s*collapse(?:[ \t]+(accordion|expand)(?:[ \t]+(accordion|expand))?)?[ \t]*$/i);
   if(collapse){const opts=[collapse[2],collapse[3]].filter(Boolean);out.push(collapse[1]+'collapse'+(opts.length?'{'+[...new Set(opts)].map(x=>x+'=true').join(' ')+'}':''));continue;}
   const field=line.match(/^(\s{0,3}:{3,})\s*(field(?:-group)?)(?:[ \t]+(.*))?\s*$/i);
   if(field){const tail=field[3]?.trim()||'';out.push(field[1]+field[2].toLowerCase()+(tail?(tail.startsWith('{')||tail.startsWith('[')?tail:'{name="'+quote(tail)+'"}') : ''));continue;}
   const tabs=line.match(/^(\s{0,3}:{3,})\s*tabs(?:#([a-z0-9][a-z0-9._-]*))?\s*$/i);
   if(tabs){out.push(tabs[1]+'tabs'+(tabs[2]?'{sync="'+tabs[2]+'"}':''));continue;}
   if(/^\s{0,3}@tab:active(?:\s|$)/.test(line))line=line.replace('@tab:active','@tab\\:active');
   const block=line.match(/^(\s{0,3}:{3,})\s*(steps|grid|file-tree|code-tree)\s*$/i);
   if(block){out.push(block[1]+block[2].toLowerCase());continue;}
   // Marker stays plain text; never interpret a local file path.
   if(/^\s*@\[(?:include|code-tree)\]\(/i.test(line))line='\x60'+line.trim().replace(/\x60/g,'')+'\x60';
   out.push(line);
 }
 return {source:out.join('\n'),definitions};
}
const escapeRegex=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function noteContent(source:string):Node[]{
 const root=unified().use(remarkParse).use(remarkGfm).parse(source) as unknown as Node;
 const tags:Record<string,string>={strong:'strong',emphasis:'em',delete:'del',inlineCode:'code',paragraph:'span',list:'span',listItem:'span',blockquote:'span',heading:'strong'};
 function convert(n:Node,depth=0):Node[]{
  if(depth>12)return [text(textContent(n))];
  if(n.type==='text')return [text(n.value||'')];
  if(n.type==='inlineCode'||n.type==='code')return [mdNode('emphasis','code',[],[text(n.value||'')])];
  const children=(n.children||[]).flatMap(x=>convert(x,depth+1));
  if(n.type==='html')return [text(n.value||'')];
  if(n.type==='image')return [text(str((n as Node&{alt?:string}).alt))];
  const tag=tags[n.type];
  return tag?[mdNode('emphasis',tag,['md-note-'+n.type],children)]:children;
 }
 return convert(root);
}
function inlineControls(kind:'note'|'spoiler',label:string,body:Node[],title=''):Node{
 const cls=kind==='note'?'md-preview-content-note':'md-preview-spoiler';
 return mdNode('emphasis','span',[cls,...(kind==='spoiler'?['md-preview-mark']:[])],[
  mdNode('emphasis','button',['md-preview-inline-toggle'],[text(label)],{type:'button',ariaExpanded:'false',dataStudioInline:kind}),
  mdNode('emphasis','span',['md-preview-inline-content'],body,{hidden:true})
 ],title?{title}:{});
}
function annotateDefinitions(definitions:LocalDefinitions){return (root:unknown)=>{
 const terms=[...definitions.abbreviations.keys()].sort((a,b)=>b.length-a.length);
 const parts=[...(definitions.notes.size?['\\[\\+([^\\]\\s]+)\\]']:[]),...(terms.length?['(?<![\\p{L}\\p{N}_])(?:'+terms.map(escapeRegex).join('|')+')(?![\\p{L}\\p{N}_])']:[])];
 if(!parts.length)return;
 const pattern=new RegExp(parts.join('|'),'gu');
 function walk(node:Node){if(!node.children||['code','inlineCode','link','linkReference','image','imageReference','definition','html'].includes(node.type))return;const children:Node[]=[];
  for(const child of node.children){if(child.type!=='text'){walk(child);children.push(child);continue;}const value=child.value||'';let at=0;for(const match of value.matchAll(pattern)){const full=match[0],start=match.index??0,note=full.startsWith('[+')&&full.endsWith(']'),meaning=note?definitions.notes.get(full.slice(2,-1)):definitions.abbreviations.get(full);if(!meaning)continue;if(start>at)children.push(text(value.slice(at,start)));children.push(note&&Array.isArray(meaning)?inlineControls('note',full.slice(2,-1),meaning.flatMap(v=>noteContent(v)),meaning[0]):mdNode('emphasis','abbr',['m3-abbreviation'],[text(full)],{title:String(meaning),ariaLabel:full+' '+String(meaning)}));at=start+full.length;}if(at===0)children.push(child);else if(at<value.length)children.push(text(value.slice(at)));}
  node.children=children;
 }
 walk(root as Node);
};}
/** Raw HTML in phrasing content arrives as separate opening/closing nodes. Match
 * only a complete, balanced span pair with a single validated style attribute.
 * All other HTML continues through the existing literal text/code fallback. */
function formatInlineSpans(children:Node[]):Node[]{
 const spanOpen=/^<span\s+style\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')\s*>$/i;
 const spanAny=/^<span(?:\s|>)/i,spanClose=/^<\/span\s*>$/i;
 function parse(index:number,depth=0):{node:Node;end:number}|null{
  if(depth>16)return null;
  const opening=children[index];if(opening.type!=='html')return null;
  const matched=opening.value?.match(spanOpen);if(!matched)return null;
  const style=sanitizeInlineSpanStyle(matched[1]??matched[2]??'');if(!style)return null;
  const body:Node[]=[];
  for(let cursor=index+1;cursor<children.length;cursor++){
   const next=children[cursor];
   if(next.type==='html'&&spanClose.test(next.value||''))return {node:mdNode('emphasis','span',['md-preview-inline-span'],body,{style}),end:cursor};
   if(next.type==='html'&&spanAny.test(next.value||'')){const nested=parse(cursor,depth+1);if(!nested)return null;body.push(nested.node);cursor=nested.end;continue;}
   body.push(next);
  }
  return null;
 }
 const output:Node[]=[];
 for(let i=0;i<children.length;i++){const candidate=parse(i);if(candidate){output.push(candidate.node);i=candidate.end;}else output.push(children[i]);}
 return output;
}
function markers(children:Node[]):Node[]{
 if(!children.some(n=>n.type==='text'&&n.value?.includes('==')))return children;
 const output:Node[]=[];let pending:Node[]|null=null;
 for(const child of children){
  if(child.type!=='text'){(pending||output).push(child);continue;}
  const value=child.value||'';let at=0;
  for(const m of value.matchAll(/==(?:\{\.(primary|secondary|tertiary|error|tip)\})?/g)){
   const i=m.index??0;if(i>at)(pending||output).push(text(value.slice(at,i)));
   if(pending){if(pending.length){const v=m[1]||'primary';output.push(mdNode('emphasis','mark',['md-preview-mark','md-preview-'+v,'m3-marker','m3-marker--'+v],pending,{dataMarker:v}));}else output.push(text('===='));pending=null;}
   else pending=[...(m[1]?[text(m[0].slice(2))]:[])];
   at=i+m[0].length;
  }
  if(at<value.length)(pending||output).push(text(value.slice(at)));
 }
 if(pending)output.push(text('=='),...pending);return output;
}
function normalizeMarkdownTree(){
 return (root:unknown)=>{
  function walk(parent:Node){
   if(!parent.children)return;
   const output:Node[]=[];
   for(let node of (['paragraph','heading','strong','emphasis','delete','listItem'].includes(parent.type)?markers(formatInlineSpans(parent.children)):formatInlineSpans(parent.children))){ const originalPosition=node.position;
    const tree=renderArticleMarkdownTree(node);
    if(tree){output.push({...tree,position:originalPosition});continue;}
    if(node.type==='code'&&node.meta){node.data={...node.data,hProperties:{...((node.data?.hProperties||{}) as Record<string,unknown>),dataPreviewMeta:node.meta.slice(0,2000)}}}

    if(node.type==='html'){
     // Preserve authored text while refusing to execute raw HTML.
     if(['root','listItem','blockquote'].includes(parent.type))output.push({type:'code',lang:'html',value:node.value||'',position:originalPosition} as Node);
     else output.push(text(node.value||''));
     continue;
    }
    if(node.type==='blockquote'){
     const p=node.children?.[0],first=p?.children?.[0];
     if(p?.type==='paragraph'&&first?.type==='text'){
      const lines=(first.value||'').split('\n'),match=lines[0].match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i);
      if(match){const rest=lines.slice(1).join('\n'),inlines=[...(rest?[text(rest)]:[]),...(p.children||[]).slice(1)];node={type:'containerDirective',name:match[1].toLowerCase(),attributes:{},children:[...(inlines.length?[{...p,children:inlines}]:[]),...(node.children||[]).slice(1)]}}
     }
    }
    if(node.type==='containerDirective'||node.type==='leafDirective'||node.type==='textDirective'){
     const name=(node.name||'').toLowerCase();
     const block=node.type!=='textDirective';
     if(block&&Object.hasOwn(VIDEO_PLATFORMS,name)){
      node=videoStaticPreview(name,node);node.position=originalPosition;output.push(node);continue;
     }

     if(NOTE_TYPES.has(name)&&block){
      const kind=name==='admonition-details'?'details':name;
      const children=[...(node.children||[])];
      const label=children[0]?.data?.directiveLabel?children.shift():undefined;
      const title=(str(node.attributes?.title)|| (label?textContent(label):'') || kind.toUpperCase()).slice(0,200);
      const titleNode=mdNode('paragraph',kind==='details'?'summary':'div',['m3-admonition__header','md-preview-admonition-heading'],[text(title)]);
      const body=mdNode('blockquote','div',['m3-admonition__body'],children);
      node=mdNode('blockquote',kind==='details'?'details':'aside',['admonition','m3-admonition','bdm-'+kind],[titleNode,body],{'data-admonition':kind});
      node.position=originalPosition;walk(node);output.push(node);continue;
     }
     if(name==='m3-mark'||name==='spoiler'){
      // Spoilers are shown as explicit static marked text rather than hiding content.
      const variant=str(node.attributes?.variant);
      const safeVariant=['primary','secondary','tertiary','error','tip'].includes(variant)?variant:'primary';
      if(name==='spoiler'){node=inlineControls('spoiler','Spoiler',node.children||[]);node.position=originalPosition;walk(node);output.push(node);continue;}
      node=mdNode('emphasis','mark',['md-preview-mark','md-preview-'+safeVariant,'m3-marker','m3-marker--'+safeVariant],node.children||[],{dataMarker:safeVariant});
      node.position=originalPosition;walk(node);output.push(node);continue;
     }
     if(block&&['collapse','tabs','steps','field','field-group','grid'].includes(name)){
      const attrs=node.attributes||{},children=[...(node.children||[])],label=children[0]?.data?.directiveLabel?children.shift():undefined;
      node=mdNode('blockquote','div',[],children,{dataPreviewComponent:name,dataPreviewAccordion:attrs.accordion===true||String(attrs.accordion)==='true'||attrs.accordion===''?'true':'false',dataPreviewExpand:attrs.expand===true||String(attrs.expand)==='true'||attrs.expand===''?'true':'false',dataPreviewTitle:str(attrs.title)||str(label?textContent(label):''),dataPreviewName:str(attrs.name)||str(label?textContent(label):''),dataPreviewStart:str(attrs.start),dataPreviewColumns:str(attrs.columns),dataPreviewAspect:str(attrs.aspect),dataPreviewFit:str(attrs.fit),dataPreviewSync:str(attrs.sync)});
      node.position=originalPosition;walk(node);output.push(node);continue;
     }
     const title=STATIC_BLOCKS[name]||name||'自定义组件';
     const fieldName=name==='field'?str(node.attributes?.name).slice(0,120):'';
     const isMedia=MEDIA_DIRECTIVES.has(name);
     const label=(node.children||[]).map(textContent).join(' ').slice(0,180);
     if(!block){output.push(mdNode('emphasis','span',['md-preview-inline-extension'],[text(label||title)]));continue}
     const heading=mdNode('paragraph','div',['md-preview-extension-heading'],[text(title+(fieldName?' · '+fieldName:'')+' · 静态预览')]);
     const info=mdNode('paragraph','p',['md-preview-extension-note'],[text(isMedia?'预览不加载外部组件；发布页按对应语法渲染。':'复杂交互组件以正文结构示意；发布页按对应语法渲染。')]);
     node=mdNode('blockquote','aside',['md-preview-extension'],[heading,info,...(isMedia&&label?[mdNode('paragraph','p',[],[text(label)])]:node.children||[])]);
     node.position=originalPosition;walk(node);output.push(node);continue;
    }
    // Shirone ==highlight== syntax; never touch fenced or inline code.
    if(node.type==='text'&&!['link','linkReference','inlineCode','definition','image'].includes(parent.type)){
     const content=node.value||'',regex=/==([^=\n]+)==(?:\{\.(primary|secondary|tertiary|error|tip)\})?/g;
     let offset=0,match:RegExpExecArray|null;
     while((match=regex.exec(content))){if(match.index>offset)output.push(text(content.slice(offset,match.index)));output.push(mdNode('emphasis','mark',['md-preview-mark','md-preview-'+(match[2]||'primary'),'m3-marker','m3-marker--'+(match[2]||'primary')],[text(match[1])],{dataMarker:match[2]||'primary'}));offset=regex.lastIndex}
     if(offset){if(offset<content.length)output.push(text(content.slice(offset)));continue}
    }
    walk(node);output.push(node);
   }
   parent.children=output;
  }
  walk(root as Node);
 };
}
function validOrigin(origin:string):string {
 try{const u=new URL(origin);if(u.username||u.password)return 'https://blog.eysnter.cn';if(u.protocol==='https:')return u.origin;if(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)&&u.port==='13471')return u.origin;}catch{}return 'https://blog.eysnter.cn'
}
function safeHref(raw:string,origin:string,allowExternal=true):string|null{
 if(!raw||raw.length>4096||/[\u0000-\u001f\\]/.test(raw))return null;
 if(raw.startsWith('#')){
  if(raw.startsWith('#md-preview-')||raw==='#footnote-label')return raw;
  let decoded=raw.slice(1);try{decoded=decodeURIComponent(decoded)}catch{}
  return '#'+headingPrefix+decoded;
 }
 if(!allowExternal)return null;
 try{const u=new URL(raw,origin+'/');if(!['https:','http:','mailto:'].includes(u.protocol)||u.username||u.password)return null;return u.href;}catch{return null}
}
/** Only parsed block positions become coordinates. Raw author HTML is never
 * interpreted, and generated decorative elements do not invent line numbers. */
const SOURCE_BLOCKS=new Set(['h1','h2','h3','h4','h5','h6','p','blockquote','pre','ul','ol','li','table','tr','div','aside','details','section','figure','hr']);
function sourceRange(node:Node):Record<string,number>{
 const p=node.position;if(!p||!SOURCE_BLOCKS.has(node.tagName||''))return {};
 const start=p.start.line,end=Math.max(start,p.end.line-(p.end.column===1&&p.end.line>start?1:0));
 return Number.isSafeInteger(start)&&start>=1&&Number.isSafeInteger(end)&&end>=start&&end<=300001?{dataSourceStart:start,dataSourceEnd:end}:{};
}
function inheritSourceRange(wrapper:Node,node:Node):Node{
 const a=node.properties?.dataSourceStart,b=node.properties?.dataSourceEnd;
 if(Number.isSafeInteger(a)&&Number.isSafeInteger(b))wrapper.properties={...wrapper.properties,dataSourceStart:a,dataSourceEnd:b};
 return wrapper;
}
function sanitizeHast(options:RenderOptions){
 const origin=validOrigin(options.publicOrigin);

 return (root:unknown)=>{
  function enhanceImage(node:Node):Node{
   const props=node.properties||{},resolved=resolveArticlePreviewImage(str(props.src),options);
   let width:number|undefined;
   const alt=str(props.alt).replace(/(?:^|\s)w-(\d{1,3})%(?=\s|$)/g,(whole,raw:string)=>{
    const n=Number(raw);if(width===undefined&&n>=1&&n<=100){width=n;return ''}return whole
   }).trim();
   const title=str(props.title);
   if(!resolved)return element('span',[text('🖼 '+(alt||'图片')+' · 外部或未公开图片未自动加载')],{className:['md-preview-image-placeholder'],role:'img',dataPreviewAlt:alt,ariaLabel:alt||'图片未加载',...(title?{dataPreviewCaption:title}:{})});
   return element('img',[],{...(options.deferImageLoads?{dataPreviewSrc:resolved.url}:{src:resolved.url}),dataPreviewImageKind:resolved.kind,className:['md-preview-safe-image'],alt,...(title?{title}:{}),loading:'lazy',decoding:'async',referrerPolicy:'no-referrer',...(width?{style:'width:'+width+'%;max-width:100%;height:auto'}:{})});
  }
  let blockSeq=0;
  function walk(parent:Node){
   if(!parent.children)return;
   parent.children=parent.children.map(node=>{
    if(node.type!=='element'){walk(node);return node;} node.properties={...node.properties,...sourceRange(node)};
    if(node.tagName==='a'){
     const props=node.properties||{},href=safeHref(str(props.href),origin,options.allowExternalLinks!==false);
     node.properties={...props,...(href?{href}:{}),...(href&&!href.startsWith('#')?{target:'_blank',rel:['noopener','noreferrer','nofollow'],referrerPolicy:'no-referrer'}:{})};
     if(!href){delete node.properties.href;node.properties['ariaDisabled']='true';node.properties.className=['md-preview-unsafe-link']}
    }
    if(node.tagName==='img')return enhanceImage(node);
    if(node.tagName==='input'){node.properties={type:'checkbox',checked:node.properties?.checked===true,disabled:true,tabIndex:-1};}
    if(node.tagName==='pre'){
     const code=node.children?.find(n=>n.tagName==='code');
     const names=code?.properties?.className;
     const language=Array.isArray(names)?names.map(String).find(s=>/^language-[a-z0-9_+-]+$/i.test(s))?.slice(9):undefined;
     const meta=str(code?.properties?.dataPreviewMeta||node.properties?.dataPreviewMeta);
     if(language==='mermaid'){
      node.properties={...(node.properties||{}),className:['md-preview-code','md-preview-mermaid'],dataPreviewLanguage:'Mermaid source'};
      if(code)node.children=[element('code',[text(textContent(code))],{dataStudioMermaid:'true'})];
     }else{
      node.properties={...(node.properties||{}),className:['md-preview-code'],dataPreviewLanguage:language||'TEXT',...articleCodePresentation(language||'text',meta)};
      if(code)node.children=highlightArticleCode(textContent(code),language||'text',meta);
     }
    }
    walk(node);
    if(node.properties?.dataPreviewComponent)return inheritSourceRange(renderAdvancedArticleBlock(node,++blockSeq),node);
    if(node.tagName==='table')return inheritSourceRange(element('div',[node],{className:['md-preview-table-scroll']}),node);
    // Match the public renderer's standalone title/width figure convention without evaluating remote metadata.
    if(node.tagName==='p'){
     const children=(node.children||[]).filter(n=>n.type!=='text'||n.value?.trim());
     if(children.length===1&&children[0].tagName==='span'&&children[0].properties?.dataPreviewCaption){const placeholder=children[0],caption=str(placeholder.properties?.dataPreviewCaption);return inheritSourceRange(element('figure',[placeholder,element('figcaption',[text(caption)])],{className:['md-preview-figure']}),node);}
     if(children.length===1&&children[0].tagName==='img'){
      const img=children[0],title=str(img.properties?.title);
      if(title||img.properties?.style)return inheritSourceRange(element('figure',[img,...(title?[element('figcaption',[text(title)])]:[])],{className:['md-preview-figure']}),node);
     }
    }
    return node;
   });
  }
  walk(root as Node);
 };
}
const MAX_SOURCE=300_000;
export function renderArticleMarkdown(markdown:string,options:RenderOptions):{html:string;truncated:boolean}{
 const source=typeof markdown==='string'?markdown:'';
 const truncated=source.length>MAX_SOURCE;
 let input=source.slice(0,MAX_SOURCE);
 if(truncated){const line=input.lastIndexOf('\n');if(line>MAX_SOURCE-2000)input=input.slice(0,line)}
 const normalized=normalizeSource(input);
 const pipeline=unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkDirective).use(normalizeMarkdownTree).use(annotateDefinitions,normalized.definitions)
  .use(remarkRehype,{allowDangerousHtml:false,clobberPrefix:'md-preview-fn-'})
  .use(rehypeSlug,{prefix:headingPrefix})
  .use(sanitizeHast,options)
  .use(rehypeKatex,{trust:false,maxExpand:1000,maxSize:20,strict:'ignore'})
  .use(rehypeStringify);
 return {html:String(pipeline.processSync(normalized.source)),truncated};
}

// Re-export for compatibility with the parser regression fixture.
export { articlePreviewSanitizerOptions } from './articleMarkdownPreviewProtocol.ts';
