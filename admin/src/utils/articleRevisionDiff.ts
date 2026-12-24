/** A bounded exact line diff for private local article revision comparison.
 * Every line retains its original terminator, so restoring a hunk neither
 * normalizes line endings nor touches adjacent current draft changes. */
export interface RevisionDiffLine {
 kind:'equal'|'removed'|'added';text:string;historicalLine?:number;currentLine?:number;hunkId?:number;
}
export interface RevisionDiffHunk {
 id:number;historicalStart:number;historicalEnd:number;currentStart:number;currentEnd:number;
 /** UTF-16 offsets into the exact current draft. */
 from:number;to:number;historicalText:string;currentText:string;baseline:string;
}
export interface ArticleRevisionDiff {
 lines:RevisionDiffLine[];hunks:RevisionDiffHunk[];added:number;removed:number;limited:boolean;identical:boolean;
 historicalLineCount:number;currentLineCount:number;
}
const MAX_LINES=4500,MAX_CELLS=1_250_000,MAX_BYTES=1_200_000;
function splitExact(text:string):string[]{
 return text.match(/[^\r\n]*(?:\r\n|\n|\r)|[^\r\n]+$/g)??[];
}
type Op={kind:RevisionDiffLine['kind'];text:string;oldIndex:number;newIndex:number};
/** Prefix/suffix trimming keeps typical small changes to long articles cheap.
 * The bounded Uint32 LCS matrix yields deterministic repeated-line alignment. */
export function diffArticleRevision(historical:string,current:string):ArticleRevisionDiff{
 const old=splitExact(historical),next=splitExact(current),identical=historical===current;
 const base={historicalLineCount:old.length,currentLineCount:next.length,identical};
 if(identical)return {...base,lines:old.slice(0,MAX_LINES).map((text,i)=>({kind:'equal',text,historicalLine:i+1,currentLine:i+1})),hunks:[],added:0,removed:0,limited:old.length>MAX_LINES};
 let prefix=0,suffix=0;
 while(prefix<old.length&&prefix<next.length&&old[prefix]===next[prefix])prefix++;
 while(suffix<old.length-prefix&&suffix<next.length-prefix&&old[old.length-1-suffix]===next[next.length-1-suffix])suffix++;
 const m=old.length-prefix-suffix,n=next.length-prefix-suffix;
 if(historical.length+current.length>MAX_BYTES||old.length+next.length>MAX_LINES||((m+1)*(n+1)>MAX_CELLS)){
  // Limited display is deliberately not actionable: no guessed alignment/hunks.
  const context=old.slice(Math.max(0,prefix-3),prefix).map((text,i)=>({kind:'equal' as const,text,historicalLine:Math.max(0,prefix-3)+i+1,currentLine:Math.max(0,prefix-3)+i+1}));
  const removed=old.slice(prefix,prefix+Math.min(m,60)).map((text,i)=>({kind:'removed' as const,text,historicalLine:prefix+i+1}));
  const added=next.slice(prefix,prefix+Math.min(n,60)).map((text,i)=>({kind:'added' as const,text,currentLine:prefix+i+1}));
  return {...base,lines:[...context,...removed,...added],hunks:[],added:added.length,removed:removed.length,limited:true};
 }
 const ops:Op[]=[];
 for(let i=0;i<prefix;i++)ops.push({kind:'equal',text:old[i],oldIndex:i,newIndex:i});
 const stride=n+1,matrix=new Uint32Array((m+1)*stride);
 for(let a=m-1;a>=0;a--)for(let b=n-1;b>=0;b--)matrix[a*stride+b]=old[prefix+a]===next[prefix+b]?1+matrix[(a+1)*stride+b+1]:Math.max(matrix[(a+1)*stride+b],matrix[a*stride+b+1]);
 let a=0,b=0;
 while(a<m||b<n){
  const oi=prefix+a,ni=prefix+b;
  if(a<m&&b<n&&old[oi]===next[ni]){ops.push({kind:'equal',text:old[oi],oldIndex:oi,newIndex:ni});a++;b++;}
  else if(a<m&&(b===n||matrix[(a+1)*stride+b]>=matrix[a*stride+b+1])){ops.push({kind:'removed',text:old[oi],oldIndex:oi,newIndex:ni});a++;}
  else {ops.push({kind:'added',text:next[ni],oldIndex:oi,newIndex:ni});b++;}
 }
 for(let i=0;i<suffix;i++){const oi=old.length-suffix+i,ni=next.length-suffix+i;ops.push({kind:'equal',text:old[oi],oldIndex:oi,newIndex:ni})}
 const offsets=[0];for(const line of next)offsets.push(offsets[offsets.length-1]+line.length);
 const lines:RevisionDiffLine[]=[],hunks:RevisionDiffHunk[]=[];let added=0,removed=0;
 for(let i=0;i<ops.length;){
  const item=ops[i];
  if(item.kind==='equal'){lines.push({kind:'equal',text:item.text,historicalLine:item.oldIndex+1,currentLine:item.newIndex+1});i++;continue;}
  const id=hunks.length+1,oldStart=item.oldIndex,newStart=item.newIndex;let oldEnd=oldStart,newEnd=newStart,oldText='',newText='';
  while(i<ops.length&&ops[i].kind!=='equal'){
   const op=ops[i++];
   if(op.kind==='removed'){removed++;oldEnd++;oldText+=op.text;lines.push({kind:'removed',text:op.text,historicalLine:op.oldIndex+1,hunkId:id});}
   else {added++;newEnd++;newText+=op.text;lines.push({kind:'added',text:op.text,currentLine:op.newIndex+1,hunkId:id});}
  }
  hunks.push({id,historicalStart:oldStart,historicalEnd:oldEnd,currentStart:newStart,currentEnd:newEnd,from:offsets[newStart],to:offsets[newEnd],historicalText:oldText,currentText:newText,baseline:current});
 }
 return {...base,lines,hunks,added,removed,limited:false};
}
/** Null indicates stale/invalid comparison; the caller must refresh the diff. */
export function restoreRevisionHunk(current:string,hunk:RevisionDiffHunk):string|null{
 if(current!==hunk.baseline||!Number.isInteger(hunk.from)||!Number.isInteger(hunk.to)||hunk.from<0||hunk.to<hunk.from||hunk.to>current.length||current.slice(hunk.from,hunk.to)!==hunk.currentText)return null;
 return current.slice(0,hunk.from)+hunk.historicalText+current.slice(hunk.to);
}