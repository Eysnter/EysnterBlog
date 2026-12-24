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
const proof=new URL('../../.local/article-stage1/',import.meta.url);
const tool=(pg,name)=>pg.getByRole('button',{name,exact:true});
const menu=(pg,name)=>pg.getByRole('dialog',{name,exact:true});
const f=pg=>pg.frameLocator('[data-article-studio-frame]');
const frameContent=pg=>f(pg).locator('[data-article-studio-body]');
const shot=async(pg,label)=>{await pg.waitForTimeout(450);await pg.screenshot({path:fileURLToPath(new URL(label+'.png',proof))});};
async function exact(pg,want){await poll(async()=>await readSource(pg)===want,'source differs: '+want);}
async function fill(pg,value){await fillSource(pg,value);await exact(pg,value);}
async function caret(pg,at){await setSourceSelection(pg,at??(await readSource(pg)).length);}
async function openTable(pg,phone=false){if(phone){await tool(pg,'更多工具').tap();await menu(pg,'更多工具').getByRole('button',{name:'更多插入',exact:true}).tap();}else await tool(pg,'更多插入').click();await menu(pg,'插入内容').getByRole('button',{name:'表格',exact:true}).click();}
const sample='## Markdown 表格示例\n\n| 项目 | 数量 | 备注 |\n| :--- | ---: | :---: |\n| 苹果 | 2 | 今日 |\n| 梨子 | 5 | 明日 |\n\n尾部文字保持不变。';
const table=pg=>menu(pg,'编辑 Markdown 表格');
const cell=(pg,r,c)=>table(pg).getByRole('textbox',{name:`第 ${r} 行第 ${c} 列`,exact:true});
const head=(pg,c)=>table(pg).getByRole('textbox',{name:`第 ${c} 列表头`,exact:true});
const tb=(pg,n)=>table(pg).getByRole('button',{name:n,exact:true});
const ts=(pg,n)=>table(pg).getByRole('combobox',{name:n,exact:true});
async function dialog(pg,phone=false){await openTable(pg,phone);await table(pg).waitFor({state:'visible'});}
async function apply(pg){await tb(pg,'应用表格').click();await table(pg).waitFor({state:'hidden'});}
async function importTable(pg,text,kind){await tb(pg,'粘贴表格数据').click();await table(pg).getByRole('textbox',{name:'表格粘贴数据'}).fill(text);await ts(pg,'导入分隔符').selectOption(kind);await tb(pg,'预览导入').click();await tb(pg,'替换当前表格').click();await tb(pg,'确认').click();}
async function smartToggle(pg,checked){await tool(pg,'编辑辅助').click();const d=menu(pg,'编辑辅助');await d.waitFor({state:'visible'});await d.getByRole('checkbox',{name:'智能输入',exact:true}).setChecked(checked);await pg.keyboard.press('Escape');}
async function typed(pg,initial,key,want){await fill(pg,initial);await caret(pg);await pg.keyboard.press(key);await exact(pg,want);}
try{await mkdir(proof,{recursive:true});await page.setViewportSize({width:1600,height:1000});await route('/md-files/new');await editorReady(page);await title.fill('表格与智能写作');await fill(page,sample);await hasPreview(page,'表格与智能写作');await full.click();await caret(page,sample.indexOf('苹果')+1);await dialog(page);assert.equal(await head(page,1).inputValue(),'项目');assert.equal(await cell(page,1,1).inputValue(),'苹果');assert.equal(await cell(page,2,3).inputValue(),'明日');assert.equal(await ts(page,'当前列对齐').inputValue(),'left');await exact(page,sample);const desktopBox=await table(page).boundingBox();assert.ok(Math.abs(desktopBox.x+desktopBox.width/2-800)<3&&Math.abs(desktopBox.y+desktopBox.height/2-500)<3,'desktop dialog not centered');await cell(page,1,1).fill('取消测试');await page.keyboard.press('Control+s');assert.equal(writes(),0,'modal shortcut saved draft');await tb(page,'取消').click();await table(page).waitFor({state:'hidden'});await exact(page,sample);
 // Entire selected existing table also detected and preserved until apply.
 await setSourceSelection(page,sample.indexOf('| 项目'),sample.indexOf('\n\n尾部'));await dialog(page);assert.equal(await head(page,2).inputValue(),'数量');await ts(page,'选择数据行').selectOption('0');await tb(page,'添加行').click();await cell(page,2,1).fill('香蕉');await cell(page,2,2).fill('9');await cell(page,2,3).fill('新鲜');await tb(page,'行上移').click();assert.equal(await cell(page,1,1).inputValue(),'香蕉');await ts(page,'选择列').selectOption('0');await tb(page,'添加列').click();await head(page,2).fill('单位');await cell(page,1,2).fill('份');await tb(page,'列左移').click();assert.equal(await head(page,1).inputValue(),'单位');await ts(page,'当前列对齐').selectOption('center');await ts(page,'选择数据行').selectOption('2');await tb(page,'删除行').click();await tb(page,'确认').click();assert.equal(await cell(page,3,1).count(),0);await ts(page,'选择列').selectOption('3');await tb(page,'删除列').click();await tb(page,'确认').click();assert.equal(await head(page,4).count(),0);await exact(page,sample);await shot(page,'desktop-table-grid');await apply(page);const changed=await readSource(page);assert.match(changed,/香蕉/);assert.match(changed,/单位/);assert.match(changed,/:---:/);assert.ok(changed.startsWith('## Markdown 表格示例\n\n')&&changed.endsWith('\n\n尾部文字保持不变。'));await frameContent(page).locator('table th',{hasText:'单位'}).waitFor({state:'visible'});assert.equal(await frameContent(page).locator('table tbody tr').count(),2);await page.keyboard.press('Control+z');await exact(page,sample);await page.keyboard.press('Control+Shift+z');await exact(page,changed);
 // Import quoted TSV and CSV, no source mutation until apply; literal pipes/quotes become valid table.
 await caret(page,changed.indexOf('香蕉')+1);await dialog(page);await importTable(page,'名字\t描述\n"王五"\t"一\t二"','tsv');assert.equal(await cell(page,1,1).inputValue(),'王五');assert.match(await cell(page,1,2).inputValue(),/一\t二/);await importTable(page,'名字,描述\n李四,"含逗号,和""引号"""','csv');assert.equal(await cell(page,1,2).inputValue(),'含逗号,和"引号"');await exact(page,changed);await shot(page,'desktop-table-import');await apply(page);const imported=await readSource(page);assert.match(imported,/含逗号,和"引号"/);await frameContent(page).locator('table td',{hasText:'含逗号,和"引号"'}).waitFor({state:'visible'});
 const complex='```md\n| A | B |\n| --- | --- |\n| x | y |\n```\n\n正文';await fill(page,complex);await caret(page,complex.indexOf('| x |')+2);await openTable(page);if(await table(page).isVisible())await apply(page);await exact(page,complex);await fill(page,sample);await setSourceSelection(page,sample.indexOf('苹果'),sample.length);const unsafeBefore=await sourceSelection(page);await openTable(page);if(await table(page).isVisible())await apply(page);await exact(page,sample);assert.equal((await sourceSelection(page)).text,unsafeBefore.text,'unsafe partial table range lost selection');
 // Local paste code is exactly reflected in fenced Markdown and actual preview, no extra network.
 await fill(page,'## 代码粘贴\n\n');await caret(page);await tool(page,'插入代码块').click();const codeMenu=menu(page,'代码块');await codeMenu.getByRole('combobox',{name:'代码语言'}).selectOption('typescript');await codeMenu.getByRole('textbox',{name:'代码块标题'}).fill('local-demo.ts');const pasted='const message = "你好";\n  console.log(message);';await codeMenu.getByRole('textbox',{name:'粘贴代码（可选）'}).fill(pasted);await shot(page,'desktop-code-paste');await codeMenu.getByRole('button',{name:'插入代码块',exact:true}).click();await poll(async()=>(await readSource(page)).includes(pasted),'pasted code bytes preserved');await frameContent(page).locator('pre code',{hasText:'console.log(message)'}).waitFor({state:'visible'});
 // Smart typing via actual keyboard, including punctuation, list numbering, tasks, literal fences and IME.
 await typed(page,'','(','()');assert.equal((await sourceSelection(page)).start,1);await page.keyboard.press(')');await exact(page,'()');assert.equal((await sourceSelection(page)).start,2);
 await typed(page,'  * [x] done','Enter','  * [x] done\n  * [ ] ');await typed(page,'  * [ ] ','Enter','  ');await typed(page,'09) item','Enter','09) item\n10) ');await typed(page,'```js\n','(','```js\n(');await typed(page,'```md\n- item','Enter','```md\n- item\n');await typed(page,'\\','(','\\(');
 await smartToggle(page,false);await typed(page,'','(','(');await typed(page,'- item','Enter','- item\n');await smartToggle(page,true);await typed(page,'','(','()');await fill(page,'输入法：');await caret(page);const cdp=await page.context().newCDPSession(page);await cdp.send('Input.imeSetComposition',{text:'（中文',selectionStart:3,selectionEnd:3});await cdp.send('Input.insertText',{text:'（中文）'});await exact(page,'输入法：（中文）');
 // Folds and exact term highlights: no raw source mutation and preview still has all headings/code.
 const folded='# 一级标题\n\n重复词位于正文。\n\n## 子章节\n\n重复词再次出现。\n\n```js\nconst a = 1;\nconst b = 2;\n```\n\n# 后续标题\n\n重复词仍在正文。'+('\n\n后续独立段落确保实际目录可以定位。'.repeat(40));await fill(page,folded);await caret(page,0);await editorScroller(page).evaluate(e=>e.scrollTop=0);await page.waitForTimeout(450);const folds=page.locator('.cm-foldGutter .cm-article-fold-marker');assert.ok(await folds.count()>=3);await selectSourceText(page,'重复词');await poll(async()=>await page.locator('.cm-source-term-match').count()>=2,'term matches visible');await caret(page,0);await page.locator('.cm-foldGutter .cm-article-fold-marker[aria-label="折叠此节"]').first().click();await page.locator('.cm-foldPlaceholder').waitFor({state:'visible'});await exact(page,folded);await frameContent(page).locator('h2',{hasText:'子章节'}).waitFor({state:'visible'});await shot(page,'desktop-folded');await f(page).locator('[data-article-studio-toc-toggle]').click();await f(page).locator('[data-article-studio-toc-link]').filter({hasText:'子章节'}).click();await poll(async()=>await f(page).locator('[data-article-studio-toc-link]').filter({hasText:'子章节'}).getAttribute('aria-current')==='location','folded source hidden heading reverse TOC target');assert.equal(await page.locator('.cm-foldPlaceholder').count(),1,'preview target unexpectedly unfolded source');assert.ok(await page.locator('.cm-foldPlaceholder').isVisible());await exact(page,folded);await f(page).locator('.m3-floating-toc-close').click();await page.locator('.cm-foldPlaceholder').first().click();await poll(async()=>await page.locator('.cm-foldPlaceholder').count()===0,'unfold');await exact(page,folded);await selectSourceText(page,'重复词');await shot(page,'desktop-term-highlight');await tool(page,'编辑辅助').click();let assists=menu(page,'编辑辅助');await assists.getByRole('checkbox',{name:'选词高亮',exact:true}).uncheck();await page.keyboard.press('Escape');await poll(async()=>await page.locator('.cm-source-term-match').count()===0,'highlight toggle clears decorations');await caret(page,0);await page.locator('.cm-foldGutter .cm-article-fold-marker[aria-label="折叠此节"] ').first().click();await tool(page,'编辑辅助').click();assists=menu(page,'编辑辅助');await assists.getByRole('checkbox',{name:'源码折叠',exact:true}).uncheck();await page.keyboard.press('Escape');await poll(async()=>await page.locator('.cm-foldPlaceholder').count()===0,'folding toggle unfolds source');await exact(page,folded);
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await mobile.route('**/*',fixtureRoute);const phone=await mobile.newPage();try{await phone.goto(base+'/md-files/new');await editorReady(phone);await phone.locator('#title').fill('手机版表格');await fill(phone,sample);await articleMobileAction(phone,'全屏写作');await caret(phone,sample.indexOf('苹果')+1);await dialog(phone,true);const box=await table(phone).boundingBox();assert.ok(box.x>=-1&&box.x+box.width<=391&&box.y>=-1&&box.y+box.height<=845,'dialog outside mobile viewport');assert.ok(Math.abs(box.x+box.width/2-195)<3&&Math.abs(box.y+box.height/2-422)<3,'mobile modal not centered');const dims=await table(phone).evaluate(e=>[...e.querySelectorAll('button,select,input')].filter(n=>n.getBoundingClientRect().width>0).map(n=>({name:n.getAttribute('aria-label')||n.textContent,w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})));console.log('mobile table geometry',JSON.stringify({box,minH:Math.min(...dims.map(x=>x.h)),dims}));assert.ok(dims.filter(x=>/添加|删除|移动|关闭|应用|取消/.test(x.name||'')).every(x=>x.h>=44),'mobile touch target undersized');await shot(phone,'mobile-table-grid');await cell(phone,1,1).fill('手机修改');await apply(phone);assert.match(await readSource(phone),/手机修改/);await tool(phone,'仅预览').tap();await frameContent(phone).locator('table td',{hasText:'手机修改'}).waitFor({state:'visible'});}finally{await mobile.unrouteAll({behavior:'ignoreErrors'});await mobile.close();}
 assert.equal(writes(),0);assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);console.log('PASS visual table editing/import/undo/guard, smart pairs and lists, folds and term highlight, mobile');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}