const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('node:fs');
function load(name){const exports={};new Function('require','exports',ts.transpileModule(fs.readFileSync(name,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>id==='./islandCenterLayout'?load('src/utils/islandCenterLayout.ts'):require(id),exports);return exports}
test('background source follows the same instance and theme priority as the public page',()=>{
 const {centerBackgroundSource}=load('src/utils/pageWidgetsCatalog.ts');
 const base='home-post-card', id=base+'--0123456789abcdef01234567';
 const bg={};
 assert.equal(centerBackgroundSource(bg,id,true),undefined);
 for(const source of [base,base+':dark',id,id+':dark']){
   bg[source]={mode:'default'};
   assert.equal(centerBackgroundSource(bg,id,true),source);
 }
 assert.equal(centerBackgroundSource(bg,id,false),id);
 assert.equal(centerBackgroundSource(bg,base,true),base+':dark');
 assert.equal(centerBackgroundSource(bg,null,true),undefined);
});
test('central card registry has distinct metric card identities',()=>{
 const c=load('src/utils/pageWidgetsCatalog.ts');
 const ids=c.CENTER_CARD_CATALOG.filter(x=>x.scope==='dashboard').map(x=>x.id);
 for(const k of ['dashboard-hero','dashboard-visitors','dashboard-pageviews','dashboard-today-visitors','dashboard-today-pageviews','dashboard-trend','dashboard-rhythm','dashboard-activity','dashboard-devices','dashboard-browsers','dashboard-sources','dashboard-region','dashboard-popular'])assert.ok(ids.includes(k),k);
 assert.equal(ids.length,new Set(ids).size);
});
test('center overrides have explicit original/inherit/transparent semantics, bounds, and no arbitrary keys',()=>{
 const c=load('src/utils/pageWidgetsCatalog.ts');
 const v=c.sanitizeCenterCardBackgrounds({'dashboard-hero':{mode:'default'},'dashboard-visitors':{mode:'transparent'},'dashboard-pageviews':{mode:'inherit'},'dashboard-today-visitors':{mode:'image',imageUrl:'/images/valid.webp',imagePos:'left',imageX:200,imageY:-4,scale:900,blur:100,mobileHide:true},'bad;selector':{mode:'color',color:'#fff'},'dashboard-hero:dark':{mode:'color',color:'#123456'}});
 assert.equal(v['dashboard-hero'],undefined); assert.equal(v['bad;selector'],undefined);
 assert.deepEqual(v['dashboard-visitors'],{mode:'transparent'});assert.deepEqual(v['dashboard-pageviews'],{mode:'inherit'});
 assert.equal(v['dashboard-today-visitors'].imagePos,'left');assert.equal(v['dashboard-today-visitors'].imageX,100);assert.equal(v['dashboard-today-visitors'].imageY,0);assert.equal(v['dashboard-today-visitors'].scale,200);assert.equal(v['dashboard-today-visitors'].blur,16);assert.equal(v['dashboard-today-visitors'].mobileHide,true);
 assert.equal(v['dashboard-hero:dark'].color,'#123456');
});
