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
const proof=new URL('../../.local/article-markdown-toolbar/',import.meta.url);
const toolbarLabel='Markdown 编辑工具栏';
const sample='## Markdown 格式验收\n\n这里是需要加粗的文字。\n\n这是下一段。';
const previewRoot=pg=>pg.frameLocator('[data-article-studio-frame]').locator('[data-article-studio-body]');
const tool=(pg,label)=>pg.getByRole('button',{name:label,exact:true});
async function sourceText(pg,text){await fillSource(pg,text);await editorContent(pg).focus();}
const selectText=selectSourceText;
async function caretEnd(pg){const text=await readSource(pg);await setSourceSelection(pg,text.length);}
async function selectedText(pg){return (await sourceSelection(pg)).text;}
const read=readSource;
const shot=(pg,name)=>pg.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});
async function waitSource(pg,want,label){await poll(async()=>typeof want==='string'?(await read(pg)).includes(want):want.test(await read(pg)),label||'source mismatch');}
async function waitPreview(pg,selector,text){const loc=previewRoot(pg).locator(selector,typeof text==='string'?{hasText:text}:{});await loc.first().waitFor({state:'visible'});return loc.first();}
async function format(pg,label,text,expected,tag,opts={}){await sourceText(pg,'排版格式：'+text);await selectText(pg,text);await tool(pg,label).click();await waitSource(pg,expected,label);assert.equal(await selectedText(pg),text,label+' did not retain inner selection');await waitPreview(pg,tag,text);if(opts.toggle){await tool(pg,label).click();await poll(async()=>await read(pg)==='排版格式：'+text,label+' toggle removes wrapper');assert.equal(await selectedText(pg),text);}}const menuFor=(pg,name)=>pg.getByRole('dialog',{name,exact:true});
async function choice(pg,trigger,dialog,item){await tool(pg,trigger).click();const m=menuFor(pg,dialog);await m.waitFor({state:'visible'});const b=typeof item==='string'?m.getByRole('button',{name:item,exact:true}):m.getByRole('button',{name:item});await b.click();await m.waitFor({state:'hidden'});}
async function template(pg,label,expected,rendered){await caretEnd(pg);await tool(pg,'高级组件').click();const adv=menuFor(pg,'高级组件');await adv.waitFor({state:'visible'});if(label==='文件树'||label==='围栏文件树'){await adv.getByRole('button',{name:'文件树',exact:true}).click();await menuFor(pg,'文件树 · 格式').getByRole('button',{name:label==='文件树'?/列表格式/:/字符树格式/}).click();}else if(label==='折叠内容'){await adv.getByRole('button',{name:'折叠内容',exact:true}).click();await menuFor(pg,'折叠内容 · 选项').getByRole('button',{name:'插入折叠内容',exact:true}).click();}else if(label==='提示框 · 技巧'){await adv.getByRole('button',{name:'提示框',exact:true}).click();await menuFor(pg,'提示框 · 类型').getByRole('button',{name:'技巧',exact:true}).click();}else await adv.getByRole('button',{name:label,exact:true}).click();await waitSource(pg,expected,label);assert.ok((await selectedText(pg)).trim().length>0,label+' no editable placeholder');await waitPreview(pg,rendered);}
try{
 await mkdir(proof,{recursive:true});await page.setViewportSize({width:1600,height:1000});await route('/md-files/new');await editorReady(page);await title.fill('Markdown 工具栏验收');await full.click();const bar=page.getByRole('toolbar',{name:toolbarLabel});await bar.waitFor({state:'visible'});
 assert.ok(await bar.getByRole('button').count()>=16);await sourceText(page,'## Markdown 工具栏示例\n\n选择文字后点加粗，即可实时预览。');await waitPreview(page,'h2','Markdown 工具栏示例');await shot(page,'after-desktop-toolbar');
 await format(page,'加粗','加粗样例','**加粗样例**','strong',{toggle:true});
 await format(page,'斜体','斜体样例','*斜体样例*','em',{toggle:true});
 await format(page,'删除线','删除线样例','~~删除线样例~~','del',{toggle:true});
 await format(page,'下划线','下划线样例','<span style="text-decoration:underline">下划线样例</span>','.md-preview-inline-span',{toggle:true});
 await format(page,'波浪下划线','波浪样例','<span style="text-decoration:underline wavy">波浪样例</span>','.md-preview-inline-span',{toggle:true});
 await format(page,'高亮','高亮样例','==高亮样例==','mark,.m3-marker',{toggle:true});
 // Native keyboard shortcuts and no selection editable placeholder.
 await sourceText(page,'快捷键测试');await selectText(page,'快捷键测试');await page.keyboard.press('Control+b');assert.equal(await read(page),'**快捷键测试**');await page.keyboard.press('Control+b');assert.equal(await read(page),'快捷键测试');await page.keyboard.press('Control+i');assert.equal(await read(page),'*快捷键测试*');await page.keyboard.press('Control+i');assert.equal(await read(page),'快捷键测试');await page.keyboard.press('Control+u');assert.match(await read(page),/text-decoration:underline/);await page.keyboard.press('Control+u');assert.equal(await read(page),'快捷键测试');
 await sourceText(page,'');await caretEnd(page);await tool(page,'加粗').click();assert.equal(await read(page),'**加粗文字**');assert.equal(await selectedText(page),'加粗文字');await page.keyboard.insertText('新文字');assert.equal(await read(page),'**新文字**');await waitPreview(page,'strong','新文字');
 // Heading, line commands, keyboard menu navigation, and Escape closes without losing source selection.
 await sourceText(page,'章节标题');await selectText(page,'章节标题');await choice(page,'段落样式','段落样式',/标题 2/);assert.equal(await read(page),'## 章节标题');await waitPreview(page,'h2','章节标题');await choice(page,'段落样式','段落样式','正文');assert.equal(await read(page),'章节标题');
 await sourceText(page,'甲行\n乙行');await selectText(page,'甲行\n乙行');await choice(page,'列表与引用','列表与引用','引用');assert.equal(await read(page),'> 甲行\n> 乙行');await waitPreview(page,'blockquote','甲行');
 await sourceText(page,'甲行\n乙行');await selectText(page,'甲行\n乙行');await choice(page,'列表与引用','列表与引用','无序列表');assert.equal(await read(page),'- 甲行\n- 乙行');await waitPreview(page,'ul li','甲行');
 await sourceText(page,'甲行\n乙行');await selectText(page,'甲行\n乙行');await choice(page,'列表与引用','列表与引用','有序列表');assert.equal(await read(page),'1. 甲行\n2. 乙行');await waitPreview(page,'ol li','乙行');
 await sourceText(page,'甲行\n乙行');await selectText(page,'甲行\n乙行');await choice(page,'列表与引用','列表与引用','任务列表');assert.equal(await read(page),'- [ ] 甲行\n- [ ] 乙行');await poll(async()=>await previewRoot(page).locator('input[type=checkbox]').count()===2,'task preview updated');
 await sourceText(page,'颜色文字');await selectText(page,'颜色文字');await choice(page,'文字颜色','文字颜色','朱红 #ef4444');assert.match(await read(page),/color:#ef4444/);const red=await waitPreview(page,'.md-preview-inline-span','颜色文字');assert.equal(await red.evaluate(e=>getComputedStyle(e).color),'rgb(239, 68, 68)');assert.equal(await selectedText(page),'颜色文字');
 await sourceText(page,'底色文字');await selectText(page,'底色文字');await tool(page,'文字底色').click();const colorMenu=menuFor(page,'文字底色');await colorMenu.getByLabel('十六进制颜色').fill('#cdeeff');await colorMenu.getByRole('button',{name:'应用',exact:true}).click();assert.match(await read(page),/background-color:#cdeeff/);const bg=await waitPreview(page,'.md-preview-inline-span','底色文字');assert.equal(await bg.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(205, 238, 255)');
 await tool(page,'段落样式').click();await menuFor(page,'段落样式').waitFor({state:'visible'});await poll(async()=>await menuFor(page,'段落样式').evaluate(e=>e.contains(document.activeElement)),'popover keyboard focus');await page.keyboard.press('Escape');await menuFor(page,'段落样式').waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>!!document.fullscreenElement),true);assert.equal(await selectedText(page),'底色文字');
 // Link/image commands edit URL placeholder; unapproved resource stays private.
 await sourceText(page,'文档链接');await selectText(page,'文档链接');await tool(page,'插入链接').click();assert.equal(await read(page),'[文档链接](https://)');assert.equal(await selectedText(page),'https://');await page.keyboard.insertText('https://example.invalid/tool-link');await waitPreview(page,'p','文档链接');assert.equal(await previewRoot(page).locator('[href]').count(),0);
 await sourceText(page,'测试图片');await selectText(page,'测试图片');await tool(page,'插入图片').click();assert.equal(await read(page),'![测试图片](https://)');assert.equal(await selectedText(page),'https://');await page.keyboard.insertText('https://example.invalid/tool-image.png');await waitPreview(page,'.md-preview-image-placeholder','测试图片');assert.equal(await previewRoot(page).locator('img').count(),0);
 await sourceText(page,'');await caretEnd(page);await choice(page,'更多插入','插入内容','表格');const tableDialog=page.getByRole('dialog',{name:'编辑 Markdown 表格',exact:true});await tableDialog.waitFor({state:'visible'});await tableDialog.getByRole('textbox',{name:'第 1 列表头',exact:true}).fill('项目');assert.equal(await read(page),'');await tableDialog.getByRole('button',{name:'应用表格',exact:true}).click();await tableDialog.waitFor({state:'hidden'});await waitPreview(page,'table th','项目');await caretEnd(page);await choice(page,'更多插入','插入内容','分隔线');await waitPreview(page,'hr');
 // Typed edits grouped and toolbar operation is one separate undoable entry.
 await sourceText(page,'历史基线');await caretEnd(page);await page.waitForTimeout(950);console.log('focus after wait',await page.evaluate(()=>({tag:document.activeElement?.tagName,id:document.activeElement?.id,cls:document.activeElement?.className})));await caretEnd(page);await page.keyboard.insertText('甲');await page.keyboard.insertText('乙');await page.keyboard.insertText('丙');console.log('typed history',await read(page),await selectedText(page));assert.equal(await read(page),'历史基线甲乙丙');await selectText(page,'甲乙丙');await tool(page,'加粗').click();assert.equal(await read(page),'历史基线**甲乙丙**');await tool(page,'撤销').click();assert.equal(await read(page),'历史基线甲乙丙');await page.keyboard.press('Control+z');assert.equal(await read(page),'历史基线');await page.keyboard.press('Control+y');assert.equal(await read(page),'历史基线甲乙丙');await page.keyboard.press('Control+Shift+z');assert.equal(await read(page),'历史基线**甲乙丙**');
 // Advanced actual templates selected text is editable; preserve existing article.
 await sourceText(page,'## 工具栏高级组件示例\n\n');await template(page,'文件树',/:::file-tree/ ,'.m3-file-tree');assert.equal(await selectedText(page),'Header.tsx');await page.keyboard.insertText('Demo.tsx');await waitPreview(page,'.m3-file-tree','Demo.tsx');
 await template(page,'围栏文件树',/```file-tree/,'.m3-file-tree');await template(page,'代码文件树',/:::code-tree/,'.m3-code-tree');await waitPreview(page,'.m3-code-tree__file-btn','main.ts');await template(page,'折叠内容',/::: collapse/,'.m3-collapse');await template(page,'标签页',/:::: tabs/,'.m3-option-group');await template(page,'步骤列表',/:::steps/,'.m3-steps');await template(page,'字段说明',/::::field-group/,'.m3-field-group');await template(page,'提示框 · 技巧',/TIP|tip/ ,'.m3-admonition[data-admonition=tip]');
 await caretEnd(page);await tool(page,'插入代码块').click();const codeMenu=menuFor(page,'代码块');await codeMenu.getByLabel('代码语言').selectOption('typescript');await codeMenu.getByLabel('代码块标题').fill('src/demo.ts');await codeMenu.getByLabel('代码高亮行').fill('2');await codeMenu.getByRole('checkbox',{name:'显示行号',exact:true}).check();await codeMenu.getByRole('button',{name:'插入代码块',exact:true}).click();await waitSource(page,/title="src\/demo\.ts" \{2\} showLineNumbers/);assert.ok((await selectedText(page)).includes('const message'));await waitPreview(page,'.md-code-line-marked[data-line="2"]');
 await editorScroller(page).evaluate(e=>e.scrollTop=0);await page.frameLocator('[data-article-studio-frame]').locator('html').evaluate(()=>scrollTo(0,0));await page.waitForTimeout(600);await shot(page,'after-desktop');
 await tool(page,'高级组件').click();await menuFor(page,'高级组件').waitFor({state:'visible'});await shot(page,'after-advanced-menu');await page.keyboard.press('Escape');await button(page,'仅预览').click();assert.equal(await bar.isVisible(),false);await button(page,'分屏预览').click();await bar.waitFor({state:'visible'});assert.equal(await page.evaluate(()=>!!document.fullscreenElement),true);
 const phoneContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await phoneContext.route('**/*',fixtureRoute);const phone=await phoneContext.newPage();try{await phone.goto(base+'/md-files/new');await editorReady(phone);await phone.locator('#title').fill('手机排版测试');await sourceText(phone,'手机文字');const pbar=phone.getByRole('toolbar',{name:toolbarLabel});await pbar.waitFor({state:'visible'});const geo=await pbar.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,minW:Math.min(...[...e.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0).map(b=>b.getBoundingClientRect().width)),minH:Math.min(...[...e.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0).map(b=>b.getBoundingClientRect().height))}));assert.ok(geo.scroll<=geo.width+2&&geo.minW>=44&&geo.minH>=44,'mobile toolbar overflow or tiny touch');await selectText(phone,'手机文字');await tool(phone,'加粗').tap();assert.equal(await read(phone),'**手机文字**');await caretEnd(phone);await tool(phone,'更多工具').tap();await menuFor(phone,'更多工具').getByRole('button',{name:'高级组件',exact:true}).tap();await menuFor(phone,'高级组件').getByRole('button',{name:'文件树',exact:true}).tap();await menuFor(phone,'文件树 · 格式').getByRole('button',{name:/列表格式/}).tap();assert.match(await read(phone),/file-tree/);await shot(phone,'after-mobile');await button(phone,'仅预览').click();assert.equal(await pbar.isVisible(),false);await waitPreview(phone,'strong','手机文字');await waitPreview(phone,'.m3-file-tree');console.log('mobile toolbar geometry',JSON.stringify(geo));}finally{await phoneContext.unrouteAll({behavior:'ignoreErrors'});await phoneContext.close();}
 assert.equal(writes(),0);assert.deepEqual(leaks,[]);assert.equal(external.some(x=>x.includes('tool-link')||x.includes('tool-image')),false);assert.deepEqual(errors,[]);console.log('PASS Markdown toolbar common commands, placeholders, history, advanced templates, actual preview, mobile and privacy');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}