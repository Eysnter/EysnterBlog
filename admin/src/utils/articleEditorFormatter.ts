import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkDirective from 'remark-directive';
import type {ArticleEditorSelection,ArticleEditorEdit} from './articleEditorCommands';

/** Explicit, conservative source formatter. It does not serialize the AST:
 * all cell contents and unrelated lines remain verbatim. The resulting source
 * must parse to the identical structure (without positions), or nothing changes. */
type AST={type:string;children?:AST[];align?:(string|null)[];position?:{start:{line:number};end:{line:number}}};
type Line={text:string;eol:string;offset:number};
const parser=unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkDirective);
function linesOf(value:string){const out:Line[]=[];let offset=0;for(const match of value.matchAll(/([^\r\n]*)(\r\n|\r|\n|$)/g)){out.push({text:match[1],eol:match[2],offset});offset+=match[0].length;}return out}
function safeLines(lines:Line[]){
 const safe:boolean[]=[];let fence='',directives:number[]=[];
 for(const {text} of lines){
  const fd=text.match(/^\s{0,3}(\x60{3,}|~{3,})(.*)$/);
  if(fence){safe.push(false);if(fd&&fd[1][0]===fence[0]&&fd[1].length>=fence.length&&!fd[2].trim())fence='';continue}
  if(fd){fence=fd[1];safe.push(false);continue}
  // Also protect the site's spaced/nested ::: directives, which remark may
  // otherwise parse as plain text before the site's normalization.
  const directive=text.match(/^\s*(:{3,})(.*)$/);
  if(directive){safe.push(false);if(directive[2].trim())directives.push(directive[1].length);else if(directives.length&&directive[1].length>=directives.at(-1)!)directives.pop();continue}
  safe.push(directives.length===0);
 }
 return safe;
}
function splitCells(line:string):string[]|null{
 if(!line||/^\s/.test(line)||line.length>4000)return null;
 const parts:string[]=[];let begin=0,backslashes=0;
 for(let i=0;i<line.length;i++){
  const c=line[i];
  if(c==='|'&&backslashes%2===0){parts.push(line.slice(begin,i));begin=i+1}
  backslashes=c==='\\'?backslashes+1:0;
 }
 parts.push(line.slice(begin));
 if(line.startsWith('|'))parts.shift();
 if(parts.at(-1)?.trim()===''&&begin>0&&line.slice(begin).trim()==='')parts.pop();
 const cells=parts.map(x=>x.replace(/^[ \t]+|[ \t]+$/g,''));
 // HTML fragments are deliberately untouched, even if the AST is equivalent.
 if(!cells.length||cells.some(c=>c.length>500||/<[!/A-Za-z]/.test(c)))return null;
 return cells;
}
function width(v:string){let count=0;for(const c of v){if(/\p{Mark}/u.test(c))continue;count+=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\uFF00-\uFFEF]|\p{Extended_Pictographic}/u.test(c)?2:1;}return count}
const fill=(v:string,w:number)=>v+' '.repeat(Math.max(0,w-width(v)));
function alignTable(lines:Line[],a:number,b:number,columns:(string|null)[]):string[]|null{
 if(columns.length<1||columns.length>40||b-a>1000||b-a<1)return null;
 const rows=lines.slice(a,b+1).map(l=>splitCells(l.text));
 if(rows.some(row=>!row||row.length!==columns.length))return null;
 const cells=rows as string[][];
 if(cells[1].some((c,i)=>!/^:?-+:?$/.test(c)||(columns[i]==='left'||columns[i]==='center')!==c.startsWith(':')||(columns[i]==='right'||columns[i]==='center')!==c.endsWith(':')))return null;
 const widths=columns.map((alignment,i)=>Math.max(3+(alignment==='center'?2:alignment?1:0),...cells.filter((_,r)=>r!==1).map(row=>width(row[i]))));
 return cells.map((row,r)=>'| '+row.map((cell,i)=>{
  const alignment=columns[i],w=widths[i];
  if(r===1){const left=alignment==='left'||alignment==='center'?':':'',right=alignment==='right'||alignment==='center'?':':'';return left+'-'.repeat(w-left.length-right.length)+right}
  return fill(cell,w);
 }).join(' | ')+' |');
}
function semantics(tree:unknown){return JSON.stringify(tree,(key,value)=>key==='position'?undefined:value)}
const noHTML=(n:AST):boolean=>n.type!=='html'&&!(n.children||[]).some(x=>!noHTML(x));
export function formatArticleMarkdown(value:string,selection:ArticleEditorSelection):ArticleEditorEdit{
 const bound=(n:number)=>Number.isFinite(n)?Math.max(0,Math.min(value.length,Math.trunc(n))):0;
 const aa=bound(selection.start),bb=bound(selection.end),start=Math.min(aa,bb),end=Math.max(aa,bb),original={value,start,end,direction:selection.direction};
 if(!value||value.length>300000)return original;
 try{
  const tree=parser.parse(value) as unknown as AST,lines=linesOf(value),safe=safeLines(lines),next=lines.map(l=>l.text);
  const lineAt=(offset:number)=>{let lo=0,hi=lines.length-1;while(lo<hi){const mid=(lo+hi+1)>>1;if(lines[mid].offset<=offset)lo=mid;else hi=mid-1;}return lo};
  const first=start===end?0:lineAt(start),last=start===end?lines.length-1:lineAt(Math.max(start,end-1));
  const permitted=(a:number,b:number)=>a>=first&&b<=last&&a>=0&&b<lines.length&&safe.slice(a,b+1).every(Boolean);
  for(const node of tree.children||[]){
   if(!node.position)continue;const a=node.position.start.line-1,b=node.position.end.line-1;
   if(node.type==='table'&&permitted(a,b)&&node.align){const formatted=alignTable(lines,a,b,node.align);if(formatted)for(let i=0;i<formatted.length;i++)next[a+i]=formatted[i];}
   // A single trailing ASCII space is not a Markdown hard break. Only
   // unindented, ordinary root paragraphs/headings, not raw HTML or backticks.
   else if((node.type==='paragraph'||node.type==='heading')&&noHTML(node)){
    for(let i=Math.max(a,first);i<=Math.min(b,last);i++)if(safe[i]&&/^\S.*[^ \t\\] $/.test(next[i])&&!/[\x60]/.test(next[i]))next[i]=next[i].slice(0,-1);
   }
  }
  const formatted=lines.map((line,i)=>next[i]+line.eol).join('');
  if(formatted===value||semantics(tree)!==semantics(parser.parse(formatted)))return original;
  const offsets:number[]=[];let at=0;for(let i=0;i<lines.length;i++){offsets.push(at);at+=next[i].length+lines[i].eol.length;}
  const map=(offset:number)=>{if(offset===value.length)return formatted.length;const i=lineAt(offset),local=offset-lines[i].offset,old=lines[i].text,updated=next[i];if(local>=old.length)return offsets[i]+updated.length+(local-old.length);if(old===updated)return offsets[i]+local;
   let prefix=0;while(prefix<old.length&&prefix<updated.length&&old[prefix]===updated[prefix])prefix++;
   let suffix=0;while(suffix<old.length-prefix&&suffix<updated.length-prefix&&old[old.length-1-suffix]===updated[updated.length-1-suffix])suffix++;
   return offsets[i]+(local<=prefix?local:local>=old.length-suffix?updated.length-old.length+local:Math.min(updated.length-suffix,local));
  };
  return {value:formatted,start:map(start),end:map(end),direction:selection.direction};
 }catch{return original}
}