/** Pure, browser-independent Markdown textarea commands. No save or network side effects. */
export type ArticleEditorCommand='bold'|'italic'|'strike'|'underline'|'wavy'|'highlight'|'clear'|'heading'|'quote'|'unordered'|'ordered'|'task'|'indent'|'outdent'|'link'|'image'|'table'|'hr'|'color'|'background'|'semantic-marker'|'math-inline'|'spoiler'|'abbreviation'|'annotation';
export type ArticleEditorSelection={start:number;end:number;direction?:'forward'|'backward'|'none'};
export type ArticleEditorEdit=ArticleEditorSelection & {value:string};

const normalize=(value:string,selection:ArticleEditorSelection):ArticleEditorSelection=>{
 const bound=(v:number)=>Number.isFinite(v)?Math.max(0,Math.min(value.length,Math.trunc(v))):0;
 const a=bound(selection.start),b=bound(selection.end);return {start:Math.min(a,b),end:Math.max(a,b),direction:selection.direction};
};
function result(value:string,selection:ArticleEditorSelection):ArticleEditorEdit{return {value,...selection}}
function replace(value:string,s:ArticleEditorSelection,insert:string,a=0,b=insert.length):ArticleEditorEdit{
 return {value:value.slice(0,s.start)+insert+value.slice(s.end),start:s.start+a,end:s.start+b,direction:s.direction};
}
const styleOpen=(property:string,value:string)=>'<span style="'+property+':'+value+'">';
const spanClose='</span>';
function wrap(value:string,s:ArticleEditorSelection,open:string,close:string,placeholder:string):ArticleEditorEdit{
 const picked=value.slice(s.start,s.end);
 const before=value.slice(s.start-open.length,s.start),after=value.slice(s.end,s.end+close.length);
 // A single asterisk must never accidentally remove a surrounding bold pair.
 const italic=open==='*'&&close==='*';
 const adjacent=italic&&((value.slice(0,s.start).match(/\*+$/)?.[0].length||0)%2===0||(value.slice(s.end).match(/^\*+/)?.[0].length||0)%2===0);
 if(before===open&&after===close&&s.start>=open.length&&!adjacent){
  return replace(value,{...s,start:s.start-open.length,end:s.end+close.length},picked);
 }
 if(picked.length>=open.length+close.length&&picked.startsWith(open)&&picked.endsWith(close)&&!(italic&&((picked.match(/^\*+/)?.[0].length||0)%2===0||(picked.match(/\*+$/)?.[0].length||0)%2===0))){
  return replace(value,s,picked.slice(open.length,picked.length-close.length));
 }
 const inside=picked||placeholder;
 return replace(value,s,open+inside+close,open.length,open.length+inside.length);
}
function style(value:string,s:ArticleEditorSelection,property:string,color:string,placeholder:string):ArticleEditorEdit{
 const open=styleOpen(property,color);
 if(property==='color'||property==='background-color'){
  // Replace the current generated color of this selection rather than nesting spans.
  const prior=value.slice(0,s.start).match(/<span style="(color|background-color):(#[0-9a-f]{3,8})">$/i);
  if(prior&&prior[1]===property&&value.slice(s.end,s.end+spanClose.length)===spanClose&&prior[0]!==open){
   const body=value.slice(s.start,s.end);return replace(value,{...s,start:s.start-prior[0].length,end:s.end+spanClose.length},open+body+spanClose,open.length,open.length+body.length);
  }
 }
 return wrap(value,s,open,spanClose,placeholder);
}

