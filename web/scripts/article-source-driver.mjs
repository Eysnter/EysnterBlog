/** Actual CodeMirror browser test driver. No application-only hook or shadow textarea.
 * Observe the editor state attached to the content DOM (CM6 virtualizes offscreen text).
 * All document editing uses browser input, not state injection. */
export const editorContent=page=>page.locator('.cm-content[contenteditable]');
export const editorScroller=page=>page.locator('.cm-editor .cm-scroller');
export async function readSource(page){return editorContent(page).evaluate(e=>{
 const v=e.cmTile?.root?.view||e.cmView?.view;if(!v)throw new Error('CodeMirror view is absent');return v.state.doc.toString();
});}
export async function fillSource(page,value){const c=editorContent(page);await c.waitFor({state:'visible'});await c.focus();await page.keyboard.press('Control+a');if(value) await page.keyboard.insertText(value);else await page.keyboard.press('Backspace');}
export async function sourceSelection(page){return editorContent(page).evaluate(e=>{
 const v=e.cmTile?.root?.view||e.cmView?.view;if(!v)throw Error('CM6 view absent');const s=v.state.selection.main;return {start:s.from,end:s.to,anchor:s.anchor,head:s.head,text:v.state.sliceDoc(s.from,s.to)};
});}
export async function setSourceSelection(page,start,end=start){return editorContent(page).evaluate((e,[anchor,head])=>{
 const v=e.cmTile?.root?.view||e.cmView?.view;if(!v)throw Error('CM6 view absent');v.focus();v.dispatch({selection:{anchor,head},scrollIntoView:true});
},[start,end]);}
export async function selectSourceText(page,term,occurrence=0){const text=await readSource(page);let at=-1,next=0;for(let i=0;i<=occurrence;i++){at=text.indexOf(term,next);next=at+term.length;}if(at<0)throw Error('source term missing: '+term);await setSourceSelection(page,at,at+term.length);}
export async function sourceHeadingY(page,label){return editorContent(page).evaluate((e,label)=>{
 const v=e.cmTile?.root?.view||e.cmView?.view;if(!v)throw Error('CM6 view absent');const at=v.state.doc.toString().indexOf(label);if(at<0)throw Error('missing label '+label);const line=v.lineBlockAt(at),s=v.scrollDOM,r=s.getBoundingClientRect();const relative=line.top+v.documentTop-r.top;return {offset:relative+s.scrollTop,relative,scroll:s.scrollTop,total:s.scrollHeight,client:s.clientHeight,line:v.state.doc.lineAt(at).number};
},label);}
/** Legacy fixture's concise body call sites now delegate to actual source DOM. */
export function sourceControl(page){const c=editorContent(page);return {
 fill:value=>fillSource(page,value),inputValue:()=>readSource(page),isVisible:()=>c.isVisible(),count:()=>c.count(),
 waitFor:opts=>c.waitFor(opts),isEnabled:()=>c.isEnabled(),focus:()=>c.focus(),press:key=>c.press(key),boundingBox:()=>editorScroller(page).boundingBox(),
};}
/** Actual responsive mobile workbench secondary action; use direct desktop
 * action if rendered, otherwise open the genuine mobile More menu. */
export async function articleMobileAction(page,name){const direct=page.getByRole('button',{name,exact:true});if(await direct.isVisible()){await direct.click();return;}await page.getByRole('button',{name:'写作更多操作',exact:true}).click();const option=page.getByRole('dialog',{name:'写作更多操作',exact:true}).getByRole('button',{name,exact:true});await option.waitFor({state:'visible'});await option.click();}