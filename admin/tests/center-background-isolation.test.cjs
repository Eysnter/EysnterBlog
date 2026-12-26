const {test}=require('node:test');const assert=require('node:assert/strict');const ts=require('typescript'),fs=require('node:fs');
const c={};const center={};new Function('exports',ts.transpileModule(fs.readFileSync('src/utils/islandCenterLayout.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(center);new Function('require','exports',ts.transpileModule(fs.readFileSync('src/utils/pageWidgetsCatalog.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(name=>name==='./islandCenterLayout'?center:require(name),c);
const id='home-post-card--0123456789abcdef01234567';const color={mode:'color',color:'#eef9f4',opacity:92};
test('single main card never changes other type, instance, theme or sidebar settings',()=>{
 const original={'dashboard-hero':{mode:'gradient',gradient:'sakura-mist',opacity:95},'home-post-card:dark':{mode:'transparent'}};
 const next=c.applyCenterCardBackgroundChange(original,id,color);
 assert.deepEqual(next[id],color);assert.deepEqual(next['dashboard-hero'],original['dashboard-hero']);assert.deepEqual(next['home-post-card:dark'],original['home-post-card:dark']);assert.ok(!next['home-post-card']);assert.equal(original[id],undefined);
});
test('main-card bulk actions change type-level backgrounds only, preserve individual overrides',()=>{
 const original={[id]:{mode:'transparent'},'dashboard-hero':{mode:'transparent'}};
 const next=c.applyCenterCardBackgroundChange(original,'home-post-card',color,'page');
 assert.deepEqual(next['home-post-card'],color);assert.deepEqual(next[id],original[id]);assert.deepEqual(next['dashboard-hero'],original['dashboard-hero']);
 const all=c.applyCenterCardBackgroundChange(original,'home-post-card',color,'all');assert.equal(all['dashboard-hero'].color,color.color);assert.deepEqual(all[id],original[id]);
});
test('detect and clear only a confirmed duplicate side background group without affecting positions or content',()=>{
 const layout={left:[{id:'profile',slot:'top',cardBg:color},{id:'tags',slot:'sticky',cardBg:color}],right:[{id:'stats',slot:'top',cardBg:{mode:'transparent'}}]};
 const ids=c.findDuplicateSideBackgrounds(layout,{'home-post-card':color},'home');assert.deepEqual(ids.sort(),['profile','tags']);
 const next=c.clearSideBackgrounds(layout,ids);assert.equal(next.left[0].cardBg,undefined);assert.equal(next.left[1].slot,'sticky');assert.deepEqual(next.right,layout.right);assert.deepEqual(layout.left[0].cardBg,color);
});
test('individual keys are strictly validated and explicit original remains an override',()=>{
 const raw={[id]:{mode:'default'},[id+':dark']:color,'home-post-card--invalid':color,'dashboard-hero--0123456789abcdef01234567':color};
 const clean=c.sanitizeCenterCardBackgrounds(raw);assert.deepEqual(clean[id],{mode:'default'});assert.deepEqual(clean[id+':dark'],color);assert.ok(!clean['home-post-card--invalid']);assert.ok(!clean['dashboard-hero--0123456789abcdef01234567']);
 assert.equal(c.centerCardBaseId(id),'home-post-card');assert.equal(c.centerCardBaseId('dashboard-hero--0123456789abcdef01234567'),undefined);
});
