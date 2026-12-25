import {forwardRef,useImperativeHandle,useLayoutEffect,useRef} from 'react';
import {Annotation,Compartment,EditorSelection,EditorState,Transaction,Prec} from '@codemirror/state';
import {EditorView,drawSelection,highlightActiveLine,highlightActiveLineGutter,lineNumbers,keymap,Decoration,ViewPlugin,type ViewUpdate,type DecorationSet} from '@codemirror/view';
import {HighlightStyle,StreamLanguage,syntaxHighlighting,syntaxTree,type Language} from '@codemirror/language';
import {markdown,markdownLanguage} from '@codemirror/lang-markdown';
import {javascript} from '@codemirror/lang-javascript';
import {css} from '@codemirror/lang-css';
import {html} from '@codemirror/lang-html';
import {json} from '@codemirror/lang-json';
import {python} from '@codemirror/lang-python';
import {shell} from '@codemirror/legacy-modes/mode/shell';
import {standardSQL} from '@codemirror/legacy-modes/mode/sql';
import {yaml} from '@codemirror/legacy-modes/mode/yaml';
import {defaultKeymap} from '@codemirror/commands';
import {tags} from '@lezer/highlight';
import {articleSourceSmartInput} from './articleSourceSmartInput';
import {articleSourceViewEnhancements,resolveVisibleSourceLine,unfoldArticleSource} from './articleSourceViewEnhancements';
import {articleDslTokens} from '../utils/articleDslTokens';
import './ArticleMarkdownSourceEditor.css';

