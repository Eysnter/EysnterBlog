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
 if(path.endsWith('/site-config/public')){const h=await req.allHeaders();assert.ok(h.authorization===undefined||h.authorization==='Bearer fixture-user-'+account);assert.equal(h.cookie,undefined);result=publicConfig;}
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
const proof=new URL('../../.local/article-scroll-sync/',import.meta.url);
const rich=['## 第一章 · 代码示例','','```ts','const first = true;',...Array.from({length:30},(_,i)=>'const line'+i+' = '+i+';'),'```','','## 第二章 · 密集短行','',':::collapse','- 隐藏示例','','  '+('非常长的一条隐藏段落。'.repeat(70)),'','  ```js',...Array.from({length:40},(_,i)=>'  console.log('+i+');'),'  ```',':::','','## 第三章 · 表格和长段落','','| 序号 | 内容 |','| --- | --- |',...Array.from({length:22},(_,i)=>'| '+i+' | '+('实际表格内容。'.repeat(10))+' |'),'','跨行的自然段落。'.repeat(85),'','## 第四章 · 交互文件','',':::code-tree{title="可折叠文件" entry="src/main.ts"}','```ts title="src/main.ts"',...Array.from({length:35},(_,i)=>'const var'+i+' = '+i+';'),'```','','```json title="package.json"','{"name":"sample"}','```',':::','','## 第五章 · 长文结束','','最后一节说明。'.repeat(35),'','## 第六章 · 额外内容','','最终的测试段落。'.repeat(60)].join('\n');
const f=pg=>pg.frameLocator('[data-article-studio-frame]');
const source=editorScroller;
const top=pg=>source(pg).evaluate(e=>e.scrollTop);
const prev=pg=>f(pg).locator('html').evaluate(()=>scrollY);
const sourceHeadingY=cmHeadingY;
async function previewHeadingY(pg,label){return f(pg).locator('h2',{hasText:label}).evaluate(e=>({relative:e.getBoundingClientRect().top,scroll:scrollY,client:innerHeight,total:document.documentElement.scrollHeight}));}
async function wheel(pg,which,dy){const r=await(which==='source'?source(pg):pg.locator('[data-article-studio-frame]')).boundingBox();await pg.mouse.move(r.x+r.width/2,r.y+Math.min(200,r.height/2));await pg.mouse.wheel(0,dy);}
async function stamp(pg,name){await pg.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});}
async function nearHeading(pg,label,direction,limit=45){
 const expected=80;try{await poll(async()=>{const a=await sourceHeadingY(pg,label),b=await previewHeadingY(pg,label);return Math.abs(a.relative-expected)<=limit&&Math.abs(b.relative-expected)<=limit},direction+' heading mismatch: '+label,15000);}catch(err){console.log('anchor failure',JSON.stringify({label,direction,source:await sourceHeadingY(pg,label),preview:await previewHeadingY(pg,label)}));console.log('sync messages',await pg.evaluate(()=>window.__syncMsgs));console.log('near marker',await f(pg).locator('[data-article-studio-body]').evaluate(e=>[...e.querySelectorAll('[data-source-start][data-source-end]')].map(a=>{const r=a.getBoundingClientRect();return {tag:a.tagName,start:a.dataset.sourceStart,end:a.dataset.sourceEnd,top:r.top,bottom:r.bottom,text:a.textContent.slice(0,55),closed:!!a.closest('details:not([open])')}}).filter(r=>r.bottom>0&&r.top<250)));await stamp(pg,'anchor-failure');throw err;}
 const result={label,direction,source:await sourceHeadingY(pg,label),preview:await previewHeadingY(pg,label)};console.log('anchor',JSON.stringify(result));return result;
}
async function stable(pg,label){const a={s:await top(pg),p:await prev(pg)};await pg.waitForTimeout(500);const b={s:await top(pg),p:await prev(pg)};assert.ok(Math.abs(a.s-b.s)<2&&Math.abs(a.p-b.p)<2,label+' feedback loop '+JSON.stringify({a,b}));return b;}
async function verifySync(){
 await mkdir(proof,{recursive:true});await page.setViewportSize({width:1600,height:1000});await route('/md-files/new');await editorReady(page);await title.fill('同步定位测试手册');await body.fill(rich);await hasPreview(page,'同步定位测试手册');await full.click();await sel(page,'预览缩放').selectOption('fit');const toggle=page.getByRole('button',{name:'滚动同步',exact:true});await toggle.waitFor({state:'visible'});assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 const markers=await f(page).locator('[data-article-studio-body] [data-source-start][data-source-end]').count();assert.ok(markers>10,'source mapping nodes absent');
 const selection={start:5,end:10};await setSourceSelection(page,selection.start,selection.end);await source(page).evaluate(e=>e.scrollTop=0);await page.waitForTimeout(500);
 const label='第三章 · 表格和长段落';const target=await sourceHeadingY(page,label);await wheel(page,'source',target.relative-80);await page.waitForTimeout(450);for(let correction=0;correction<3;correction++){const measured=await sourceHeadingY(page,label);if(Math.abs(measured.relative-80)<25)break;await wheel(page,'source',measured.relative-80);await page.waitForTimeout(450);}const forward=await nearHeading(page,label,'source→preview');await stable(page,'source wheel');await stamp(page,'after-source-scroll');
 // Ratios should not directly match, since hidden code and table line wrapping make lengths nonlinear.
 const sp=forward.source.scroll/(forward.source.total-forward.source.client),pp=forward.preview.scroll/(forward.preview.total-forward.preview.client);assert.ok(Math.abs(sp-pp)>.04,'test fixture failed to distinguish section mapping from percentage');
 await page.evaluate(()=>{window.__syncMsgs=[];window.addEventListener('message',e=>{if(e.data?.type==='article-studio:sync-location')window.__syncMsgs.push(e.data.line)})});const reverseLabel='第四章 · 交互文件',dst=await previewHeadingY(page,reverseLabel);await wheel(page,'preview',dst.relative-80);await nearHeading(page,reverseLabel,'preview→source');await stable(page,'preview wheel');await stamp(page,'after-preview-scroll');assert.equal(await f(page).locator('.m3-collapse details').first().getAttribute('open'),null,'scroll mapping opened collapsed disclosure');assert.deepEqual(await sourceSelection(page).then(({start,end})=>({start,end})),selection,'preview scrolling changed editor selection');
 // Split sync can be disabled without persisting draft changes.
 await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'false');const frozen=await stable(page,'disabled baseline');await wheel(page,'source',-400);await page.waitForTimeout(350);assert.ok(Math.abs(await prev(page)-frozen.p)<2,'preview still scrolling with sync disabled');const frozenSource=await top(page);await wheel(page,'preview',-280);await page.waitForTimeout(350);assert.ok(Math.abs(await top(page)-frozenSource)<2,'editor still follows preview when disabled');
 await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');await page.waitForTimeout(300);
 // Preview directory navigation targets the actual mapped heading, including after drawer width changes.
 const tf=f(page).locator('[data-article-studio-toc-toggle]');await tf.click();await page.waitForTimeout(400);await f(page).locator('[data-article-studio-toc-link]').filter({hasText:'第二章 · 密集短行'}).click();await nearHeading(page,'第二章 · 密集短行','TOC→editor',100);await f(page).locator('.m3-floating-toc-close').click();await page.waitForTimeout(350);await stable(page,'TOC close');await page.getByRole('button',{name:'文章目录开关',exact:true}).click();await f(page).locator('[data-article-studio-toc-link]').filter({hasText:'第三章 · 表格和长段落'}).click();await poll(async()=>{const a=await sourceHeadingY(page,'第三章 · 表格和长段落'),p=await previewHeadingY(page,'第三章 · 表格和长段落');return Math.abs(a.relative-80)<45&&p.relative>=-10&&p.relative<150},'unified outline maps exact heading').catch(async e=>{console.log('second explicit TOC geometry',JSON.stringify({source:await sourceHeadingY(page,'第三章 · 表格和长段落'),preview:await previewHeadingY(page,'第三章 · 表格和长段落'),toc:await f(page).locator('[data-article-studio-toc]').getAttribute('aria-hidden'),active:await f(page).locator('[data-article-studio-toc-link][aria-current=location]').allTextContents(),messages:await page.evaluate(()=>window.__syncMsgs)}));await stamp(page,'second-toc-failure');throw e;});await page.getByRole('button',{name:'文章目录开关',exact:true}).click();const pos=await sourceHeadingY(page,'第三章 · 表格和长段落');const sr=await source(page).boundingBox();if(pos.relative>=0&&pos.relative+20<sr.height){const hit=await editorContent(page).evaluate((el,label)=>{const v=el.cmTile?.root?.view||el.cmView?.view;const at=v.state.doc.toString().indexOf(label);if(at<0)throw Error('source heading missing');const r=v.coordsAtPos(at+2);if(!r)throw Error('source heading is not visible');return {x:(r.left+r.right)/2,y:(r.top+r.bottom)/2}},"第三章 · 表格和长段落");await page.mouse.click(hit.x,hit.y);await poll(async()=>{const selectedLine=(await readSource(page)).slice(0,(await sourceSelection(page)).start).split('\n').length;return selectedLine===rich.slice(0,rich.indexOf('第三章 · 表格和长段落')).split('\n').length},'real caret hit heading');await poll(async()=>Math.abs((await previewHeadingY(page,'第三章 · 表格和长段落')).relative-80)<45,'caret follows actual heading');}
 // Real rapid alternating wheel events should settle rather than bounce; caret selection unchanged.
 for(let i=0;i<5;i++){await wheel(page,'source',i%2?240:-180);await wheel(page,'preview',i%2?-100:220);}await page.waitForTimeout(1000);await stable(page,'rapid direction reversal');
 // Typing preserves selection/caret and updates source map without re-creating the frame.
 const beforeFrame=await page.locator('[data-article-studio-frame]').elementHandle();
 const position=rich.indexOf('第三章 · 表格和长段落')+'第三章 · 表格和长段落'.length;await setSourceSelection(page,position);await page.keyboard.insertText('（改）');await hasPreview(page,'第三章 · 表格和长段落（改）');assert.ok(await beforeFrame.evaluate(e=>e.isConnected));assert.equal((await sourceSelection(page)).start,position+'（改）'.length);await stable(page,'typing');
 // View switch keeps editor source/caret; hidden preview can't drive editor.
 const selected=await sourceSelection(page).then(async ({start,end})=>({start,end,scroll:await top(page)}));await button(page,'仅预览').click();assert.equal(await toggle.isVisible(),false);await button(page,'分屏预览').click();await toggle.waitFor({state:'visible'});assert.equal(await toggle.getAttribute('aria-pressed'),'true');await page.waitForTimeout(500);const restored=await sourceSelection(page).then(async ({start,end})=>({start,end,scroll:await top(page)}));assert.equal(restored.start,selected.start);assert.equal(restored.end,selected.end);
 // True 390 mobile has independent single modes.
 const phoneContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await phoneContext.route('**/*',fixtureRoute);const phone=await phoneContext.newPage();try{await phone.goto(base+'/md-files/new');await editorReady(phone);assert.equal(await phone.getByRole('button',{name:'分屏预览',exact:true}).isVisible(),false);assert.equal(await phone.getByRole('button',{name:'滚动同步',exact:true}).isVisible(),false);await phone.locator('#title').fill('手机文章');await fillSource(phone,rich);await button(phone,'仅预览').click();await hasPreview(phone,'手机文章');assert.equal(await phone.getByRole('button',{name:'滚动同步',exact:true}).isVisible(),false);await stamp(phone,'phone-single');}finally{await phoneContext.unrouteAll({behavior:'ignoreErrors'});await phoneContext.close();}
 assert.equal(writes(),0);assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);console.log('PASS actual source-mapped bidirectional sync, disabled, TOC, selection, editing, mode/mobile, no loops');
}
try{if(process.env.PHASE==='after'){await verifySync();}else{
 await mkdir(proof,{recursive:true});await page.setViewportSize({width:1600,height:1000});await route('/md-files/new');await editorReady(page);await title.fill('同步定位测试手册');await body.fill(rich);await hasPreview(page,'同步定位测试手册');await full.click();await sel(page,'预览缩放').selectOption('fit');await source(page).evaluate(e=>e.scrollTop=0);await f(page).locator('html').evaluate(()=>scrollTo(0,0));await page.waitForTimeout(600);
 const label='第三章 · 表格和长段落',location=await sourceHeadingY(page,label);await wheel(page,'source',location.offset-120);await page.waitForTimeout(700);const result={source:await sourceHeadingY(page,label),preview:await previewHeadingY(page,label),syncControl:await page.getByRole('button',{name:'滚动同步',exact:true}).count()};console.log('baseline',JSON.stringify(result));await stamp(page,'before-source-scroll');await import('node:fs/promises').then(x=>x.writeFile(new URL('before.json',proof),JSON.stringify(result,null,2)));assert.equal(writes(),0);}
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}