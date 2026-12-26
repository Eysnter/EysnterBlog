const assert=require('node:assert/strict'),{test}=require('node:test'),ts=require('typescript'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');const dom=new JSDOM('',{url:'http://127.0.0.1:15173/'});Object.assign(global,{window:dom.window,document:dom.window.document,location:dom.window.location});
const cache=new Map();
function load(file){
 const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs);const result={};cache.set(abs,result);
 const code=ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('require','exports',code)(id=>id.startsWith('.')?load(path.resolve(path.dirname(abs),id.endsWith('.ts')?id:id+'.ts')):require(id),result);return result;
}
const admin=load('src/utils/pageWidgetsCatalog.ts'),center=load('src/utils/islandCenterLayout.ts');
const web=load('../web/src/utils/page-widgets.ts');
const prefs=load('../web/src/components/island-journal/island-display-prefs.ts');
const {liveAppearanceDraft}=load('src/utils/appearanceLiveDocument.ts');
test('height and copy settings are independent across columns and persistence',()=>{
 const id='tags-copy-0123456789abcdef';
 const original={id:'tags',slot:'top',minHeight:240};const copy={id,slot:'top',minHeight:380,customTitle:'Copy'};
 const input={left:[original],right:[],center:[copy],clockPlacementVersion:1};
 const normalized=admin.normalizeAdminIslandPageWidgets({home:input});
 assert.deepEqual(normalized.home.left[0],original);
 assert.deepEqual(normalized.home.center[0],copy);
 const moved=center.moveIslandCenterItem(normalized.home,'home',id,'right',0);
 assert.deepEqual(moved.right[0],copy);
 const persisted=JSON.parse(JSON.stringify({...normalized,home:moved}));
 assert.equal(admin.normalizeAdminIslandPageWidgets(persisted).home.right[0].minHeight,380);
 for(const scope of ['home','dashboard']){
  const draft=web.mergeIslandPageWidgets({[scope]:input});
  assert.equal(draft[scope].left.find(i=>i.id==='tags').minHeight,240);
  assert.equal(draft[scope].center.find(i=>i.id===id).minHeight,380);
 }
 assert.deepEqual(admin.widgetInstanceOptions({minHeight:0},'tags'),{});
 assert.deepEqual(web.widgetInstanceOptions({minHeight:9999},'tags'),{minHeight:1200});
});
test('latest dynamics accepts explicit settings only for its own instance; old defaults remain absent',()=>{
 const row={id:'friend-rss-mini',slot:'top',minHeight:350,recentStyle:'timeline',recentMode:'pagination'};
 const layout={left:[row],right:[{id:'tags',slot:'top',recentMode:'scroll',recentStyle:'timeline'}]};
 assert.deepEqual(admin.normalizeAdminPageWidgets({home:layout}).home.left[0],row);
 assert.deepEqual(web.mergePageWidgets({home:layout},[]).home.left[0],row);
 assert.equal(web.mergePageWidgets({home:layout},[]).home.right[0].recentMode,undefined);
 assert.deepEqual(admin.widgetInstanceOptions({},'friend-rss-mini'),{});
 const projected=liveAppearanceDraft({pageWidgets:{home:layout}});
 assert.equal(projected.pageWidgets.home.left[0].recentStyle,'timeline');
 assert.equal(projected.pageWidgets.home.left[0].recentMode,'pagination');
 assert.equal(projected.pageWidgets.home.left[0].minHeight,350);
});
test('Island styling defaults and visitor preferences are independent and validated',()=>{
 const input={paperPattern:'starlight',colorStyle:'expressive',textureOpacity:.19,textureMotion:false,hue:174};
 assert.deepEqual(prefs.cleanIslandDisplayPrefs(input),input);
 assert.deepEqual(prefs.parseIslandDisplayPrefs(encodeURIComponent(JSON.stringify(input))),input);
 assert.deepEqual(prefs.cleanIslandDisplayPrefs({colorStyle:'bad',paperPattern:'invalid',textureOpacity:1000}),{textureOpacity:.35});
 for(const texture of ['starlight','cyber-dots','topography','geometric','sakura'])assert.equal(prefs.islandAmbientTexture(texture),texture);
 assert.equal(prefs.islandAmbientTexture('dots'),'none');
 const draft=liveAppearanceDraft({theme:{texturePreset:'geometric',style:'vibrant'},island:input});
 assert.equal(draft.theme.texturePreset,'geometric');assert.equal(draft.theme.style,'vibrant');
 for(const key of ['paperPattern','colorStyle','textureOpacity','textureMotion'])assert.equal(draft.island[key],input[key]);
});

test('central card heights are separate from background and validated per individual key',()=>{
 const id='home-post-card--'+'a'.repeat(24),invalid='home-post-card--bad';
 const map={'home-post-card':260,[id]:440,[invalid]:500,'home-post-card:dark':600};
 const expected={'home-post-card':260,[id]:440};
 assert.deepEqual(admin.sanitizeCenterCardMinHeights(map),expected);
 assert.deepEqual(web.sanitizeCenterCardMinHeights(map),expected);
 const projected=liveAppearanceDraft({layout:{centerCardMinHeights:map},island:{centerCardMinHeights:{[id]:390}}});
 assert.deepEqual(projected.layout.centerCardMinHeights,expected);
 assert.deepEqual(projected.island.centerCardMinHeights,{[id]:390});
});
