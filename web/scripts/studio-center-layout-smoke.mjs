import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Normal admin/public renderer entry points; all authenticated data is synthetic.
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471';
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
    try{return await route.fulfill({response:await route.fetch()})}catch{return route.abort().catch(()=>{})}
   }
  }
  if(method==='GET'&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path))return route.continue();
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
try{
 for(mode of ['list','grid']){
  await page.setViewportSize({width:1600,height:1000});await page.goto(admin+'/appearance?tab=widgets');
  await cards(mode+' default');
  for(const resolution of ['1366x768','2048x1152']){await page.getByLabel('预览视口尺寸').selectOption(resolution);await cards(mode+' '+resolution)}
  await page.getByRole('button',{name:'组件属性',exact:true}).click();await cards(mode+' inspector');
  await page.getByRole('button',{name:'关闭属性',exact:true}).click();
  await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await cards(mode+' fullscreen');
  await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'手机视图',exact:true}).click();await cards(mode+' mobile',true);
 }
 await page.setViewportSize({width:1600,height:1000});await page.goto(admin+'/appearance?tab=widgets');await page.getByRole('button',{name:'桌面视图',exact:true}).click();
 for(const scope of ['default','home','post','friends','circle','music','skills','dashboard']){
  await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption(scope);console.log(scope,await settle(scope));
 }
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('post');const a=await settle('post');
 articleWidth=560;lineHeight=2.15;await page.reload();await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('post');const b=await settle('post');
 assert.ok(b.article<a.article&&b.line!==a.line&&b.content>a.content,JSON.stringify({a,b}));
 assert.ok(reads>0);assert.deepEqual(writes,[]);assert.deepEqual(leaks,[]);
 console.log('PASS ten-card list/grid and pagination, exact height across all design scopes, responsive width and typography, zero writes/leaks');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}