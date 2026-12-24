import {sourceControl,editorContent,editorScroller,readSource,fillSource,setSourceSelection,selectSourceText,sourceSelection,sourceHeadingY as cmHeadingY} from './article-source-driver.mjs';

import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const base=process.env.ARTICLE_EDITOR_ADMIN || 'http://127.0.0.1:15173';
const stage=process.env.STUDIO_FIXTURE_FRONT||'http://127.0.0.1:13471';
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
 const req=route.request(),url=new URL(req.url()),path=url.pathname.replace(/\/$/,'')||'/',method=req.method();assert.ok(!req.url().includes('fixture-draft')&&!(req.postData()||'').includes('fixture-draft'),'draft marker leaked in browser network request');
 if(url.origin==='http://127.0.0.1:13471'&&path==='/assets/fixture.png'&&method==='GET')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Wv1sAAAAASUVORK5CYII=','base64')});
 if(url.origin==='http://127.0.0.1:13471'){
   const headers=await req.allHeaders();
   assert.equal(headers.authorization,undefined,'admin auth leaked');
   assert.equal(headers.cookie,undefined,'admin cookies leaked');
   if(path==='/_workbench-frame'&&method==='GET'){assert.equal(url.search,'');return process.env.REJECT_BROKER==='1'?route.abort():route.fulfill({response:await route.fetch({url:stage+url.pathname})});}
   if(path==='/_appearance-preview'&&method==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
   if(path==='/_appearance-preview'&&method==='POST'){
     const payload=req.postDataJSON();
     assert.equal(payload.page,'post');assert.equal(payload.purpose,'design');
     assert.ok(!JSON.stringify(payload).includes('encrypted-local-workbench-6a9e1')&&!JSON.stringify(payload).includes('private-local-workbench-97f4b')&&!JSON.stringify(payload).includes('fixture-draft'),'private draft leaked to renderer');
     return route.fulfill({response:await route.fetch({url:stage+url.pathname+url.search})});
   }
   if(['GET','HEAD'].includes(method)&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path))return stage==='http://127.0.0.1:13471'?route.continue():route.fulfill({response:await route.fetch({url:stage+url.pathname+url.search})});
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
const title=page.locator('#title'),body=sourceControl(page),summary=page.locator('#description');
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
 const m=await pg.locator('[data-article-workbench]').evaluate(e=>{const r=e.getBoundingClientRect();const q=sel=>{const a=e.querySelector(sel);if(!a)return null;const r=a.getBoundingClientRect();const b=getComputedStyle(a);return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right,scrollHeight:a.scrollHeight,clientHeight:a.clientHeight,scrollWidth:a.scrollWidth,clientWidth:a.clientWidth,display:b.display,visibility:b.visibility}};return {screen:[innerWidth,innerHeight],full:!!document.fullscreenElement,active:e.dataset.fullscreen,root:r.toJSON(),title:q('#title'),body:q('.cm-scroller'),preview:q('.article-studio-preview'),iframe:q('.article-studio-preview iframe'),divider:q('[role=separator]'),scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight};});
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
async function previewDoc(pg){const root=pg.locator('.article-studio-preview');await root.waitFor({state:'visible'});const fr=root.locator('[data-article-studio-frame]');await fr.waitFor({state:'visible'});const trust=Number(process.env.MOBILE_DPR||1)>1&&process.env.REJECT_BROKER!=='1';if(trust){await poll(async()=>await fr.getAttribute('data-workbench-transport')==='trusted','trusted preview broker');assert.equal(await fr.getAttribute('sandbox'),'allow-scripts allow-same-origin');assert.equal(new URL(await fr.getAttribute('src')).origin,'http://127.0.0.1:13471');assert.equal(await fr.evaluate(e=>Boolean(e.contentDocument)),false);}else assert.equal(await fr.getAttribute('sandbox'),'allow-scripts');assert.ok(await fr.evaluate(e=>e.hasAttribute('credentialless')));return {root,fr,doc:root.frameLocator('[data-article-studio-frame]')};}
async function hasPreview(pg,txt){return poll(async()=>{const {doc}=await previewDoc(pg);return await doc.getByText(txt,{exact:true}).count()>0},'private preview has latest '+txt,30000);}
const exampleTitle='给自己的写作手册';
const example=['## 让灵感落地','', '写作是一件需要耐心的事情。把复杂的问题化成清晰的步骤，让每一篇记录都成为未来的自己能够理解的笔记。','', '### 每天的小练习','', '- 记录今天学到的一个概念','- 为明天留下一个值得探索的问题','- 每周回顾并整理笔记','', '| 阶段 | 目标 |','| --- | --- |','| 收集 | 捕捉灵感与事实 |','| 整理 | 提炼重点 |','| 输出 | 形成可以分享的文章 |','', '> [!TIP]','> 先写下来，再慢慢打磨。','','```js','const goal = "每天进步一点";','console.log(goal);','```','fixture-draft isolated QA marker'].join('\n');
const proof=new URL('../../.local/mobile-workshop/',import.meta.url);
const sizes=process.env.MOBILE_QUICK==='1'?[[412,922]]:[[320,640],[360,800],[393,852],[412,922],[430,932],[852,393]];
const results={};
async function menuAction(pg,name){const more=pg.getByRole('button',{name:'写作更多操作',exact:true});if(await more.isVisible()){await more.tap();const b=pg.getByRole('button',{name,exact:true});await b.waitFor({state:'visible'});await b.tap();}else await button(pg,name).tap();}
async function geo(pg,key){await pg.waitForTimeout(350);const m=await pg.locator('[data-article-workbench]').evaluate(e=>{const q=s=>{const a=e.querySelector(s);if(!a)return null;const r=a.getBoundingClientRect(),c=getComputedStyle(a);return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,sw:a.scrollWidth,cw:a.clientWidth,sh:a.scrollHeight,ch:a.clientHeight,display:c.display,overflow:c.overflow}};return {screen:[innerWidth,innerHeight],visual:[visualViewport.width,visualViewport.height],scrollY,docWidth:document.documentElement.scrollWidth,docHeight:document.documentElement.scrollHeight,root:e.getBoundingClientRect().toJSON(),title:q('#title'),toolbar:q('[role=toolbar]'),paneHeader:q('.aw-pane-header'),paneFooter:q('.aw-pane-footer'),editor:q('.cm-scroller'),body:q('.aw-editor-content'),preview:q('.article-studio-preview'),frame:q('[data-article-studio-frame]'),buttons:[...e.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().height>0&&b.getBoundingClientRect().top>=0&&b.getBoundingClientRect().top<300).map(b=>({name:b.getAttribute('aria-label')||b.textContent.trim(),r:b.getBoundingClientRect().toJSON()}))}});if(m.frame?.w>0){const inner=await pg.frameLocator('[data-article-studio-frame]').locator('body').evaluate(e=>({iw:innerWidth,ih:innerHeight,bodyWidth:e.clientWidth,articleWidth:e.querySelector('.article-studio-main')?.getBoundingClientRect().width}));m.inner=inner;console.log('PREVIEW INNER',key,JSON.stringify(inner));assert.ok(Math.abs(inner.iw-m.frame.cw)<=2,key+' DPR embedded width '+inner.iw+' != intended '+m.frame.cw);assert.ok(Math.abs(inner.ih-m.frame.ch)<=2,key+' DPR embedded height '+inner.ih+' != intended '+m.frame.ch);}results[key]=m;console.log(key,JSON.stringify({root:m.root,visual:m.visual,title:m.title,toolbar:m.toolbar,paneFooter:m.paneFooter,editor:m.editor,preview:m.preview,frame:m.frame,buttons:m.buttons.filter(x=>/保存|纯编辑|仅预览|文章设置|写作更多|返回/.test(x.name))}));return m;}
const shot=(pg,name)=>pg.screenshot({path:fileURLToPath(new URL(name+(process.env.MOBILE_DPR?'-dpr'+process.env.MOBILE_DPR:'')+'.png',proof))});
function assertEdit(m,label){assert.ok(m.root.bottom<=m.visual[1]+2,label+' root extends below viewport '+m.root.bottom);assert.ok(m.paneFooter.bottom<=m.visual[1]+2,label+' footer clipped');assert.ok(m.editor.h>70,label+' source unusable');assert.ok(m.docWidth<=m.screen[0]+1,label+' page horizontal overflow');for(const b of m.buttons.filter(x=>/保存文章|纯编辑|仅预览|文章设置|写作更多操作/.test(x.name))){assert.ok(b.r.height>=43.5,label+' button height '+b.name+' '+b.r.height);assert.ok(b.r.right<=m.screen[0]+1,label+' action outside width '+b.name);}}
try{await mkdir(proof,{recursive:true});for(const [w,h] of sizes){const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:Number(process.env.MOBILE_DPR||1),screen:{width:w,height:h}});await ctx.route('**/*',fixtureRoute);const pg=await ctx.newPage();try{await pg.goto(base+'/md-files/new');await editorReady(pg);await pg.locator('#title').fill(exampleTitle);await fillSource(pg,example);await pg.locator('#title').focus();await pg.locator('#title').blur();let m=await geo(pg,'after-article-'+w+'-normal');assertEdit(m,w+' normal');if(w===412)await shot(pg,'after-article-412-normal');await menuAction(pg,'全屏写作');await poll(async()=>await pg.locator('[data-article-workbench]').getAttribute('data-fullscreen')==='true','true mobile fullscreen');m=await geo(pg,'after-article-'+w+'-full');assertEdit(m,w+' full');if(w===412)await shot(pg,'after-article-412-full');await button(pg,'仅预览').tap();await hasPreview(pg,exampleTitle);m=await geo(pg,'after-article-'+w+'-preview');assert.ok(m.root.bottom<=m.visual[1]+2&&m.preview.bottom<=m.visual[1]+2&&m.preview.h>60,w+' preview clipped');if(w===412)await shot(pg,'after-article-412-preview');if(Number(process.env.MOBILE_DPR||1)>1){const {doc}=await previewDoc(pg);const t=doc.locator('[data-article-studio-toc-toggle]');await t.waitFor({state:'visible'});const r=await t.boundingBox();assert.ok(r&&r.width>=40&&r.x+r.width<=w+1,'TOC right edge geometry');await pg.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);await poll(async()=>await t.getAttribute('aria-expanded')==='true'||await doc.locator('[data-article-studio-toc]').getAttribute('aria-hidden')==='false','right edge real touch opens TOC');if(w===412)await shot(pg,'after-article-412-preview-toc');const entry=doc.locator('[data-article-studio-toc-link]').last();await entry.tap();await poll(async()=>await doc.locator('[data-article-studio-toc]').getAttribute('aria-hidden')==='true','tap heading closes mobile drawer');assert.ok(await doc.locator('body').evaluate(()=>scrollY)>0,'TOC actual scroll');}await button(pg,'纯编辑').tap();await editorContent(pg).focus();if(w===412){await pg.setViewportSize({width:w,height:h-300});m=await geo(pg,'after-article-412-keyboard-resize');assertEdit(m,'keyboard-reduced viewport simulation');await shot(pg,'after-article-412-keyboard-resize');await pg.setViewportSize({width:w,height:h});}await menuAction(pg,'退出全屏写作');await poll(async()=>await pg.locator('[data-article-workbench]').getAttribute('data-fullscreen')==='false','exit fullscreen');}finally{await ctx.unrouteAll({behavior:'ignoreErrors'});await ctx.close();}}
 await import('node:fs/promises').then(x=>x.writeFile(new URL('after-article'+(process.env.MOBILE_DPR?'-dpr'+process.env.MOBILE_DPR:'')+'.json',proof),JSON.stringify(results,null,2)));assert.equal(writes(),0);console.log('PASS true mobile article geometry, mode, toolbar, footer, keyboard viewport simulation');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}