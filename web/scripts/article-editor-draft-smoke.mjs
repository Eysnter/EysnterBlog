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
     assert.ok(!JSON.stringify(payload).includes('private-local-workbench-97f4b')&&!JSON.stringify(payload).includes('fixture-draft'),'private draft leaked to renderer');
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
const preview=page.frameLocator('[data-article-studio-frame]').locator('[data-article-studio-body]');
const save=page.getByRole('button',{name:'保存文章',exact:true});
const pub=page.locator('label.wc-check').filter({hasText:'公开发布'}).locator('input[type=checkbox]');
const wait=async el=>{await el.waitFor({state:'visible',timeout:20000});assert.ok(await el.isVisible());};
const poll=async(fn,msg,timeout=12000)=>{
 const end=Date.now()+timeout;let last;
 while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await page.waitForTimeout(100);}
 throw new Error(msg+' (last='+last+')');
};
const openSettings=async()=>{const b=page.getByRole('button',{name:'文章设置',exact:true});if(await b.isVisible()&&!(await summary.isVisible()))await b.click();};
const closeSettings=async()=>{const d=page.locator('#aw-article-settings');if(await d.isVisible())await d.getByRole('button',{name:'完成',exact:true}).click();};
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
  '安全强调 <span style="color:red;font-weight:bold;font-size:1.25em">彩色强调词</span> 与 <span style="background:#fff3b0;padding:2px 4px;border-radius:4px;text-decoration:underline wavy">高亮波浪线</span>。','',
  '<span style="color:blue;background-image:url(https://example.invalid/untrusted-style-marker.png)">危险样式</span> <span style="color:red" onclick="window.__articleFixtureXss=true">危险事件</span> <span style="position:fixed;top:0">危险定位</span>','',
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
 const colored=preview.locator('span.md-preview-inline-span',{hasText:'彩色强调词'});
 await wait(colored);
 const styles=await colored.evaluate(e=>{const c=getComputedStyle(e);return {color:c.color,weight:c.fontWeight,fontSize:parseFloat(c.fontSize),parentSize:parseFloat(getComputedStyle(e.parentElement).fontSize)}});
 assert.equal(styles.color,'rgb(255, 0, 0)');assert.ok(Number(styles.weight)>=600);assert.ok(Math.abs(styles.fontSize/styles.parentSize-1.25)<0.03);
 const highlight=preview.locator('span.md-preview-inline-span',{hasText:'高亮波浪线'});
 await wait(highlight);const hs=await highlight.evaluate(e=>{const c=getComputedStyle(e);return {background:c.backgroundColor,padding:c.padding,borderRadius:c.borderRadius,decoration:c.textDecorationStyle}});assert.equal(hs.background,'rgb(255, 243, 176)');assert.equal(hs.decoration,'wavy');assert.equal(hs.borderRadius,'4px');
 assert.equal(await preview.locator('.md-preview-inline-span').filter({hasText:/危险样式|危险事件|危险定位/}).count(),0);
 assert.equal(await preview.locator('[style*="url(" i],[onclick],[style*="position:fixed" i]').count(),0);
 assert.equal(external.some(x=>x.includes('untrusted-style-marker')),false);
 await wait(preview.locator('em',{hasText:'斜体'}));
 await wait(preview.locator('table th',{hasText:'名称'}));
 await wait(preview.locator('table td',{hasText:'完成'}));
 assert.match(await preview.locator('pre code.language-js').innerText(),/<em>代码应保持文本<\/em>/);
 assert.equal(await page.locator('.md-outline-rail button').filter({hasText:'fenced comment'}).count(),0);
 assert.equal(await preview.locator('script,iframe,object,embed,[onerror]').count(),0);
 assert.equal(await page.evaluate(()=>Boolean(window.__articleFixtureXss)),false);
 assert.equal(await preview.locator('[href^="javascript:" i]').count(),0);
 await wait(preview.getByText('示例安全链接',{exact:true}));
 // Private design preview never loads a draft URL or navigates to one, even safe links.
 const linked=preview.getByText('示例安全链接',{exact:true});
 assert.equal(await linked.getAttribute('href'),null);
 const unsafe=preview.getByText('危险链接',{exact:true});
 assert.equal(await unsafe.getAttribute('href'),null);
 assert.equal(context.pages().length,1);
 assert.equal(await preview.locator('[href]').count(),0);const allowedLocal=preview.locator('img[alt=本地图片]');await poll(async()=>await allowedLocal.count()===1,'local approved image inserted');await allowedLocal.evaluate(e=>{e.scrollIntoView({block:'center'});});await poll(async()=>await allowedLocal.evaluate(e=>e.complete&&e.naturalWidth>0),'local image decodes lazily');assert.equal(await preview.locator('[src]').count(),1);assert.match(await allowedLocal.getAttribute('src'),/\/assets\/fixture.png$/);
 await wait(preview.getByText('示例图片',{exact:false}).first());

 assert.equal(external.some(x=>x.includes('/untrusted-')),false);
}
try{
 await mkdir(proofDir,{recursive:true});
 await route('/md-files/new');
 assert.equal(await pub.isChecked(),false);
 // Every edit is local only before explicit server save.
 await title.fill('fixture-draft 新文章');
 await openSettings();await summary.fill('fixture-draft 描述');
 await page.locator('#filename').fill('fixture-draft.md');
 await page.locator('#category').fill('fixture-category');await closeSettings();
 await checkMarkdown();
 await localSaved();
 assert.equal(writes(),0);
 await page.locator('.md-file-edit-page').screenshot({path:fileURLToPath(new URL('markdown.png',proofDir))});
 // Browser reload should retain the local snapshot but ask before restoring.
 await reload();
 await wait(restore());
 assert.equal(await title.inputValue(),'');
 await restore().click();
 assert.equal(await title.inputValue(),'fixture-draft 新文章');
 assert.equal(await summary.inputValue(),'fixture-draft 描述');
 assert.equal(await page.locator('#filename').inputValue(),'fixture-draft.md');
 assert.equal(await body.inputValue(),markdown());
 assert.equal(await pub.isChecked(),false);
 assert.equal(writes(),0);

 // A second account should neither see nor destroy the first account's draft.
 account=22;
 await reload();
 assert.equal(await restore().count(),0);
 assert.equal(await title.inputValue(),'');
 await title.fill('fixture-draft 账号二');
 await body.fill('fixture-draft 账号二内容');
 await localSaved();
 account=17;
 await reload();
 await wait(restore());
 await restore().click();
 assert.equal(await title.inputValue(),'fixture-draft 新文章');
 // Create explicitly, Ctrl+S remains on canonical new edit ID and de-duplicates pending save.
 await openSettings();await pub.check();await closeSettings();
 const saveCount=writes();
 // Explicit private-to-public confirmation cancellation must leave server untouched.
 dialogDecision='dismiss';const beforePublishDialogs=browserDialogs.length;await page.keyboard.press('Control+s');await poll(()=>browserDialogs.slice(beforePublishDialogs).some(d=>d.type==='confirm'&&d.message.includes('访客公开')),'publish confirmation missing');await page.waitForTimeout(250);assert.equal(writes(),saveCount);assert.equal(await pub.isChecked(),true);dialogDecision='accept';
 await page.keyboard.press('Control+s');
 await page.keyboard.press('Control+s');
 await poll(()=>/\/md-files\/100\/edit$/.test(page.url()),'create did not navigate to its canonical edit route');
 assert.equal(writes(),saveCount+1);
 assert.equal(requests.at(-1).method,'POST');
 assert.equal(requests.at(-1).data.is_public,true);
 assert.equal(articles.get(100).title,'fixture-draft 新文章');
 assert.ok(articles.get(100).content.includes('标题二'));
 // No second create or restore banner after the explicitly saved document reloads.
 await reload();
 assert.equal(await restore().count(),0);
 assert.equal(await title.inputValue(),'fixture-draft 新文章');
 assert.equal(await pub.isChecked(),true);
 await openSettings();await pub.uncheck();await closeSettings();
 await title.fill('fixture-draft 新文章已修改');
 await localSaved();
 await page.keyboard.press('Control+s');
 await page.keyboard.press('Control+s');
 await poll(()=>articles.get(100).title==='fixture-draft 新文章已修改','existing save failed');
 assert.equal(writes(),saveCount+2);
 assert.equal(requests.at(-1).method,'PUT');
 assert.equal(requests.at(-1).data.is_public,false);
 assert.ok(page.url().endsWith('/md-files/100/edit'));
 // Save failure retains local work; successful retry may clear the draft.
 await body.fill('fixture-draft save failure body');
 failNextSave=true;
 await page.keyboard.press('Control+s');
 await poll(()=>requests.length===saveCount+3,'expected exactly one failed update');
 await page.waitForTimeout(700);
 await localSaved();
 assert.equal(await body.inputValue(),'fixture-draft save failure body');
 await page.keyboard.press('Control+s');
 await poll(()=>articles.get(100).content.includes('fixture-draft save failure body'),'retry did not save');
 // New draft for article 51 must not appear on article 52.
 await route('/md-files/51/edit');
 await body.fill('fixture-draft local article 51');
 await title.fill('fixture-draft 文章一');
 await localSaved();
 await route('/md-files/52/edit');
 assert.equal(await restore().count(),0);
 assert.equal(await title.inputValue(),'服务端文章二');
 assert.match(await body.inputValue(),/服务端正文二/);
 // A new server version appearing during editing must never be silently overwritten.
 await body.fill('fixture-draft concurrent edit of article 52');
 await localSaved();
 const newer52=seed(52,'服务端并发新版','# 服务端并发内容','remote52-newer');
 newer52.updated_at='2026-12-23T09:01:00Z';
 articles.set(52,newer52);
 const priorConcurrentSave=writes();
 await page.keyboard.press('Control+s');
 await wait(page.getByText('服务器版本已更新，本次没有覆盖。请先核对最新版本。',{exact:true}).filter({visible:true}));
 assert.equal(writes(),priorConcurrentSave);
 assert.equal(articles.get(52).content,newer52.content);
 await reload();await wait(discard());await discard().click();
 assert.match(await body.inputValue(),/服务端并发内容/);
 // Change fixture server article after the local draft was saved. Conflict is explicit.
 const row=seed(51,'服务端更新后标题','# 服务端外部更新','server-newer-marker');
 row.updated_at='2026-12-23T09:00:00Z';
 articles.set(51,row);
 await route('/md-files/51/edit');
 await wait(restore());
 assert.equal(await title.inputValue(),'服务端更新后标题');
 assert.match(await body.inputValue(),/服务端外部更新/);
 await wait(page.getByText(/服务器.*(?:更新|修改|变化)|(?:更新|修改|变化).*服务器/).first());
 const beforeConflict=writes();
 await restore().click();
 assert.equal(await body.inputValue(),'fixture-draft local article 51');
 assert.equal(writes(),beforeConflict);
 await page.keyboard.press('Control+s');
 await poll(()=>articles.get(51).content.includes('fixture-draft local article 51'),'restored edit save failed');
 assert.match(articles.get(51).content,/custom_marker:\s*server-newer-marker/,'external newer frontmatter not preserved');
 assert.equal(writes(),beforeConflict+1);

 // An immediate pagehide flushes edits even before the debounce and does not save server data.
 const beforeHide=writes();
 await body.fill('fixture-draft immediate visibility flush');
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
 assert.ok((await page.evaluate(()=>localStorage.getItem('eysnter:article-draft:v1:17:51'))||'').includes('immediate visibility flush'));
 assert.equal(writes(),beforeHide);
 // Protected articles must not leave plaintext in localStorage.
 await openSettings();await page.getByRole('checkbox',{name:'加密存储',exact:true}).check();await closeSettings();
 await body.fill('fixture-draft private plaintext');
 await page.waitForTimeout(800);
 assert.equal(await page.evaluate(()=>localStorage.getItem('eysnter:article-draft:v1:17:51')),null);
 await openSettings();await page.getByRole('checkbox',{name:'加密存储',exact:true}).uncheck();await closeSettings();
 // Discard local draft explicitly and retain server state.
 await body.fill('fixture-draft discarded article');
 await localSaved();await reload();await wait(discard());await discard().click();
 assert.match(await body.inputValue(),/fixture-draft local article 51/);
 await reload();assert.equal(await restore().count(),0);

 console.log('PASS Markdown, account/article drafts, create/edit save/retry, conflicts, encrypted and discard');
 // If storage metadata marks a legacy article as encrypted, an inconsistent
 // frontmatter flag must not enable browser plaintext caching.
 const legacy=seed(53,'存储加密文章','# 请勿缓存');
 legacy.encrypted=true;legacy.content=legacy.content.replace('custom_marker:', 'encrypted: false\ncustom_marker:');
 articles.set(53,legacy);
 await route('/md-files/53/edit');await body.fill('fixture-draft protected-by-storage');
 await poll(async()=>/加密/.test(await page.locator('[data-article-draft-status]').innerText()),'legacy storage-level encryption not respected');
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 assert.equal(await page.evaluate(()=>localStorage.getItem('eysnter:article-draft:v1:17:53')),null);
 // Enter through the actual SPA list link so the back entry is a same-document route.
 await page.goto(base+'/md-files');
 await page.locator('a[href="/md-files/51/edit"]').click();
 await wait(title);
 // Navigation guard: browser refresh and back must protect unsaved work.
 await title.fill('fixture-draft guard test');
 await localSaved();
 const here=page.url(),beforeDialogs=browserDialogs.length;
 dialogDecision='dismiss';
 await page.getByRole('button',{name:'返回',exact:true}).click();
 const guard=page.getByRole('dialog',{name:/离开文章编辑器/});await wait(guard);
 assert.equal(page.url(),here);
 await guard.getByRole('button',{name:'继续编辑',exact:true}).click();
 assert.equal(page.url(),here);
 // A sidebar link is also protected by the data-router blocker.
 let navArticle=page.locator('.sidebar-menu-item[href="/md-files"]').filter({visible:true}).first();
 if(!await navArticle.isVisible()){
   const contentGroup=page.getByRole('button',{name:'内容管理',exact:true});
   await contentGroup.click();
   navArticle=page.locator('.sidebar-menu-item[href="/md-files"]').filter({visible:true}).first();
 }
 await navArticle.click();
 await wait(guard);
 await guard.getByRole('button',{name:'继续编辑',exact:true}).click();
 assert.equal(page.url(),here);
 dialogDecision='dismiss';
 const refreshProbe=browserDialogs.length;
 await page.reload({timeout:6000}).catch(()=>{});
 assert.ok(browserDialogs.slice(refreshProbe).some(d=>d.type==='beforeunload'),'refresh did not guard unsaved draft');
 assert.equal(await title.inputValue(),'fixture-draft guard test');
 dialogDecision='accept';

 // Actual phone-width viewport retains draft controls and Markdown preview.
 const collapse=page.getByTitle('收起侧边栏',{exact:true});
 if(await collapse.isVisible())await collapse.click();
 await page.setViewportSize({width:390,height:844});
 await title.fill('fixture-draft 手机稿');
 await body.fill('## 手机端\n\n- 草稿测试');
 await localSaved();
 await page.getByRole('button',{name:'仅预览',exact:true}).click();
 await wait(preview.locator('h2',{hasText:'手机端'}));
 await page.getByRole('button',{name:'纯编辑',exact:true}).click();
 await wait(body);
 assert.equal(await title.inputValue(),'fixture-draft 手机稿');
 // Start from a completely fresh phone-width browser (no manually collapsed nav state).
 const phoneContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await phoneContext.route('**/*',fixtureRoute);
 const phone=await phoneContext.newPage();
 phone.on('pageerror',e=>errors.push(e.message));
 const beforePhone=writes();
 try{
   await phone.goto(base+'/md-files/new');
   const phoneTitle=phone.locator('#title');
   await phoneTitle.waitFor({state:'visible'});
   const editorMode=phone.getByRole('button',{name:'纯编辑',exact:true});
   assert.match(await editorMode.getAttribute('class'),/wc-tab-active/);
   await phoneTitle.click();
   await phoneTitle.fill('fixture-draft 390px fresh');
   await fillSource(phone,'# 手机标题');
   await phone.getByRole('button',{name:'仅预览',exact:true}).click();
   await phone.frameLocator('[data-article-studio-frame]').locator('[data-article-studio-body] h1',{hasText:'手机标题'}).waitFor({state:'visible'});
   await phone.screenshot({path:fileURLToPath(new URL('mobile.png',proofDir))});
   assert.equal(writes(),beforePhone);
 }finally{await phoneContext.close();}
 assert.deepEqual(requests.filter(x=>x.unexpected),[]);
 assert.deepEqual(errors,[]);
 console.log('PASS article editor draft: local-only autosave, reload restore/discard, account/article isolation, explicit conflict and newest metadata, Ctrl+S create/update idempotence, save failure retry, canonical ID, navigation/refresh guard, real Markdown safety and mobile.');
}finally{await browser.close();}
