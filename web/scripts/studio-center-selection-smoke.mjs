import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Normal admin/public renderer entry points; all authenticated data is synthetic.
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471';
const renderer=process.env.STUDIO_FIXTURE_FRONT||front;
const token='center-layout-test-only';
let mode='list',articleWidth=820,lineHeight=1.6,reads=0;
const writes=[],leaks=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1000}});
await context.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),method=req.method(),path=u.pathname;
 if(u.origin===front){
  const headers=await req.allHeaders();
  if(headers.cookie||headers.authorization||req.url().includes(token))leaks.push(path);
  if(path.startsWith('/_appearance-preview')){
   if(method==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
   if(method==='POST'){
    reads++;assert.equal(req.postDataJSON().purpose,'design');
    try{return await route.fulfill({response:await route.fetch({url:renderer+u.pathname+u.search})})}catch{return route.abort().catch(()=>{})}
   }
  }
  if(method==='GET'&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path))return renderer===front?route.continue():route.fulfill({response:await route.fetch({url:renderer+u.pathname+u.search})});
  return route.abort();
 }
 if(u.origin!==admin)return route.abort();
 if(!path.includes('/api/v1/'))return method==='GET'?route.continue():route.abort();
 if(path.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:token}});
 if(method!=='GET'){writes.push(method+' '+path);return route.fulfill({status:405,json:{}})}
 const settings={layout:{listMode:mode,cardWidth:'compact',coverPosition:'right',articleMaxWidth:articleWidth},fonts:{articleLineHeight:lineHeight},sidebar:{enable:true,arrangement:'dual'},pageWidgets:{home:{left:[{id:'profile',slot:'top'}],right:[{id:'tags',slot:'top'}]}}};
 return route.fulfill({json:path.endsWith('/users/me')?{id:17,username:'fixture',is_superuser:true,is_active:true}:path.endsWith('/site-config/appearance')?{settings}:{}});
});
const page=await context.newPage();
const outer=()=>page.locator('iframe.wsp-live-center');
const inside=()=>outer().contentFrame();
async function settle(scope){
 await page.locator(`.wsp-page-content[data-preview-scope="${scope}"][data-preview-status="ready"]`).waitFor({timeout:30000});
 await inside().locator('#swup-container').waitFor({state:'attached',timeout:30000});
 let m;
 for(let i=0;i<150;i++){
  m=await inside().locator('#swup-container').evaluate(root=>({h:innerHeight,content:Math.max(root.scrollHeight,root.getBoundingClientRect().height),width:innerWidth,article:document.querySelector('.prose')?.getBoundingClientRect().width??0,line:document.querySelector('.prose')?getComputedStyle(document.querySelector('.prose')).lineHeight:'',scripts:document.scripts.length,nonce:!!document.scripts[0]?.nonce,shim:document.scripts[0]?.textContent.includes('studio:center-height'),purpose:document.documentElement.dataset.appearancePreviewPurpose}));
  if(m.purpose==='design'&&m.content>0&&Math.abs(m.h-m.content)<=3&&m.scripts===1)break;
  await page.waitForTimeout(150);
 }
 assert.equal(await outer().getAttribute('sandbox'),'allow-scripts');
 assert.ok(await outer().evaluate(e=>e.hasAttribute('credentialless')));
 assert.ok(m.nonce&&m.shim&&m.scripts===1&&Math.abs(m.h-m.content)<=3,JSON.stringify({scope,m}));
 return m;
}
async function cards(label,mobile=false){
 const m=await settle('home');
 const data=await inside().locator('#post-list').evaluate(list=>{
  const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right}};
  const cards=[...list.querySelectorAll('.m3-blog-postcard')].map(el=>({card:box(el),cover:el.querySelector('.m3-blog-postcard__cover')?box(el.querySelector('.m3-blog-postcard__cover')):null}));
  const nav=document.querySelector('[class*="pagination"],nav[aria-label*="pagination" i]');
  let overlap=0;
  for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){
   const a=cards[i].card,b=cards[j].card;if(a.x<b.right-1&&b.x<a.right-1&&a.y<b.bottom-1&&b.y<a.bottom-1)overlap++;
  }
  const style=getComputedStyle(list);
  return {count:cards.length,first:cards[0],last:Math.max(...cards.map(c=>c.card.bottom)),display:style.display,rows:style.gridAutoRows,list:box(list),nav:nav?box(nav):null,overlap};
 });
 assert.equal(data.count,10);assert.equal(data.overlap,0);
 assert.ok(data.nav&&data.nav.y>=data.last-1&&data.list.bottom>=data.last-1,JSON.stringify({label,data}));
 const ratio=data.first.cover.w/data.first.card.w;
 if(mobile){assert.equal(data.display,'flex');assert.ok(ratio>.8)}
 else if(data.display==='flex'){assert.ok(ratio<.35)}
 else{assert.equal(data.rows,'auto');assert.ok(ratio>.75)}
 console.log(label,JSON.stringify({width:m.width,height:m.h,content:m.content,display:data.display,coverRatio:ratio,overlap:data.overlap,paginationY:data.nav.y}));
}
try {
 await page.goto(admin+'/appearance?tab=widgets');await settle('home');
 const cards=()=>inside().locator('[data-center-card="home-post-card"][data-center-card-instance]');
 const current=()=>inside().locator('[data-studio-center-selected]');
 const wait=async(fn)=>{for(let i=0;i<120;i++){try{if(await fn())return}catch{}await page.waitForTimeout(150)}throw Error('condition not met')};
 await wait(async()=>await outer().getAttribute('data-center-measured')==='true'&&await cards().first().getAttribute('aria-pressed')==='false');assert.equal(await cards().count(),10);assert.equal(await current().count(),0);
 const before=reads,first=await cards().nth(0).getAttribute('data-center-card-instance'),second=await cards().nth(1).getAttribute('data-center-card-instance');
 await cards().nth(0).click();await wait(async()=>await current().count()===1&&await current().first().getAttribute('data-center-card-instance')===first);
 await page.mouse.move(2,2);await page.waitForTimeout(500);assert.equal(await current().count(),1);
 assert.equal(await current().first().evaluate(e=>getComputedStyle(e).outlineStyle),'solid');assert.ok(await current().first().evaluate(e=>parseFloat(getComputedStyle(e).outlineWidth)>0.5));
 console.log('First selected after pointer leaves; independent stable instance',first,'additional preview POSTs',reads-before);
 await cards().nth(1).click();await wait(async()=>await current().count()===1&&await current().first().getAttribute('data-center-card-instance')===second);assert.equal(await cards().nth(0).getAttribute('aria-pressed'),'false');console.log('Neighbor selection moved correctly');
 await page.locator('.ws-center-bg select').first().selectOption('home-post-card');await wait(async()=>await current().count()===10);console.log('Type selection outlines all 10 cards');
 await cards().nth(1).click();await wait(async()=>await current().count()===1);await page.locator('.ws-center-bg .wbg-modes button').nth(1).click();await settle('home');await wait(async()=>await inside().locator('html.dark').count()===1&&await current().count()===1&&await current().first().getAttribute('data-center-card-instance')===second);console.log('Selection survives dark-mode actual SSR replacement');
 await page.setViewportSize({width:390,height:844});await wait(async()=>await page.locator('.ws-devices button').last().getAttribute('aria-pressed')==='true');await settle('home');await wait(async()=>await current().count()===1&&await current().first().getAttribute('data-center-card-instance')===second);console.log('Selection survives mobile size');
 if(!await page.locator('.ws-center-bg select').first().isVisible())await page.locator('.ws-context-toggle').first().click();await page.locator('.ws-center-bg select').first().selectOption('');await wait(async()=>await current().count()===0);console.log('Explicit clear removes all outlines; no writes/leaks');assert.deepEqual(writes,[]);assert.deepEqual(leaks,[]);
} finally { await browser.close() }