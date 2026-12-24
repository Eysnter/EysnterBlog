import {Undo2, Redo2} from 'lucide-react';
import {useEffect,useRef, type SyntheticEvent} from 'react';

type Props={undo:()=>void;redo:()=>void;canUndo:boolean;canRedo:boolean;busy?:boolean};
export function HistoryButtons({undo,redo,canUndo,canRedo,busy}:Props){
 return <span className="appearance-history-actions" role="group" aria-label="草稿历史" title="所有外观页面共用最近 60 步。保存成功或放弃修改后，开始新的历史。">
  <button type="button" aria-label="撤销" aria-keyshortcuts="Control+Z Meta+Z" title="撤销上一步（Ctrl / ⌘ + Z）" onClick={undo} disabled={busy||!canUndo}><Undo2 size={16}/></button>
  <button type="button" aria-label="重做" aria-keyshortcuts="Control+Shift+Z Control+Y Meta+Shift+Z" title="重做下一步（Ctrl + Shift + Z / Ctrl + Y）" onClick={redo} disabled={busy||!canRedo}><Redo2 size={16}/></button>
 </span>
}
export function useHistoryShortcuts({undo,redo,canUndo,canRedo,busy}:Props){
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if(busy||e.defaultPrevented||e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey)||document.querySelector('dialog[open],[aria-modal="true"]'))return;
   const el=e.target;if(!(el instanceof HTMLElement)||el.isContentEditable||el.closest('input,textarea,select,[role="textbox"],[role="spinbutton"],[contenteditable="true"],[contenteditable="plaintext-only"],.cm-editor,.monaco-editor'))return;
   const k=e.key.toLowerCase();const backward=k==='z'&&!e.shiftKey,forward=(k==='z'&&e.shiftKey)||(k==='y'&&!e.shiftKey);
   if(backward&&canUndo){e.preventDefault();undo()}else if(forward&&canRedo){e.preventDefault();redo()}
  }
  document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);
 },[undo,redo,canUndo,canRedo,busy])
}
/** Coalesce only edits from the same DOM control; buttons, drags and selects
 * are always discrete, even when they happen to write the same schema field. */
export function useInputEditGroup(breakGroup:()=>void){
 const active=useRef<string|null>(null),ids=useRef(new WeakMap<Element,number>()),sequence=useRef(0);
 function capture(e:SyntheticEvent){
  const el=e.target;active.current=null;
  if(!(el instanceof HTMLTextAreaElement)&&!(el instanceof HTMLInputElement&&['text','url','search','email','tel','number','range','color'].includes(el.type)))return;
  let key=ids.current.get(el);if(key===undefined){key=++sequence.current;ids.current.set(el,key)}
  const id='field:'+key;active.current=id;queueMicrotask(()=>{if(active.current===id)active.current=null});
 }
 function finish(){active.current=null;breakGroup()}
 return {active,events:{onInputCapture:capture,onChangeCapture:capture,onBlurCapture:finish,onPointerUpCapture:(e:SyntheticEvent)=>{if(e.target instanceof HTMLInputElement&&e.target.type==='range')finish()}}}
}
