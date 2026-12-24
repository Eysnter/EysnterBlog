const assert = require('node:assert/strict');
const fs = require('node:fs');
const {test} = require('node:test');
const ts = require('typescript');
const {JSDOM} = require('jsdom');
const {window} = new JSDOM('<div id="root"></div>');
Object.assign(globalThis,{window,document:window.document,IS_REACT_ACT_ENVIRONMENT:true});
const {act,createElement,StrictMode}=require('react');
const {createRoot}=require('react-dom/client');
const filename='src/utils/useAppearanceHistory.ts';
const load=()=>{const exports={};const {outputText}=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});new Function('require','exports',outputText)(require,exports);return exports.useAppearanceHistory;};
const initial={theme:{hue:10,name:'a'},widgets:['a','b']};
async function mount(t,options={}){
 const useHistory=load();let current;
 const root=createRoot(document.getElementById('root'));
 function Demo(){current=useHistory(initial,options);return null;}
 await act(()=>root.render(createElement(StrictMode,null,createElement(Demo))));
 t.after(()=>act(()=>root.unmount()));
 return {get current(){return current},edit(fn){return act(()=>fn(current));}};
}
const hue=(n)=>p=>({...p,theme:{...p.theme,hue:n}});
const name=(n)=>p=>({...p,theme:{...p.theme,name:n}});
test('batched functional changes undo separately and redo in order; equal clones are no-ops',async t=>{
 const h=await mount(t);
 await h.edit(x=>{x.setValue(hue(20));x.setValue(name('b'));});
 assert.deepEqual(h.current.value.theme,{hue:20,name:'b'});assert.equal(h.current.dirty,true);
 await h.edit(x=>x.setValue(p=>({widgets:[...p.widgets],theme:{name:p.theme.name,hue:p.theme.hue}})));
 await h.edit(x=>x.undo());assert.deepEqual(h.current.value.theme,{hue:20,name:'a'});
 await h.edit(x=>x.undo());assert.deepEqual(h.current.value,initial);assert.equal(h.current.canUndo,false);assert.equal(h.current.dirty,false);
 await h.edit(x=>{x.redo();x.redo()});assert.deepEqual(h.current.value.theme,{hue:20,name:'b'});
 assert.equal(h.current.canRedo,false);
});
test('continuous edits group only same key within a transaction window; discrete reorder remains independent',async t=>{
 const h=await mount(t,{groupWindowMs:500});const old=Date.now;let now=100;Date.now=()=>now;t.after(()=>{Date.now=old});
 await h.edit(x=>{x.setGroupedValue(hue(20),'toolbar:theme.hue');now=200;x.setGroupedValue(hue(30),'toolbar:theme.hue');});
 await h.edit(x=>{now=300;x.setGroupedValue(hue(40),'inspector:theme.hue');now=1000;x.setGroupedValue(hue(50),'inspector:theme.hue');x.breakGroup();now=1010;x.setGroupedValue(hue(60),'inspector:theme.hue');x.setValue(p=>({...p,widgets:['b','a']}));});
 for(const value of [60,50,40,30,10]){await h.edit(x=>x.undo());assert.equal(h.current.value.theme.hue,value);assert.deepEqual(h.current.value.widgets,['a','b']);}
 assert.equal(h.current.canUndo,false);
});
test('undo branches discard redo; bounded history and server baseline semantics',async t=>{
 const h=await mount(t,{limit:2});
 await h.edit(x=>{x.setValue(hue(20));x.setValue(hue(30));x.setValue(hue(40));});
 await h.edit(x=>{x.undo();x.undo();x.undo();}); assert.equal(h.current.value.theme.hue,20);assert.equal(h.current.canUndo,false);
 await h.edit(x=>x.setValue(hue(50)));assert.equal(h.current.canRedo,false);
 const submitted=h.current.value;await h.edit(x=>x.setValue(hue(60)));await h.edit(x=>x.markSaved(submitted));assert.equal(h.current.dirty,true);
 await h.edit(x=>x.undo());assert.equal(h.current.dirty,false);assert.deepEqual(h.current.value,submitted);
 await h.edit(x=>x.replaceBaseline(initial));assert.equal(h.current.dirty,false);assert.equal(h.current.canUndo,false);assert.equal(h.current.canRedo,false);
});
test('accepted normalized save resets history and preserves newer in-flight changes',async t=>{
 const h=await mount(t);
 await h.edit(x=>x.setValue(hue(20)));let submitted=h.current.value;
 const normalized={...submitted,theme:{...submitted.theme,hue:21}};
 await h.edit(x=>x.acceptSave(submitted,normalized));
 assert.equal(h.current.value.theme.hue,21);assert.equal(h.current.dirty,false);assert.equal(h.current.undoDepth,0);assert.equal(h.current.redoDepth,0);
 await h.edit(x=>x.setValue(hue(30)));submitted=h.current.value;
 await h.edit(x=>x.setValue(name('edited while saving')));
 const saved={...submitted,theme:{...submitted.theme,hue:31}};
 await h.edit(x=>x.acceptSave(submitted,saved));
 assert.equal(h.current.value.theme.name,'edited while saving');assert.equal(h.current.baseline.theme.hue,31);assert.equal(h.current.dirty,true);assert.equal(h.current.undoDepth,1);assert.equal(h.current.redoDepth,0);
 await h.edit(x=>x.undo());assert.deepEqual(h.current.value,saved);assert.equal(h.current.dirty,false);
});
test('returning a grouped value to its starting value does not create a phantom undo step',async t=>{
 const h=await mount(t);
 await h.edit(x=>{x.setGroupedValue(hue(20),'range');x.setGroupedValue(hue(10),'range');});
 assert.equal(h.current.canUndo,false);assert.equal(h.current.dirty,false);assert.equal(h.current.undoDepth,0);
});