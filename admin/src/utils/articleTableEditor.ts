import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkDirective from 'remark-directive';
import type {ArticleEditorSelection,ArticleEditorEdit} from './articleEditorCommands';

export type ArticleTableAlignment='left'|'center'|'right'|null;
export interface ArticleTable {headers:string[];rows:string[][];align:ArticleTableAlignment[]}
export type ArticleTableModel=ArticleTable;
export interface ArticleTableMatch {table:ArticleTable;start:number;end:number;eol:string;source:string}
export const ARTICLE_TABLE_MAX_COLUMNS=40;
export const ARTICLE_TABLE_MAX_ROWS=200;
export const ARTICLE_TABLE_MAX_CELL_LENGTH=4000;
const MAX_SOURCE=300000;
type AST={type:string;children?:AST[];align?:ArticleTableAlignment[];position?:{start:{line:number;offset:number};end:{line:number;offset:number}}};
type Line={text:string;offset:number;end:number;eol:string};
const parser=unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkDirective);
const alignment=(v:unknown):v is ArticleTableAlignment=>v===null||v==='left'||v==='center'||v==='right';
const int=(n:number,min:number,max:number)=>Number.isFinite(n)?Math.max(min,Math.min(max,Math.trunc(n))):min;
function normalizeSelection(value:string,s:ArticleEditorSelection){const a=int(s.start,0,value.length),b=int(s.end,0,value.length);return {start:Math.min(a,b),end:Math.max(a,b),direction:s.direction}}
function linesOf(value:string){const lines:Line[]=[];let offset=0;for(const m of value.matchAll(/([^\r\n]*)(\r\n|\n|\r|$)/g)){if(m[0]===''&&lines.length&&!lines.at(-1)?.eol)continue;lines.push({text:m[1],offset,end:offset+m[1].length,eol:m[2]});offset+=m[0].length;}return lines}
function lineAt(lines:Line[],offset:number){let lo=0,hi=lines.length-1;while(lo<hi){const mid=(lo+hi+1)>>1;if(lines[mid].offset<=offset)lo=mid;else hi=mid-1}return lo}
function protectedLines(lines:Line[]){
 const safe:boolean[]=[];let fence='',directives:number[]=[];
 for(const {text} of lines){
  const fd=text.match(/^\s{0,3}(\x60{3,}|~{3,})(.*)$/);
  if(fence){safe.push(true);if(fd&&fd[1][0]===fence[0]&&fd[1].length>=fence.length&&!fd[2].trim())fence='';continue}
  if(fd){fence=fd[1];safe.push(true);continue}
  const directive=text.match(/^\s*(:{3,})(.*)$/);
  if(directive){safe.push(true);if(directive[2].trim())directives.push(directive[1].length);else if(directives.length&&directive[1].length>=directives.at(-1)!)directives.pop();continue}
  safe.push(directives.length!==0||/^(?: {4}|\t| {0,3}>)/.test(text));
 }
 return safe;
}
function splitCells(line:string):string[]|null{
 if(!line||/^\s/.test(line)||line.length>ARTICLE_TABLE_MAX_CELL_LENGTH*ARTICLE_TABLE_MAX_COLUMNS+100)return null;
 const parts:string[]=[];let begin=0,backslashes=0;
 for(let i=0;i<line.length;i++){
  const c=line[i];if(c==='|'&&backslashes%2===0){parts.push(line.slice(begin,i));begin=i+1;}backslashes=c==='\\'?backslashes+1:0;
 }
 parts.push(line.slice(begin));if(line.startsWith('|'))parts.shift();if(parts.at(-1)?.trim()===''&&begin>0&&line.slice(begin).trim()==='')parts.pop();
 const cells=parts.map(x=>x.replace(/^[ \t]+|[ \t]+$/g,''));
 return cells.length&&cells.length<=ARTICLE_TABLE_MAX_COLUMNS&&cells.every(x=>x.length<=ARTICLE_TABLE_MAX_CELL_LENGTH)?cells:null;
}
function validTable(t:ArticleTable):boolean{
 if(!t||!Array.isArray(t.headers)||!Array.isArray(t.rows)||!Array.isArray(t.align))return false;
 const n=t.headers.length;const cell=(v:unknown)=>typeof v==='string'&&v.length<=ARTICLE_TABLE_MAX_CELL_LENGTH&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
 return n>=1&&n<=ARTICLE_TABLE_MAX_COLUMNS&&t.headers.every(cell)&&t.align.length===n&&t.align.every(alignment)&&t.rows.length<=ARTICLE_TABLE_MAX_ROWS&&t.rows.every(row=>Array.isArray(row)&&row.length===n&&row.every(cell));
}
function escapeCell(raw:string){
 const value=raw.replace(/\r\n?|\n/g,' ').replace(/\t/g,' ').replace(/^[ \t]+|[ \t]+$/g,'');
 let out='',backslashes=0;
 for(const ch of value){if(ch==='|'&&backslashes%2===0)out+='\\';out+=ch;backslashes=ch==='\\'?backslashes+1:0;}return out;
}
export function createArticleTable(columns=2,rows=1):ArticleTable{
 const n=int(columns,1,ARTICLE_TABLE_MAX_COLUMNS),m=int(rows,0,ARTICLE_TABLE_MAX_ROWS);
 return {headers:Array.from({length:n},(_,i)=>'列'+(i+1)),rows:Array.from({length:m},()=>Array(n).fill('') as string[]),align:Array(n).fill(null)};
}
export function serializeArticleTable(table:ArticleTable,eol='\n'):string|null{
 if(!validTable(table)||!['\n','\r\n','\r'].includes(eol))return null;
 const row=(cells:string[])=>'| '+cells.map(escapeCell).join(' | ')+' |';
 const delimiter=table.align.map(a=>a==='center'?':---:':a==='left'?':---':a==='right'?'---:':'---');
 const source=[row(table.headers),row(delimiter),...table.rows.map(row)].join(eol);
 if(source.length>MAX_SOURCE)return null;
 // Check that the serialized source really is one table, not a malformed
 // delimiter, paragraph, or an accidental second block.
 try{const nodes=(parser.parse(source) as unknown as AST).children||[],parsed=nodes[0];if(nodes.length!==1||parsed?.type!=='table'||parsed.align?.length!==table.headers.length||parsed.children?.length!==table.rows.length+1||parsed.children?.some(x=>x.children?.length!==table.headers.length))return null;}catch{return null}
 return source;
}
function meaning(node:AST){return JSON.stringify(node,(key,value)=>key==='position'?undefined:value)}
function matchTable(value:string,selection:ArticleEditorSelection):ArticleTableMatch|null{
 if(!value||value.length>MAX_SOURCE)return null;
 const sel=normalizeSelection(value,selection),lines=linesOf(value),blocked=protectedLines(lines),tree=parser.parse(value) as unknown as AST;
 for(const node of tree.children||[]){
  if(node.type!=='table'||!node.position||!node.align||node.align.length>ARTICLE_TABLE_MAX_COLUMNS||!node.align.every(alignment))continue;
  const a=node.position.start.line-1,b=node.position.end.line-1;
  if(a<0||b>=lines.length||b-a<1||b-a>ARTICLE_TABLE_MAX_ROWS+1||blocked.slice(a,b+1).some(Boolean))continue;
  const start=lines[a].offset,end=lines[b].end;
  if(sel.start<start||sel.end>end)continue;
  const rows=lines.slice(a,b+1).map(x=>splitCells(x.text));if(rows.some(row=>!row||row.length!==node.align!.length))continue;
  const [headers,,...body]=rows as string[][];
  const table:ArticleTable={headers,rows:body,align:[...node.align]},eol=lines[a].eol||'\n',source=value.slice(start,end);
  const serialized=serializeArticleTable(table,eol);if(serialized===null)continue;
  const roundTrip=(parser.parse(serialized) as unknown as AST).children?.[0];
  if(!roundTrip||meaning(node)!==meaning(roundTrip))continue;
  return {table,start,end,eol,source};
 }
 return null;
}
/** Only a complete, currently valid root GFM table enclosing the selection. */
export function detectArticleTable(value:string,selection:ArticleEditorSelection):ArticleTableMatch|null{
 try{return matchTable(value,selection)}catch{return null}
}
/** Distinguish a rejected/complex existing table from a genuinely empty
 * insertion context. Nested and ragged AST tables are included, as are
 * adjacent malformed delimiter-looking rows. */
