const assert=require('node:assert/strict');
const {test}=require('node:test');
const ts=require('typescript'),fs=require('node:fs');
const c={};const source=ts.transpileModule(fs.readFileSync('src/utils/pageWidgetsCatalog.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
new Function('exports',source)(c);
test('all independent cards are reusable on all pages; article TOC requires current article',()=>{
 for(const {key} of c.PAGE_SCOPE_LIST){
   const actual=c.getAvailableWidgetsForScope(key).map(m=>m.id);
   assert.deepEqual(new Set(actual),new Set(c.WIDGET_CATALOG.filter(m=>m.id!=='toc'||key==='post').map(m=>m.id)),key);
 }
 assert.equal(c.WIDGET_CATALOG.length,35);
});
test('cross-page layout survives normalization, order, slot and default reset source untouched',()=>{
 const raw=structuredClone(c.DEFAULT_PAGE_WIDGETS);
 const original=structuredClone(c.DEFAULT_PAGE_WIDGETS);
 raw.home.left=[{id:'friend-site-card',slot:'top'},{id:'music-overview',slot:'sticky'},{id:'skill-projects',slot:'top'},{id:'toc',slot:'top'}];raw.home.right=[{id:'friend-site-card',slot:'top'},{id:'dash-today',slot:'sticky'}];
 const normalized=c.normalizeAdminPageWidgets(raw);
 assert.deepEqual(normalized.home.left,raw.home.left.slice(0,3));
 assert.deepEqual(normalized.home.right,[raw.home.right[1]]);
 assert.deepEqual(normalized.friends,original.friends);
 assert.deepEqual(c.DEFAULT_PAGE_WIDGETS,original);
});
