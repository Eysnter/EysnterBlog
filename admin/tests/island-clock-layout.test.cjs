const assert=require('node:assert/strict'),{test}=require('node:test'),ts=require('typescript'),fs=require('node:fs');
function load(file,mocks={}){const exports={};new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>mocks[id]??require(id),exports);return exports;}
const center=load('src/utils/islandCenterLayout.ts'),c=load('src/utils/pageWidgetsCatalog.ts',{'./islandCenterLayout':center});
const item=(id,clockStyle)=>({id,slot:'top',...(clockStyle?{clockStyle}:{})});
test('clock belongs only to Island and all page scopes allow it',()=>{
 for(const {key} of c.PAGE_SCOPE_LIST){assert.equal(c.getAvailableWidgetsForScope(key).some(x=>x.id==='island-clock'),false);assert.equal(c.getAvailableWidgetsForScope(key,[],'island-journal').some(x=>x.id==='island-clock'),true);}
});
test('legacy clock migrated in original first right position, preserving old style and hidden setting',()=>{
 const raw={home:{left:[item('profile')],right:[item('stats')]}};
 const n=c.normalizeAdminIslandPageWidgets(raw,{showHudClock:true,clockStyle:'analog'});assert.equal(n.home.clockPlacementVersion,1);assert.deepEqual(n.home.right,[item('island-clock','analog'),item('stats')]);assert.deepEqual(n.home.left,raw.home.left);
 const disabled=c.normalizeAdminIslandPageWidgets(raw,{showHudClock:false,clockStyle:'analog'});assert.deepEqual(disabled.home.right,[item('stats')]);assert.ok(!disabled.dashboard.right.some(x=>x.id==='island-clock'));assert.equal(disabled.home.clockPlacementVersion,1);
});
test('new explicit layout wins, deleted clock stays deleted and duplicates strip; per-item choice is independent',()=>{
 const raw={home:{left:[item('island-clock','lcd')],right:[item('island-clock','flip'),item('stats')],clockPlacementVersion:1},post:{left:[],right:[],clockPlacementVersion:1}};
 const n=c.normalizeAdminIslandPageWidgets(raw,{showHudClock:true,clockStyle:'analog'});assert.deepEqual(n.home.left,[item('island-clock','lcd')]);assert.deepEqual(n.home.right,[item('stats')]);assert.deepEqual(n.post.right,[]);
 const shirone=c.normalizeAdminPageWidgets(raw);assert.deepEqual(shirone.home.left,[]);assert.deepEqual(shirone.home.right,[item('stats')]);
});
test('deleting the clock then reordering any central module cannot reinsert the legacy HUD',()=>{
 const initial=c.normalizeAdminIslandPageWidgets({home:{left:[item('profile')],right:[item('stats')],clockPlacementVersion:1}},{showHudClock:true,clockStyle:'analog'});
 const after=center.moveIslandCenterItem(initial.home,'home','center-home-posts','center',0);
 assert.equal(after.clockPlacementVersion,1);const reloaded=c.normalizeAdminIslandPageWidgets({...initial,home:after},{showHudClock:true,clockStyle:'analog'});assert.ok(![...reloaded.home.left,...reloaded.home.right].some(x=>x.id==='island-clock'));
});