export function hasArticleTableContext(value:string,selection:ArticleEditorSelection):boolean{
 if(!value)return false;if(value.length>MAX_SOURCE)return true;
 try{
  const sel=normalizeSelection(value,selection),lines=linesOf(value),a=lineAt(lines,sel.start),b=lineAt(lines,sel.end);
  const tree=parser.parse(value) as unknown as AST;
  function intersects(n:AST):boolean{
   const p=n.position;if(n.type==='table'&&p&&a<=p.end.line-1&&b>=p.start.line-1)return true;
   return !!n.children?.some(intersects);
  }
  if(intersects(tree))return true;
  // A visibly table-like delimiter with neighboring pipes is sufficient to
  // prevent insertion even if a malformed row made it fail GFM parsing.
  const delimiter=(x:string)=>/^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/.test(x);
  for(let i=Math.max(0,a-1);i<=Math.min(lines.length-1,b+1);i++)if(delimiter(lines[i].text)&&((i>0&&lines[i-1].text.includes('|'))||(i+1<lines.length&&lines[i+1].text.includes('|'))))return true;
  return false;
 }catch{return true}
}
export function canInsertArticleTable(value:string,selection:ArticleEditorSelection):boolean{
 if(value.length>MAX_SOURCE||hasArticleTableContext(value,selection))return false;
 try{
  const sel=normalizeSelection(value,selection),lines=linesOf(value),i=lineAt(lines,sel.end);
  if(protectedLines(lines)[i])return false;
  const tree=parser.parse(value) as unknown as AST;
  return !(tree.children||[]).some(node=>node.position&&i>=node.position.start.line-1&&i<=node.position.end.line-1&&!['paragraph','heading','thematicBreak'].includes(node.type));
 }catch{return false}
}
function eolFor(value:string){return value.match(/\r\n|\n|\r/)?.[0]||'\n'}
export function applyArticleTable(value:string,selection:ArticleEditorSelection,table:ArticleTable,existing?:ArticleTableMatch|null):ArticleEditorEdit{
 const sel=normalizeSelection(value,selection),unchanged={value,...sel};
 if(value.length>MAX_SOURCE)return unchanged;
 try{
  const actual=existing===undefined?detectArticleTable(value,sel):existing;
  if(actual){
   // The modal represents a snapshot, not an instruction to overwrite a
   // changed document. Re-detect and compare exact ranges and raw source.
   const confirmed=detectArticleTable(value,{start:actual.start,end:actual.end});
   if(!confirmed||confirmed.start!==actual.start||confirmed.end!==actual.end||confirmed.source!==actual.source)return unchanged;
   const markdown=serializeArticleTable(table,confirmed.eol);if(markdown===null)return unchanged;
   return {value:value.slice(0,confirmed.start)+markdown+value.slice(confirmed.end),start:confirmed.start,end:confirmed.start+markdown.length,direction:sel.direction};
  }
  const lines=linesOf(value),i=lineAt(lines,sel.end),line=lines[i];
  if(!canInsertArticleTable(value,sel))return unchanged;
  const eol=eolFor(value),markdown=serializeArticleTable(table,eol);if(markdown===null)return unchanged;
  const at=line.end,before=value.slice(0,at),after=value.slice(at);
  const left=before&&!before.endsWith(eol+eol)?(before.endsWith(eol)?eol:eol+eol):'';
  const right=after&&!after.startsWith(eol+eol)?(after.startsWith(eol)?eol:eol+eol):'';
  return {value:before+left+markdown+right+after,start:at+left.length,end:at+left.length+markdown.length,direction:sel.direction};
 }catch{return unchanged}
}
/** Strict bounded CSV/TSV parser; no eval, URLs, clipboard permissions or
 * network. Quoted escaped quotes and embedded newlines are supported. */
