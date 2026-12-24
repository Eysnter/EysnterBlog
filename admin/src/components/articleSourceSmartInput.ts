import {EditorState,Prec,type Extension} from '@codemirror/state';
import {EditorView,keymap} from '@codemirror/view';
import {syntaxTree} from '@codemirror/language';
import {closeBrackets,deleteBracketPair} from '@codemirror/autocomplete';

const normal={brackets:['(','[','{','"',"'"]};
const literal={brackets:[] as string[]};

// Treat incomplete Markdown delimiters conservatively. In particular the public
// blog's ::: directives aren't necessarily represented in CM's grammar.
export function smartContextAllowed(state:EditorState,pos:number):boolean {
 const line=state.doc.lineAt(pos);
 const left=line.text.slice(0,pos-line.from);
 const escape=left.match(/\\+$/)?.[0].length||0;
 if(escape%2)return false;
 for(const side of [-1,1] as const){
  for(let n:ReturnType<ReturnType<typeof syntaxTree>['resolve']>|null=syntaxTree(state).resolve(pos,side);n;n=n.parent){
   if(['FencedCode','CodeBlock','InlineCode','HTMLBlock','HTMLTag','Link','Image'].includes(n.name)){
    if(pos>n.from&&pos<n.to || ['FencedCode','CodeBlock','HTMLBlock'].includes(n.name))return false;
   }
  }
 }
 // Bound the scan: in very large documents prefer literal typing over risking
 // an unrecognized unmatched fence/directive or expensive synchronous parsing.
 if(line.from>120_000)return false;
 const lines=state.sliceDoc(0,line.to).split('\n');
 let fence:{mark:string;length:number}|null=null;
 const directive:number[]=[];
 let frontmatter=false;
 for(let i=0;i<lines.length;i++){
  const s=lines[i]; const last=i===lines.length-1;
  if(i===0&&s.trim()==='---'){frontmatter=true;if(last)return false;continue}
  if(frontmatter){
   if(last)return false;
   if(/^(---|\.\.\.)\s*$/.test(s))frontmatter=false;
   continue;
  }
  const f=s.match(/^\s*(`{3,}|~{3,})(.*)$/);
  if(fence){
   if(last)return false;
   if(f&&f[1][0]===fence.mark&&f[1].length>=fence.length&&!f[2].trim())fence=null;
   continue;
  }
  if(f){if(last)return false;fence={mark:f[1][0],length:f[1].length};continue}
  const d=s.match(/^\s*(:{3,})(.*)$/);
  if(d){
   if(last)return false;
   if(d[2].trim())directive.push(d[1].length);
   else if(directive.length&&d[1].length>=directive[directive.length-1])directive.pop();
  }
 }
 if(fence||directive.length||frontmatter)return false;
 // Even a not-yet-closed inline code delimiter should not acquire pairs.
 const runs=left.match(/(?<!\\)`+/g)||[];
 let pending=0;for(const r of runs){if(!pending)pending=r.length;else if(pending===r.length)pending=0}
 return !pending;
}
export function planListEnter(line:string):{remove:number;insert:string}|null{
 const m=line.match(/^([ \t]*)([-+*]|\d{1,9}[.)])([ \t]+)(?:\[([ xX])\]([ \t]+))?(.*)$/);
 if(!m)return null;
 const [,indent,marker,gap,task,taskGap,body]=m;
 if(!body.trim())return {remove:line.length-indent.length,insert:''};
 let next=marker;
 if(/^\d/.test(marker)){
  const n=Number(marker.slice(0,-1))+1;
  if(n>999999999)return null;
  next=String(n).padStart(marker.length-1,'0')+marker.slice(-1);
 }
 return {remove:0,insert:'\n'+indent+next+gap+(task!==undefined?'[ ]'+taskGap:'')};
}
function continueList(view:EditorView):boolean {
 const {state}=view;const range=state.selection.main;
 if(state.readOnly||view.composing||view.compositionStarted||state.selection.ranges.length!==1||!range.empty)return false;
 const line=state.doc.lineAt(range.head);
 if(range.head!==line.to||!smartContextAllowed(state,range.head))return false;
 const plan=planListEnter(line.text);
 if(!plan)return false;
 const from=range.head-plan.remove;
 view.dispatch({changes:{from,to:range.head,insert:plan.insert},selection:{anchor:from+plan.insert.length},scrollIntoView:true,userEvent:'input.type'});
 return true;
}
export function articleSourceSmartInput():Extension {
 return [
  Prec.highest(EditorState.languageData.of((state,pos)=>{
   const range=state.selection.main;
   return [{closeBrackets:state.selection.ranges.length===1&&smartContextAllowed(state,pos)&&smartContextAllowed(state,range.from)&&smartContextAllowed(state,range.to)?normal:literal}];
  })),
  closeBrackets(),
  Prec.high(keymap.of([
   {key:'Enter',run:continueList},
   {key:'Backspace',run:view=>!view.composing&&!view.compositionStarted&&deleteBracketPair(view)},
  ])),
 ];
}
