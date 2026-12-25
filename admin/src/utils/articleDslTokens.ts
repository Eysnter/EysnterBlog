/** Literal source decoration only. No parsing side effects or authored CSS. */
export type ArticleDslToken={from:number;to:number;kind:'directive'|'annotation'|'math'};
export function articleDslTokens(line:string,inCode:(position:number)=>boolean):ArticleDslToken[]{
 if(line.length>5000)return [];
 const result:ArticleDslToken[]=[];
 const escaped=(at:number)=>{let n=0;while(at>0&&line[--at]==='\\')n++;return n%2===1};
 function add(from:number,to:number,kind:ArticleDslToken['kind']){
  if(from<to&&!escaped(from)&&!inCode(from)&&!inCode(to-1))result.push({from,to,kind});
 }
 const block=line.match(/^\s{0,3}(:{3,}\s*(?:file-tree|code-tree|collapse|tabs|steps|field-group|field|grid|note|tip|info|warning|caution|important|details)?(?:#[\w-]+)?)(?=\s|\[|\{|$)/);
 if(block){const from=line.indexOf(block[1]);add(from,from+block[1].length,'directive')}
 const meta=line.match(/^\s{0,3}(@(?:tab(?::active)?|type|required|optional|deprecated|default|description|title|icon))\b/);
 if(meta){const from=line.indexOf(meta[1]);add(from,from+meta[1].length,'directive')}
 for(const match of line.matchAll(/:{1,2}(?:spoiler|github|youtube|bilibili|acfun|artplayer|audio-reader)(?=\[|\{)/g))add(match.index!,match.index!+match[0].length,'directive');
 for(const match of line.matchAll(/\[\+[\w\p{L}-]{1,80}\]:?|\*\[[^\]\r\n]{1,80}\]:/gu))add(match.index!,match.index!+match[0].length,'annotation');
 for(const match of line.matchAll(/(?:\$\$[^$]*\$\$|\$(?!\s|\$)[^$\r\n]+?\$|^\s{0,3}\$\$\s*$)/g)){
  const start=match.index!+match[0].search(/\$/);add(start,match.index!+match[0].length,'math');
 }
 return result;
}
