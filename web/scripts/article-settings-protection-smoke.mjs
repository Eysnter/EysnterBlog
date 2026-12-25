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
const publicConfig={site_name:'Synthetic Blog',appearance_settings:{}};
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
     return route.fulfill({status:503,json:{detail:"isolated static fallback"}});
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
try {
 await page.goto(base+'/md-files/51/edit');
 await page.locator('#title').waitFor({state:'visible'});
 await page.getByRole('button',{name:'保存文章',exact:true}).waitFor();
 const marker='synthetic-pending-encryption-fixture';
 await fillSource(page,marker);
 const key='eysnter:article-draft:v1:17:51';
 await page.waitForFunction(([key,marker])=>localStorage.getItem(key)?.includes(marker),[key,marker],{timeout:8000});
 await page.getByRole('button',{name:'文章设置',exact:true}).click();
 await page.getByRole('button',{name:'高级设置',exact:true}).click();
 await page.getByRole('checkbox',{name:'加密存储',exact:true}).check();
 await page.waitForFunction(key=>localStorage.getItem(key)===null,key);
 await page.waitForTimeout(850);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
 assert.equal(requests.length,0);
 await page.keyboard.press('Control+s');
 await page.waitForTimeout(250);
 assert.equal(requests.length,0);
 await page.getByRole('button',{name:'取消',exact:true}).click();
 await page.waitForFunction(([key,marker])=>localStorage.getItem(key)?.includes(marker),[key,marker],{timeout:8000});
 assert.equal(await page.locator('#aw-article-settings').isVisible(),false);
 const font=page.getByRole('slider',{name:'编辑字号'});
 const fontStyle=()=>page.locator('.article-markdown-source-editor .cm-editor').evaluate(el=>getComputedStyle(el).fontSize);
 assert.equal(await fontStyle(),'15px');
 const previewBody=page.frameLocator('[data-article-studio-frame]').locator('[data-article-studio-body]');
 await previewBody.waitFor({state:'visible',timeout:15000}); const previewFont=await previewBody.evaluate(el=>getComputedStyle(el).fontSize);
 await font.fill('22');
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('.article-markdown-source-editor .cm-editor')).fontSize==='22px');
 assert.equal(await page.evaluate(()=>localStorage.getItem('eysnter:article-editor-font:v1')),'22');
 assert.equal(await previewBody.evaluate(el=>getComputedStyle(el).fontSize),previewFont);
 assert.equal(requests.length,0);
 await page.reload();
 await page.locator('#title').waitFor({state:'visible'});
 assert.equal(await fontStyle(),'22px');
 console.log(JSON.stringify({pendingEncryption:'removed cache immediately; held until cancel',ctrlSWhileDrawer:'no API writes',sourceFont:'15px -> 22px -> persisted reload',previewFontUnchanged:previewFont,writeCount:requests.length}));
} finally {await browser.close();}