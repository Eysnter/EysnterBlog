/** Native CM6 enhancements, independent of Obsidian plugin runtime/code.
 * Markdown's official language support already provides foldService for
 * ATX/Setext sections and foldNodeProp for fenced code/other block nodes.
 * Keep those exact syntax-aware rules rather than scanning raw Markdown. */
import {StateEffect,type Extension} from '@codemirror/state';
import {EditorView,Decoration,ViewPlugin,keymap,type DecorationSet,type ViewUpdate} from '@codemirror/view';
import {codeFolding,foldGutter,foldKeymap,foldedRanges,foldEffect,unfoldEffect,unfoldAll} from '@codemirror/language';

interface EnhancementOptions {folding:boolean;highlight:boolean;onFoldChange?:()=>void}
const refreshMatch=StateEffect.define<null>();
const matchMark=Decoration.mark({class:'cm-source-term-match'});
const maxTerm=200,maxMatches=500;
/** Exact, case-sensitive literal matches of a single non-empty selected term.
 * Search rendered viewport text only and never create empty/overlapping marks. */
function visibleMatches(view:EditorView):DecorationSet{
 const {main}=view.state.selection;
 if(main.empty||main.to-main.from>maxTerm||view.composing)return Decoration.none;
 const term=view.state.sliceDoc(main.from,main.to);
 if(!term.trim()||term.includes('\n')||term.includes('\r'))return Decoration.none;
 const ranges:ReturnType<Decoration['range']>[]=[];
 const seen=new Set<number>();
 for(const visible of view.visibleRanges){
  const start=Math.max(0,visible.from-term.length+1),end=Math.min(view.state.doc.length,visible.to+term.length-1);
  const text=view.state.sliceDoc(start,end);let at=0;
  while(at<=text.length-term.length&&ranges.length<maxMatches){
   const found=text.indexOf(term,at);if(found<0)break;
   const from=start+found,to=from+term.length;at=found+term.length;
   if(from<visible.to&&to>visible.from&&!(from<main.to&&to>main.from)&&!seen.has(from)){
    seen.add(from);ranges.push(matchMark.range(from,to));
   }
  }
  if(ranges.length>=maxMatches)break;
 }
 return Decoration.set(ranges,true);
}
const selectionMatches=ViewPlugin.fromClass(class {
 decorations:DecorationSet;
 composing=false;
 frame=0;
 constructor(view:EditorView){this.decorations=visibleMatches(view)}
 update(update:ViewUpdate){
  if(this.composing||update.view.composing){this.decorations=Decoration.none;return}
  if(update.docChanged||update.selectionSet||update.viewportChanged||update.transactions.some(t=>t.effects.some(e=>e.is(refreshMatch))))this.decorations=visibleMatches(update.view);
 }
 destroy(){if(this.frame)cancelAnimationFrame(this.frame)}
},{decorations:v=>v.decorations,eventHandlers:{
 compositionstart(_event,view){this.composing=true;if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;view.dispatch({effects:refreshMatch.of(null)});return false},
 compositionend(_event,view){if(this.frame)cancelAnimationFrame(this.frame);this.frame=requestAnimationFrame(()=>{this.frame=0;this.composing=false;view.dispatch({effects:refreshMatch.of(null)})});return false},
}});

function foldMarker(open:boolean){
 const b=document.createElement('button');b.type='button';b.className='cm-article-fold-marker';b.textContent=open?'⌄':'›';
 b.setAttribute('aria-label',open?'折叠此节':'展开此节');b.setAttribute('aria-expanded',String(open));b.title=open?'折叠此节':'展开此节';
 return b;
}
const foldingAppearance=EditorView.theme({
 '.cm-foldGutter':{minWidth:'24px'},
 '.cm-foldGutter .cm-gutterElement':{display:'flex',alignItems:'center',justifyContent:'center'},
 '.cm-article-fold-marker':{appearance:'none',display:'grid',placeItems:'center',width:'22px',minHeight:'22px',border:'0',background:'transparent',borderRadius:'5px',color:'var(--ac-source-muted,#777080)',padding:'0',cursor:'pointer',fontSize:'17px',lineHeight:'1'},
 '.cm-article-fold-marker:hover':{color:'var(--aw-accent,#b55b81)',background:'color-mix(in srgb,var(--aw-accent,#b55b81) 14%,transparent)'},
 '.cm-article-fold-marker:focus-visible,.cm-foldPlaceholder:focus-visible':{outline:'2px solid var(--aw-accent,#b55b81)',outlineOffset:'1px'},
 '.cm-foldPlaceholder':{color:'var(--ac-source-muted,#777080)',background:'color-mix(in srgb,var(--aw-accent,#b55b81) 12%,transparent)',border:'1px solid color-mix(in srgb,var(--aw-accent,#b55b81) 25%,transparent)',borderRadius:'5px',fontSize:'.8em',padding:'1px 5px',marginInline:'5px',cursor:'pointer'},
 '@media (pointer:coarse)':{'.cm-foldGutter':{minWidth:'32px'},'.cm-article-fold-marker':{width:'30px',minHeight:'28px'}},
});
const highlightAppearance=EditorView.theme({
 '.cm-source-term-match':{background:'color-mix(in srgb,var(--aw-accent,#b55b81) 24%,transparent)',outline:'1px solid color-mix(in srgb,var(--aw-accent,#b55b81) 42%,transparent)',borderRadius:'3px'},
});
export function articleSourceViewEnhancements({folding,highlight,onFoldChange}:EnhancementOptions):Extension{
 return [
  folding?[foldGutter({markerDOM:foldMarker}),
   codeFolding({preparePlaceholder:(state,range)=>Math.max(1,state.doc.lineAt(range.to).number-state.doc.lineAt(range.from).number),placeholderDOM(_view,onclick,count){
    const b=document.createElement('button');b.type='button';b.className='cm-foldPlaceholder';b.textContent='… '+count+' 行';b.setAttribute('aria-label','展开已折叠的 '+count+' 行');b.title='展开折叠内容';b.addEventListener('click',onclick);return b;
   }}),keymap.of(foldKeymap),foldingAppearance,
   EditorView.updateListener.of(update=>{if(update.transactions.some(t=>t.effects.some(e=>e.is(foldEffect)||e.is(unfoldEffect))))onFoldChange?.()})]:[],
  highlight?[selectionMatches,highlightAppearance]:[],
 ];
}
/** Return the first visible fold's boundary. Never unfold on preview sync. */
export function resolveVisibleSourceLine(view:EditorView,line:number):number{
 const doc=view.state.doc,normalized=Math.max(1,Math.min(doc.lines,Number.isFinite(line)?line:1)),pos=doc.line(Math.floor(normalized)).from;
 let boundary:number|null=null;
 foldedRanges(view.state).between(pos,pos,(from,to)=>{if(from<pos&&pos<=to&&(boundary===null||from<boundary))boundary=from});
 return boundary===null?normalized:doc.lineAt(boundary).number;
}
export function unfoldArticleSource(view:EditorView):void{unfoldAll(view)}