export type ArticleSourceDirection='forward'|'backward'|'none';
export interface ArticleSourceSelection {start:number;end:number;direction:ArticleSourceDirection}
export interface ArticleSourceSnapshot extends ArticleSourceSelection {value:string;scroll:number}
export interface ArticleSourceHandle {
 getValue():string; getSelection():ArticleSourceSelection; setSelection(start:number,end:number,direction?:ArticleSourceDirection):void;
 focus():void; getScrollTop():number; setScrollTop(top:number):void; getViewportHeight():number; getViewportWidth():number;
 getScrollHeight():number; isVisible():boolean; getVisibleSourceLine():number; scrollTopForLine(line:number):number; getElement():HTMLElement;
}
export interface ArticleSourceEditorProps {
 value:string;
 onChange:(value:string,before:ArticleSourceSnapshot,after:ArticleSourceSnapshot,inputType:string)=>void;
 onScroll:()=>void; onScrollIntent:()=>void; onSelection:(reason:'cursor'|'pointer')=>void; onComposition:(active:boolean)=>void;
 onKeyDown?:(event:KeyboardEvent)=>void; onHistoryUndo?:()=>void; onHistoryRedo?:()=>void; disabled?:boolean;
 smartInput?:boolean;folding?:boolean;selectionHighlight?:boolean;onFoldChange?:()=>void;
}
const external=Annotation.define<boolean>();
const codes:Record<string,Language>={
 javascript:javascript().language,js:javascript().language,typescript:javascript({typescript:true}).language,ts:javascript({typescript:true}).language,
 jsx:javascript({jsx:true}).language,tsx:javascript({typescript:true,jsx:true}).language,json:json().language,
 html:html().language,xml:html().language,css:css().language,python:python().language,py:python().language,
 sh:StreamLanguage.define(shell),bash:StreamLanguage.define(shell),shell:StreamLanguage.define(shell),
 sql:StreamLanguage.define(standardSQL),yaml:StreamLanguage.define(yaml),yml:StreamLanguage.define(yaml),
};
const style=HighlightStyle.define([
 {tag:tags.heading1,color:'var(--ac-source-heading)',fontSize:'1.45em',fontWeight:'750'},
 {tag:tags.heading2,color:'var(--ac-source-heading)',fontSize:'1.27em',fontWeight:'700'},
 {tag:tags.heading3,color:'var(--ac-source-heading)',fontSize:'1.12em',fontWeight:'650'},
 {tag:tags.heading4,color:'var(--ac-source-heading)',fontSize:'1.05em',fontWeight:'650'},
 {tag:tags.heading5,color:'var(--ac-source-heading)',fontWeight:'620'},
 {tag:tags.heading6,color:'var(--ac-source-muted)',fontWeight:'600',fontStyle:'italic'},
 {tag:[tags.strong,tags.special(tags.content)],fontWeight:'700',color:'var(--ac-source-strong)'},
 {tag:tags.emphasis,fontStyle:'italic',color:'var(--ac-source-strong)'},
 {tag:tags.strikethrough,textDecoration:'line-through'},
 {tag:[tags.link,tags.url],color:'var(--ac-source-link)',textDecoration:'underline'},
 {tag:[tags.monospace,tags.processingInstruction],color:'var(--ac-source-string)'},
 {tag:[tags.list,tags.quote,tags.meta,tags.separator],color:'var(--ac-source-muted)'},
 {tag:[tags.keyword,tags.controlKeyword,tags.definitionKeyword,tags.modifier,tags.operatorKeyword],color:'var(--ac-source-keyword)'},
 {tag:[tags.string,tags.special(tags.string),tags.regexp,tags.escape],color:'var(--ac-source-string)'},
 {tag:[tags.number,tags.bool,tags.null,tags.constant(tags.name)],color:'var(--ac-source-number)'},
 {tag:[tags.function(tags.variableName),tags.function(tags.propertyName),tags.function(tags.definition(tags.variableName))],color:'var(--ac-source-function)'},
 {tag:[tags.typeName,tags.className,tags.namespace],color:'var(--ac-source-type)'},
 {tag:[tags.tagName,tags.attributeName,tags.propertyName],color:'var(--ac-source-property)'},
 {tag:[tags.comment,tags.lineComment,tags.blockComment],color:'var(--ac-source-muted)',fontStyle:'italic'},
 {tag:[tags.operator,tags.punctuation,tags.bracket],color:'var(--ac-source-punctuation)'},
]);
function fenceDecorations(view:EditorView):DecorationSet {
 const ranges:ReturnType<Decoration['range']>[]=[];
 for(const visible of view.visibleRanges){
  syntaxTree(view.state).iterate({from:visible.from,to:visible.to,enter(node){
   if(node.name!=='FencedCode'&&node.name!=='CodeBlock')return;
   const first=view.state.doc.lineAt(node.from),last=view.state.doc.lineAt(node.to);
   const start=Math.max(first.number,view.state.doc.lineAt(visible.from).number);
   const end=Math.min(last.number,view.state.doc.lineAt(visible.to).number);
   for(let number=start;number<=end;number++){
    const line=view.state.doc.line(number);
    ranges.push(Decoration.line({class:'cm-article-code-fence'+(number===first.number||number===last.number?' cm-article-code-edge':'')}).range(line.from));
   }
   return false;
  }});
 }
 const unique=new Map(ranges.map(r=>[r.from,r]));
 const marks:ReturnType<Decoration['range']>[]=[];
 const tree=syntaxTree(view.state);
 const inCode=(pos:number)=>{for(let n:ReturnType<typeof tree.resolve>|null=tree.resolve(pos,1);n;n=n.parent)if(['FencedCode','CodeBlock','InlineCode'].includes(n.name))return true;return false};
 const seen=new Set<number>();
 for(const span of view.visibleRanges){
  const from=view.state.doc.lineAt(span.from).number,to=view.state.doc.lineAt(span.to).number;
  for(let number=from;number<=to;number++){
   if(seen.has(number))continue;seen.add(number);const line=view.state.doc.line(number);
   if(line.length>5000)continue;
   for(const token of articleDslTokens(line.text,pos=>inCode(line.from+pos)))marks.push(Decoration.mark({class:"cm-article-dsl-"+token.kind}).range(line.from+token.from,line.from+token.to));
   // Site's extended marker syntax: decorate as literal authored text only.
   for(const match of line.text.matchAll(/==([^=\n]+)==(?:\{\.(primary|secondary|tertiary|error|tip)\})?/g)){
    const pos=line.from+(match.index??0);if(inCode(pos)||inCode(pos+2))continue;
    marks.push(Decoration.mark({class:'cm-article-marker cm-article-marker-'+(match[2]||'primary')}).range(pos+2,pos+2+match[1].length));
   }
   // Recognize only visual underline/wavy marker semantics, never authored CSS.
   for(const match of line.text.matchAll(/<span\s+style\s*=\s*(?:"([^"<>]{1,240})"|'([^'<>]{1,240})')\s*>([^<>]{1,1000})<\/span\s*>/gi)){
    const pos=line.from+(match.index??0);if(inCode(pos))continue;
    const style=(match[1]??match[2]??'').toLowerCase();
    if(!/(?:^|;)\s*text-decoration(?:-line)?\s*:\s*[^;]*\bunderline\b/.test(style))continue;
    const prefix=match[0].indexOf('>')+1;
    const wave=/(?:^|;)\s*text-decoration(?:-style)?\s*:\s*[^;]*\bwavy\b/.test(style);
    marks.push(Decoration.mark({class:wave?'cm-article-wavy':'cm-article-underline'}).range(pos+prefix,pos+prefix+match[3].length));
   }
  }
 }
 return Decoration.set([...unique.values(),...marks],true);
}
const codeFenceBackground=ViewPlugin.fromClass(class {
 decorations:DecorationSet;
 constructor(view:EditorView){this.decorations=fenceDecorations(view)}
 update(update:ViewUpdate){if(update.docChanged||update.viewportChanged||syntaxTree(update.startState)!==syntaxTree(update.state))this.decorations=fenceDecorations(update.view)}
},{decorations:value=>value.decorations});
const sel=(state:EditorState):ArticleSourceSelection=>{
 const {from,to,anchor,head}=state.selection.main;
 return {start:from,end:to,direction:anchor===head?'none':anchor>head?'backward':'forward'};
};
const snap=(state:EditorState,scroll:number):ArticleSourceSnapshot=>({value:state.doc.toString(),...sel(state),scroll});
function kind(trs:readonly Transaction[]):string{
 for(const t of trs){
  const e=t.annotation(Transaction.userEvent);
  if(!e)continue;
  if(t.isUserEvent('delete.backward'))return 'deleteContentBackward';
  if(t.isUserEvent('delete.forward'))return 'deleteContentForward';
  if(t.isUserEvent('delete.cut'))return 'deleteByCut';
  if(t.isUserEvent('input.paste'))return 'insertFromPaste';
  if(t.isUserEvent('input.drop'))return 'insertFromDrop';
  if(t.isUserEvent('input.type.compose'))return 'insertCompositionText';
  if(t.isUserEvent('input.type'))return 'insertText';
  if(t.isUserEvent('input'))return 'insertReplacementText';
 }
 return 'insertReplacementText';
}
const clamp=(n:number,max:number)=>Math.max(0,Math.min(max,Number.isFinite(n)?Math.round(n):0));
/** Source-native editor: external updates are annotated, no native history is
 * installed; the workbench owns bounded undo/redo and draft persistence. */
