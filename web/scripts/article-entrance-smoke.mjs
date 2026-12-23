import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {chromium} from '@playwright/test';
const live=process.argv.includes('--live'), base=live?'http://127.0.0.1:13471':'http://127.0.0.1:13479', api='http://127.0.0.1:18001';
const profile=await fetch(api+'/api/v1/site-config/public').then(r=>r.json());
const cfg=structuredClone(profile.appearance_settings??{});cfg.article??={};delete cfg.article.entranceMotion;
const saved=[];let fake,server,browser;
try{
 if(!live){
  fake=createServer(async(req,res)=>{
   try{const path=new URL(req.url,'http://127.0.0.1').pathname;
   if(req.method!=='GET') {res.writeHead(405).end();return}
   if(path==='/api/v1/site-config/public'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({...profile,appearance_settings:cfg}));return}
   if(!/^\/(?:public(?:\/|$)|articles(?:\/|$))/.test(path)){res.writeHead(404).end();return}
   const r=await fetch(api+path,{redirect:'error'});res.writeHead(r.status,{'Content-Type':r.headers.get('Content-Type')||'application/json'}).end(Buffer.from(await r.arrayBuffer()));
   }catch{res.writeHead(502).end()}
  });await new Promise((ok,err)=>{fake.once('error',err);fake.listen(13482,'127.0.0.1',ok)});
  server=spawn(process.execPath,['dist-article-entrance-v1/server/entry.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'13479',BLOG_API_ORIGIN:'http://127.0.0.1:13482',ASTRO_NODE_LOGGING:'disabled'},windowsHide:true,stdio:'ignore'});
  for(let i=0;i<35;i++){try{if((await fetch(base+'/')).ok)break}catch{}await new Promise(r=>setTimeout(r,300))}
 }
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 let admin;
 if(!live){
  admin=await browser.newPage({viewport:{width:1400,height:900}}); admin.on('pageerror',e=>console.log('ADMIN ERROR',e.message));
  await admin.route('**/api/v1/**',async route=>{
   const p=new URL(route.request().url()).pathname;
   const json=p.includes('/auth/refresh')?{access_token:'smoke-fixture-only'}:p.includes('/users/me')?{id:1,username:'fixture',is_superuser:true,is_active:true}:p.endsWith('/site-config/public')?{...profile,appearance_settings:cfg}:p.endsWith('/site-config/appearance')?{settings:cfg}:{};
   if(p.endsWith('/site-config/appearance')&&route.request().method()==='PUT'){const v=route.request().postDataJSON().settings.article.entranceMotion;assert.ok(['float','none'].includes(v));cfg.article.entranceMotion=v;saved.push(v);}
   await route.fulfill({json});
  });
  await admin.goto('http://127.0.0.1:15173/appearance?tab=article',{waitUntil:'domcontentloaded'});
  const floatBtn=admin.getByRole('button',{name:/浮幕入场/});try{await floatBtn.waitFor({timeout:10000});}catch(e){console.log('ADMIN UI',admin.url(),(await admin.locator('body').innerText()).slice(0,850));throw e;}assert.equal(await floatBtn.getAttribute('aria-pressed'),'true');
 }
 async function mode(v){
  const b=admin.getByRole('button',{name:v==='float'?/浮幕入场/:/无动画.*文章和侧栏/});await b.click();
  const req=admin.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));await admin.getByRole('button',{name:'保存配置',exact:true}).click();await req;
  await admin.reload({waitUntil:'domcontentloaded'});assert.equal(await b.getAttribute('aria-pressed'),'true');
 }
 async function nav({name,mode='float',mobile=false,reduced=false,interrupt=false,testHistory=false}){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,reducedMotion:reduced?'reduce':'no-preference'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.swup?.hooks);
  const link=page.locator('#post-list .m3-blog-postcard__title').nth(4);const target=await link.getAttribute('href');
  await link.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await page.waitForTimeout(250);
  const source=await page.evaluate(()=>scrollY);assert.ok(source>200);
  await page.evaluate(interrupt=>{
   const f={samples:[],effect:null,active:true};window.floatProbe=f;
   const sample=()=>{if(!f.active)return;const main=document.querySelector('#swup-container');if(main?.dataset.currentPage==='post')f.samples.push({y:Math.round(scrollY),t:Math.round(performance.now()),wrong:[...document.querySelectorAll('[data-sidebar-pages]')].filter(e=>{const p=e.dataset.sidebarPages.split(',').filter(Boolean);return (p.length===0||p.includes('post'))===e.classList.contains('hidden')}).length});requestAnimationFrame(sample)};requestAnimationFrame(sample);
   document.addEventListener('swup:content:replace',()=>{
    const main=document.querySelector('#swup-container');if(main?.dataset.currentPage!=='post')return;
    const grid=document.querySelector('#main-grid'),anim=grid.getAnimations().find(a=>a.effect?.getKeyframes().some(k=>String(k.transform).includes('112px')));
    f.commitY=Math.round(scrollY);f.t=performance.now();f.mode=main.dataset.articleEntrance;
    if(anim){const s=anim.effect.getTiming();f.effect={duration:s.duration,delay:s.delay,easing:s.easing};
     if(interrupt){window.dispatchEvent(new WheelEvent('wheel',{deltaY:10}));f.cancelled=!grid.getAnimations().includes(anim);}
    }
   });
  },interrupt);
  await link.click({force:true});await page.waitForFunction(()=>window.floatProbe?.mode);
  await page.waitForTimeout(1550);
  const result=await page.evaluate(()=>{const p=window.floatProbe;p.active=false;return {mode:p.mode,effect:p.effect,commitY:p.commitY,firstY:p.samples[0]?.y,lastY:Math.round(scrollY),maxY:Math.max(0,...p.samples.map(s=>s.y)),wrong:p.samples.filter(x=>x.wrong).length,cancelled:p.cancelled};});
  assert.equal(result.mode,mode);assert.equal(result.commitY,0);assert.equal(result.wrong,0);
  if(mode==='float'&&!mobile&&!reduced){assert.equal(result.effect?.duration,1050);assert.equal(result.effect?.delay,140);if(interrupt)assert.equal(result.cancelled,true);}
  else{assert.equal(result.effect,null);assert.equal(result.maxY,0);}
  if(testHistory){
   const heading=await page.evaluate(()=>[...document.querySelectorAll('.prose :is(h2,h3)[id]')].find(h=>h.getBoundingClientRect().top+scrollY>1100)?.id);
   await page.goBack({waitUntil:'commit'});await page.waitForFunction(()=>document.querySelector('#swup-container')?.dataset.currentPage==='home');await page.waitForTimeout(500);
   result.restored=await page.evaluate(()=>Math.round(scrollY));assert.ok(Math.abs(result.restored-source)<=4,'back '+JSON.stringify({result,source}));
   if(live&&heading){const u=new URL(target,base);u.hash=heading;await link.evaluate((a,v)=>{a.href=v},u.href);await link.click({force:true});await page.waitForFunction(id=>{const h=document.getElementById(id);return h&&decodeURIComponent(location.hash.slice(1))===id&&Math.abs(h.getBoundingClientRect().top)<180},heading,{timeout:20000});assert.equal(await page.evaluate(()=>document.querySelector('#main-grid').getAnimations().some(a=>a.effect?.getKeyframes().some(k=>String(k.transform).includes('112px')))),false);result.anchorPreserved=true;}
  }
  console.log(JSON.stringify({name,target,source,...result,errors}));assert.equal(errors.length,0);await page.close();
 }
 const realMode=profile.appearance_settings?.article?.entranceMotion==='none'?'none':'float';
 await nav({name:live?'real-desktop':'unset-default',mode:live?realMode:'float',testHistory:true});
 if(!live){await mode('none');await nav({name:'saved-none',mode:'none',testHistory:true});await mode('float');await nav({name:'saved-float-interruption',interrupt:true});assert.deepEqual(saved,['none','float']);console.log('Admin save/reload round-trip passed for both modes (mock writes).');}
 await nav({name:'mobile',mobile:true,mode:live?realMode:'float'});await nav({name:'reduced-motion',reduced:true,mode:live?realMode:'float'});
}finally{await browser?.close();server?.kill();fake?.closeAllConnections();fake?.close();}
