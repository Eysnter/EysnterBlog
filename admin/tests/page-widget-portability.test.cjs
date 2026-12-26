const assert=require('node:assert/strict');
const {test}=require('node:test');
const ts=require('typescript'),fs=require('node:fs');
const c={};const source=ts.transpileModule(fs.readFileSync('src/utils/pageWidgetsCatalog.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const center={};new Function('exports',ts.transpileModule(fs.readFileSync('src/utils/islandCenterLayout.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(center);new Function('require','exports',source)(name=>name==='./islandCenterLayout'?center:require(name),c);
test('all independent cards are reusable on all pages; article TOC requires current article',()=>{
 for(const {key} of c.PAGE_SCOPE_LIST){
   const actual=c.getAvailableWidgetsForScope(key).map(m=>m.id);
   assert.deepEqual(new Set(actual),new Set(c.WIDGET_CATALOG.filter(m=>!m.islandOnly&&(m.id!=='toc'||key==='post')).map(m=>m.id)),key);
 }
 assert.equal(c.WIDGET_CATALOG.length,49); assert.ok([c.DEFAULT_PAGE_WIDGETS,c.DEFAULT_ISLAND_PAGE_WIDGETS].every(config=>Object.values(config).every(layout=>[...layout.left,...layout.right].every(item=>item.id!=="chat-overview")))); assert.ok(Object.values(c.DEFAULT_PAGE_WIDGETS).every(layout=>[...layout.left,...layout.right].every(item=>item.id!=="visit-stats")));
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

test('analytics cards are independently reusable on every page and preserve placement',()=>{
 const ids=['dash-traffic','dash-activity','dash-popular','dash-sources','dash-devices','dash-browsers','dash-regions','dash-rhythm'];
 for(const id of ids){
  assert.equal(c.WIDGET_CATALOG_MAP[id]?.category,'dashboard');
  for(const {key} of c.PAGE_SCOPE_LIST)assert.ok(c.getAvailableWidgetsForScope(key).some(x=>x.id===id));
 }
 const raw=structuredClone(c.DEFAULT_PAGE_WIDGETS);raw.home.left=ids.map(id=>({id,slot:'top',...(c.WIDGET_CATALOG_MAP[id].collapsible?{collapseAfter:3}:{})}));
 assert.deepEqual(c.normalizeAdminPageWidgets(raw).home.left,raw.home.left);
});

test('per-widget cardBg survives normalization and strips default/invalid values',()=>{
 const raw=structuredClone(c.DEFAULT_PAGE_WIDGETS);
 raw.home.left=[
  {id:'profile',slot:'top',cardBg:{mode:'image',imageUrl:'/images/analytics/summary/summary-pageviews.webp',imagePos:'right',veilStrength:72,opacity:88}},
  {id:'announcement',slot:'top',cardBg:{mode:'gradient',gradient:'sakura-mist',opacity:95}},
  {id:'stats',slot:'top',cardBg:{mode:'color',color:'#fdf1f6',opacity:90}},
  {id:'calendar',slot:'top',cardBg:{mode:'default'}},
 ];
 const normalized=c.normalizeAdminPageWidgets(raw).home.left;
 assert.deepEqual(normalized[0].cardBg,{mode:'image',imageUrl:'/images/analytics/summary/summary-pageviews.webp',imagePos:'right',veilStrength:72,opacity:88});
 assert.deepEqual(normalized[1].cardBg,{mode:'gradient',gradient:'sakura-mist',opacity:95});
 assert.deepEqual(normalized[2].cardBg,{mode:'color',color:'#fdf1f6',opacity:90});
 assert.equal('cardBg' in normalized[3],false);
});