/** Private local adaptation of the public file/code-tree plugins. Input is
 * Markdown AST data only; no imports, filesystem, raw HTML, or executable code. */
interface TreeMarkdownNode {
 type:string; name?:string; value?:string; lang?:string; meta?:string;
 children?:TreeMarkdownNode[]; attributes?:Record<string,unknown>; data?:Record<string,unknown>; position?:{start:{line:number;column?:number};end:{line:number;column?:number}};
}
interface Hast {type:string;tagName?:string;value?:string;properties?:Record<string,unknown>;children?:Hast[]}
interface Entry {source?:Record<string,unknown>;name:string;comment:string;status?:'added'|'deleted';emphasized:boolean;directory:boolean;explicit:boolean;children:Entry[]}
interface File {source?:Record<string,unknown>;name:string;path:string;index:number;lang:string;value:string;meta:string;active:boolean}
interface Nav {name:string;children:Nav[];file?:File}
const t=(value:string):Hast=>({type:'text',value});
const el=(tagName:string,cls:string,children:Hast[]=[],props:Record<string,unknown>={}):Hast=>({type:'element',tagName,properties:{...(cls?{className:cls.split(' ')}:{}),...props},children});
function source(node:TreeMarkdownNode):Record<string,unknown>{const p=node.position;if(!p)return {};const a=p.start.line,b=Math.max(a,p.end.line-(p.end.column===1&&p.end.line>a?1:0));return Number.isSafeInteger(a)&&a>=1&&Number.isSafeInteger(b)&&b>=a&&b<=300001?{dataSourceStart:a,dataSourceEnd:b}:{}}
const str=(v:unknown)=>typeof v==='string'?v:'';
const label=(node:TreeMarkdownNode):string=>node.value??node.children?.map(label).join('')??'';
function attributes(meta?:string|null){const out:Record<string,string|boolean>=Object.create(null);for(const m of String(meta??'').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").matchAll(/([A-Za-z:][\w:-]*)(?:=(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))if(m[1])out[m[1]]=m[2]??m[3]??m[4]??true;return out}
function entry(raw:string,emphasized=false):Entry{
 let name=raw.trim(),status:Entry['status'];if(name.startsWith('++ ')){status='added';name=name.slice(3).trim()}else if(/^(?:--|−|–) /.test(name)){status='deleted';name=name.replace(/^(?:--|−|–) /,'').trim()}
 let comment='';const m=name.match(/^(.*?)\s+#\s+(.+)$/);if(m){name=m[1].trim();comment=m[2].trim().slice(0,500)}
 if(/^\*\*.*\*\*$/.test(name)){name=name.slice(2,-2);emphasized=true}
 const explicit=/[\\/]$/.test(name);return {name:name.replace(/[\\/]$/,'').slice(0,500),status,comment,emphasized,directory:explicit,explicit,children:[]}
}
function listEntries(node:TreeMarkdownNode,depth=0,limit={n:0}):Entry[]{if(depth>24)return[];return(node.children||[]).filter(item=>item.type==='listItem').flatMap(item=>{
 if(++limit.n>1000)return[];const nested=item.children?.find(x=>x.type==='list'),parts=item.children?.filter(x=>x!==nested)||[];const strong=(v:TreeMarkdownNode):boolean=>v.type==='strong'||!!v.children?.some(strong);const e=entry(parts.map(label).join(' '),parts.some(strong));e.children=nested?listEntries(nested,depth+1,limit):[];e.directory||=e.children.length>0;e.source=source(item);return e.name?[e]:[]
})}
function textTree(value:string,startLine?:number):Entry[]{const rows:{depth:number;e:Entry}[]=[];for(const [index,line] of value.split(/\r?\n/).slice(0,1000).entries()){
 let source=line.replace(/\t/g,'    ').trimEnd();if(!source.trim())continue;
 let depth=0;while(/^(?:│   |\|   |    )/.test(source)){source=source.slice(4);depth++}
 const b=source.match(/^(?:├──|└──|\+---|\\---)\s*/);if(b){source=source.slice(b[0].length);depth++}
 const e=entry(source);if(startLine&&Number.isSafeInteger(startLine+index)&&startLine+index<=300001)e.source={dataSourceStart:startLine+index,dataSourceEnd:startLine+index};if(e.name)rows.push({depth,e})
 }const minimum=Math.min(...rows.map(r=>r.depth)),roots:Entry[]=[],stack:Entry[]=[];
 for(const {depth:original,e} of rows){const d=Math.min(original-minimum,stack.length,24);if(d===0)roots.push(e);else{stack[d-1].children.push(e);stack[d-1].directory=true}stack[d]=e;stack.length=d+1}return roots}
function icon(name:string,dir:boolean){const ext=name.split('.').pop()?.toLowerCase();return el('span','md-preview-tree-icon m3-file-tree__icon',[t(dir?'▣':ext==='ts'||ext==='js'?'◈':ext==='json'?'{}':'▪')],{ariaHidden:'true',dataTreeKind:dir?'directory':'file',...(!dir&&ext&&/^[a-z0-9]{1,12}$/.test(ext)?{dataTreeExtension:ext}:{})})}
const indicator=(blank=false)=>el('span','m3-disclosure__indicator'+(blank?' m3-disclosure__indicator--spacer':''),blank?[]:[t('▸')],{ariaHidden:'true'});
function disclosure(summary:Hast[],content:Hast[],cls:string,row:string,branch:string,open:boolean){return el('details','m3-disclosure '+cls,[el('summary','m3-disclosure__summary '+row,[indicator(),...summary]),el('div','m3-disclosure__content '+branch,content)],open?{open:true}:{})}
function fileList(entries:Entry[],level=1):Hast{return el('ul',level===1?'m3-file-tree__root':'m3-file-tree__children',entries.map(e=>{
 const cls='m3-file-tree__node m3-file-tree__node--'+(e.directory?'directory':'file')+(e.status?' m3-file-tree__node--'+e.status:'')+(e.emphasized?' m3-file-tree__node--emphasized':'');
 const row=[el('span','m3-file-tree__diff',[t(e.status==='added'?'+':e.status==='deleted'?'-':'')]),icon(e.name,e.directory),el('span','m3-file-tree__name',[t(e.name)]),...(e.comment?[el('span','m3-file-tree__comment',[t(e.comment)])]:[])];
 return el('li',cls,[e.children.length?disclosure(row,[fileList(e.children,level+1)],'m3-file-tree__disclosure','m3-file-tree__row','m3-file-tree__branch',!e.explicit):el('div','m3-file-tree__row',[indicator(true),...row])],{role:'treeitem',ariaLevel:level,...e.source})
 }),{role:level===1?'tree':'group'})}
function fileTree(entries:Entry[],meta:Record<string,unknown>):TreeMarkdownNode|null{if(!entries.length)return null;const title=str(meta.title).slice(0,200);return wrap('m3-file-tree not-prose',[...(title?[el('div','m3-file-tree__header',[icon('',true),el('span','m3-file-tree__title',[t(title)])])]:[]),fileList(entries)],{dataIconMode:meta.icon==='simple'?'simple':'colored',...(title?{ariaLabel:title}:{})})}
function wrap(cls:string,children:Hast[],props:Record<string,unknown>={}):TreeMarkdownNode{return {type:'blockquote',children:[],data:{hName:'div',hProperties:{className:cls.split(' '),...props},hChildren:children}}}
function readFiles(nodes:TreeMarkdownNode[]):File[]{return nodes.filter(n=>n.type==='code').slice(0,64).map((n,index)=>{
 const meta=attributes(n.meta),lang=str(n.lang)||'text';let path=str(meta.title)||str(meta.file)||'file-'+(index+1)+'.'+lang;path=path.replace(/\\/g,'/').replace(/^\.?\//,'').trim().slice(0,500);if(!path||!path.split('/').filter(Boolean).length)path='file-'+(index+1)+'.'+lang;
 return {index,source:source(n),name:path.split('/').filter(Boolean).at(-1)||path,path,lang,value:str(n.value),meta:str(n.meta),active:!!(meta[':active']||meta.active)}
})}
function navTree(files:File[]):Nav[]{const roots:Nav[]=[];for(const file of files){const parts=file.path.split('/').filter(Boolean);let children=roots;for(const part of parts.slice(0,-1).slice(0,24)){let node=children.find(n=>!n.file&&n.name===part);if(!node){node={name:part,children:[]};children.push(node)}children=node.children}children.push({name:file.name,children:[],file})}return roots}
function navList(nodes:Nav[],active:number,level=1):Hast{return el('ul',level===1?'m3-code-tree__tree-root':'m3-code-tree__sub-tree',nodes.map(n=>{
 const file=n.file,selected=file?.index===active;if(file)return el('li','m3-code-tree__tree-node m3-code-tree__tree-node--file',[el('button','m3-code-tree__file-btn'+(selected?' m3-code-tree__file-btn--active':''),[indicator(true),icon(n.name,false),el('span','m3-code-tree__file-name',[t(n.name)])],{type:'button',dataFileTarget:String(file.index),ariaPressed:String(selected),title:file.path})],{role:'treeitem',ariaLevel:level,ariaSelected:String(selected)});
 return el('li','m3-code-tree__tree-node m3-code-tree__tree-node--dir',[disclosure([icon(n.name,true),el('span','m3-code-tree__dir-name',[t(n.name)])],[navList(n.children,active,level+1)],'m3-code-tree__disclosure','m3-code-tree__dir-label','m3-code-tree__branch',true)],{role:'treeitem',ariaLevel:level})
 }),{role:level===1?'tree':'group'})}
function codeTree(node:TreeMarkdownNode):TreeMarkdownNode|null{
 const files=readFiles(node.children||[]);if(!files.length||node.children?.some(n=>n.type!=='code'&&!n.data?.directiveLabel)||node.children?.filter(n=>n.type==='code').length!==files.length)return null;
 const meta=node.attributes||{},entryPath=str(meta.entry).replace(/\\/g,'/').replace(/^\.?\//,'').trim();
 const active=(entryPath?files.find(f=>f.path===entryPath||f.path.endsWith('/'+entryPath)||f.name===entryPath):files.find(f=>f.active))?.index??0;
 const rawHeight=str(meta.height),hm=rawHeight.match(/^(\d+(?:\.\d{1,2})?)(px|rem)$/),height=hm&&Number(hm[1])*(hm[2]==='rem'?16:1)>=288&&Number(hm[1])*(hm[2]==='rem'?16:1)<=960?rawHeight:'';
 const title=str(meta.title).slice(0,200)||'代码文件';
 const panels=files.map(f=>el('div','m3-code-tree__panel',[el('pre','',[el('code',/^[-+\w]+$/.test(f.lang)?'language-'+f.lang:'',[t(f.value)],{dataPreviewMeta:f.meta})])],{dataFilePath:String(f.index),...f.source,...(f.index===active?{}:{hidden:true})}));
 return wrap('m3-code-tree not-prose',[el('div','m3-code-tree__header',[el('div','m3-code-tree__header-start',[icon('',true),el('span','m3-code-tree__title',[t(title)])])]),el('div','m3-code-tree__body',[el('nav','m3-code-tree__nav',[navList(navTree(files),active)],{ariaLabel:'文件目录'}),el('div','m3-code-tree__content',panels,{role:'region',ariaLabel:'文件内容'})])],{dataIconMode:meta.icon==='simple'?'simple':'colored',ariaLabel:title,...(height?{dataStudioTreeHeight:height}:{})})
}
/** Only handles inline file tree syntax. Caller uses original safe static
 * fallback for unsupported imports, malformed or mixed content. */
export function renderArticleMarkdownTree(node:TreeMarkdownNode):TreeMarkdownNode|null{
 if(node.type==='code'&&node.lang?.toLowerCase()==='file-tree')return fileTree(textTree(str(node.value),node.position?node.position.start.line+1:undefined),attributes(node.meta));
 if(node.type==='containerDirective'&&node.name==='file-tree'){const list=node.children?.find(n=>n.type==='list');return list&&!node.children?.some(n=>n!==list&&!n.data?.directiveLabel)?fileTree(listEntries(list),node.attributes||{}):null}
 if(node.type==='containerDirective'&&node.name==='code-tree')return codeTree(node);
 return null
}
