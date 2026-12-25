
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('',{url:'http://127.0.0.1:15173/'});
const old={window:global.window,document:global.document,location:global.location,fetch:global.fetch};
Object.assign(global,{window:dom.window,document:dom.window.document,location:dom.window.location});
const modules=new Map();
function loadModule(file){
 const abs=path.resolve(file);
 if(modules.has(abs))return modules.get(abs);
 const out={};modules.set(abs,out);
 const code=fs.readFileSync(abs,'utf8');
 const result=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 // Expose test seams in this isolated test loader only (not production API).
 new Function('exports','require',result+(abs.endsWith('widgetStudioPublicPreview.ts')?'\nexports.testAdapter={projection,parsePublicHTML,load};':''))(out,name=>name.startsWith('.')?loadModule(path.resolve(path.dirname(abs),name.endsWith('.ts')?name:name+'.ts')):require(name));
 return out;
}
const adapter=loadModule('src/utils/widgetStudioPublicPreview.ts');
const {projection,parsePublicHTML,load}=adapter.testAdapter;
const islandAppearance={theme:{siteTheme:'island-journal',defaultMode:'dark'},island:{accent:'peach',paperPattern:'grid',showHudClock:true},pageWidgets:{home:{left:[{id:'announcement',slot:'sticky',collapseAfter:3}],right:[]}}};
const islandFixture=`<!doctype html><html data-appearance-preview="true" data-appearance-preview-purpose="design" data-site-theme="island-journal" data-ij-paper="grid" class="dark"><head><style>.ij-widget-card{background:var(--ij-paper)}</style></head><body class="ij-body">
<header class="ij-header-shell"><div class="ij-header-bar"><a class="ij-brand" href="/">手账</a><nav class="ij-nav-desktop"><a href="/post/" class="ij-nav-pill is-active">文章</a></nav></div></header>
<div class="ij-stage"><aside class="ij-col-left"><div class="ij-col-flow"><div data-design-widget="announcement"><div class="ij-widget-card"><h3 class="ij-widget-head-title">站点公告</h3><p>测试正文</p><img src="https://example.com/tracker.png" onerror="bad()"></div></div></div></aside>
<main id="swup-container" class="ij-col-main"><section data-center-card="home-post-card" data-center-card-instance="home-post-card--123"><article class="ij-post-card"><h2 class="ij-post-title">示例文章</h2></article></section><script>globalThis.bad=true</script><video src="https://example.com/music.mp4"></video></main>
<aside class="ij-col-right"><div data-design-island-clock><div class="ij-widget-card">14:30</div></div></aside></div></body></html>`;
test('theme projection preserves validated island settings and forces original article workbench theme',()=>{
 const island=projection(islandAppearance,'home');
 assert.equal(island.theme.siteTheme,'island-journal');
 assert.deepEqual(island.island,{accent:'peach',paperPattern:'grid',showHudClock:true});
 assert.equal(island.pageWidgets.home.left.concat(island.pageWidgets.home.right).find(x=>x.id==='announcement').collapseAfter,3);
 const original=projection(islandAppearance,'post',true);
 assert.equal(original.theme.siteTheme,'shirone');
 assert.deepEqual(original.island,{});
});
test('native header, center, widgets and optional clock share sanitized Island SSR context',()=>{
 const data=parsePublicHTML(islandFixture,'/','home','dark',projection(islandAppearance,'home'),'desktop');
 assert.equal(data.siteTheme,'island-journal');
 assert.equal(data.paperPattern,'grid');
 assert.equal(data.theme.primary,'#f792a5');
 assert.equal(data.widgetContext.siteTheme,'island-journal');
 assert.equal(data.name,'手账');
 assert.equal(data.posts[0].title,'示例文章');
 assert.ok(data.headerDocument.includes('ij-header-shell'));
 assert.ok(data.headerDocument.includes('script-src &#39;none&#39;')||data.headerDocument.includes("script-src 'none'"));
 assert.ok(data.centerDocument.includes('data-center-card-instance="home-post-card--123"'));
 assert.ok(data.centerDocument.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
 assert.ok(!data.centerDocument.includes('globalThis.bad'));
 assert.ok(!data.centerDocument.includes('<video'));
 assert.ok(data.islandClockDocument.includes('14:30'));
 for(const doc of [data.headerDocument,data.centerDocument,data.islandClockDocument])assert.ok(doc.includes('scrollbar-gutter:auto!important'));
 const native=adapter.nativeWidgetDocument(data.widgetContext,data.widgets.announcement.fragment);
 assert.ok(native.includes('.ij-widget-card'));
 assert.ok(native.includes('测试正文'));
 assert.ok(!native.includes('example.com/tracker'));
 assert.ok(!native.includes('onerror='));
 const measured=adapter.measuredCenterDocument(data.centerDocument,'a'.repeat(48),'b'.repeat(48),location.origin);
 assert.ok(measured.includes('data-studio-center-selected'));
 assert.equal((measured.match(/<script\b/g)||[]).length,1);
 const mobile=parsePublicHTML(islandFixture,'/','home','dark',projection(islandAppearance,'home'),'mobile');
 assert.ok(mobile.centerDocument.includes('grid-template-columns:minmax(0,1fr)!important'));
});
test('only design request with explicit theme and no credentials is accepted; mismatched SSR theme fails closed',async()=>{
 let request;
 global.fetch=async (url,options)=>{request={url,options};return {ok:true,json:async()=>({purpose:'design',html:islandFixture,path:'/'})}};
 try{
 const data=await load('home',new AbortController().signal,projection(islandAppearance,'home'),'desktop','dark');
 assert.equal(data.siteTheme,'island-journal');
 assert.equal(request.options.credentials,'omit');
 const body=JSON.parse(request.options.body);
 assert.equal(body.purpose,'design');assert.equal(body.siteTheme,'island-journal');assert.equal(body.appearance.island.accent,'peach');
 global.fetch=async()=>({ok:true,json:async()=>({purpose:'design',html:islandFixture.replace('data-site-theme="island-journal"','data-site-theme="shirone"'),path:'/'})});
 await assert.rejects(load('home',new AbortController().signal,projection(islandAppearance,'home'),'desktop','dark'),/theme mismatch/);
 }finally{global.fetch=old.fetch}
});
require('node:test').after(()=>{dom.window.close();Object.assign(global,old)});
