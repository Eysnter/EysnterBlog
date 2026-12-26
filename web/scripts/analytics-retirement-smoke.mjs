import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.env.OWN_ADMIN||"http://127.0.0.1:15173";
const browser=await chromium.launch({channel:"chrome",headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"reduce"});
const requests=[],writes=[],errors=[];
const settings={enabled:true,publicEnabled:true,performanceEnabled:false,articlePublicEnabled:true,dashboardEnabled:true};
const site={id:1,name:"测试站点",origin:"https://example.test",active:true,...settings};
const cfg={id:1,site_name:"测试站点",site_signature:"隔离测试",profile_image:"",appearance_settings:{adminUi:{layoutMode:"cozy"}}};
await context.route("**/*",async route=>{
 const r=route.request(),u=new URL(r.url()),p=u.pathname.replace(/\/$/,"");
 if(u.origin!==base)return route.abort();
 if(!p.startsWith("/api/"))return route.continue();
 requests.push(p);
 if(p.endsWith("/auth/refresh"))return route.fulfill({json:{access_token:"analytics-fixture"}});
 if(r.method()!=="GET"){writes.push(r.method()+" "+p);return route.fulfill({status:405,json:{detail:"No writes"}});}
 let value={};
 if(p.endsWith("/users/me"))value={id:17,username:"fixture",is_superuser:true,is_active:true};
 else if(p.endsWith("/site-config/public")||p.endsWith("/site-config/active"))value=cfg;
 else if(p.endsWith("/site-config/appearance"))value={settings:cfg.appearance_settings};
 else if(p.endsWith("/md-files"))value={total:0,files:[]};
 else if(p.endsWith("/diaries"))value={total:0,diaries:[]};
 else if(p.endsWith("/links"))value=[];
 else if(p.endsWith("/visit-analytics/sites"))value=[site];
 else if(p.endsWith("/visit-analytics/settings"))value=settings;
 else if(p.endsWith("/visit-analytics/online"))value={online:4,asOf:"2026-12-26T09:00:00Z"};
 else if(p.endsWith("/visit-analytics/summary"))value={...settings,days:Number(u.searchParams.get("days")),timezone:"Asia/Shanghai",pageviews:123,visitors:45,sessions:60,averageDuration:20,trend:[{date:"2026-12-26",pageviews:123,visitors:45,sessions:60}],pages:[],sources:[],devices:[],browsers:[]};
 else if(p.endsWith("/site-stats/live-logs"))value={logs:[],last_id:0};
 else if(p.endsWith("/site-stats"))value={uptime_days:645,uptime_hours:9,start_time:"2025-03-20T00:00:00"};
 else if(p.endsWith("/site-stats/visitors")||p.endsWith("/site-stats/detailed")){return route.fulfill({status:410,json:{detail:"retired"}})}
 return route.fulfill({json:value});
});
try{
 const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base+"/visitors/requests");
 await page.waitForURL(/\/visitors$/);
 await page.getByRole("heading",{name:"访客分析",exact:true}).waitFor();
 await page.getByText("123",{exact:true}).first().waitFor();
 assert.equal(await page.locator('a[href="/visitors/requests"]').count(),0);
 assert.ok(requests.includes("/api/v1/visit-analytics/summary"));
 await page.getByRole("link",{name:"运维日志",exact:true}).click();
 await page.waitForURL(/\/live-logs$/);
 await page.waitForFunction(()=>location.pathname==="/live-logs");
 assert.ok(!requests.some(p=>/site-stats\/(visitors|detailed)$/.test(p)));
 assert.equal(writes.length,0);assert.equal(errors.length,0,errors.join("\n"));
 console.log("PASS: real admin legacy URL redirects to first-party visitor analytics, genuine metrics displayed, operations link separate, no retired API calls or writes.");
}finally{await browser.close();}