function parseDelimited(text:string,separator:string):string[][]|null{
 const rows:string[][]=[];let row:string[]=[],field='',quoted=false,closed=false,fieldStart=true;
 const pushField=()=>{if(field.length>ARTICLE_TABLE_MAX_CELL_LENGTH||row.length>=ARTICLE_TABLE_MAX_COLUMNS)return false;row.push(field);field='';closed=false;fieldStart=true;return true};
 const pushRow=()=>{if(!pushField()||rows.length>ARTICLE_TABLE_MAX_ROWS)return false;rows.push(row);row=[];return true};
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true}}else if(ch==='\r'){if(text[i+1]==='\n')i++;field+='\n'}else field+=ch;}
  else if(ch===separator){if(!pushField())return null}
  else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&text[i+1]==='\n')i++;if(!pushRow())return null}
  else if(ch==='"'&&fieldStart&&!closed){quoted=true;fieldStart=false}
  else{if(closed||ch==='"')return null;field+=ch;fieldStart=false;}
  if(field.length>ARTICLE_TABLE_MAX_CELL_LENGTH)return null;
 }
 if(quoted)return null;
 if(row.length||field.length||closed||!rows.length)if(!pushRow())return null;
 return rows;
}
const clipboardCell=(v:string)=>v.replace(/\\/g,'\\\\').replace(/([|*_~\x60\[\]<>!])/g,'\\$1');
export function parseClipboardTable(text:string,delimiter:'auto'|'tsv'|'csv'='auto'):ArticleTable|null{
 if(typeof text!=='string'||!text.trim()||text.length>MAX_SOURCE||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))return null;
 const value=text.replace(/^\uFEFF/,'');
 for(const sep of delimiter==='tsv'?['\t']:delimiter==='csv'?[',']:['\t',',']){
  const rows=parseDelimited(value,sep);if(!rows||!rows.length)continue;
  const n=rows[0].length;if(n<2||n>ARTICLE_TABLE_MAX_COLUMNS||rows.length>ARTICLE_TABLE_MAX_ROWS+1||rows.some(row=>row.length!==n))continue;
  const [headers,...body]=rows.map(row=>row.map(clipboardCell));const t={headers,rows:body,align:Array(n).fill(null)};
  if(validTable(t))return t;
 }
 return null;
}