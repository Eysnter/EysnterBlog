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
     assert.equal(payload.page,'post');assert.equal(payload.purpose,'design');assert.ok(!/未选择的私密|protected-template-selection-token|明确选区|旧正文第一行|新正文第一行/.test(JSON.stringify(payload)),'template/history private source in preview request');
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
 else if(/^\/api\/v1\/md-files\/\d+\/revisions(?:\/\d+)?$/.test(path)){
   revisionRequests.push({method,path});assert.equal(method,'GET');const id=Number(path.split('/')[4]),revisionId=Number(path.split('/')[6]);assert.ok((await req.allHeaders()).authorization,'history must be authenticated');
   if(id===53||account!==17){status=403;result={detail:'无权读取受保护版本'};}
   else if(!revisionId)result={revisions:[revisionMeta(101),revisionMeta(102)],protected:false};
   else if(revisionId===102){await new Promise(r=>setTimeout(r,350));status=403;result={detail:'无权访问此历史版本'};}
   else {if(delayRevision)await new Promise(r=>setTimeout(r,700));result={...revisionMeta(101),content:seed(51,'历史标题',historicBody).content};}
 }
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
const proof=new URL('../../.local/article-stage2/',import.meta.url);
const modal=(pg,name)=>pg.getByRole('dialog',{name,exact:true});
const templates=pg=>modal(pg,'文章模板');
const tpl=(pg,name)=>templates(pg).getByRole('button',{name,exact:true});
const tfield=(pg,name)=>templates(pg).getByRole('textbox',{name,exact:true});
const frameContent=pg=>pg.frameLocator('[data-article-studio-frame]').locator('[data-article-studio-body]');
const shot=async(pg,name)=>{await pg.waitForTimeout(500);await pg.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});};
async function exact(pg,want){await poll(async()=>await readSource(pg)===want,'source mismatch: '+want);}
async function fill(pg,value){await fillSource(pg,value);await exact(pg,value);}
async function openTemplates(pg){await articleMobileAction(pg,'文章模板');await templates(pg).waitFor({state:'visible'});}
async function cancelTemplates(pg){await tpl(pg,'取消').click();await templates(pg).waitFor({state:'hidden'});}
async function useTemplate(pg,name,accept=true){await tpl(pg,name).click();dialogDecision=accept?'accept':'dismiss';await tpl(pg,'使用模板').click();}
const currentBody='# 当前记录\n\n保留段落。\n\n新正文第一行。\n\n共同中间段。\n\n新版尾部。';
const historicBody='# 当前记录\n\n保留段落。\n\n旧正文第一行。\n\n共同中间段。\n\n旧版尾部。';
const customName='隔离选区模板';
const revisionRequests=[];let delayRevision=false;
const revisionMeta=id=>({id,file_id:51,title:id===101?'历史对照版本':'受限版本',created_at:id===101?'2026-12-20T08:00:00Z':'2026-12-19T08:00:00Z',source_updated_at:date,source_etag:'old-'+id});
articles.set(51,seed(51,'当前服务器标题',currentBody));articles.set(53,{...seed(53,'加密测试文章','# 受保护的隔离正文'),encrypted:true});
const revisionModal=pg=>modal(pg,'文章版本历史');
const rb=(pg,name)=>revisionModal(pg).getByRole('button',{name,exact:true});
async function openHistory(pg){await articleMobileAction(pg,'版本历史');await revisionModal(pg).waitFor({state:'visible'});}
async function chooseRevision(pg,title){await revisionModal(pg).locator('.ard-version').filter({hasText:title}).click();}
async function setup(pg,path){await pg.goto(base+path);await pg.locator('#title').waitFor({state:'visible'});await pg.waitForTimeout(350);const recovery=pg.locator('[data-article-draft-recovery]');if(await recovery.isVisible()){await recovery.getByRole('button',{name:'丢弃本机草稿'}).click();}await editorReady(pg);}
async function chooseBuiltins(pg){const library=templates(pg).locator('aside section').first();const names=await library.getByRole('button').allTextContents();assert.equal(names.length,5);console.log('builtins',JSON.stringify(names));assert.match(names.join('|'),/空白/);assert.match(names.join('|'),/教程/);assert.match(names.join('|'),/项目/);assert.match(names.join('|'),/笔记/);assert.match(names.join('|'),/日常随笔/);for(const name of names){await tpl(pg,name.trim()).click();assert.ok(await templates(pg).locator('.atd-preview pre').textContent());}return names.map(x=>x.trim());}
try{await mkdir(proof,{recursive:true});await setup(page,'/md-files/new');await full.click();await openTemplates(page);const builtins=await chooseBuiltins(page);await shot(page,'desktop-template-library');await useTemplate(page,builtins.find(x=>/教程/.test(x)));await templates(page).waitFor({state:'hidden'});const tutorial=await readSource(page);assert.ok(tutorial.length>20);await page.waitForTimeout(150);console.log('template focus',await page.evaluate(()=>({tag:document.activeElement?.tagName,id:document.activeElement?.id,aria:document.activeElement?.getAttribute('aria-label'),cls:document.activeElement?.className})),await button(page,'撤销').isEnabled());await page.keyboard.press('Control+z');await exact(page,'').catch(async e=>{console.log('undo focus',await page.evaluate(()=>({tag:document.activeElement?.tagName,id:document.activeElement?.id,aria:document.activeElement?.getAttribute('aria-label')})),await button(page,'撤销').isEnabled(),(await readSource(page)).slice(0,50));throw e});await page.keyboard.press('Control+Shift+z');await exact(page,tutorial);await page.keyboard.press('Control+z');await exact(page,'');await openTemplates(page);await useTemplate(page,'学习笔记');await templates(page).waitFor({state:'hidden'});assert.match(await readSource(page),/核心概念/);await editorContent(page).focus();await page.keyboard.press('Control+z');await exact(page,'');await openTemplates(page);await useTemplate(page,'日常随笔');await templates(page).waitFor({state:'hidden'});assert.match(await readSource(page),/## \d{4}-\d{2}-\d{2}/);await openTemplates(page);await useTemplate(page,'空白文章',true);await templates(page).waitFor({state:'hidden'});await exact(page,'');
 // Existing nonempty selection and confirmation preserve the original content on cancel.
 await title.fill('现有标题');await fill(page,currentBody);await selectSourceText(page,'新正文第一行。');await openTemplates(page);await useTemplate(page,builtins.find(x=>/项目/.test(x)),false);await exact(page,currentBody);assert.equal(await title.inputValue(),'现有标题');if(await templates(page).isVisible())await cancelTemplates(page);await openTemplates(page);await useTemplate(page,builtins.find(x=>/项目/.test(x)),true);await templates(page).waitFor({state:'hidden'});assert.notEqual(await readSource(page),currentBody);await page.keyboard.press('Control+z');await exact(page,currentBody);assert.equal(await title.inputValue(),'现有标题');
 // Only explicitly selected text may be captured into an account-local custom template.
 await fill(page,'未选择的私密前缀\n\n明确选区 {{title}} {{date}} {{constructor}} {{unknown}}\n\n未选择的私密后缀');await selectSourceText(page,'明确选区 {{title}} {{date}} {{constructor}} {{unknown}}');await openTemplates(page);await tpl(page,'用选中文字新建').click();assert.equal(await tfield(page,'模板正文').inputValue(),'明确选区 {{title}} {{date}} {{constructor}} {{unknown}}');await tfield(page,'模板名称').fill(customName);await tfield(page,'模板简介').fill('仅本地测试选区');await templates(page).getByText('预填文章信息（可选）',{exact:true}).click();await templates(page).getByLabel('文章标题',{exact:true}).fill('模板预设标题');await shot(page,'desktop-template-custom');await tpl(page,'保存模板').click();await tpl(page,customName).waitFor({state:'visible'});const stored=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>/template/i.test(k)));assert.ok(JSON.stringify(stored).includes(customName));assert.ok(!JSON.stringify(stored).includes('未选择的私密'));assert.equal(writes(),0);
 await tpl(page,'编辑模板').click();await tfield(page,'模板简介').fill('修改后的本地简介');await tpl(page,'保存模板').click();await tpl(page,customName).waitFor({state:'visible'});await cancelTemplates(page);await fill(page,'');await title.fill('');await openTemplates(page);await useTemplate(page,customName,true);await templates(page).waitFor({state:'hidden'});const applied=await readSource(page);assert.ok(applied.includes('{{constructor}}')&&applied.includes('{{unknown}}'));assert.ok(!applied.includes('{{date}}')&&!applied.includes('{{title}}'));assert.match(applied,/\d{4}-\d{2}-\d{2}/);assert.equal(await title.inputValue(),'模板预设标题');await page.keyboard.press('Control+z');await exact(page,'');assert.equal(await title.inputValue(),'');await page.keyboard.press('Control+Shift+z');await exact(page,applied);assert.equal(await title.inputValue(),'模板预设标题');await title.fill('随后手动更改的标题');await editorContent(page).focus();await page.keyboard.press('Control+z');await exact(page,'');assert.equal(await title.inputValue(),'随后手动更改的标题');await page.keyboard.press('Control+Shift+z');await exact(page,applied);assert.equal(await title.inputValue(),'随后手动更改的标题');
 // Same browser profile, different verified account cannot see or mutate template.
 account=22;await setup(page,'/md-files/new');await openTemplates(page);assert.equal(await tpl(page,customName).count(),0);await cancelTemplates(page);account=17;await setup(page,'/md-files/new');if(await page.locator('[data-article-draft-recovery]').isVisible()){await page.getByRole('button',{name:'丢弃本机草稿'}).click();}await openTemplates(page);await tpl(page,customName).click();assert.match(await templates(page).locator('.atd-description').innerText(),/修改后的本地简介/);await tpl(page,'删除模板').click();await tpl(page,'确认删除').click();assert.equal(await tpl(page,customName).count(),0);await cancelTemplates(page);
 // Encrypted unsaved document permits built-ins but cannot offer its current selected body for custom capture.
 await setup(page,'/md-files/new');await button(page,'文章设置').click();await page.getByRole('checkbox',{name:'加密存储',exact:true}).check();await page.locator('#aw-article-settings').getByRole('button',{name:'完成',exact:true}).click();await fill(page,'protected-template-selection-token');await selectSourceText(page,'protected-template-selection-token');await openTemplates(page);assert.equal(await tpl(page,'用选中文字新建').count(),0);assert.equal(await tpl(page,'新建模板').count(),0);assert.ok(!(await templates(page).innerText()).includes('protected-template-selection-token'));await cancelTemplates(page);const encryptedLocalState=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>/template/i.test(k)));assert.ok(!JSON.stringify(encryptedLocalState).includes('protected-template-selection-token'));
 // Existing article revision list/details are isolated authenticated GETs. Compare two independent edits, restore hunk then complete body.
 await setup(page,'/md-files/51/edit');await exact(page,currentBody+'\n');await full.click();const beforeTitle=await title.inputValue();await openHistory(page);await revisionModal(page).locator('.ard-version').filter({hasText:'当前已保存版本'}).waitFor({state:'visible'});await chooseRevision(page,'历史对照版本');const removed=revisionModal(page).locator('[data-diff-kind="removed"]'),added=revisionModal(page).locator('[data-diff-kind="added"]');await removed.filter({hasText:'旧正文第一行'}).waitFor({state:'visible'});assert.equal(await removed.count(),2);assert.equal(await added.count(),2);const colors=await revisionModal(page).locator('[data-diff-kind="removed"],[data-diff-kind="added"]').evaluateAll(es=>es.map(e=>({kind:e.dataset.diffKind,color:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor})));assert.notEqual(colors.find(x=>x.kind==='removed').bg,colors.find(x=>x.kind==='added').bg);await shot(page,'desktop-revision-diff');await rb(page,'恢复变化块 1').click();if(await revisionModal(page).isVisible())await rb(page,'关闭').click();await exact(page,currentBody.replace('新正文第一行','旧正文第一行')+'\n');assert.equal(await title.inputValue(),beforeTitle);await page.keyboard.press('Control+z');await exact(page,currentBody+'\n');
 await openHistory(page);await chooseRevision(page,'历史对照版本');await removed.first().waitFor({state:'visible'});await rb(page,'恢复整篇正文').click();await rb(page,'取消').click();await exact(page,currentBody+'\n');await rb(page,'恢复整篇正文').click();await shot(page,'desktop-revision-confirm');await rb(page,'确认恢复整篇正文').click();if(await revisionModal(page).isVisible())await rb(page,'关闭').click();await exact(page,historicBody+'\n');assert.equal(await title.inputValue(),beforeTitle);await page.keyboard.press('Control+z');await exact(page,currentBody+'\n');assert.equal(writes(),0);
 // Stale list selection and permission response must not expose or restore a failed version.
 await openHistory(page);delayRevision=true;await chooseRevision(page,'历史对照版本');await chooseRevision(page,'当前已保存版本');await page.waitForTimeout(900);delayRevision=false;assert.equal(await revisionModal(page).locator('[data-diff-kind="removed"]').count(),0);await chooseRevision(page,'受限版本');await revisionModal(page).getByRole('alert').waitFor({state:'visible'});assert.equal(await rb(page,'恢复整篇正文').isEnabled(),false);await rb(page,'关闭').click();await exact(page,currentBody+'\n');
 await setup(page,'/md-files/53/edit');assert.equal(await button(page,'版本历史').isVisible(),false);if(await button(page,'文章模板').isVisible()){await selectSourceText(page,'受保护的隔离正文');await openTemplates(page);assert.equal(await tpl(page,'用选中文字新建').count(),0);await cancelTemplates(page);}assert.equal(revisionRequests.filter(r=>r.path.includes('/53/')).length,0,'protected article called history');
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await mobile.route('**/*',fixtureRoute);const phone=await mobile.newPage();try{await setup(phone,'/md-files/new');await articleMobileAction(phone,'全屏写作');await openTemplates(phone);await tpl(phone,'学习笔记').tap();let rect=await templates(phone).boundingBox();assert.ok(rect.x>=-1&&rect.x+rect.width<=391&&rect.y>=-1&&rect.y+rect.height<=845);await shot(phone,'mobile-template');await cancelTemplates(phone);await setup(phone,'/md-files/51/edit');await articleMobileAction(phone,'全屏写作');await openHistory(phone);await chooseRevision(phone,'历史对照版本');await revisionModal(phone).locator('[data-diff-kind="removed"]').first().waitFor({state:'visible'});rect=await revisionModal(phone).boundingBox();assert.ok(rect.x>=-1&&rect.x+rect.width<=391&&rect.y>=-1&&rect.y+rect.height<=845);await shot(phone,'mobile-revision');await rb(phone,'关闭').tap();}finally{await mobile.unrouteAll({behavior:'ignoreErrors'});await mobile.close();}
 assert.equal(writes(),0);assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);assert.ok(!external.some(x=>/protected-template-selection-token|示例模板/.test(x)));console.log('PASS article template library and authenticated version diff, local restore, one undo, protected/403/stale, mobile');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}