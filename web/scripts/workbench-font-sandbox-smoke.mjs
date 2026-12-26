import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {fillSource} from './article-source-driver.mjs';
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471';
const candidate=process.env.WORKBENCH_FRONT_CANDIDATE||front;
const publicConfig=await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json());
const fixture={...publicConfig,appearance_settings:{...publicConfig.appearance_settings,fonts:{...publicConfig.appearance_settings?.fonts,cjkPreset:'noto-sans-sc'}}};
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage();
 const writes=[],errors=[],fontRequests=[],fontFailures=[],crossOrigin=[];
 p.on('pageerror',e=>errors.push(e.message)); p.on('console',m=>{if(m.type()==='error')console.log('browser error:',m.text())}); p.on('requestfailed',r=>{if(r.resourceType()==='stylesheet')console.log('stylesheet failure',r.url(),r.failure()?.errorText)}); p.on('response',r=>{if(r.url().includes('workbench-site-theme'))console.log('theme response',r.status(),r.url())});
 p.on('requestfailed',r=>{if(r.resourceType()==='font')fontFailures.push(r.url()+': '+r.failure()?.errorText)});
 p.on('response',async r=>{if(r.request().resourceType()==='font'&&r.url().startsWith(front)){fontRequests.push({url:r.url(),status:r.status(),cors:(await r.allHeaders())['access-control-allow-origin']});}});
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
  if(u.origin===front){const headers=await req.allHeaders();assert.equal(headers.authorization,undefined);assert.equal(headers.cookie,undefined);if(path.startsWith('/_appearance-preview')){
    if(method==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
    assert.equal(method,'POST');assert.ok(!JSON.stringify(req.postDataJSON()).includes('隔离测试正文'));return route.fulfill({response:await route.fetch({url:candidate+path})});
   }
   if(['GET','HEAD'].includes(method)&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path))return route.fulfill({response:await route.fetch({url:candidate+path})});
   return route.abort();
  }
  if(u.origin!==admin){if(req.resourceType()==='font')crossOrigin.push(req.url());return route.abort();}
  if(!path.startsWith('/api/'))return route.continue();
  let data={};
  if(path.endsWith('/site-config/public'))data=fixture;
  else if(path.endsWith('/site-config/appearance'))data={settings:fixture.appearance_settings};
  else if(path.endsWith('/auth/refresh'))data={access_token:'fixture'};
  else if(path.endsWith('/users/me'))data={id:17,username:'fixture',is_superuser:true,is_active:true};
  else if(!['GET','HEAD','OPTIONS'].includes(method)){writes.push(method+' '+path);return route.fulfill({status:405,json:{}});}
  return route.fulfill({json:data});
 });
 await p.goto(admin+'/md-files/new');
 await p.locator('#title').waitFor({timeout:20000});
 await p.locator('#title').fill('预览字体隔离验证');
 await fillSource(p,'# 测试标题\n\n隔离测试正文，中文字体应该真实载入。');
 const iframe=p.locator('.article-studio-preview iframe').first();
 await iframe.waitFor({timeout:20000});
 const frame=iframe.contentFrame();
 await frame.locator('[data-article-studio-body]').waitFor({timeout:30000});
 await frame.locator('[data-article-studio-body]').getByText('隔离测试正文，中文字体应该真实载入。',{exact:true}).waitFor({timeout:30000});
 const body=frame.locator('[data-article-studio-body]');
 // The frame can report ready before a linked stylesheet's font faces arrive.
 // Wait for the browser's actual FontFaceSet to contain a loaded Noto face.
 let result;
 for(let i=0;i<60;i++){
  result=await body.evaluate(e=>({family:getComputedStyle(e).fontFamily,fonts:[...e.ownerDocument.fonts].filter(f=>f.family.includes('Noto Sans SC')).map(f=>({family:f.family,status:f.status,weight:f.weight}))}));
  if(result.fonts.some(f=>f.status==='loaded')&&fontRequests.some(r=>r.url.includes('/fonts/workbench/compiled/noto-sans-sc-')))break;
  await p.waitForTimeout(250);
 }
 if(!result.fonts.some(f=>f.status==='loaded'))console.log('No font diagnostic:',await body.evaluate(e=>({links:[...e.ownerDocument.querySelectorAll('link')].map(x=>x.outerHTML),styles:[...e.ownerDocument.styleSheets].map(x=>x.href),origin:e.ownerDocument.location.origin})),fontRequests,fontFailures,await p.locator('.article-studio-preview').getAttribute('data-article-studio-template'));
 assert.ok(result.fonts.some(f=>f.status==='loaded'),'Noto Sans SC did not load '+JSON.stringify(result)); assert.ok(fontRequests.some(r=>r.url.includes('/fonts/workbench/compiled/noto-sans-sc-')&&r.status===200&&r.cors==='*'),'missing scoped public Noto font '+JSON.stringify(fontRequests));
 assert.equal(fontFailures.filter(x=>x.includes('noto-sans-sc')).length,0,JSON.stringify(fontFailures));
 const sandbox=await iframe.getAttribute('sandbox');assert.ok(sandbox!==null&&!sandbox.includes('allow-same-origin'),'opaque iframe sandbox was weakened');
 assert.equal(writes.length,0,JSON.stringify(writes));assert.equal(errors.length,0,JSON.stringify(errors));
 console.log(JSON.stringify({candidate,result,fontRequests,fontFailures,crossOrigin,sandbox,writes,errors},null,2));
}finally{await browser.close();}