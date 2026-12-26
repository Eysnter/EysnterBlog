import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471',stamp='2026-12-20T08:00:00Z';
const rows=Array.from({length:41},(_,i)=>{const id=i+1;return {id,title:'巡检项目 '+id,name:'巡检项目 '+id,username:'巡检用户 '+id,email:'fixture@example.invalid',description:'隔离测试数据',url:'https://example.invalid/',content:'测试正文',original_filename:'fixture-'+id+'.md',object_name:'fixture-'+id,bucket_name:'fixture',file_size:256,word_count:100,owner_id:999,user_id:999,created_at:stamp,updated_at:stamp,start_date:'2026-12-20',category:'测试分类',subcategory:'测试子类',tags:'测试',is_public:true,is_active:true,is_superuser:false,published:stamp,pinned:false,sort_order:id,progress:25,status:'watching',current_episode:1,total_episodes:4,photos:[],photo_count:0};});
let activeRows=rows;
const user={id:999,username:'audit-fixture',email:'fixture@example.invalid',is_superuser:true,is_active:true,created_at:stamp,updated_at:stamp};
const paths=['/dashboard','/visitors','/live-logs','/profile','/account-security','/md-files','/archives','/moments','/comments','/links','/resource-links','/timelines','/changelogs','/skills','/projects','/anime-watchlist','/albums','/music','/sponsors','/bills','/appearance?tab=theme','/appearance?tab=layout','/appearance?tab=widgets','/appearance?tab=article','/appearance?tab=manage','/admin-style','/site-config','/about-files','/scheduled-tasks','/users','/admin','/diaries'];
const paged=['/md-files','/links','/resource-links','/timelines','/anime-watchlist','/albums','/users'];
const result={routes:[],pagination:[],interactions:[],boundaries:[],issues:[],requests:[],writes:[],fixtureWrites:[],errors:[]};
const b=await chromium.launch({channel:'chrome',headless:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function pick(u,kind='skip'){const skip=kind==='page'?(Number(u.searchParams.get('page')||1)-1)*Number(u.searchParams.get('size')||20):Number(u.searchParams.get('skip')||0);const limit=Number(u.searchParams.get(kind==='page'?'size':'limit')||20);return activeRows.slice(skip,skip+limit)}
function payload(u,mode){
 const p=u.pathname.replace(/\/$/,'');
 const site={id:1,site_name:'Eysnter Blog',site_description:'fixture',appearance_settings:{adminUi:{layoutMode:mode,bgMode:'default'},theme:{siteTheme:'shirone'}}};
 if(p.endsWith('/users/me'))return user;
 if(p.endsWith('/site-config/public')||p.endsWith('/site-config/active'))return site;
 if(p.endsWith('/site-config/appearance'))return {settings:site.appearance_settings};
 if(p.endsWith('/links/list')||p.endsWith('/anime-watchlist/list'))return {items:pick(u,'page'),total:activeRows.length,pages:Math.ceil(activeRows.length/20)};
 if(p.endsWith('/md-files')){const search=u.searchParams.get('search');const data=search?activeRows.filter(r=>r.title.includes(search)):activeRows;let skip=Number(u.searchParams.get('skip')||0),limit=Number(u.searchParams.get('limit')||20);return {files:data.slice(skip,skip+limit),total:data.length,stats:{total:41,public:41,private:0,draft:0,pinned:0},options:{categories:[{name:'测试分类',subcategories:['测试子类']}],tags:['测试'],years:[2026]}}}
 if(p.endsWith('/resource-links'))return activeRows;
 if(p.endsWith('/timelines')||p.endsWith('/timelines/my-timelines'))return {timelines:pick(u).map(x=>({...x,tags:['测试'],skills:[]})),total:activeRows.length};
 if(p.endsWith('/albums'))return {albums:pick(u).map(x=>({...x,tags:['测试']})),total:activeRows.length};
 if(p.endsWith('/users'))return pick(u);
 if(p.endsWith('/diaries/manage'))return {diaries:pick(u).map(x=>({...x,tags:['测试'],images:[]})),total:activeRows.length,counts:{all:activeRows.length,public:activeRows.length,private:0},page:Math.floor(Number(u.searchParams.get('skip')||0)/Number(u.searchParams.get('limit')||20))+1,per_page:20};
 if(p.endsWith('/diaries'))return {diaries:pick(u).map(x=>({...x,tags:['测试'],images:[]})),total:activeRows.length};
 if(p.endsWith('/links')||p.includes('/categories')||p.includes('/tags/')||p.endsWith('/statuses')||p.endsWith('/stats')||p.endsWith('/skills')||p.endsWith('/projects')||p.endsWith('/sponsors')||p.endsWith('/bills')||p.endsWith('/changelogs')||p.endsWith('/about')||p.endsWith('/archives'))return [];
 if(p.endsWith('/links/applications'))return {items:[],pending_count:0};
 if(p.endsWith('/comments'))return {items:[],total:0,page:1,page_size:20,total_pages:1,counts:{total:0,pending:0,approved:0,hidden:0,guestbook:0,posts:0}};
 if(p.endsWith('/visit-analytics/summary'))return {enabled:true,days:Number(u.searchParams.get('days')||30),summary:{pageviews:0,visitors:0,sessions:0},trend:[],pages:[],referrers:[],devices:[],browsers:[],os:[],countries:[]};
 if(p.endsWith('/site-stats'))return {uptime_days:12};
 return {};
}
const log=(msg)=>console.log(msg);
for(const mode of ['paper-island','cozy']){
 activeRows=rows;let allowFixtureDelete=false;
 const ctx=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await ctx.addInitScript(mode=>localStorage.setItem('eysnter-admin-ui-style-v1',JSON.stringify({layoutMode:mode,bgMode:'default'})),mode);
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname,m=req.method();
  if(u.origin===front&&p.startsWith('/_appearance-preview/')){if(m==='POST'||m==='OPTIONS'){try{return route.fulfill({response:await route.fetch()})}catch{return route.abort()}}}
  if(u.origin===front&&m==='GET'&&/^\/(?:_astro|assets|images|fonts|shell-styles)\//.test(p)&&req.resourceType()!=='media')return route.continue();
  if(u.origin!==admin)return route.abort();
  if(!p.includes('/api/v1/'))return m==='GET'?route.continue():route.abort();
  result.requests.push({mode,path:p,method:m,query:u.search});
  if(p.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'fixture-only'}});
  if(m==='DELETE'&&allowFixtureDelete&&/^\/api\/v1\/(albums|resource-links|timelines|diaries|users)\/\d+\/?$/.test(p)){const id=Number(p.match(/(\d+)\/?$/)[1]);activeRows=activeRows.filter(r=>r.id!==id);result.fixtureWrites.push({mode,path:p,method:m});return route.fulfill({json:{message:'fixture removed'}})}
  if(m!=='GET'){result.writes.push({mode,path:p,method:m});return route.fulfill({status:405,json:{detail:'write blocked by audit'}});}
  return route.fulfill({json:payload(u,mode)});
 });
 const page=await ctx.newPage();
 let current='';
 page.on('pageerror',e=>result.errors.push({mode,path:current,error:e.message}));
 page.on('dialog',d=>{if(allowFixtureDelete&&d.type()==='confirm'){void d.accept();return;}result.issues.push({mode,path:current,type:'dialog',message:d.message()});void d.dismiss()});
 const shell=mode==='paper-island'?'.paper-island-shell':'.cozy-shell';
 const content=mode==='paper-island'?'.paper-main':'.cozy-main';
 const readScroll=()=>page.locator(content).evaluate(el=>({top:el.scrollTop,height:el.scrollHeight,client:el.clientHeight}));
 const waitReady=async()=>{await page.locator(shell).waitFor({timeout:12000});await page.waitForTimeout(220);};
 const navigate=async path=>{
  current=path;
  const target=page.locator('a[href="'+path+'"]').filter({visible:true});
  // navigation groups expand via click before choosing internal menu.
  if(await target.count()){await target.first().click({timeout:3000});}
  else{
   const group= path.startsWith('/appearance')?'装扮工坊': ['/dashboard','/visitors','/live-logs','/profile','/account-security'].includes(path)?'桌面总览':['/md-files','/archives','/moments','/comments','/links','/resource-links','/timelines','/changelogs','/diaries'].includes(path)?'创作与互动':['/skills','/projects','/anime-watchlist','/albums','/music','/sponsors','/bills'].includes(path)?'个人与收藏':'小屋设置';
   if(path==='/diaries'){await page.goto(admin+path,{waitUntil:'domcontentloaded'});}
   else {
    if(mode==='paper-island' && await page.locator('.paper-shell--workbench').count()){
      const menu=page.getByRole('button',{name:'打开导航',exact:true}).filter({visible:true});
      if(await menu.count())await menu.click();
    }
    const a=page.locator('a[href="'+path+'"]').filter({visible:true});
    if(!await a.count()){
       const g=page.getByRole('button',{name:group,exact:true}).filter({visible:true});
       if(await g.count())await g.first().click({timeout:3000});
    }
    await a.first().waitFor({timeout:6000});
    if(new URL(page.url()).pathname+new URL(page.url()).search!==path)await a.first().click({timeout:3500});
   }
  }
  await page.waitForURL(url=>url.pathname+url.search===(path==='/diaries'?'/moments':path),{timeout:7000});
  await waitReady();
 };
 current='/dashboard';await page.goto(admin+current,{waitUntil:'domcontentloaded'});await waitReady();
 for(const path of paths){
  try{
   await navigate(path);
   const v=await page.locator(content).evaluate(el=>({text:el.innerText.trim().length,width:el.scrollWidth,client:el.clientWidth,error:el.innerText.includes('Unexpected Application Error')}));
   if(v.text<10||v.error)throw Error('blank/error content');
   result.routes.push({mode,path,ok:true});
   if(v.width>v.client+8){result.issues.push({mode,path,type:'desktopOverflow',delta:v.width-v.client});}
  }catch(e){result.routes.push({mode,path,ok:false,error:e.message.split('\n')[0]});log(mode+' route FAIL '+path+' '+e.message.split('\n')[0]);await page.goto(admin+'/dashboard',{waitUntil:'domcontentloaded'});await waitReady();}
 }
 // Explicit multi-page fixture click test. Timeline my filter gets a separate test.
 for(const path of paged){
  try{
   current=path; await page.goto(admin+path,{waitUntil:'domcontentloaded'});await waitReady();
   const next=page.getByRole('button',{name:'下一页',exact:true}),prev=page.getByRole('button',{name:'上一页',exact:true});
   await next.waitFor({timeout:5000});await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='下一页'&&!b.disabled),{timeout:5000});
   const before=await page.locator(content).innerText();const first=before.match(/巡检项目 \d+|巡检用户 \d+/)?.[0];
   await next.click();await page.waitForTimeout(350);
   const second=(await page.locator(content).innerText()).match(/巡检项目 \d+|巡检用户 \d+/)?.[0];
   if(!first||!second||second===first)throw Error('page data unchanged '+first+' -> '+second);
   const scroll=await readScroll();
   if(scroll.top>10&&scroll.height>scroll.client+100)result.issues.push({mode,path,type:'pageScrollNotReset',top:scroll.top});
   await prev.click();await page.waitForTimeout(350);
   const back=(await page.locator(content).innerText()).match(/巡检项目 \d+|巡检用户 \d+/)?.[0];if(back!==first)throw Error('previous page wrong '+first+' -> '+back);
   if(path==='/timelines'){
     const mine=page.getByRole('button',{name:/我的/}).filter({visible:true});
     if(await mine.count()){await mine.first().click();await page.waitForTimeout(300);const text=await page.locator(content).innerText();const prior=text.match(/巡检项目 \d+/)?.[0];if(await next.isVisible()&&await next.isEnabled()){await next.click();await page.waitForTimeout(350);const after=(await page.locator(content).innerText()).match(/巡检项目 \d+/)?.[0];if(!prior||!after||prior===after)result.issues.push({mode,path,type:'myTimelinePagination',prior,after});else result.interactions.push({mode,case:'my timeline pagination',ok:true});}}
   }
   result.pagination.push({mode,path,ok:true,first,second,back});log(mode+' page PASS '+path+' '+first+' -> '+second);
  }catch(e){result.pagination.push({mode,path,ok:false,error:e.message.split('\n')[0]});log(mode+' page FAIL '+path+' '+e.message.split('\n')[0]);}
 }
 // Explicit article menu / filter / search and edit entry
 try {
  current='/md-files';await page.goto(admin+current,{waitUntil:'domcontentloaded'});await waitReady();await page.locator('#article-more-1').click();await page.getByRole('group',{name:'文章操作'}).waitFor();await page.keyboard.press('Escape');await page.getByRole('group',{name:'文章操作'}).waitFor({state:'hidden'});await page.getByRole('button',{name:/更多筛选/}).click();await page.getByRole('textbox',{name:'搜索文章'}).fill('巡检项目 41');await page.getByRole('link',{name:'巡检项目 41',exact:true}).waitFor({timeout:6000});assert.equal(await page.locator('.article-row-title-link').count(),1);result.interactions.push({mode,case:'article menu, escape, filter, search',ok:true});
 }catch(e){result.interactions.push({mode,case:'article menu/filter/search',ok:false,error:e.message.split('\n')[0]})}
 // Boundary cases, all writes handled by synthetic route and never forwarded.
 for(const path of ['/albums','/resource-links','/timelines','/users']){
   activeRows=rows;current=path;
   try{
     await page.goto(admin+path,{waitUntil:'domcontentloaded'});await waitReady();
     const next=page.getByRole('button',{name:'下一页',exact:true});
     await next.waitFor({timeout:7000});
     await next.click();await page.waitForTimeout(350);await next.click();await page.waitForTimeout(350);
     const before=await page.locator(content).innerText();
     assert.ok(before.match(/巡检项目 \d+|巡检用户 \d+/));
     assert.ok(await next.isDisabled(),'last page must disable next');
     allowFixtureDelete=true;
     const del=page.locator(content).locator('button[title="删除"]').filter({visible:true});
     await del.first().click({timeout:4000});
     const modal=page.getByRole('alertdialog');
     if(await modal.isVisible())await modal.getByRole('button',{name:/删除|确定/,exact:true}).click();
     await page.waitForTimeout(600);
     allowFixtureDelete=false;
     assert.equal(activeRows.length,40,'mock fixture delete should remove one');
     const pi=await page.locator('.wc-pagination-info').innerText();
     assert.ok(pi.includes('2'),'should clamp to second page: '+pi);
     assert.ok(await next.isDisabled(),'exact 40 now no phantom third page');
     assert.ok((await page.locator(content).innerText()).match(/巡检项目 \d+|巡检用户 \d+/),'clamped page has records');
     result.boundaries.push({mode,path,ok:true,page:pi});
     log(mode+' boundary PASS '+path+' '+pi);
   }catch(e){result.boundaries.push({mode,path,ok:false,error:e.message.split('\n')[0]});log(mode+' boundary FAIL '+path+' '+e.message.split('\n')[0]);}
   finally{allowFixtureDelete=false;activeRows=rows;}
 }
 // Mobile navigation and content overflow, using actual new shell.
 await page.setViewportSize({width:390,height:844});
 for(const path of ['/dashboard','/md-files','/links','/timelines','/albums','/users','/appearance?tab=theme','/appearance?tab=widgets','/account-security','/admin-style']){
  current=path;try{await page.goto(admin+path,{waitUntil:'domcontentloaded'});await waitReady();const v=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,w:innerWidth}));const c=await page.locator(content).evaluate(el=>({s:el.scrollWidth,c:el.clientWidth}));if(v.doc>v.w+2||c.s>c.c+8)result.issues.push({mode,path,type:'mobileOverflow',doc:v.doc,viewport:v.w,content:c});}catch(e){result.issues.push({mode,path,type:'mobilePage',error:e.message.split('\n')[0]})}
 }
 await ctx.unrouteAll({behavior:'ignoreErrors'});await ctx.close();
}
await b.close();
const fs=await import('node:fs/promises');await fs.writeFile('.local/admin-navigation-audit.json',JSON.stringify(result,null,2));
console.log(JSON.stringify({routes:result.routes.length,routeFails:result.routes.filter(x=>!x.ok),pagination:result.pagination,interactions:result.interactions,boundaries:result.boundaries,fixtureWrites:result.fixtureWrites.length,issues:result.issues,errors:result.errors,writes:result.writes},null,2));


assert.equal(result.routes.filter(x=>!x.ok).length,0,'navigation routes');
assert.equal(result.pagination.filter(x=>!x.ok).length,0,'pagination');
assert.equal(result.boundaries.filter(x=>!x.ok).length,0,'last-page boundaries');
assert.equal(result.interactions.filter(x=>!x.ok).length,0,'interactions');
assert.deepEqual(result.issues,[]);assert.deepEqual(result.errors,[]);assert.deepEqual(result.writes,[]);assert.equal(result.fixtureWrites.length,8);
