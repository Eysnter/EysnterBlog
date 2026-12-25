import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
const entry=process.env.STUDIO_SSR_ENTRY;
assert.ok(entry,'Provide STUDIO_SSR_ENTRY for isolated build');
const apiPort=Number(process.env.ANALYTICS_FIXTURE_API_PORT||13505), port=Number(process.env.ANALYTICS_FIXTURE_FRONT_PORT||13506), front='http://127.0.0.1:'+port;
let enabled=true, empty=false, withSidebars=false;
const api=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1'), path=url.pathname;
 let payload;
 if(path==='/api/v1/visit-analytics/public/dashboard'){
  const days=Number(url.searchParams.get('days')||30);
  const trend=Array.from({length:days},(_,i)=>{const visits=38+((i*29+11)%71)+Math.round(i/3)+((i%7===5)?26:0);return {date:new Date(Date.UTC(2026,11,24-days+i+1)).toISOString().slice(0,10),pageviews:empty?0:visits,visitors:empty?0:Math.round(visits*.46),sessions:empty?0:Math.round(visits*.57)}});
  const rank=empty?[]:[{name:'desktop',count:140},{name:'mobile',count:62}];
  payload={enabled,publicEnabled:enabled,dashboardEnabled:enabled,articlePublicEnabled:false,days,timezone:'Asia/Shanghai',pageviews:trend.reduce((n,r)=>n+r.pageviews,0),visitors:trend.reduce((n,r)=>n+r.visitors,0),sessions:trend.reduce((n,r)=>n+r.sessions,0),averageDuration:empty?0:78,online:empty?0:5,bounceRate:empty?null:42,trend:enabled?trend:[],pages:rank.map((r,i)=>({...r,name:i?'/archive/':'/'})),sources:rank.map((r,i)=>({...r,name:i?'example.invalid':'direct'})),devices:rank,browsers:rank.map((r,i)=>({...r,name:i?'firefox':'chrome'})),countries:rank.map((r,i)=>({...r,name:i?'日本':'中国'})),articles:[],activity:empty?[]:Array.from({length:168},(_,i)=>{const day=Math.floor(i/24),hour=i%24,count=hour<7?0:Math.max(0,Math.round(16*Math.sin((hour-6)*Math.PI/18)+(i*17%19)+(day>=5?10:0)));return{day,hour,count}}).filter(row=>row.count>=3),geoAvailable:true,through:null};
 }else if(path==='/api/v1/site-config/public')payload={site_name:'Eysnter Blog · 隔离验收示例',site_signature:'独立测试数据',appearance_settings:{sidebar:{enable:false},extras:{mascot:{enable:false}},pageWidgets:{dashboard:withSidebars?{left:[{id:'dash-status',slot:'top'},{id:'dash-traffic',slot:'top'}],right:[{id:'dash-today',slot:'top'},{id:'dash-sources',slot:'top',collapseAfter:1}]}:{left:[],right:[]}}},visitAnalytics:{enabled:false,publicEnabled:false}};
 else if(path==='/public/dashboard')payload={uptime_days:90,uptime_hours:2,total_requests:99999,today_requests:88888,total_visitors:77777,today_visitors:66666,average_requests_per_day:0,album_count:2,photo_count:5,diary_count:0,article_count:2,top_pages:[{path:'/private-should-not-show/',count:9999}]};
 else if(path==='/articles'||path.startsWith('/public/'))payload=[];
 if(payload===undefined){res.writeHead(404).end();return}
 res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(payload));
});
await new Promise((ok,no)=>{api.once('error',no);api.listen(apiPort,'127.0.0.1',ok)});
const env={...process.env,HOST:'127.0.0.1',PORT:String(port),BLOG_API_ORIGIN:'http://127.0.0.1:'+apiPort,ASTRO_NODE_LOGGING:'disabled'};
delete env.BLOG_PUBLIC_ORIGIN;
const server=spawn(process.execPath,[entry],{cwd:fileURLToPath(new URL('../',import.meta.url)),env,windowsHide:true,stdio:['ignore','ignore','pipe']});
server.stderr.on('data',c=>console.error(String(c).slice(0,1000)));
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(front+'/dashboard/')).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 if(process.argv.includes('--serve-preview')){
  console.log('ISOLATED_PREVIEW_READY '+front+'/dashboard/');
  await new Promise(resolve=>{const timer=setTimeout(resolve,30*60*1000);process.once('SIGTERM',()=>{clearTimeout(timer);resolve()});process.once('SIGINT',()=>{clearTimeout(timer);resolve()})});
 }else{
 browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:1500,height:1000},extraHTTPHeaders:{DNT:'1'},reducedMotion:'reduce'});
 await context.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===front&&route.request().resourceType()!=='media'&&!/\.(mp3|flac|m4a|ogg|wav|mp4|webm)(?:$|\?)/i.test(u.pathname)?route.continue():route.abort()});
 const page=await context.newPage();
 await page.goto(front+'/dashboard/?range=7',{waitUntil:'domcontentloaded'});
 await page.locator('[data-public-analytics-state="ready"]').waitFor();
 assert.equal(await page.locator('.analytics-metrics .metric').count(),4);
 assert.equal(await page.locator('.heatmap .cell').count(),168);
 
 assert.equal(await page.locator('.range-button.selected').innerText(),'7 天');
 assert.ok(!(await page.locator('.public-analytics').innerText()).includes('77777'));
 assert.ok(!(await page.locator('.public-analytics').innerText()).includes('private-should-not-show'));
 await page.screenshot({path:'../.local/public-analytics-desktop-20261225.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('link',{name:'30 天',exact:true}).click();
 await page.waitForURL('**/dashboard/?range=30');
 await page.locator('.range-button.selected').filter({hasText:'30 天'}).waitFor();
 await page.locator('[data-public-analytics-state="ready"]').waitFor();
 const sizes=await page.locator('.public-analytics').evaluate(e=>({width:e.getBoundingClientRect().width,scroll:e.scrollWidth,client:e.clientWidth,grid:getComputedStyle(e.querySelector('.analytics-metrics')).gridTemplateColumns}));
 assert.ok(sizes.scroll<=sizes.client+2,JSON.stringify(sizes));
 assert.equal(sizes.grid.split(' ').length,2);
 await page.screenshot({path:'../.local/public-analytics-mobile-20261225.png',fullPage:true});
 withSidebars=true;
 await page.setViewportSize({width:1280,height:900});
 await page.goto(front+'/dashboard/?range=30',{waitUntil:'domcontentloaded'});
 await page.locator('[data-public-analytics-state="ready"]').waitFor();
 const narrow=await page.locator('.public-analytics').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,grid:getComputedStyle(e.querySelector('.analytics-metrics')).gridTemplateColumns}));
 assert.ok(narrow.scroll<=narrow.width+2,JSON.stringify(narrow));
 assert.equal(narrow.grid.split(' ').length,narrow.width<=760?2:4);
 assert.equal(await page.locator('[data-analytics-widget="dash-sources"] .rank-body li').count(),1);
 assert.equal(await page.locator('[data-analytics-widget="dash-traffic"] .trend-panel').count(),1);
 await page.screenshot({path:'../.local/public-analytics-v2-sidebar-20261225.png',fullPage:true});
 withSidebars=false;enabled=false;
 await page.goto(front+'/dashboard/',{waitUntil:'domcontentloaded'});
 await page.locator('[data-public-analytics-state="disabled"]').waitFor();
 assert.equal(await page.locator('.analytics-metrics').count(),0);
 enabled=true;empty=true;
 await page.goto(front+'/analytics/?range=90',{waitUntil:'domcontentloaded'});
 assert.match(page.url(),/dashboard\/\?range=90/);
 await page.locator('[data-public-analytics-state="ready"]').waitFor();
 assert.ok((await page.locator('.public-analytics').innerText()).includes('当前周期暂无访问记录'));
 const design=await fetch(front+'/_appearance-preview/',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://127.0.0.1:15173'},body:JSON.stringify({page:'dashboard',mode:'light',purpose:'design',appearance:{}})});
 assert.equal(design.status,200);
 assert.ok((await design.json()).html.includes('data-public-analytics-state="demo"'),'Design preview must use synthetic report');
 console.log('Public dashboard: live SSR fixture, desktop, 390px, 7/30/90, disabled, empty, legacy redirect and isolated design preview passed.');
 }
}finally{if(browser)await browser.close();server.kill();api.closeAllConnections();api.close()}
