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
let aiCalls=0;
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
 if(path==='/api/v1/ai/completion'&&method==='POST'){aiCalls++;assert.ok(req.postDataJSON().prompt.includes('仅隔离验证'));return route.fulfill({json:{provider:'fixture',model:'fixture',text:'标题: 模拟生成标题\n描述: 模拟生成摘要\n一级分类: 测试\n二级分类: 样例\n标签: alpha,beta,gamma\n文件名: mock-meta'}})}
 if(path.endsWith('/site-config/public')){result=publicConfig;}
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

const metrics = [];
try {
 for(const [width,height,mobile] of [[1600,900,false],[390,844,true]]) {
   const ctx = mobile ? await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true}) : context;
   if(mobile) await ctx.route('**/*',fixtureRoute);
   const p = mobile ? await ctx.newPage() : page; p.on('console',m=>{if(m.type()==='error') console.log('console error',m.text())}); p.on('response',r=>{if(r.status()>=400)console.log('response',r.status(),r.url())}); p.on('requestfailed',r=>console.log('failed',r.url(),r.failure()?.errorText));
   await p.setViewportSize({width,height});
   await p.goto(base+'/md-files/new');
   await p.locator('#title').waitFor({state:'visible',timeout:15000}).catch(async error=>{console.log('page failure',p.url(),(await p.locator('body').innerText()).slice(0,500),errors);throw error});
   // This isolates the article stylesheet from evolving shared theme preference UI.
   await p.evaluate(()=>document.documentElement.setAttribute('data-admin-style','paper-island'));
   const editor=p.locator('.article-workbench');
   const palette=await editor.evaluate(el=>getComputedStyle(el).getPropertyValue('--aw-paper').trim());
   assert.ok(palette,'paper tokens absent');
   const settings=p.getByRole('button',{name:'文章设置',exact:true});
   await settings.click();
   const dialog=p.locator('#aw-article-settings');
   await dialog.waitFor({state:'visible'});
   await p.waitForTimeout(350); const box=await dialog.boundingBox(); console.log('settings geometry', width, height, box);
   assert.ok(box.x>=-1&&box.x+box.width<=width+1&&box.y>=-1&&box.y+box.height<=height+1,'settings overflow');
   await dialog.getByRole('button',{name:'发布设置',exact:true}).click();
   await dialog.getByRole('button',{name:'关闭文章设置',exact:true}).click();
   await dialog.waitFor({state:'hidden'});
   if(!mobile) {
      await p.getByRole('button',{name:'全屏写作',exact:true}).click();
      assert.equal(await editor.getAttribute('data-fullscreen'),'true');
      await p.getByRole('button',{name:'纯编辑',exact:true}).click();
      await p.getByRole('button',{name:'文章目录开关',exact:true}).click();
      await p.locator('.aw-source-toc').waitFor();
      await p.getByRole('button',{name:'文章目录开关',exact:true}).click();
      await p.getByRole('button',{name:'仅预览',exact:true}).click();
      await p.getByRole('slider',{name:'预览宽度',exact:true}).waitFor();
      await p.locator('.article-studio-preview iframe').waitFor();
   }
   metrics.push({mobile,palette,settings:box});
   if(mobile) await ctx.close();
 }
 assert.equal(requests.length,0,'no writes');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify(metrics));
} finally {await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}
