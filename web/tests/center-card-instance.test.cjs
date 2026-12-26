const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('node:fs');
function load(name,resolve=()=>{throw Error('unexpected dependency')}) {
 const exports={};
 const src=ts.transpileModule(fs.readFileSync(require("node:path").resolve(__dirname,"..",name),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('exports','require',src)(exports,resolve);return exports;
}
const catalog=load('src/utils/page-widgets.ts',name=>name==='./island-center-layout'?load('src/utils/island-center-layout.ts'):require(name));
const instance=load('src/utils/card-instance-id.ts',id=>require(id));
const css=load('src/utils/widget-card-bg.ts',id=>id==='@utils/appearance'?{rewritePublicAssetUrl:s=>s}:catalog);
test('published identity stable, unique and opaque, rejecting invalid/missing IDs',()=>{
 const a=instance.cardInstanceId('home-post-card',17);
 assert.match(a,/^home-post-card--[a-f0-9]{24}$/);assert.equal(a,instance.cardInstanceId('home-post-card',17));
 assert.notEqual(a,instance.cardInstanceId('home-post-card',18));
 assert.notEqual(a?.split('--')[1],instance.cardInstanceId('friends-card',17)?.split('--')[1]);
 assert.equal(instance.cardInstanceId('home-post-card',-1),undefined);
 assert.equal(instance.cardInstanceId('home-post-card',0),undefined);
 assert.equal(instance.cardInstanceId('home-post-card','17'),undefined);
});
test('instance scope sanitization and explicit native reset',()=>{
 const a=instance.cardInstanceId('home-post-card',17),b=instance.cardInstanceId('home-post-card',18);
 const clean=catalog.sanitizeCenterCardBackgrounds({[a]:{mode:'default'},[a+':dark']:{mode:'transparent'},[b]:{mode:'color',color:'#12ab34'},['dashboard-hero--'+a.split('--')[1]]:{mode:'color',color:'#ff0000'},['home-post-card--bad\"]{color:red}']:{mode:'color',color:'#ff0000'}});
 assert.deepEqual(Object.keys(clean).sort(),[a,a+':dark',b].sort());assert.deepEqual(clean[a],{mode:'default'});
});
test('instance override excludes type CSS in corresponding theme; only current rendered instance data emitted',()=>{
 const a=instance.cardInstanceId('home-post-card',17),b=instance.cardInstanceId('home-post-card',18),stale=instance.cardInstanceId('home-post-card',19);
 const html=css.centerCardBackgroundCss({'home-post-card':{mode:'color',color:'#f0f0f0'},[a]:{mode:'color',color:'#12ab34'},[a+':dark']:{mode:'default'},[b+':dark']:{mode:'transparent'},[stale]:{mode:'image',imageUrl:'/secret-unpublished-illustration.png'}},'home',[a,b]);
 assert.ok(html.includes(a));assert.ok(html.includes(b));assert.ok(html.includes('#12ab34'));assert.ok(!html.includes(stale)&&!html.includes('secret-unpublished'));
 assert.ok(html.includes(':not([data-center-card-instance="'+a+'"])')); assert.ok(html.includes(':not([data-center-card-instance="'+b+'"])'));
 const withoutVisible=css.centerCardBackgroundCss({[a]:{mode:'color',color:'#12ab34'}},'home');assert.equal(withoutVisible,'');
});

test('disabled card retains configuration but emits no custom background media or watermark',()=>{
 const a=instance.cardInstanceId('home-post-card',17);
 const value={mode:'image',imageUrl:'/images/card-safe.png',imagePos:'left',opacity:78,enabled:false};
 const clean=catalog.sanitizeCenterCardBackgrounds({'home-post-card':{mode:'color',color:'#f8f8f8'},[a]:value});
 assert.equal(clean[a].imageUrl,value.imageUrl);assert.equal(clean[a].enabled,false);assert.equal(clean[a].opacity,78);
 assert.deepEqual(css.widgetCardBgAttrs(value),{'data-widget-bg-disabled':'true'});
 const rendered=css.centerCardBackgroundCss(clean,'home',[a]);
 assert.ok(rendered.includes(a)&&rendered.includes('--eysnter-card-watermark-content:none'));
 assert.ok(!rendered.includes(value.imageUrl));
 const resumed=css.centerCardBackgroundCss({...clean,[a]:{...clean[a],enabled:true}},'home',[a]);
 assert.ok(resumed.includes(value.imageUrl));
 const native=catalog.sanitizeCenterCardBackgrounds({'home-post-card':{mode:'default',enabled:false},[a]:{mode:'default',enabled:false}});
 assert.deepEqual(native[a],{mode:'default',enabled:false});
 assert.deepEqual(native['home-post-card'],{mode:'default',enabled:false});
 assert.ok(css.centerCardBackgroundCss(native,'home',[a]).includes('--eysnter-card-watermark-content:none'));
});
