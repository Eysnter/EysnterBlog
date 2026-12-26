import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const origin=process.env.OWN_ADMIN||"http://127.0.0.1:15173";
const browser=await chromium.launch({channel:"chrome",headless:true});
const clock=new Date("2026-12-25T23:50:00Z");
const requests=[],writes=[],errors=[];
async function dashboard(theme,failed=false){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},timezoneId:"Asia/Shanghai",reducedMotion:"reduce"});
 const cfg={site_name:"Eysnter Blog",appearance_settings:{adminUi:{layoutMode:theme}}};
 await ctx.route("**/*",async route=>{
  const r=route.request(),u=new URL(r.url()),p=u.pathname.replace(/\/$/,"");
  if(u.origin!==origin)return route.abort();
  if(!p.startsWith("/api/"))return route.continue();
  if(p.endsWith("/auth/refresh"))return route.fulfill({json:{access_token:"dashboard-count-fixture"}});
  if(r.method()!=="GET"){writes.push(r.method()+" "+p);return route.fulfill({status:405,json:{}})}
  requests.push({p,query:Object.fromEntries(u.searchParams)});
  let data={};
  if(p.endsWith("/users/me"))data={id:17,username:"fixture",is_superuser:true,is_active:true};
  else if(p.endsWith("/site-config/appearance"))data={settings:cfg.appearance_settings};
  else if(p.endsWith("/site-config/public")||p.endsWith("/site-config/active"))data=cfg;
  else if(p.endsWith("/md-files")){
   if(failed)return route.fulfill({status:503,json:{detail:"fixture unavailable"}});
   const f=(id,title,publicValue,published,created_at)=>({id,title,original_filename:title+".md",is_public:publicValue,published,created_at,updated_at:created_at,category:"Fixture"});
   const recent=[f(1,"私有有发布日期",false,"2026-12-20",clock.toISOString()),f(2,"公开测试",true,"2026-12-20",clock.toISOString()),f(3,"草稿测试",false,null,clock.toISOString())];
   const calendar=[f(4,"UTC跨日文章",false,"2026-12-20",clock.toISOString()),...Array.from({length:99},(_,i)=>f(100+i,"历史"+i,false,"2026-12-10","2026-12-10T02:00:00Z"))];
   data={total:350,stats:{total:350,public:219,private:131,draft:3,pinned:0},files:u.searchParams.get("sort")==="updated-desc"?recent:calendar};
  }
  else if(p.endsWith("/diaries")){
   if(failed)return route.fulfill({status:503,json:{detail:"fixture unavailable"}});
   assert.equal(u.searchParams.get("public_only"),"false");
   data={total:48,diaries:[{id:11,title:"本人私有随记",is_public:false,created_at:clock.toISOString()},...Array.from({length:39},(_,i)=>({id:100+i,title:"旧随记"+i,created_at:"2026-12-10T02:00:00Z"}))]};
  }
  else if(p.endsWith("/links/list")){
   if(failed)return route.fulfill({status:503,json:{}});
   assert.equal(u.searchParams.get("category"),"friend");assert.equal(u.searchParams.get("include_inactive"),"true");assert.equal(u.searchParams.get("size"),"1");
   data={total:267,items:[{id:1,name:"一条好友"}],page:1,size:1,pages:267};
  }
  else if(p.endsWith("/links/applications")){
   if(failed)return route.fulfill({status:503,json:{}});
   assert.equal(u.searchParams.get("limit"),"1");data={items:[{}],pending_count:215,total:215};
  }
  else if(p.endsWith("/comments")){
   if(failed)return route.fulfill({status:503,json:{}});
   assert.equal(u.searchParams.get("page_size"),"1");data={counts:{total:398,pending:12}};
  }
  else if(p.endsWith("/site-stats"))data=failed?{}:{uptime_days:645,uptime_hours:9,start_time:"2025-03-20T00:00:00"};
  else if(p.endsWith("/visit-analytics/summary")){
   if(failed)return route.fulfill({status:503,json:{}});
   data={enabled:true,publicEnabled:true,days:30,timezone:"Asia/Shanghai",pageviews:42,visitors:25,sessions:20,averageDuration:10,trend:[{date:"2026-12-25",pageviews:25,visitors:18,sessions:12},{date:"2026-12-26",pageviews:17,visitors:7,sessions:8}],pages:[],sources:[],devices:[],browsers:[]};
  }
  return route.fulfill({json:data});
 });
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));
 await page.clock.setFixedTime(clock);
 await page.goto(origin+"/dashboard");
 await page.locator(".cozy-desk-page").waitFor();
 await page.getByRole("button",{name:"刷新数据",exact:true}).waitFor();
 await page.waitForFunction(()=>!document.querySelector("[aria-label='刷新数据']")?.disabled);
 if(!failed){
  await page.getByText("已公开 219 / 350 篇文章 · 48 篇随记",{exact:true}).waitFor();
  assert.equal(await page.locator(".cozy-ring-val").textContent(),"63%");
  assert.equal(await page.locator(".cozy-stat-card").filter({hasText:"博客文章"}).locator(".cozy-stat-num").textContent(),"350");
  assert.ok((await page.locator(".cozy-stat-card").filter({hasText:"友人账"}).textContent()).includes("267"));
  assert.ok((await page.locator(".cozy-stat-card").filter({hasText:"友人账"}).textContent()).includes("215 新"));
  assert.ok((await page.locator(".cozy-stat-card").filter({hasText:"评论留言"}).textContent()).includes("398"));
  assert.equal(await page.locator(".cozy-stat-card").filter({hasText:"今日访客"}).locator(".cozy-stat-num").textContent(),"7");
  assert.equal(await page.locator(".cozy-cal-cell.is-today").textContent(),"26");
  assert.ok((await page.locator(".cozy-cal-detail").textContent()).includes("2026-12-26"));
  assert.ok((await page.locator(".cozy-cal-detail").textContent()).includes("UTC跨日文章"));
  assert.ok((await page.locator(".cozy-cal-detail").textContent()).includes("本人私有随记"));
  assert.equal(await page.locator(".cozy-post-item").filter({hasText:"私有有发布日期"}).locator(".cozy-state-pill").textContent(),"私有");
  assert.equal(await page.locator(".cozy-post-item").filter({hasText:"公开测试"}).locator(".cozy-state-pill").textContent(),"已公开");
  await page.screenshot({path:".local/dashboard-accurate-"+theme+".png"});
  await page.getByRole("button",{name:"上个月",exact:true}).click();
  assert.ok((await page.locator(".cozy-cal-detail").textContent()).includes("可能不全"));
  assert.ok((await page.locator(".cozy-cal-detail").textContent()).includes("超出近期载入范围"));
 }else{
  assert.equal(await page.locator(".cozy-ring-val").textContent(),"—");
  assert.equal(await page.locator(".cozy-stat-card").filter({hasText:"博客文章"}).locator(".cozy-stat-num").textContent(),"—");
  await page.getByText("审批状态未知",{exact:true}).waitFor();
  await page.getByText("运行时间未知",{exact:true}).waitFor();
  await page.getByText("最近文章暂不可用",{exact:true}).waitFor();
  await page.getByRole("button",{name:"访客趋势",exact:true}).click();
  await page.getByText("访问趋势暂不可用",{exact:true}).waitFor();
 }
 await ctx.close();
}
try{
 await dashboard("cozy");
 await dashboard("paper-island");
 await dashboard("cozy",true);
 assert.equal(writes.length,0);
 assert.deepEqual(errors,[]);
 assert.equal(requests.some(r=>r.p.endsWith("/links")),false);
 console.log("PASS actual dashboards both styles: 350/219 articles=63%, 267 friends, 215 pending, 48 diary total incl private, 398 comments, Beijing 7 UV, UTC calendar, recent statuses, incomplete/failure states and no writes");
}finally{await browser.close()}
