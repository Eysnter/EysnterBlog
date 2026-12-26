import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

// Serve the REAL local app under a simulated hosted origin; intercept every request.
// The production/third-party websites never receive a request.
const local='http://127.0.0.1:15173', production='https://admin.eysnter.cn';
const baseConfig=await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json());
const browser=await chromium.launch({channel:'chrome',headless:true});
const results=[];
try {
 for(const layoutMode of ['cozy','paper-island']){
  const ctx=await browser.newContext({viewport:{width:1600,height:1000}});
  await ctx.route('**/*', async route=>{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(u.origin!==production) return route.abort();
   if(path.startsWith('/api/')){
    if(path.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'fixture-user'}});
    if(path.endsWith('/users/me'))return route.fulfill({json:{id:8,username:'test',is_superuser:true,is_active:true,email:'test@example.invalid'}});
    if(!['GET','HEAD','OPTIONS'].includes(req.method())) return route.fulfill({status:405,json:{detail:'blocked mutation'}});
    const settings={...baseConfig.appearance_settings,adminUi:{...baseConfig.appearance_settings?.adminUi,layoutMode}};
    if(path.endsWith('/site-config/public'))return route.fulfill({json:{...baseConfig,appearance_settings:settings}});
    if(path.endsWith('/site-config/appearance'))return route.fulfill({json:{settings}});
    if(path.endsWith('/comments'))return route.fulfill({json:{items:[{id:1,page_key:'post:example',page_title:'Fixture',nickname:'Test',content:'Fixture',status:'approved',created_at:'2026-01-01'}],counts:{total:1,approved:1,pending:0,hidden:0,guestbook:0,posts:1},page:1,total:1,total_pages:1,page_size:20}});
    return route.fulfill({json:{}});
   }
   if(!['GET','HEAD'].includes(req.method()))return route.abort();
   try{const res=await route.fetch({url:local+u.pathname+u.search});await route.fulfill({response:res})}catch{await route.abort()}
  });
  const page=await ctx.newPage();
  for(const path of ['/bills','/changelogs','/comments','/appearance']){
   await page.goto(production+path);
   await page.locator('a[target=_blank]').first().waitFor({timeout:20000});
   await page.waitForTimeout(350);
   const links=await page.locator('a[target=_blank]').evaluateAll(nodes=>nodes.map(n=>({text:(n.textContent||n.getAttribute('title')||'').trim(),href:n.href})).filter(n=>n.href.includes('13471')||n.href.startsWith('https://blog.eysnter.cn')));
   results.push({layoutMode,path,links});
  }
  await ctx.close();
 }
 console.log(JSON.stringify(results,null,2));
 assert.ok(results.every(row=>row.links.length>0));
 assert.ok(results.every(row=>row.links.every(link=>link.href.startsWith('https://blog.eysnter.cn'))),'hosted links point to visitor loopback');
} finally {await browser.close()}