const ArticleMarkdownSourceEditor=forwardRef<ArticleSourceHandle,ArticleSourceEditorProps>(function ArticleMarkdownSourceEditor(props,ref){
 const host=useRef<HTMLDivElement>(null),viewRef=useRef<EditorView|null>(null),latest=useRef(props);
 const editability=useRef(new Compartment()),smartCompartment=useRef(new Compartment()),foldCompartment=useRef(new Compartment()),highlightCompartment=useRef(new Compartment()),composeFrame=useRef(0),foldFrame=useRef(0);
 latest.current=props;
 const foldChanged=()=>{if(foldFrame.current)cancelAnimationFrame(foldFrame.current);foldFrame.current=requestAnimationFrame(()=>{foldFrame.current=0;latest.current.onFoldChange?.()})};
 useLayoutEffect(()=>{
  const parent=host.current;if(!parent)return;
  const editor=new EditorView({parent,state:EditorState.create({doc:latest.current.value,extensions:[
   lineNumbers(), highlightActiveLineGutter(),highlightActiveLine(),drawSelection(),EditorView.lineWrapping,
   markdown({base:markdownLanguage,addKeymap:false,codeLanguages:info=>codes[info.trim().toLowerCase().split(/\s+/)[0]]||null}),
   syntaxHighlighting(style),codeFenceBackground,keymap.of(defaultKeymap.filter(binding=>binding.key!=='Mod-i')),
   smartCompartment.current.of(latest.current.smartInput===false?[]:articleSourceSmartInput()),
   foldCompartment.current.of(articleSourceViewEnhancements({folding:latest.current.folding!==false,highlight:false,onFoldChange:foldChanged})),
   highlightCompartment.current.of(articleSourceViewEnhancements({folding:false,highlight:latest.current.selectionHighlight!==false})),
   EditorView.contentAttributes.of({'id':'content','aria-label':'Markdown 正文','aria-multiline':'true','spellcheck':'false','autocorrect':'off','autocapitalize':'off'}),
   editability.current.of([EditorState.readOnly.of(!!latest.current.disabled),EditorView.editable.of(!latest.current.disabled)]),
   Prec.highest(EditorView.domEventHandlers({
    keydown(event){latest.current.onKeyDown?.(event);return event.defaultPrevented;},
    beforeinput(event){if(event.inputType==='historyUndo'&&latest.current.onHistoryUndo){event.preventDefault();latest.current.onHistoryUndo();return true}
      if(event.inputType==='historyRedo'&&latest.current.onHistoryRedo){event.preventDefault();latest.current.onHistoryRedo();return true}return false},
    compositionstart(){if(composeFrame.current)cancelAnimationFrame(composeFrame.current);composeFrame.current=0;latest.current.onComposition(true);return false},
    compositionend(){if(composeFrame.current)cancelAnimationFrame(composeFrame.current);composeFrame.current=requestAnimationFrame(()=>{composeFrame.current=0;latest.current.onComposition(false)});return false},
   })),
   EditorView.updateListener.of(update=>{
    if(update.transactions.some(t=>t.annotation(external)))return;
    if(update.docChanged){
     const p=latest.current,scroll=update.view.scrollDOM.scrollTop;
     p.onChange(update.state.doc.toString(),snap(update.startState,scroll),snap(update.state,scroll),kind(update.transactions));
    }else if(update.selectionSet){
     latest.current.onSelection(update.transactions.some(t=>t.isUserEvent('select.pointer'))?'pointer':'cursor');
    }
   })
  ]})});
  viewRef.current=editor;
  const scroller=editor.scrollDOM;
  const onScroll=()=>latest.current.onScroll();
  const intent=()=>latest.current.onScrollIntent();
  const pointerIntent=(e:PointerEvent)=>{if(e.target===scroller)intent()};
  const keyIntent=(e:KeyboardEvent)=>{if(['PageDown','PageUp','Home','End'].includes(e.key)&&!e.ctrlKey&&!e.metaKey)intent()};
  scroller.addEventListener('scroll',onScroll,{passive:true});scroller.addEventListener('wheel',intent,{passive:true});
  scroller.addEventListener('touchstart',intent,{passive:true});scroller.addEventListener('pointerdown',pointerIntent,{passive:true});
  scroller.addEventListener('keydown',keyIntent);
  return()=>{if(composeFrame.current)cancelAnimationFrame(composeFrame.current);composeFrame.current=0;if(foldFrame.current)cancelAnimationFrame(foldFrame.current);foldFrame.current=0;
   scroller.removeEventListener('scroll',onScroll);scroller.removeEventListener('wheel',intent);scroller.removeEventListener('touchstart',intent);
   scroller.removeEventListener('pointerdown',pointerIntent);scroller.removeEventListener('keydown',keyIntent);
   viewRef.current=null;editor.destroy();};
 },[]);
 useLayoutEffect(()=>{
  const v=viewRef.current;if(!v||v.state.doc.toString()===props.value)return;
  const old=v.state.doc.toString(),next=props.value;let from=0,to=old.length,end=next.length;
  while(from<to&&from<end&&old.charCodeAt(from)===next.charCodeAt(from))from++;
  while(to>from&&end>from&&old.charCodeAt(to-1)===next.charCodeAt(end-1)){to--;end--;}
  v.dispatch({changes:{from,to,insert:next.slice(from,end)},annotations:external.of(true)});
 },[props.value]);
 useLayoutEffect(()=>{viewRef.current?.dispatch({effects:editability.current.reconfigure([EditorState.readOnly.of(!!props.disabled),EditorView.editable.of(!props.disabled)]),annotations:external.of(true)})},[props.disabled]);
 useLayoutEffect(()=>{viewRef.current?.dispatch({effects:smartCompartment.current.reconfigure(props.smartInput===false?[]:articleSourceSmartInput()),annotations:external.of(true)})},[props.smartInput]);
 useLayoutEffect(()=>{const v=viewRef.current;if(!v)return;if(props.folding===false)unfoldArticleSource(v);v.dispatch({effects:foldCompartment.current.reconfigure(articleSourceViewEnhancements({folding:props.folding!==false,highlight:false,onFoldChange:foldChanged})),annotations:external.of(true)})},[props.folding]);
 useLayoutEffect(()=>{viewRef.current?.dispatch({effects:highlightCompartment.current.reconfigure(articleSourceViewEnhancements({folding:false,highlight:props.selectionHighlight!==false})),annotations:external.of(true)})},[props.selectionHighlight]);
 useImperativeHandle(ref,()=>({
  getValue:()=>viewRef.current?.state.doc.toString()??latest.current.value,
  getSelection:()=>viewRef.current?sel(viewRef.current.state):{start:0,end:0,direction:'none'},
  setSelection(start,end,direction='none'){const v=viewRef.current;if(!v)return;const a=clamp(start,v.state.doc.length),b=clamp(end,v.state.doc.length);v.dispatch({selection:EditorSelection.single(direction==='backward'?b:a,direction==='backward'?a:b),annotations:external.of(true)})},
  focus(){viewRef.current?.focus()},
  getScrollTop:()=>viewRef.current?.scrollDOM.scrollTop??0,
  setScrollTop(top){const v=viewRef.current;if(v)v.scrollDOM.scrollTop=Math.max(0,top)},
  getViewportHeight:()=>viewRef.current?.scrollDOM.clientHeight??0,getViewportWidth:()=>viewRef.current?.scrollDOM.clientWidth??0,
  getScrollHeight:()=>viewRef.current?.scrollDOM.scrollHeight??0,
  isVisible:()=>!!host.current?.getClientRects().length&&!!viewRef.current?.scrollDOM.clientHeight,
  getVisibleSourceLine(){const v=viewRef.current;if(!v)return 1;const sc=v.scrollDOM;if(sc.scrollTop<1)return 1;const anchor=Math.min(80,sc.clientHeight*.2),offset=sc.getBoundingClientRect().top-v.documentTop+anchor;
   const block=v.lineBlockAtHeight(Math.max(0,offset)),line=v.state.doc.lineAt(block.from).number;
   return Math.min(v.state.doc.lines,line+Math.max(0,Math.min(.999,(offset-block.top)/Math.max(1,block.height))));},
  scrollTopForLine(line){const v=viewRef.current;if(!v)return 0;const sc=v.scrollDOM,resolved=latest.current.folding!==false?resolveVisibleSourceLine(v,line):line,whole=Math.max(1,Math.min(v.state.doc.lines,Math.floor(resolved)||1)),fraction=Math.max(0,Math.min(.999,resolved-whole)),block=v.lineBlockAt(v.state.doc.line(whole).from);
   return Math.max(0,block.top+block.height*fraction+v.documentTop-sc.getBoundingClientRect().top+sc.scrollTop-Math.min(80,sc.clientHeight*.2));},
  getElement(){return viewRef.current?.contentDOM??host.current!;}
 }),[]);
 return <div ref={host} className="article-markdown-source-editor"/>;
});
export default ArticleMarkdownSourceEditor;

