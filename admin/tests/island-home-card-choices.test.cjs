const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {JSDOM}=require('jsdom');
const cache=new Map();
function load(file){
 const abs=path.resolve(file);
 if(cache.has(abs))return cache.get(abs);
 const exp={};cache.set(abs,exp);
 const js=ts.transpileModule(fs.readFileSync(abs,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','exports',js)(name=>name.endsWith('.css')?{}:name.startsWith('.')?load(path.resolve(path.dirname(abs),name.endsWith('.tsx')||name.endsWith('.ts')?name:name+'.ts')):require(name),exp);
 return exp;
}
const {IslandHomeCardChoices}=load('src/components/IslandHomeCardChoices.tsx');
test('native home card picker includes rain-postcard and summer-letter with one selected state',()=>{
 const html=renderToStaticMarkup(React.createElement(IslandHomeCardChoices,{value:'summer-letter',onChange:()=>{}}));
 const dom=new JSDOM(html);
 const buttons=[...dom.window.document.querySelectorAll('button')];
 assert.equal(buttons.length,5);
 assert.deepEqual(buttons.map(b=>b.textContent.trim()),['自动','听雨明信片','透明玻璃','手账纸卡','夏日信笺']);
 assert.equal(buttons.filter(b=>b.getAttribute('aria-pressed')==='true').length,1);
 assert.equal(buttons[4].getAttribute('aria-pressed'),'true');
 assert.ok(buttons[4].querySelector('.ihc-summer-letter .ihc-mini-scene'));
 assert.ok(buttons[1].querySelector('.ihc-rain-postcard .ihc-mini-links'));dom.window.close();
});
test('admin preview transports selected style only inside Island and not Shirone',()=>{
 const {liveAppearanceDraft}=load('src/utils/appearanceLiveDocument.ts');
 const draft=liveAppearanceDraft({theme:{siteTheme:'island-journal'},island:{homeCardStyle:'rain-postcard'}});
 assert.equal(draft.island.homeCardStyle,'rain-postcard');
 assert.equal(draft.theme.homeCardStyle,undefined);
 const summer=liveAppearanceDraft({theme:{siteTheme:'island-journal'},island:{homeCardStyle:'summer-letter'}});
 assert.equal(summer.island.homeCardStyle,'summer-letter');
 const legacy=liveAppearanceDraft({theme:{siteTheme:'shirone'},island:{homeCardStyle:'auto'}});
 assert.equal(legacy.island.homeCardStyle,'auto');
 assert.equal(legacy.theme.homeCardStyle,undefined);
});
