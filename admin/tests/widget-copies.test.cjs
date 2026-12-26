const assert=require('node:assert/strict'),{test}=require('node:test'),ts=require('typescript'),fs=require('node:fs');
function load(file,mocks={}){const exports={};new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(id=>mocks[id]??require(id),exports);return exports;}
const center=load('src/utils/islandCenterLayout.ts'),c=load('src/utils/pageWidgetsCatalog.ts',{'./islandCenterLayout':center});
const normalize=c.normalizeAdminIslandPageWidgets;
for(const type of ['tags','dash-rhythm']) test(type+' copy survives reload and moves by instance',()=>{
 const id=type+'-copy-0123456789abcdef';
 const original={id:type,slot:'top'};
 const copy={id,slot:'sticky',surfaceStyle:'glass',customTitle:'Second',collapseAfter:5};
 const input={left:[original],right:[original],center:[copy,copy],clockPlacementVersion:1};
 const draft=normalize({home:input,dashboard:input});
 assert.deepEqual(draft.home.left,[original]);
 assert.deepEqual(draft.home.right,[]);
 assert.deepEqual(draft.home.center,[copy]);
 const moved=center.moveIslandCenterItem(draft.home,'home',id,'right',0);
 assert.deepEqual(moved.right,[copy]);
 assert.deepEqual(moved.center,[]);
 assert.deepEqual(moved.left,[original]);
 moved.right[0].customTitle='Edited';
 assert.equal(draft.dashboard.center[0].customTitle,'Second');
 assert.deepEqual(normalize(JSON.parse(JSON.stringify({...draft,home:moved}))).home,moved);
 const returned=center.moveIslandCenterItem(moved,'home',id,'center',0);
 assert.deepEqual(center.removeIslandCenterItem(returned,'home',id).center,[]);
 assert.equal(center.moveIslandCenterItem(moved,'home',id.replace('0','1'),'center',0),moved);
});
test('malformed and unsupported copies are discarded',()=>{
 const bad=['tags-copy-no','profile','music-player','island-clock','stats','toc','center-post-body','dash-activity'].map(id=>({id:id+'-copy-0123456789abcdef',slot:'top'}));
 const empty={clockPlacementVersion:1,left:[],right:[],center:[]};
 assert.deepEqual(normalize({home:{...empty,left:bad,center:bad}}).home,empty);
});
test('only explicit creation gets a new identity',()=>{
 const first=center.newWidgetCopyId('tags'), second=center.newWidgetCopyId(first);
 assert.notEqual(first,second);
 assert.equal(center.widgetType(second),'tags');
 assert.equal(c.resolveWidgetCatalogEntry(second).id,second);
 assert.throws(()=>center.newWidgetCopyId('stats'));
 assert.deepEqual(c.normalizeAdminPageWidgets({home:{left:[{id:first,slot:'top'}],right:[]}}).home.left,[]);
});