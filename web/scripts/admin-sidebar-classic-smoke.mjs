
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.ADMIN_SIDEBAR_URL||'http://127.0.0.1:15173';
const groups={
 '总览':['/dashboard','/visitors','/live-logs','/profile'],
 '内容管理':['/md-files','/archives','/moments','/links','/resource-links','/timelines','/skills','/projects'],
 '兴趣收藏':['/anime-watchlist','/albums','/music','/games','/sponsors'],
 '博客个性化':['/appearance?tab=theme','/appearance?tab=layout','/appearance?tab=widgets','/appearance?tab=article','/appearance?tab=manage'],
 '系统':['/users','/scheduled-tasks','/about-files','/admin-style','/site-config','/admin']
};
const expected=Object.keys(groups),all=Object.values(groups).flat();
const navKey='eysnter:admin-nav:classic-expanded:v1';
const groupKey='eysnter-sidebar-classic-collapsed-groups-v1';
const oldNav='eysnter:admin-nav:expanded:v1';
const oldGroup='eysnter-sidebar-collapsed-groups-v1';
const errors=[],mutations=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const fixture={id:51,title:'示例文章',description:'示例描述',content:'---\ntitle: 示例文章\n---\n## 内容\n正文',is_public:false,original_filename:'fixture.md',etag:'fixture',created_at:'2026-12-20T01:02:03Z',updated_at:'2026-12-20T01:02:03Z',owner_id:17,word_count:4,pinned:false,encrypted:false};
async function makeContext({isSuperuser=true,viewport={width:1440,height:900},mobile=false}={}){
  const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile});
  // Legacy collapsed values must not force the restored menu to remain collapsed.
  await ctx.addInitScript(({oldNav,oldGroup,groups})=>{
    if(localStorage.getItem(oldNav)===null)localStorage.setItem(oldNav,'0');
    if(localStorage.getItem(oldGroup)===null)localStorage.setItem(oldGroup,JSON.stringify(Object.fromEntries(groups.map(x=>[x,true]))));
  },{oldNav,oldGroup,groups:expected});
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),path=u.pathname.replace(/\/$/,'')||'/',method=req.method();
    if(u.origin!==base)return route.abort();
    if(!path.startsWith('/api/')){
      if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.abort();}
      return route.continue();
    }
    let data={};
    if(path.endsWith('/auth/refresh'))data={access_token:'isolated-classic-sidebar-fixture'};
    else if(path.endsWith('/users/me'))data={id:17,username:'fixture',email:'fixture@example.invalid',is_superuser:isSuperuser,is_active:true};
    else if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.fulfill({status:405,json:{detail:'test fixture denies writes'}});}
    else if(path.endsWith('/md-files/51/content')||path.endsWith('/md-files/51'))data=fixture;
    else if(path.endsWith('/md-files'))data={files:[fixture],total:1};
    else if(path.endsWith('/site-config/appearance'))data={settings:{}};
    else if(path.endsWith('/diaries'))data={diaries:[],total:0};
    else if(path.endsWith('/links')||path.endsWith('/skills')||path.endsWith('/projects')||path.endsWith('/timelines'))data=[];
    else if(path.endsWith('/archives'))data={archives:[],items:[],total:0};
    else if(path.endsWith('/resource-links')||path.endsWith('/moments')||path.endsWith('/anime-watchlist'))data={items:[],total:0,pages:1};
    return route.fulfill({json:data});
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  return {ctx,page};
}
function controls(page){
  const sidebar=page.locator('.sidebar-glass');
  const trigger=name=>sidebar.getByRole('button',{name,exact:true}).and(sidebar.locator('.sidebar-group-toggle'));
  const link=href=>sidebar.locator('.sidebar-menu-item[href="'+href+'"]');
  const links=sidebar.locator('.sidebar-menu-item');
  const toggle=page.getByTitle(/^(展开|收起)侧边栏$/);
  return {sidebar,trigger,link,links,toggle};
}
const wait=async locator=>{await locator.waitFor({state:'visible',timeout:15000});assert.ok(await locator.isVisible());};
const poll=async(fn,msg,ms=12000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await new Promise(r=>setTimeout(r,100));}throw Error(msg+' (last='+last+')');};
const paths=async(locator)=>locator.evaluateAll(els=>els.map(e=>e.getAttribute('href')));
async function goto(page,path){await page.goto(base+path);await wait(controls(page).sidebar);}
async function expanded(page,names){
 const {sidebar,trigger}=controls(page);
 await poll(async()=>sidebar.locator('.sidebar-group-toggle').count().then(n=>n===names.length),'classic sidebar group count');
 assert.deepEqual(await sidebar.locator('.sidebar-group-toggle').evaluateAll(els=>els.map(e=>e.textContent.trim())),names);
 for(const name of names)assert.equal(await trigger(name).getAttribute('aria-expanded'),'true',name+' should expand by default');
}
async function active(page,href){
 const m=controls(page),l=m.link(href);
 await wait(l);
 assert.match(await l.getAttribute('class'),/\bactive\b/);
 assert.equal(await m.sidebar.locator('.sidebar-menu-item.active').count(),1);
}
try{
 const {ctx,page}=await makeContext();
 try{
  await goto(page,'/md-files');
  const {sidebar,trigger,link,links,toggle}=controls(page);
  await expanded(page,expected);
  await poll(async()=>await links.count()===28,'all 28 original entries available');
  assert.deepEqual(await paths(links),all);
  assert.equal(await sidebar.locator('.nav-group-trigger').count(),0,'rejected six-group redesign should no longer exist');
  assert.match(await sidebar.getAttribute('class'),/\bexpanded\b/);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),oldNav),'0');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),navKey),null,'old nav preference should not become new preference implicitly');
  // Original disclosures remain manually controllable and persist under the new classic key.
  await trigger('系统').click();
  assert.equal(await trigger('系统').getAttribute('aria-expanded'),'false');
  assert.ok(await page.evaluate(k=>Boolean(localStorage.getItem(k)),groupKey));
  await page.reload();
  await wait(trigger('系统'));
  assert.equal(await trigger('系统').getAttribute('aria-expanded'),'false');
  await trigger('系统').focus();
  await page.keyboard.press('Enter');
  await expanded(page,expected);
  // Classic collapse retains flat individual destinations, no category flyouts.
  await toggle.click();
  await poll(async()=>/\bcollapsed\b/.test(await sidebar.getAttribute('class')),'classic icon rail collapsed');
  assert.deepEqual(await paths(links),all);
  assert.equal(await sidebar.locator('.sidebar-group-toggle').count(),0);
  assert.equal(await page.locator('.nav-flyout').count(),0);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),navKey),'0');
  await page.reload();
  await poll(async()=>await links.count()===28,'flat nav persists via reload');
  assert.match(await sidebar.getAttribute('class'),/\bcollapsed\b/);
  await link('/profile').scrollIntoViewIfNeeded();
  await link('/profile').click();
  await poll(()=>page.url().endsWith('/profile'),'classic flat link navigation');
  await active(page,'/profile');
  // Flat rail remains scrollable in short desktop windows.
  await page.setViewportSize({width:900,height:330});
  await link('/admin').scrollIntoViewIfNeeded();
  const lb=await link('/admin').boundingBox(),sb=await sidebar.boundingBox();
  assert.ok(lb&&sb&&lb.y>=sb.y&&lb.y+lb.height<=sb.y+sb.height+2,'last flat destination not reachable on short screen');
  await page.setViewportSize({width:1440,height:900});
  await toggle.click();
  await expanded(page,expected);
  await page.reload();
  await expanded(page,expected);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),navKey),'1');
  // Active original child and legacy aliases stay correct.
  for(const [url,href] of [
    ['/md-files/new','/md-files'],['/md-files/51/edit','/md-files'],['/diaries/new','/moments'],
    ['/appearance?tab=sidebar','/appearance?tab=layout'],['/appearance?tab=fonts','/appearance?tab=article'],
    ['/appearance?tab=extras','/appearance?tab=manage'],['/appearance','/appearance?tab=theme'],
    ['/appearance?tab=widgets','/appearance?tab=widgets'],['/links/new','/links'],['/resource-links/new','/resource-links']
  ]){
    await goto(page,url);await active(page,href);
  }
  console.log('PASS original 5 labels/28 links all initially open despite legacy preferences, flat rail, new preference/reload, keyboard disclosure and nested aliases');
 }finally{await ctx.close();}

 // Regular user still has all original non-superadmin entries and no unauthorized page.
 const ordinary=await makeContext({isSuperuser:false});
 try{
  await goto(ordinary.page,'/md-files');
  await expanded(ordinary.page,expected.slice(0,3));
  const allowed=['/dashboard','/profile',...groups['内容管理'],...groups['兴趣收藏']];
  assert.deepEqual(await paths(controls(ordinary.page).links),allowed);
  await goto(ordinary.page,'/appearance?tab=widgets');
  await wait(ordinary.page.getByText('仅超级管理员可访问此页面',{exact:true}));
 }finally{await ordinary.ctx.close();}
 console.log('PASS ordinary account route restrictions and original menu');

 // Mobile retains the accessible compact toggle, all classic groups open inside the drawer,
 // selection closes it and unsaved article protection remains active.
 const mobile=await makeContext({viewport:{width:390,height:844},mobile:true});
 try{
  const p=mobile.page,m=controls(p);
  await goto(p,'/md-files/new');
  await wait(p.locator('#title'));await wait(m.toggle);
  assert.equal(await m.toggle.getAttribute('title'),'展开侧边栏');
  await m.toggle.tap();
  await expanded(p,expected);
  await wait(m.link('/md-files'));
  const box=await m.sidebar.boundingBox();
  assert.ok(box&&box.x>=0&&box.x+box.width<=391,'mobile sidebar horizontal overflow');
  await m.link('/md-files').tap();
  await poll(()=>p.url().endsWith('/md-files'),'mobile navigation to article list');
  assert.equal(await m.toggle.getAttribute('title'),'展开侧边栏');
  await p.locator('a[href="/md-files/new"]').tap();
  await wait(p.locator('#title'));
  await p.locator('#title').tap();await p.locator('#title').fill('手机防丢失原稿');
  await p.locator('#content').fill('# 无真实写入');
  await m.toggle.tap();await expanded(p,expected);
  await m.link('/md-files').tap();
  const guard=p.getByRole('dialog',{name:/离开文章编辑器/});
  await wait(guard);
  assert.equal(await m.toggle.getAttribute('title'),'展开侧边栏');
  await guard.getByRole('button',{name:'继续编辑',exact:true}).tap();
  assert.ok(p.url().endsWith('/md-files/new'));
  assert.equal(await p.locator('#title').inputValue(),'手机防丢失原稿');
  assert.equal(await p.locator('#content').inputValue(),'# 无真实写入');
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),navKey),null,'mobile temporary toggle must not rewrite desktop preference');
 }finally{await mobile.ctx.close();}
 assert.deepEqual(mutations,[]);
 assert.deepEqual(errors,[]);
 console.log('PASS classic sidebar desktop/mobile, expanded default, preference migration, flat icons, route highlights, role permissions, mobile dirty guard. No real writes.');
}finally{await browser.close();}
