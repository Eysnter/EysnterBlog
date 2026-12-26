import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {fillSource} from './article-source-driver.mjs';
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471';
const publicConfig=await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json());
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage();
 const writes=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
  if(u.origin===front){const h=await req.allHeaders();assert.equal(h.authorization,undefined);assert.equal(h.cookie,undefined);
   if(path.startsWith('/_appearance-preview')){if(method==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});assert.equal(method,'POST');assert.ok(!JSON.stringify(req.postDataJSON()).includes('中文 Heading'));return route.fulfill({response:await route.fetch()});}
   if(method==='GET'&&(/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path)||path.startsWith('/_workbench-frame')))return route.continue();
   return route.abort();
  }
  if(u.origin!==admin)return route.abort();
  if(!path.startsWith('/api/'))return route.continue();
  let data={};
  if(path.endsWith('/site-config/public'))data=publicConfig;
  else if(path.endsWith('/site-config/appearance'))data={settings:publicConfig.appearance_settings};
  else if(path.endsWith('/auth/refresh'))data={access_token:'fixture'};
  else if(path==='/api/v1/md-files'&&method==='GET')data={files:[],total:0};
  else if(path.endsWith('/users/me'))data={id:17,username:'fixture',is_superuser:true,is_active:true};
  else if(!['GET','HEAD','OPTIONS'].includes(method)){writes.push(method+' '+path);return route.fulfill({status:405,json:{}});}
  return route.fulfill({json:data});
 });
 await p.goto(admin+'/md-files/new');await p.locator('#title').waitFor({timeout:20000});
 await p.locator('#title').fill('不计入正文的标题');
 const editor=p.locator('[data-article-workbench]');
 const frame=p.locator('.article-studio-preview iframe').first().contentFrame();
 const waitStats=async(body,characters,minutes)=>{
  await fillSource(p,body);
  await p.locator(`[data-article-source-count="${characters}"]`).waitFor({timeout:15000});
  await p.locator(`[data-article-read-minutes="${minutes}"]`).waitFor();
  await frame.locator('[data-article-studio-words]').filter({hasText:new RegExp(`\\b${characters} 字符`)}).waitFor({timeout:25000});
  await frame.locator('[data-article-studio-read]').filter({hasText:new RegExp(`\\b${minutes} 分钟`)}).waitFor();
  assert.equal(await editor.getAttribute('data-view-mode'),'split');
 };
 await waitStats('# 中文 Heading\n\n**加粗** `const x = 1;`\n\n😀 终',29,1);
 await waitStats('中文\n'+'字'.repeat(249),251,2);
 // Unsaved route changes must be explicit and retain the local draft.
 const list=p.locator('a[href="/md-files"]').first();await list.waitFor({state:'visible'});await list.click();
 const guard=p.getByRole('dialog',{name:'离开文章编辑器？'});await guard.waitFor({state:'visible'});await guard.getByRole('button',{name:'继续编辑',exact:true}).click();
 assert.ok(p.url().endsWith('/md-files/new'));await p.locator('[data-article-source-count="251"]').waitFor();
 await list.click();await guard.waitFor({state:'visible'});await guard.getByRole('button',{name:'离开编辑器',exact:true}).click();await p.waitForURL(admin+'/md-files');
 await p.goto(admin+'/md-files/new');const restore=p.getByRole('button',{name:'恢复本机草稿',exact:true});await restore.waitFor({timeout:15000});await restore.click();await p.locator('[data-article-source-count="251"]').waitFor();
 assert.equal(writes.length,0);assert.equal(errors.length,0);
 console.log(JSON.stringify({mixedSource:29,minutes:1,longSource:251,longMinutes:2,writes,errors}));
}finally{await browser.close();}