const heading=/^(#{1,6})[ \t]+/;
const list=/^(?:[-+*]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/;
const quote=/^>[ \t]?/;
function lineCommand(value:string,s:ArticleEditorSelection,command:ArticleEditorCommand,option?:string):ArticleEditorEdit{
 const start=s.start===0?0:value.lastIndexOf('\n',s.start-1)+1;
 // Selection ending at next line's beginning must not format that next line.
 const last=s.end>s.start&&value[s.end-1]==='\n'?s.end-1:s.end;
 const next=value.indexOf('\n',last),end=next<0?value.length:next;
 const original=value.slice(start,end).split('\n');
 const parts=original.map(line=>{const m=line.match(/^([ \t]*)(.*?)(\r?)$/)!;return{indent:m[1],body:m[2],cr:m[3]}});
 if(command==='heading'&&!/^[0-6]$/.test(option||''))return result(value,s);
 const active=parts.filter(p=>p.body.trim()),onlyBlank=active.length===0;
 const matches=(body:string)=>command==='heading'?body.startsWith('#'.repeat(Number(option))+' '):command==='quote'?quote.test(body):command==='unordered'?/^[-+*][ \t]+(?!\[[ xX]\][ \t]+)/.test(body):command==='ordered'?/^\d{1,9}[.)][ \t]+/.test(body):command==='task'?/^[-+*][ \t]+\[[ xX]\][ \t]+/.test(body):false;
 const remove=active.length>0&&active.every(p=>matches(p.body));let ordered=0;
 const lines=parts.map(p=>{
  if(command==='indent')return (p.body.trim()?'  ':'')+p.indent+p.body+p.cr;
  if(command==='outdent')return p.indent.replace(/^(?:\t| {1,2})/,'')+p.body+p.cr;
  if(!p.body.trim()&&!onlyBlank)return p.indent+p.body+p.cr;
  if(!p.body.trim()&&onlyBlank&&parts.length>1)return p.indent+p.body+p.cr;
  const body=p.body;let transformed=body;
  if(command==='heading'){
   const level=Number(option);const plain=body.replace(heading,'');transformed=(level&&!remove?'#'.repeat(level)+' ':'')+plain;
  }else if(command==='quote'){transformed=remove?body.replace(quote,''):quote.test(body)?body:'> '+body;}
  else{
   const plain=body.replace(list,'');const prefix=command==='unordered'?'- ':command==='ordered'?(++ordered)+'. ':'- [ ] ';
   transformed=remove?plain:command==='task'&&matches(body)?body:prefix+plain;
  }
  return p.indent+transformed+p.cr;
 });
 // Translate both selection endpoints, preserving the original text selection
 // rather than surprising the next editing action with newly inserted markers.
 function mapOffset(offset:number){
  if(offset>end)return offset+lines.join('\n').length-(end-start);
  let local=offset-start,at=start;
  for(let i=0;i<original.length;i++){
   const old=original[i],now=lines[i];
   if(local<=old.length){
    let tail=0;while(tail<old.length&&tail<now.length&&old[old.length-tail-1]===now[now.length-tail-1])tail++;
    const from=old.length-tail,to=now.length-tail;
    if(local>=from)return at+to+local-from;
    return at+Math.min(local,to);
   }
   local-=old.length+1;at+=now.length+1;
  }
  return at;
 }
 const joined=lines.join('\n'),nextValue=value.slice(0,start)+joined+value.slice(end);
 return {value:nextValue,start:mapOffset(s.start),end:mapOffset(s.end),direction:s.direction};
}
function clear(value:string,s:ArticleEditorSelection):ArticleEditorEdit{
 if(s.start===s.end)return result(value,s);
 // Expand only a surrounding known generated wrapper, preserving other text.
 let a=s.start,b=s.end;
 for(let pass=0;pass<8;pass++){
  const wrappers=[['**','**'],['~~','~~'],['==','=='],['*','*']] as const;
  let changed=false;
  for(const [open,close] of wrappers)if(a>=open.length&&value.slice(a-open.length,a)===open&&value.slice(b,b+close.length)===close){a-=open.length;b+=close.length;changed=true;break;}
  if(!changed){const span=value.slice(0,a).match(/<span style="(?:color|background-color):#[0-9a-f]{3,8}">$|<span style="text-decoration:underline(?: wavy)?">$/i);if(span&&value.slice(b,b+spanClose.length)===spanClose){a-=span[0].length;b+=spanClose.length;changed=true}}
  if(!changed)break;
 }
 let picked=value.slice(a,b);
 // Strip only matched common syntax; avoid deleting underscores or code contents.
 for(let i=0;i<8;i++){
  const next=picked.replace(/<span style="(?:color|background-color):#[0-9a-f]{3,8}">([^<>]*?)<\/span>/gi,'$1').replace(/<span style="text-decoration:underline(?: wavy)?">([^<>]*?)<\/span>/gi,'$1').replace(/\*\*([^\r\n]+?)\*\*|~~([^\r\n]+?)~~|==([^\r\n]+?)==|\*([^*\r\n]+?)\*/g,(_m,...g:string[])=>g.slice(0,4).find(x=>x!==undefined)||'');
  if(next===picked)break;picked=next;
 }
 return replace(value,{...s,start:a,end:b},picked);
}
const safeOptionUrl=(v:string|undefined)=>{
 if(!v||v.length>2048||/[\s<>()\x00-\x1f]/.test(v)||/^(?:javascript|data|vbscript|file):/i.test(v))return 'https://';
 return /^(?:https?:\/\/|\/(?!\/)|#)/i.test(v)?v:'https://';
};
function link(value:string,s:ArticleEditorSelection,image:boolean,option?:string):ArticleEditorEdit{
 const selected=value.slice(s.start,s.end),label=(selected|| (image?'图片说明':'链接文字')).replace(/[\[\]\r\n]/g,' ');
 const url=safeOptionUrl(option),prefix=(image?'!':'')+'['+label+'](';
 return replace(value,s,prefix+url+')',prefix.length,prefix.length+url.length);
}
function block(value:string,s:ArticleEditorSelection,markdown:string,a=0,b=markdown.length):ArticleEditorEdit{
 const before=value.slice(0,s.start),after=value.slice(s.end),left=before&&!before.endsWith('\n\n')?(before.endsWith('\n')?'\n':'\n\n'):'',right=after&&!after.startsWith('\n\n')?(after.startsWith('\n')?'\n':'\n\n'):'';
 return replace(value,s,left+markdown+right,left.length+a,left.length+b);
}
/** All changes are returned as one undoable string replacement; caller owns
 * focus/history and persists only on explicit save. */
export function applyArticleEditorCommand(value:string,selection:ArticleEditorSelection,command:ArticleEditorCommand|string,option?:string):ArticleEditorEdit{
 const s=normalize(value,selection);
 switch(command){
  case 'semantic-marker':{
   const variant=option||'primary';if(!['primary','secondary','tertiary','error','tip'].includes(variant))return result(value,s);
   const picked=value.slice(s.start,s.end);if(/[\r\n]/.test(picked))return result(value,s);
   const existing=value.slice(s.end).match(/^==(?:\{\.(primary|secondary|tertiary|error|tip)\})?/);
   if(value.slice(s.start-2,s.start)==='=='&&existing){
    const close='=={.'+variant+'}';
    if(existing[0]===close)return replace(value,{...s,start:s.start-2,end:s.end+existing[0].length},picked);
    return replace(value,{...s,start:s.start-2,end:s.end+existing[0].length},'=='+picked+close,2,2+picked.length);
   }
   return wrap(value,s,'==','=={.'+variant+'}','高亮文字');
  }
  case 'math-inline':{const picked=value.slice(s.start,s.end);return /[\r\n]/.test(picked)?result(value,s):wrap(value,s,'$','$','x^2+y^2=z^2')}
  case 'spoiler':{const picked=value.slice(s.start,s.end);return /[\]\r\n]/.test(picked)?result(value,s):wrap(value,s,':spoiler[',']','需要隐藏的内容')}
  case 'abbreviation':case 'annotation':{
   const picked=value.slice(s.start,s.end),annotation=command==='annotation';
   if((!annotation&&/[\[\]\r\n]/.test(picked))||picked.length>1000)return result(value,s);
   let label=annotation?'note':picked||'TERM',i=1;
   if(!annotation&&value.includes('*['+label+']:'))return result(value,s);
   while(annotation&&value.includes('[+'+label+']'))label='note-'+(++i);
   const eol=value.includes('\r\n')?'\r\n':'\n',text=annotation?(picked?picked+' ':'')+'[+'+label+']':label;
   const body=value.slice(0,s.start)+text+value.slice(s.end);
   const prefix=(body.endsWith(eol+eol)?'':body.endsWith(eol)?eol:eol+eol)+(annotation?'[+'+label+']:'+(option==='rich'?eol+'  ':' '):'*['+label+']: ');
   const description=annotation?(option==='rich'?'**补充说明**'+eol+eol+'  - 第一项'+eol+'  - 第二项':'填写注释内容'):'填写术语全称';
   return {value:body+prefix+description,start:body.length+prefix.length,end:body.length+prefix.length+description.length,direction:s.direction};
  }
  case 'bold':return wrap(value,s,'**','**','加粗文字');
  case 'italic':return wrap(value,s,'*','*','斜体文字');
  case 'strike':return wrap(value,s,'~~','~~','删除线文字');
  case 'highlight':return wrap(value,s,'==','==','高亮文字');
  case 'underline':return wrap(value,s,styleOpen('text-decoration','underline'),spanClose,'下划线文字');
  case 'wavy':return wrap(value,s,styleOpen('text-decoration','underline wavy'),spanClose,'波浪下划线文字');
  case 'color':case 'background':return /^#(?:[a-f\d]{3}|[a-f\d]{4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(option||'')?style(value,s,command==='color'?'color':'background-color',option!.toLowerCase(),'文字'):result(value,s);
  case 'clear':return clear(value,s);
  case 'heading':case 'quote':case 'unordered':case 'ordered':case 'task':case 'indent':case 'outdent':return lineCommand(value,s,command,option);
  case 'link':case 'image':return link(value,s,command==='image',option);
  case 'table':{
   const selected=value.slice(s.start,s.end);
   const cell=selected?selected.replace(/\\/g,'\\\\').replace(/\|/g,'\\|').replace(/\r\n?|\n/g,' ').replace(/^\s+|\s+$/g,''):'列1';
   const table='| '+(cell||'列1')+' | 列2 |\n| --- | --- |\n| 内容 | 内容 |';
   return block(value,s,table,2,2+(cell||'列1').length);
  }
  case 'hr':return block(value,{...s,start:s.end},'---',3,3);
  default:return result(value,s);
 }
}

