const assert=require('node:assert/strict');const {test}=require('node:test');const ts=require('typescript');const fs=require('node:fs');const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');
const exportsMock={};const source=fs.readFileSync('src/components/StyleThumbnail.tsx','utf8');const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
new Function('require','exports',js)(name=>name.endsWith('.css')?{}:name==='./WidgetStudioContent'?{ProfileStyleThumbnail:()=>null,ProfileAvatarThumbnail:()=>null}:require(name),exportsMock);
const {StyleThumbnail,IslandArticleStyleSample}=exportsMock;
const render=(kind,value)=>renderToStaticMarkup(React.createElement(StyleThumbnail,{kind,value}));
test('native Island thumbnails have their own paper geometry, covers and theme identity',()=>{
 for(const [kind,values] of [['island-post-list',['grid','list','list-right']],['island-sidebar-layout',['dual','single']],['island-sidebar-side',['left','right']],['island-cover-display',['follow','hide','show']]]){
   for(const value of values){const html=render(kind,value);assert.match(html,/data-thumbnail-theme="island-journal"/);assert.match(html,/st-native-island/);assert.doesNotMatch(html,/st-list-mini-card|st-page-frame|st-article-body/);}
 }
 assert.match(render('island-post-list','grid'),/st-island-grid/);assert.match(render('island-post-list','list'),/st-island-list-top/);assert.match(render('island-post-list','list-right'),/st-island-post-right/);
 assert.equal((render('island-cover-display','follow').match(/class="st-island-cover"/g)||[]).length,1);
 assert.equal((render('island-cover-display','show').match(/class="st-island-cover"/g)||[]).length,2);
 assert.equal((render('island-cover-display','hide').match(/class="st-island-cover"/g)||[]).length,0);
 assert.match(render('island-sidebar-layout','dual'),/st-island-side-right/);assert.doesNotMatch(render('island-sidebar-layout','single'),/st-island-side-right/);
 assert.doesNotMatch(render('island-sidebar-side','right'),/st-island-side-left/);assert.match(render('island-sidebar-side','right'),/st-island-side-right/);
 const composed=renderToStaticMarkup(React.createElement(IslandArticleStyleSample,{list:'list-right',coverDisplay:'show'}));assert.match(composed,/st-island-composed/);assert.match(composed,/st-island-post-right/);
 assert.doesNotMatch(render('post-list','grid'),/st-native-island/);assert.match(render('post-list','grid'),/st-list-mini-card/);
});
test('native Island article metadata choices put their miniature details in the actual chosen order',()=>{
 const journal=render('island-post-meta','journal'),icons=render('island-post-meta','icons'),top=render('island-post-meta','top-text'),bottom=render('island-post-meta','bottom-text');
 for(const [name,html] of [['journal',journal],['icons',icons],['top-text',top],['bottom-text',bottom]]){assert.match(html,/data-thumbnail-theme="island-journal"/);assert.match(html,new RegExp('data-island-meta-preview="'+name+'"'));assert.doesNotMatch(html,/st-article-body/);}
 assert.ok(journal.indexOf('05-23')<journal.indexOf('学习手账'));
 assert.ok(icons.indexOf('05-23')>icons.indexOf('学习手账'));assert.match(icons,/st-island-info-pills/);
 assert.ok(top.indexOf('05-23')>top.indexOf('学习手账'));assert.doesNotMatch(top,/st-island-info-pills/);
 assert.ok(bottom.indexOf('05-23')>bottom.indexOf('#日常'));
});