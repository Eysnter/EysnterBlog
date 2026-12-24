import {articleMobileAction} from './article-source-driver.mjs';
import {sourceControl,editorContent,editorScroller,readSource,fillSource,setSourceSelection,selectSourceText,sourceSelection,sourceHeadingY as cmHeadingY} from './article-source-driver.mjs';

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
async function previewDoc(pg){const root=pg.locator('.article-studio-preview');await root.waitFor({state:'visible'});const fr=root.locator('[data-article-studio-frame]');await fr.waitFor({state:'visible'});assert.equal(await fr.getAttribute('sandbox'),'allow-scripts');assert.ok(await fr.evaluate(e=>e.hasAttribute('credentialless')));return {root,fr,doc:root.frameLocator('[data-article-studio-frame]')};}
async function hasPreview(pg,txt){return poll(async()=>{const {doc}=await previewDoc(pg);return await doc.getByText(txt,{exact:true}).count()>0},'private preview has latest '+txt,30000);}
const exampleTitle='给自己的写作手册';
const example=['## 让灵感落地','', '写作是一件需要耐心的事情。把复杂的问题化成清晰的步骤，让每一篇记录都成为未来的自己能够理解的笔记。','', '### 每天的小练习','', '- 记录今天学到的一个概念','- 为明天留下一个值得探索的问题','- 每周回顾并整理笔记','', '| 阶段 | 目标 |','| --- | --- |','| 收集 | 捕捉灵感与事实 |','| 整理 | 提炼重点 |','| 输出 | 形成可以分享的文章 |','', '> [!TIP]','> 先写下来，再慢慢打磨。','','```js','const goal = "每天进步一点";','console.log(goal);','```'].join('\n');
const proof=new URL('../../.local/article-workbench-enhanced/',import.meta.url);
const demo=['## 可交互 Markdown 示例','','```typescript title="src/main.ts" {2} showLineNumbers','// 在前台使用真实语法高亮','const greeting: string = "hello";','function sayHello(name: string) {','  return greeting + name;','}','```','','```file-tree title="Build output"','dist/','├── _astro/','│   ├── index.css','│   └── page.js','└── package.json','```','',':::file-tree{title="项目结构"}','- src','  - components/','    - ++ Button.svelte # added','    - -- Button.astro # removed','  - **content.config.ts**','- package.json',':::','',':::code-tree{title="组件演示" height="420px" entry="src/main.ts"}','```ts title="src/main.ts"','const sample = "first";','console.log(sample);','```','','```css title="src/styles/main.css"','.card { color: red; }','```','','```json title="package.json"','{"name":"demo-package"}','```',':::','','::: collapse accordion','- :+ **第一章**','','  这里是折叠内容。','','  ```js','  const inside = true;','  ```','','- 第二章','','  需要点击后展示的 **正文**。',':::','',':::: tabs#runtime','','@tab Node.js#node','','Node 面板内容。','','::: collapse','- 内层折叠','','  内层真实正文。',':::','','@tab:active Bun#bun','','Bun 面板内容。','','::::','','## 后续内容','','安全检查：<script>window.__advancedXss=true</script> ![外部](https://evil.invalid/enhanced.png)'].join('\n');
const f=()=>page.frameLocator('[data-article-studio-frame]');
async function snapshot(name){await poll(async()=>await page.locator('[data-article-studio-preview]').getAttribute('data-article-studio-ready')==='true','ready');await page.waitForTimeout(700);const result=await f().locator('html').evaluate(e=>({fileTrees:e.querySelectorAll('.m3-file-tree').length,codeTrees:e.querySelectorAll('.m3-code-tree').length,collapse:e.querySelectorAll('.m3-collapse').length,codeTokens:e.querySelectorAll('.ec-line span,.hljs-keyword,.token.keyword,.md-preview-code-token,.md-code-token').length,pre:e.querySelectorAll('[data-article-studio-body] pre').length,details:e.querySelectorAll('[data-article-studio-body] details').length,scroll:[e.scrollWidth,e.scrollHeight,e.clientWidth,e.clientHeight],bodyText:e.querySelector('[data-article-studio-body]')?.textContent.slice(0,120)}));console.log(name,JSON.stringify(result));await page.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});return result;}
async function testAdvanced(pg,phone=false){
 const frame=pg.frameLocator('[data-article-studio-frame]'),b=frame.locator('[data-article-studio-body]');
 await b.locator('.m3-code-tree').waitFor({state:'visible'});assert.equal(await b.locator('.m3-file-tree').count(),2);assert.equal(await b.locator('.m3-code-tree').count(),1);
 assert.ok(await b.locator('.md-code-token').count()>10);const colors=await b.locator('.md-code-token').evaluateAll(es=>[...new Set(es.map(e=>getComputedStyle(e).color))]);assert.ok(colors.length>=4,'syntax token colors not visibly distinct');assert.equal(await b.locator('.md-code-line-marked[data-line="2"]').count(),1);const marked=await b.locator('.md-code-line-marked[data-line="2"]').evaluate(e=>({color:getComputedStyle(e).backgroundColor,num:getComputedStyle(e,'::before').display}));assert.notEqual(marked.color,'rgba(0, 0, 0, 0)');assert.notEqual(marked.num,'none');
 const tree=b.locator('.m3-file-tree').nth(1),folder=tree.locator('details').filter({hasText:'components/'});const d=tree.locator('details').last();assert.ok(await d.count()>0);const was=await d.getAttribute('open');await d.locator('summary').first().click();assert.notEqual(await d.getAttribute('open'),was,'file disclosure did not change');await d.locator('summary').first().press('Enter');assert.equal(await d.getAttribute('open'),was);
 const code=b.locator('.m3-code-tree'),main=code.locator('.m3-code-tree__file-btn').filter({hasText:'main.ts'}),css=code.locator('.m3-code-tree__file-btn').filter({hasText:'main.css'}),json=code.locator('.m3-code-tree__file-btn').filter({hasText:'package.json'});assert.equal(await main.getAttribute('aria-pressed'),'true');await css.click();assert.equal(await css.getAttribute('aria-pressed'),'true');const panels=code.locator('.m3-code-tree__panel');assert.equal(await panels.filter({visible:true}).count(),1);assert.match(await panels.filter({visible:true}).innerText(),/\.card/);await json.focus();await pg.keyboard.press('Enter');assert.equal(await json.getAttribute('aria-pressed'),'true');assert.match(await panels.filter({visible:true}).innerText(),/demo-package/);
 const collapse=b.locator('.m3-collapse').first(),items=collapse.locator('details');assert.equal(await items.count(),2);assert.notEqual(await items.nth(0).getAttribute('open'),null);await items.nth(1).locator('summary').click();assert.equal(await items.nth(0).getAttribute('open'),null);assert.notEqual(await items.nth(1).getAttribute('open'),null);
 const tabs=b.locator('.m3-option-group').first();assert.equal(await tabs.getByRole('tab').count(),2);const bun=tabs.getByRole('tab',{name:'Bun',exact:true}),node=tabs.getByRole('tab',{name:'Node.js',exact:true});assert.equal(await bun.getAttribute('aria-selected'),'true');await node.click();assert.equal(await node.getAttribute('aria-selected'),'true');const active=tabs.getByRole('tabpanel').filter({visible:true});assert.equal(await active.count(),1);assert.match(await active.innerText(),/Node 面板内容/);const nested=active.locator('.m3-collapse details');assert.equal(await nested.count(),1);await nested.locator('summary').click();assert.notEqual(await nested.getAttribute('open'),null);assert.equal(await active.getByText('内层真实正文。',{exact:true}).isVisible(),true);
 assert.equal(await b.locator('script,iframe,object,embed,[onerror],[onclick]').count(),0);assert.equal(await b.evaluate(()=>Boolean(window.__advancedXss)),false);const geom=await b.evaluate(e=>({innerWidth,scrollWidth:document.documentElement.scrollWidth,bodyWidth:e.clientWidth,bodyScrollWidth:e.scrollWidth}));assert.ok(geom.scrollWidth<=geom.innerWidth+1&&geom.bodyScrollWidth<=geom.bodyWidth+2,'enhanced Markdown overflows document');console.log(phone?'mobile advanced':'desktop advanced',JSON.stringify({colors,geom,marked}));
}
try{await mkdir(proof,{recursive:true});await page.setViewportSize({width:2048,height:1280});await route('/md-files/new');await editorReady(page);await title.fill('Markdown 交互排版手册');await body.fill(demo);await hasPreview(page,'Markdown 交互排版手册');await full.click();await sel(page,'预览缩放').selectOption('fit');await editorScroller(page).evaluate(e=>e.scrollTop=0);const m=await snapshot(process.env.PHASE||'before');if(process.env.PHASE==='after'){await testAdvanced(page);await page.screenshot({path:fileURLToPath(new URL('after-interactive.png',proof))});await sel(page,'预览明暗').selectOption('dark');await poll(async()=>await f().locator('html').evaluate(e=>e.classList.contains('dark')),'dark applied');await page.waitForTimeout(600);await page.screenshot({path:fileURLToPath(new URL('after-dark.png',proof))});const phoneContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await phoneContext.route('**/*',fixtureRoute);const phone=await phoneContext.newPage();try{await phone.goto(base+'/md-files/new');await editorReady(phone);await phone.locator('#title').fill('Markdown 交互排版手册');await fillSource(phone,demo);await button(phone,'仅预览').click();await hasPreview(phone,'Markdown 交互排版手册');await articleMobileAction(phone,'全屏写作');await testAdvanced(phone,true);await phone.screenshot({path:fileURLToPath(new URL('after-phone.png',proof))});}finally{await phoneContext.unrouteAll({behavior:'ignoreErrors'});await phoneContext.close();}}await import('node:fs/promises').then(x=>x.writeFile(new URL((process.env.PHASE||'before')+'-metrics.json',proof),JSON.stringify(m,null,2)));assert.equal(writes(),0);assert.deepEqual(leaks,[]);}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}