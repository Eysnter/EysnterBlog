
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
const {articleStudioSeedAppearance}=loadModule('src/components/articleStudioAdminPalette.ts');
const islandAppearance={theme:{siteTheme:'island-journal',defaultMode:'dark'},island:{accent:'peach',paperPattern:'grid',showHudClock:true},pageWidgets:{home:{left:[{id:'announcement',slot:'sticky',collapseAfter:3}],right:[]}}};
const islandFixture=`<!doctype html><html data-appearance-preview="true" data-appearance-preview-purpose="design" data-site-theme="island-journal" data-ij-paper="grid" class="dark"><head><style>.ij-widget-card{background:var(--ij-paper)}</style></head><body class="ij-body">
<header class="ij-header-shell"><div class="ij-header-bar"><a class="ij-brand" href="/">手账</a><nav class="ij-nav-desktop"><a href="/post/" class="ij-nav-pill is-active">文章</a></nav></div></header>
<div class="ij-stage"><aside class="ij-col-left"><div class="ij-col-flow"><div data-design-widget="announcement"><div class="ij-widget-card"><h3 class="ij-widget-head-title">站点公告</h3><p>测试正文</p><img src="https://example.com/tracker.png" onerror="bad()"></div></div></div></aside>
<main id="swup-container" class="ij-col-main"><section data-center-card="home-post-card" data-center-card-instance="home-post-card--123"><article class="ij-post-card"><h2 class="ij-post-title">示例文章</h2></article></section><script>globalThis.bad=true</script><video src="https://example.com/music.mp4"></video></main>
<aside class="ij-col-right"><div data-design-widget="island-clock"><div class="ij-widget-card">14:30</div></div></aside></div></body></html>`;
test('Island copy markers survive projection, preserve settings and exclude forged IDs',()=>{
 const id='tags-copy-0123456789abcdef',bad='profile-copy-0123456789abcdef';
 const layout={left:[{id:bad}],right:[{id,collapseAfter:3,customTitle:'副本'}],center:[{id:'tags'}],clockPlacementVersion:1};
 const draft=projection({...islandAppearance,islandPageWidgets:{home:layout}},'home');
 const projected=draft.islandPageWidgets.home,side=[...projected.left,...projected.right];
 assert.deepEqual(side.find(x=>x.id===id),{id,slot:'top',collapseAfter:3,customTitle:'副本'});
 assert.equal(side.some(x=>x.id===bad),false);
 assert.deepEqual(projected.center,layout.center);
 const fixture=islandFixture.replace('data-design-widget="announcement"','data-design-widget="'+id+'"').replace('测试正文','<span class="ij-tag-cloud"><a class="ij-sticker-tag">示例标签</a></span>');
 const data=parsePublicHTML(fixture,'/','home','dark',draft,'desktop');
 assert.match(data.widgets[id].fragment,/示例标签/);
 assert.deepEqual(data.tags,['示例标签']);
 assert.ok(!data.widgets.tags);
});
test('theme projection preserves validated island settings',()=>{
 const island=projection(islandAppearance,'home');
 assert.equal(island.theme.siteTheme,'island-journal');
 assert.deepEqual(island.island,{accent:'peach',paperPattern:'grid',showHudClock:true});
 assert.equal(island.pageWidgets.home.left.concat(island.pageWidgets.home.right).find(x=>x.id==='announcement').collapseAfter,3);
});
test('article-only preview uses original author geometry by default and native site theme when explicit, without sidebar or private data',()=>{
 const input={...islandAppearance,adminUi:{secret:'admin-credential-fixture'},draft:{body:'private-draft-fixture'},pageWidgets:{post:{left:[{id:'announcement',customTitle:'sample-sidebar'}],right:[{id:'tags'}]}},islandPageWidgets:{post:{left:[{id:'announcement'}],right:[],center:[{id:'center-post-body',slot:'top'}]}}};
 const original=projection(articleStudioSeedAppearance(input),'post',true);
 const blog=projection(articleStudioSeedAppearance(input,false),'post',true);
 assert.equal(original.theme.siteTheme,'shirone');
 assert.deepEqual(original.island,{});
 assert.equal(blog.theme.siteTheme,'island-journal');
 assert.equal(blog.island.paperPattern,'grid');
 assert.deepEqual(blog.islandPageWidgets.post.center,[{id:'center-post-body',slot:'top'}]);
 assert.equal(input.theme.siteTheme,'island-journal','author mode must not mutate site preferences');
 for(const draft of [original,blog]){
  assert.equal(draft.sidebar.enable,false);
  assert.deepEqual(draft.pageWidgets.post,{left:[],right:[]});
  assert.deepEqual(draft.islandPageWidgets.post.left,[]);
  assert.deepEqual(draft.islandPageWidgets.post.right,[]);
  assert.ok(!JSON.stringify(draft).includes('admin-credential-fixture'));
  assert.ok(!JSON.stringify(draft).includes('private-draft-fixture'));
 }
 const cleanSite={...input,theme:{...input.theme,siteTheme:'shirone'}};
 assert.equal(projection(articleStudioSeedAppearance(cleanSite,false),'post',true).theme.siteTheme,'shirone');
});
test('Island center background drafts and dashboard sections remain independent from Shirone',()=>{
 const d=structuredClone(islandAppearance);
 d.layout={centerCardBackgrounds:{'home-post-card':{mode:'color',color:'#ff0000',opacity:100},'dashboard-trend':{mode:'color',color:'#444444',opacity:100}},dashboardSections:[{id:'trend',visible:false}]};
 d.island.centerCardBackgrounds={'home-post-card':{mode:'color',color:'#00ff00',opacity:100},'dashboard-trend':{mode:'color',color:'#555555',opacity:100}};
 d.island.dashboardSections=[{id:'trend',visible:true},{id:'metrics',visible:false}];
 const island=projection(d,'home'); assert.equal(island.island.centerCardBackgrounds['home-post-card'].color,'#00ff00'); assert.equal(island.layout.centerCardBackgrounds['home-post-card'].color,'#ff0000');
 assert.equal(island.island.centerCardBackgrounds['dashboard-trend'],undefined);
 assert.deepEqual(island.island.dashboardSections,[{id:'trend',visible:true},{id:'metrics',visible:false}]);
 const shirone=projection({...d,theme:{siteTheme:'shirone'}},'home');assert.equal(shirone.layout.centerCardBackgrounds['home-post-card'].color,'#ff0000');assert.deepEqual(shirone.island,{});
 assert.equal(d.island.centerCardBackgrounds['dashboard-trend'].color,'#555555');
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
 const clockDoc=adapter.nativeWidgetDocument(data.widgetContext,data.widgets['island-clock'].fragment);assert.ok(clockDoc.includes('14:30'));
 for(const doc of [data.headerDocument,data.centerDocument,clockDoc])assert.ok(doc.includes('scrollbar-gutter:auto!important'));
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

test('native Island geometry and pagination project independently; list CSS respects root preference',()=>{
 const draft={...islandAppearance,layout:{pageWidthDual:96,articleMaxWidth:820,pageSize:5,listMode:'grid'},island:{...islandAppearance.island,pageWidthDual:1600,pageWidthSingle:1200,pageWidthSolo:940,sidebarLeftWidth:310,sidebarRightWidth:290,columnGap:32,articleMaxWidth:650,pageSize:12,listMode:'list-right',globalCoverDisplay:'hide',sidebarEnable:true,sidebarArrangement:'single',sidebarSide:'right'}};
 const result=projection(draft,'home');
 for(const key of ['pageWidthDual','pageWidthSingle','pageWidthSolo','sidebarLeftWidth','sidebarRightWidth','columnGap','articleMaxWidth','pageSize','listMode','globalCoverDisplay','sidebarEnable','sidebarArrangement','sidebarSide'])assert.equal(result.island[key],draft.island[key],key);
 const fixture=islandFixture.replace('data-ij-paper="grid"','data-ij-paper="grid" data-ij-list="list-right" style="--ij-page-dual:1600px;--ij-article-limit:650px;"');
 const parsed=parsePublicHTML(fixture,'/','home','dark',result,'desktop');
 assert.ok(parsed.centerDocument.includes('data-ij-list="list-right"'));
 assert.ok(parsed.centerDocument.includes('--ij-article-limit:650px'));
 assert.ok(parsed.centerDocument.includes('html[data-ij-list="grid"] .ij-post-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}'));
 assert.equal(draft.layout.pageSize,5);
});