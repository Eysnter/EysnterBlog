import {articleMobileAction} from './article-source-driver.mjs';
import {editorContent,editorScroller,readSource,fillSource,setSourceSelection,selectSourceText,sourceSelection,sourceHeadingY} from './article-source-driver.mjs';

import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const base=process.env.ARTICLE_EDITOR_ADMIN || 'http://127.0.0.1:15173';
const proofDir=new URL('../../.local/article-editor-test/',import.meta.url);
const date='2026-12-20T01:02:03Z';
let account=17;
let nextId=100;
const articles=new Map();
function seed(id,title,body,marker='server-original'){
 const content=['---','title: '+title,'description: 服务端原描述','tags: [测试]', 'published: 2026-12-20','custom_marker: '+marker,'---',body,''].join('\n');
 return {id,title,description:'服务端原描述',content,tags:'测试',is_public:false,pinned:false,encrypted:false,published:'2026-12-20',category:'技术',subcategory:'',original_filename:'fixture-'+id+'.md',object_name:'fixture-'+id+'.md',bucket_name:'fixture',file_size:content.length,file_url:null,proxy_url:null,etag:marker,word_count:body.length,owner_id:17,created_at:date,updated_at:date};
}
articles.set(51,seed(51,'服务端文章一','# 服务端正文一'));
articles.set(52,seed(52,'服务端文章二','# 服务端正文二'));
const requests=[];
const external=[];
const publicConfig=await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json());
let failNextSave=false;
const errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1000}});
const page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));
let dialogDecision='accept';
const browserDialogs=[];
page.on('dialog',async d=>{browserDialogs.push({type:d.type(),message:d.message()});try{dialogDecision==='accept'?await d.accept():await d.dismiss();}catch{}});
const fixtureRoute=async route=>{
 const req=route.request(),url=new URL(req.url()),path=url.pathname.replace(/\/$/,'')||'/',method=req.method();
 if(url.origin==='http://127.0.0.1:13471'&&path==='/assets/fixture.png'&&method==='GET')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Wv1sAAAAASUVORK5CYII=','base64')});
 if(url.origin==='http://127.0.0.1:13471'){
   const headers=await req.allHeaders();
   assert.equal(headers.authorization,undefined,'admin auth leaked');
   assert.equal(headers.cookie,undefined,'admin cookies leaked');
   if(path==='/_appearance-preview'&&method==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
   if(path==='/_appearance-preview'&&method==='POST'){
     const payload=req.postDataJSON();
     assert.equal(payload.page,'post');assert.equal(payload.purpose,'design');
     assert.ok(!JSON.stringify(payload).includes('encrypted-local-workbench-6a9e1')&&!JSON.stringify(payload).includes('private-local-workbench-97f4b')&&!JSON.stringify(payload).includes('fixture-draft'),'private draft leaked to renderer');
     return route.fulfill({response:await route.fetch()});
   }
   if(['GET','HEAD'].includes(method)&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path))return route.continue();
   external.push(method+' '+url.origin+path);return route.abort();
 }
 if(url.origin!==base){if(!['data:','about:','blob:'].includes(url.protocol))external.push(method+' '+url.origin+path);return route.abort();}
 if(!path.startsWith('/api/')){if(!['GET','HEAD','OPTIONS'].includes(method)){requests.push({unexpected:true,method,path});return route.abort();}return route.continue();}
 let result={},status=200;
 if(path.endsWith('/site-config/public')){const h=await req.allHeaders();assert.equal(h.authorization,undefined);assert.equal(h.cookie,undefined);result=publicConfig;}
 else if(path.endsWith('/auth/refresh'))result={access_token:'fixture-user-'+account};
 else if(path.endsWith('/users/me'))result={id:account,username:'fixture-'+account,is_superuser:true,is_active:true,email:'fixture@example.invalid'};
 else if(path.endsWith('/auth/logout'))result={};
 else if(path==='/api/v1/md-files'&&method==='GET')result={files:[...articles.values()],total:articles.size};
 else if(path==='/api/v1/md-files'&&method==='POST'){
   const data=req.postDataJSON();requests.push({method,path,data});
   await new Promise(r=>setTimeout(r,400));
   if(failNextSave){failNextSave=false;return route.fulfill({status:500,json:{detail:'fixture save failure'}});}
   const id=nextId++;
   result={...seed(id,data.title,data.content),...data,id,original_filename:data.filename,updated_at:new Date().toISOString(),owner_id:account};
   articles.set(id,result);
 }else if(/^\/api\/v1\/md-files\/\d+(?:\/content)?$/.test(path)){
   const id=Number(path.split('/')[4]);
   const row=articles.get(id);
   if(!row){status=404;result={detail:'not found'};}
   else if(method==='GET')result={...row};
   else if(method==='PUT'){
     const data=req.postDataJSON();requests.push({method,path,data});
     await new Promise(r=>setTimeout(r,400));
     if(failNextSave){failNextSave=false;return route.fulfill({status:500,json:{detail:'fixture save failure'}});}
     result={...row,...data,updated_at:new Date().toISOString(),etag:'fixture-save-'+requests.length};
     articles.set(id,result);
   }else{requests.push({unexpected:true,method,path});status=405;}
 }else if(!['GET','HEAD','OPTIONS'].includes(method)){
   requests.push({unexpected:true,method,path});status=405;result={detail:'unexpected test mutation'};
 }
 return route.fulfill({status,json:result});
};
await context.route('**/*',fixtureRoute);
const title=page.locator('#title'),body=page.locator('#content'),summary=page.locator('#description');
const preview=page.locator('.preview-body');
const save=page.getByRole('button',{name:'保存文章',exact:true});
const pub=page.getByRole('checkbox',{name:'公开发布',exact:true});
const wait=async el=>{await el.waitFor({state:'visible',timeout:20000});assert.ok(await el.isVisible());};
const poll=async(fn,msg,timeout=12000)=>{
 const end=Date.now()+timeout;let last;
 while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await page.waitForTimeout(100);}
 throw new Error(msg+' (last='+last+')');
};
const route=async(path)=>{dialogDecision='accept';await page.goto(base+path);await wait(title);};
const reload=async()=>{dialogDecision='accept';await page.reload();await wait(title);};
const writes=()=>requests.filter(x=>!x.unexpected).length;
const restore=()=>page.locator('[data-article-draft-recovery]').getByRole('button',{name:'恢复本机草稿',exact:true});
const discard=()=>page.locator('[data-article-draft-recovery]').getByRole('button',{name:'丢弃本机草稿',exact:true});
async function localSaved(){
 await poll(async()=>await page.evaluate(()=>Object.keys(localStorage).some(k=>/draft/i.test(k)&&localStorage.getItem(k)?.includes('fixture-draft'))),'local draft not persisted');
 // The status should explicitly distinguish local draft from server save.
 const status=page.locator('[data-article-draft-status]');await wait(status);
 await poll(async()=>/(?:草稿|本机).*\d{1,2}:\d{2}/.test(await status.innerText()),'local draft timestamp not visible');
}
function markdown(){
 return ['# 标题一','',
  '## 标题二','',
  '**加粗** 和 *斜体* 与 ~~删除线~~','',
  '- 列表甲','- 列表乙','',
  '1. 第一项','2. 第二项','',
  '```js','const safe = "<em>代码应保持文本</em>";','# fenced comment','```','',
  '| 名称 | 状态 |','| --- | --- |','| 测试 | 完成 |','',
  '[示例安全链接](https://example.invalid/untrusted-link)','',
  '[危险链接](javascript:alert(1))','',
  '![示例图片](https://example.invalid/untrusted-image.png)','',
  '![本地图片](/assets/fixture.png)','',
  '- [x] 已完成任务','- [ ] 未完成任务','',
  '行内数学式 $'+'x^2'+'$','',
  '<script>window.__articleFixtureXss=true</script>',
  '<img src="x" onerror="window.__articleFixtureXss=true">',
  '<iframe src="https://example.invalid/untrusted-frame"></iframe>'].join('\n');
}
async function checkMarkdown(){
 await body.fill(markdown());
 await wait(preview.locator('h1',{hasText:'标题一'}));
 await wait(preview.locator('h2',{hasText:'标题二'}));
 assert.ok(await preview.locator('ul li').count()>=2);
 assert.equal(await preview.locator('input[type=checkbox]').count(),2);
 assert.equal(await preview.locator('input[type=checkbox]:disabled').count(),2);
 await wait(preview.locator('.katex').first());
 assert.equal(await preview.locator('ol li').count(),2);
 await wait(preview.locator('strong',{hasText:'加粗'}));
 await wait(preview.locator('em',{hasText:'斜体'}));
 await wait(preview.locator('table th',{hasText:'名称'}));
 await wait(preview.locator('table td',{hasText:'完成'}));
 assert.match(await preview.locator('pre code.language-js').innerText(),/<em>代码应保持文本<\/em>/);
 assert.equal(await page.locator('.md-outline-rail button').filter({hasText:'fenced comment'}).count(),0);
 assert.equal(await preview.locator('script,iframe,object,embed,[onerror]').count(),0);
 assert.equal(await page.evaluate(()=>Boolean(window.__articleFixtureXss)),false);
 assert.equal(await preview.locator('[href^="javascript:" i]').count(),0);
 await wait(preview.getByText('示例安全链接',{exact:true}));
 // Safe external links open only on deliberate user clicks, without opener/referrer.
 // Do not click that real external link in a fixture. Unsafe links cannot navigate.
 const linked=preview.getByText('示例安全链接',{exact:true});
 assert.equal(await linked.getAttribute('target'),'_blank');
 assert.match(await linked.getAttribute('rel'),/noopener/);
 assert.match(await linked.getAttribute('rel'),/noreferrer/);
 const urlBefore=page.url();
 const unsafe=preview.getByText('危险链接',{exact:true});
 if(await unsafe.count())await unsafe.first().click({timeout:3000});
 assert.equal(page.url(),urlBefore);
 assert.equal(context.pages().length,1);
 assert.ok(await preview.locator('.md-preview-image-placeholder').filter({hasText:'示例图片'}).count(),'remote image must be represented safely');
 await wait(preview.locator('img[alt=本地图片]'));
 assert.match(await preview.locator('img[alt=本地图片]').getAttribute('src'),/\/assets\/fixture.png$/);
 assert.equal(external.some(x=>x.includes('/untrusted-')),false);
}
const out=new URL('../../.local/article-workbench/',import.meta.url);
const met={},leaks=[];
const marker='private-local-workbench-97f4b';
const encryptedMarker='encrypted-local-workbench-6a9e1';
let allowedSave=false;
function audit(pg){
 pg.on('console',m=>{if(m.text().includes(marker)||m.text().includes(encryptedMarker))leaks.push('browser console '+m.type())});
 pg.on('request',req=>{let content=req.url()+' '+(req.postData()||'');if((content.includes(marker)||content.includes(encryptedMarker))&&!(allowedSave&&req.method().match(/POST|PUT/)&&new URL(req.url()).origin===base&&/\/api\/v1\/md-files(?:\/\d+)?\/?$/.test(new URL(req.url()).pathname)))leaks.push(req.method()+' '+new URL(req.url()).pathname);});
}
audit(page);
const workspace=page.locator('[data-article-workbench]');
const pview=page.locator('.article-studio-preview');
const button=(pg,name)=>pg.getByRole('button',{name,exact:true});
const sel=(pg,name)=>pg.getByRole('combobox',{name,exact:true});
const full=button(page,'全屏写作'),exit=button(page,'退出全屏写作');
const settings=button(page,'文章设置');
const divider=page.getByRole('separator',{name:'调整编辑与预览宽度'});
async function metric(key,pg=page){
 if(await pg.locator('.article-studio-preview').isVisible()){await poll(async()=>await pg.locator('.article-studio-preview').getAttribute('data-article-studio-ready')==='true','stable draft frame');await pg.waitForTimeout(900);}
 const m=await pg.locator('[data-article-workbench]').evaluate(e=>{const r=e.getBoundingClientRect();const q=sel=>{const a=e.querySelector(sel);if(!a)return null;const r=a.getBoundingClientRect();const b=getComputedStyle(a);return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right,scrollHeight:a.scrollHeight,clientHeight:a.clientHeight,scrollWidth:a.scrollWidth,clientWidth:a.clientWidth,display:b.display,visibility:b.visibility}};return {screen:[innerWidth,innerHeight],full:!!document.fullscreenElement,active:e.dataset.fullscreen,root:r.toJSON(),title:q('#title'),body:q('#content'),preview:q('.article-studio-preview'),iframe:q('.article-studio-preview iframe'),divider:q('[role=separator]'),scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight};});
 met[key]=m;console.log(key,JSON.stringify(m));await pg.screenshot({path:fileURLToPath(new URL(key+'.png',out))});return m;
}
function md(n=0){return ['# '+marker+' 开头','', '这篇未公开文章仅作为浏览器隔离回归。','', '## 技术说明','', '**加粗** 与 *斜体*','', '- 条目一','- 条目二','', '| 名称 | 状态 |','| --- | --- |','| 编辑 | 完成 |','', '```js','const safe = "<em>代码</em>";','```', '', '![远程图](https://example.invalid/untrusted-workbench.png)','', '<script>window.__workbenchXss=true</script>', '<img src="https://example.invalid/untrusted-workbench2.png" onerror="window.__workbenchXss=true">', ...Array.from({length:n},(_,i)=>'\n### 第 '+(i+1)+' 节\n\n'+('技术说明内容，异步解析不会阻塞写作。'.repeat(6)))].join('\n');}
async function assertNoPersistentMarker(pg,token){
 const hits=await pg.evaluate(async token=>{
   const hits=[];
   for(const [kind,storage] of [['localStorage',localStorage],['sessionStorage',sessionStorage]])for(let i=0;i<storage.length;i++){const key=storage.key(i);if((key||'').includes(token)||(storage.getItem(key)||'').includes(token))hits.push(kind);}
   if(document.cookie.includes(token))hits.push('cookie');
   if(indexedDB.databases){for(const info of await indexedDB.databases()){if(!info.name)continue;const db=await new Promise((resolve,reject)=>{const rq=indexedDB.open(info.name);rq.onsuccess=()=>resolve(rq.result);rq.onerror=()=>reject(rq.error);});try{for(const store of db.objectStoreNames){const values=await new Promise((resolve,reject)=>{const rq=db.transaction(store,'readonly').objectStore(store).getAll();rq.onsuccess=()=>resolve(rq.result);rq.onerror=()=>reject(rq.error);});if(JSON.stringify(values).includes(token))hits.push('indexedDB');}}finally{db.close();}}}
   if('caches' in window)for(const key of await caches.keys()){if(key.includes(token))hits.push('CacheStorage key');const cache=await caches.open(key);for(const req of await cache.keys()){if(req.url.includes(token))hits.push('CacheStorage URL');const res=await cache.match(req);if(res&&(await res.clone().text()).includes(token))hits.push('CacheStorage body');}}
   return hits;
 },token);
 assert.deepEqual(hits,[],'protected draft persisted in browser storage');
 assert.ok(!(await pg.context().cookies()).some(x=>x.value.includes(token)||x.name.includes(token)),'protected draft in HttpOnly cookie');
}
async function editorReady(pg){await pg.locator('[data-article-workbench]').waitFor({state:'visible'});await pg.locator('#title').waitFor({state:'visible'});await poll(async()=>await pg.locator('#title').isEnabled(),'editor ready');}
async function previewDoc(pg){const root=pg.locator('.article-studio-preview');await root.waitFor({state:'visible'});const fr=root.locator('[data-article-studio-frame]');await fr.waitFor({state:'visible'});assert.equal(await fr.getAttribute('sandbox'),'allow-scripts');assert.ok(await fr.evaluate(e=>e.hasAttribute('credentialless')));return {root,fr,doc:root.frameLocator('[data-article-studio-frame]')};}
async function hasPreview(pg,txt){return poll(async()=>{const {doc}=await previewDoc(pg);return await doc.getByText(txt,{exact:true}).count()>0},'private preview has latest '+txt,30000);}
const exampleTitle='给自己的写作手册';
const example=['## 让灵感落地','', '写作是一件需要耐心的事情。把复杂的问题化成清晰的步骤，让每一篇记录都成为未来的自己能够理解的笔记。','', '### 每天的小练习','', '- 记录今天学到的一个概念','- 为明天留下一个值得探索的问题','- 每周回顾并整理笔记','', '| 阶段 | 目标 |','| --- | --- |','| 收集 | 捕捉灵感与事实 |','| 整理 | 提炼重点 |','| 输出 | 形成可以分享的文章 |','', '> [!TIP]','> 先写下来，再慢慢打磨。','','```js','const goal = "每天进步一点";','console.log(goal);','```'].join('\n');
const proof=new URL('../../.local/article-cm6/',import.meta.url);
const f=pg=>pg.frameLocator('[data-article-studio-frame]');
const frameBody=pg=>f(pg).locator('[data-article-studio-body]');
const tool=(pg,name)=>pg.getByRole('button',{name,exact:true});
const menu=(pg,name)=>pg.getByRole('dialog',{name,exact:true});
const tocToggle=pg=>tool(pg,'文章目录开关');
const sourceTOC=pg=>pg.locator('[data-source-toc]');
const previewTOC=pg=>f(pg).locator('[data-article-studio-toc]');
const previewToggle=pg=>f(pg).locator('[data-article-studio-toc-toggle]');
const shot=async(pg,name)=>{await pg.waitForTimeout(650);await pg.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});};
const sourceExample=['# 写作源文件','', '## 标记与语法','', '**重要文字**、*斜体内容*、`inlineCode`、~~删除内容~~、==标注文字==、<span style="text-decoration:underline wavy">波浪线示范</span>。','', '### 代码示范','', '```ts','const greeting: string = "你好";','let count = 42;','// fenced line','console.log(greeting);','```','','### 表格示范','','|项目|目标|','|---|---|','|甲|内容宽度|','','## 章节二','',...Array.from({length:35},(_,i)=>`逐步实践 ${i+1}。保留原文、清楚展示。`),'','### 章节二的具体方法','',...Array.from({length:22},(_,i)=>`第二部分 ${i+1}。保持可读性。`),'','## 章节三','','最后的段落。',...Array.from({length:70},(_,i)=>'独立结尾段落 '+i+'。用于实际滚动空间。')].join('\n');
async function assertPreview(pg,selector,text){const l=frameBody(pg).locator(selector,text?{hasText:text}:{}).first();await l.waitFor({state:'visible',timeout:15000});return l;}
async function setText(pg,text){await fillSource(pg,text);await poll(async()=>await readSource(pg)===text,'real CM6 input exact source');}
async function end(pg){const l=(await readSource(pg)).length;await setSourceSelection(pg,l);}
async function openAdvanced(pg,phone=false){if(phone){await tool(pg,'更多工具').click();await menu(pg,'更多工具').getByRole('button',{name:'高级组件',exact:true}).click();}else await tool(pg,'高级组件').click();await menu(pg,'高级组件').waitFor({state:'visible'});return menu(pg,'高级组件');}
async function choice(pg,main,sub,option,phone=false){const adv=await openAdvanced(pg,phone);await adv.getByRole('button',{name:main,exact:true}).click();const sm=menu(pg,sub);await sm.waitFor({state:'visible'});await sm.getByRole('button',{name:option}).click();await sm.waitFor({state:'hidden'});}
async function assertTocState(pg,opened){await poll(async()=>await previewToggle(pg).getAttribute('aria-expanded')===String(opened),'preview TOC synchronized');assert.equal(await previewTOC(pg).getAttribute('aria-hidden'),String(!opened));assert.equal(await sourceTOC(pg).isVisible(),false,'duplicate source outline in split');assert.equal(await pg.locator('.md-outline-rail').isVisible(),false,'legacy left outline in split');}
try{
 await mkdir(proof,{recursive:true});await page.setViewportSize({width:2048,height:1280});await route('/md-files/new');await editorReady(page);await title.fill('写作中的源码与目录');await editorContent(page).waitFor({state:'visible'});await setText(page,sourceExample);await hasPreview(page,'写作中的源码与目录');await full.click();await page.waitForTimeout(600);
 const source=editorContent(page);assert.equal(await source.getAttribute('contenteditable'),'true');assert.equal(await page.locator('textarea#content').count(),0);assert.equal(await page.locator('.cm-editor').count(),1);await setSourceSelection(page,0);await editorScroller(page).evaluate(e=>e.scrollTop=0);await page.waitForTimeout(400);
 const painted=await source.evaluate(e=>{const lines=[...e.querySelectorAll('.cm-line')];const metrics=lines.slice(0,18).map(l=>({text:l.textContent,style:[...l.querySelectorAll('span')].map(s=>({text:s.textContent,color:getComputedStyle(s).color,size:getComputedStyle(s).fontSize,weight:getComputedStyle(s).fontWeight,style:getComputedStyle(s).fontStyle,decoration:getComputedStyle(s).textDecorationLine,bg:getComputedStyle(s).backgroundColor}))}));const gutters=[...document.querySelectorAll('.cm-lineNumbers .cm-gutterElement')].map(x=>x.textContent).filter(Boolean);return {metrics,gutters,active:document.querySelector('.cm-activeLine')?.textContent,activeGutter:document.querySelector('.cm-activeLineGutter')?.textContent,base:getComputedStyle(e).fontSize};});
 console.log('CM6 computed source tokens',JSON.stringify(painted));assert.ok(painted.gutters.length>=10&&painted.gutters.includes('1'));assert.match(painted.active,/写作源文件/);assert.equal(painted.activeGutter,'1');
 const h1=painted.metrics.find(x=>x.text.includes('写作源文件')),h2=painted.metrics.find(x=>x.text.includes('标记与语法')),h3=painted.metrics.find(x=>x.text.includes('代码示范'));const sz=l=>Math.max(...l.style.map(x=>parseFloat(x.size)));assert.ok(sz(h1)>sz(h2)&&sz(h2)>sz(h3),'heading hierarchy not visible');const tokenColors=new Set(painted.metrics.filter(x=>/const greeting|let count|console\.log/.test(x.text)).flatMap(x=>x.style.map(s=>s.color)));assert.ok(tokenColors.size>=3,'code syntax color contrast missing');const inline=painted.metrics.find(x=>x.text.includes('重要文字'));assert.ok(inline.style.some(s=>s.text.includes('重要文字')&&parseInt(s.weight)>=600)&&inline.style.some(s=>s.text.includes('斜体内容')&&s.style==='italic'));assert.ok(inline.style.some(s=>s.text.includes('删除内容')&&s.decoration.includes('line-through')),'GFM strike text not styled');assert.ok(inline.style.some(s=>s.text.includes('标注文字')&&s.bg!=='rgba(0, 0, 0, 0)'),'mark text not visibly highlighted');await shot(page,'after-source-highlight');
 // One state across source toolbar and actual preview's internal toggle/close.
 await assertTocState(page,false);await tocToggle(page).click();await assertTocState(page,true);await shot(page,'after-unified-toc');await f(page).locator('.m3-floating-toc-close').click();await assertTocState(page,false);assert.equal(await tocToggle(page).getAttribute('aria-expanded'),'false');
 await previewToggle(page).click();await assertTocState(page,true);assert.equal(await tocToggle(page).getAttribute('aria-expanded'),'true');await tool(page,'滚动同步').click();assert.equal(await tool(page,'滚动同步').getAttribute('aria-pressed'),'false');await f(page).locator('[data-article-studio-toc-link]').filter({hasText:'章节二的具体方法'}).click();await poll(async()=>{const m=await sourceHeadingY(page,'章节二的具体方法');return m.relative>=-10&&m.relative<190},'preview TOC mapped to source lines').catch(async e=>{console.log('TOC mapping geometry',await sourceHeadingY(page,'章节二的具体方法'),await f(page).locator('h3',{hasText:'章节二的具体方法'}).evaluate(n=>({y:n.getBoundingClientRect().y,scrollY})));throw e;});await tocToggle(page).click();await assertTocState(page,false);await tool(page,'滚动同步').click();
 await tool(page,'纯编辑').click();assert.equal(await page.locator('[data-article-studio-frame]').isVisible(),false);await tocToggle(page).click();await sourceTOC(page).waitFor({state:'visible'});const links=sourceTOC(page).locator('.aw-source-toc-link');assert.equal(await links.filter({hasText:'章节三'}).count(),1);assert.equal(await links.filter({hasText:'fenced line'}).count(),0);await links.filter({hasText:'章节三'}).click();await poll(async()=>(await sourceHeadingY(page,'章节三')).relative<250,'source-only TOC navigation');await shot(page,'after-source-only-toc');await sourceTOC(page).getByRole('button',{name:'收起目录',exact:true}).click();await sourceTOC(page).waitFor({state:'hidden'});await tool(page,'分屏预览').click();await assertTocState(page,false);
 // Real source edits, editor toolbar transaction and selection/undo are exact.
 await setText(page,'普通文字');await selectSourceText(page,'普通文字');await tool(page,'加粗').click();await poll(async()=>await readSource(page)==='**普通文字**','toolbar CM transaction');assert.equal((await sourceSelection(page)).text,'普通文字');await assertPreview(page,'strong','普通文字');await page.keyboard.press('Control+z');assert.equal(await readSource(page),'普通文字');await page.keyboard.press('Control+Shift+z');assert.equal(await readSource(page),'**普通文字**');
 await setText(page,'输入法：');await end(page);const cdp=await page.context().newCDPSession(page);await cdp.send('Input.imeSetComposition',{text:'中文',selectionStart:2,selectionEnd:2});await cdp.send('Input.insertText',{text:'中文输入'});await poll(async()=>await readSource(page)==='输入法：中文输入','Chrome IME composition commit exact');await assertPreview(page,'p','中文输入');
 // Formatter normalizes malformed table padding but leaves fenced source bytes untouched.
 const table='|甲|长列|\n|---|---|\n|内容|乙|';const fence='```text\n|do|not|format|\n|---|---|---|\n  keep spaces\n```';await setText(page,table+'\n\n'+fence);await tool(page,'更多插入').click();await menu(page,'插入内容').getByRole('button',{name:'格式化 Markdown',exact:true}).click();await poll(async()=>await readSource(page)!==table+'\n\n'+fence,'formatter changed table');const formatted=await readSource(page);assert.ok(formatted.includes(fence),'formatter changed fence');assert.match(formatted,/\|\s+甲\s+\|\s+长列\s+\|/);await assertPreview(page,'table th','甲');
 // Submenus compact and dedicated choices. Existing direct templates retain editable source placeholders.
 await setText(page,'## 高级组件预览\n\n');await end(page);const adv=await openAdvanced(page);assert.equal(await adv.getByRole('button',{name:'文件树',exact:true}).count(),1);assert.equal(await adv.getByRole('button',{name:'围栏文件树',exact:true}).count(),0);assert.equal(await adv.getByRole('button',{name:'提示框',exact:true}).count(),1);await shot(page,'after-compact-advanced');await adv.getByRole('button',{name:'文件树',exact:true}).click();const tree=menu(page,'文件树 · 格式');await tree.waitFor({state:'visible'});await shot(page,'after-tree-submenu');await tree.getByRole('button',{name:/列表格式/}).click();await poll(async()=>/:::file-tree/.test(await readSource(page)),'tree list syntax');assert.ok((await sourceSelection(page)).text.length>0);await assertPreview(page,'.m3-file-tree');await end(page);await choice(page,'文件树','文件树 · 格式',/字符树格式/);await poll(async()=>/```file-tree/.test(await readSource(page)),'tree fence syntax');await poll(async()=>await frameBody(page).locator('.m3-file-tree').count()===2,'two rendered trees');
 await end(page);await (await openAdvanced(page)).getByRole('button',{name:'折叠内容',exact:true}).click();const collapse=menu(page,'折叠内容 · 选项');await collapse.waitFor({state:'visible'});await collapse.getByRole('checkbox',{name:/手风琴/}).check();await collapse.getByRole('checkbox',{name:'默认展开'}).check();await collapse.getByRole('button',{name:'插入折叠内容',exact:true}).click();await poll(async()=>/::: collapse[^\n]*accordion[^\n]*expand/.test(await readSource(page)),'combined collapse syntax');await assertPreview(page,'.m3-collapse');await end(page);await choice(page,'提示框','提示框 · 类型','技巧');await assertPreview(page,'.m3-admonition[data-admonition=tip]');
 // Mock save carries exactly the real source (frontmatter wrapper allowed, no other transfer).
 const finalSource=await readSource(page);assert.equal(writes(),0);await tool(page,'保存文章').click();await poll(async()=>writes()===1,'mock save committed');assert.ok(requests.at(-1).data.content.includes(finalSource),'saved Markdown differs from source');await poll(async()=>/\/md-files\/\d+\/edit/.test(page.url()),'canonical edit link');await shot(page,'after-advanced-save');
 const phoneContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await phoneContext.route('**/*',fixtureRoute);const phone=await phoneContext.newPage();try{await phone.goto(base+'/md-files/new');await editorReady(phone);await phone.locator('#title').fill('手机源码与目录');await editorContent(phone).waitFor({state:'visible'});await setText(phone,sourceExample);await articleMobileAction(phone,'全屏写作');await articleMobileAction(phone,'文章目录开关');await sourceTOC(phone).waitFor({state:'visible'});await sourceTOC(phone).locator('.aw-source-toc-link').filter({hasText:'章节二的具体方法'}).tap();await poll(async()=>(await sourceHeadingY(phone,'章节二的具体方法')).relative<250,'mobile source directory navigates');await shot(phone,'phone-source-toc');if(await sourceTOC(phone).isVisible())await sourceTOC(phone).getByRole('button',{name:'收起目录'}).tap();await setText(phone,'手机高级组件\n\n');await end(phone);await (await openAdvanced(phone,true)).getByRole('button',{name:'文件树',exact:true}).tap();const tree=menu(phone,'文件树 · 格式');await tree.waitFor({state:'visible'});await shot(phone,'phone-tree-menu');await tree.getByRole('button',{name:/列表格式/}).tap();await poll(async()=>/:::file-tree/.test(await readSource(phone)),'mobile source CM tree');await shot(phone,'phone-cm-editor');await tool(phone,'仅预览').tap();await assertPreview(phone,'.m3-file-tree');assert.equal(await sourceTOC(phone).isVisible(),false);await previewToggle(phone).tap();await poll(async()=>await previewTOC(phone).getAttribute('aria-hidden')==='false','mobile preview own directory');await shot(phone,'phone-preview-toc');}finally{await phoneContext.unrouteAll({behavior:'ignoreErrors'});await phoneContext.close();}
 assert.equal(writes(),1);assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);assert.equal(external.some(x=>x.includes('example.invalid')),false);console.log('PASS real CM6 native source, syntax, one outline, grouped advanced, IME, formatter and exact mock save');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}