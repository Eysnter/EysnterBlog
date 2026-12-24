import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
const stage=process.env.STUDIO_SSR_ENTRY;
assert.ok(stage,'STUDIO_SSR_ENTRY required');
const apiPort=Number(process.env.PORTABLE_NAV_API_PORT||13621),frontPort=Number(process.env.PORTABLE_NAV_FRONT_PORT||13622),front='http://127.0.0.1:'+frontPort;
const ids=['friend-site-card','friend-rules','friend-stats','friend-rss-mini','friend-status','friend-tags','circle-stats','circle-sources','circle-rank','circle-unsub','music-overview','music-player','music-categories','music-playlists','music-recent','skill-summary','skill-levels','skill-learning','skill-categories','skill-projects','dash-status','dash-content','dash-today'];
const universal=['profile','announcement','music','latest-moments','weather','quote','categories','series','tags','stats','calendar'];
const article={id:1,slug:'article-1',title:'Portable widget fixture article',published:'2026-01-10',updated:'2026-01-11',tags:['fixture'],category:'fixture',description:'fixture',pinned:false,image:'',words:10,revision:'portable-widget-nav-fixture',body:'## A heading\n\nFixture public markdown.'};
const widgets=(left,right=[])=>({left:left.map(id=>({id,slot:'top'})),right:right.map(id=>({id,slot:'top'}))});
const pageWidgets={home:widgets(['friend-stats','friend-rules','circle-stats']),post:widgets(['music-player','skill-summary']),default:widgets(['dash-status']),friends:widgets(['skill-summary']),circle:widgets(['dash-content']),music:widgets(['friend-rules']),skills:widgets(['circle-stats']),dashboard:widgets(['friend-rules'])};
const appearance={sidebar:{enable:true,arrangement:'dual',profileCardStyle:'minimal'},pageWidgets};
const counts={};
const api=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;counts[path]=(counts[path]||0)+1;
 const data=path==='/articles'?[article]:path==='/articles/1'?article:path==='/api/v1/site-config/public'?{site_name:'Portable fixture',site_signature:'Fixture profile',appearance_settings:appearance}:path==='/public/friends'?[{id:1,title:'Fixture friend',imgurl:'',desc:'Fixture',siteurl:'https://example.invalid/',tags:['fixture'],rss_url:'https://example.invalid/feed'}]:path==='/public/circle'?{stats:{total_friends:1,subscribed_friends:1,total_articles:0,recent_week_articles:0,last_sync_at:null},sources:[],unsubscribed:[],articles:[]}:path==='/public/music'?[{title:'Fixture playlist',description:'fixture',url:'',tracks:[{id:'fixture-track',title:'Fixture track',artist:'Fixture artist',src:'/fixture-audio-no-fetch.mp3',url:'',duration:10}]}]:path==='/public/skills'?[]:path==='/public/dashboard'?{uptime_days:90,uptime_hours:3,total_requests:1234,today_requests:23,total_visitors:321,today_visitors:12,average_requests_per_day:19,album_count:2,photo_count:9,diary_count:4,article_count:1,top_pages:[]}:path.startsWith('/public/')?[]:undefined;
 res.writeHead(data===undefined?404:200,{'content-type':'application/json'}).end(JSON.stringify(data??null));
});
await new Promise((ok,no)=>{api.on('error',no);api.listen(apiPort,'127.0.0.1',ok)});
const env={...process.env,HOST:'127.0.0.1',PORT:String(frontPort),BLOG_API_ORIGIN:'http://127.0.0.1:'+apiPort,ASTRO_NODE_LOGGING:'disabled'};
delete env.BLOG_PUBLIC_ORIGIN;
const server=spawn(process.execPath,[stage],{cwd:fileURLToPath(new URL('../',import.meta.url)),env,windowsHide:true,stdio:['ignore','ignore','pipe']});
server.stderr.on('data',c=>console.error(String(c).slice(0,800)));
let browser;
try{
 for(let i=0;i<100;i++){try{const warm=await fetch(front+'/');await warm.text();if(warm.ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 // Verify actual registry all scopes independently of preview UI (latter tested in cross-scope SSR smoke).
 const {isWidgetAllowedOnScope,PAGE_WIDGET_SCOPES}=await import('../src/utils/page-widgets.ts');
 for(const scope of PAGE_WIDGET_SCOPES){for(const id of [...ids,...universal])assert.ok(isWidgetAllowedOnScope(scope,id),scope+' rejected '+id);assert.equal(isWidgetAllowedOnScope(scope,'toc'),scope==='post');assert.equal(isWidgetAllowedOnScope(scope,'invalid-widget'),false)}
 const before={...counts};
 const response=await fetch(front+'/');assert.equal(response.status,200);
 const html=await response.text(); assert.match(html,/友人账概览/);assert.match(html,/黑胶唱片机/);
 console.log("section delta",Object.fromEntries(Object.keys(counts).map(k=>[k,counts[k]-(before[k]||0)])));for(const path of ['/public/friends','/public/circle','/public/music','/public/skills','/public/dashboard'])assert.ok((counts[path]||0)-(before[path]||0)<=1,path+' fetched more than once');
 browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:1600,height:1000},reducedMotion:'reduce'});
 let audio=0;await context.route('**/*',route=>{const url=new URL(route.request().url());if(/\.mp3(?:$|\?)/i.test(url.pathname)||route.request().resourceType()==='media'){audio++;return route.abort()}return url.origin===front||['data:','blob:','about:'].includes(url.protocol)?route.continue():route.abort()});
 const page=await context.newPage(),error=[];page.on('pageerror',e=>error.push(e.message));
 await page.goto(front+'/');await page.locator('#swup-container[data-current-page="home"]').waitFor();
 await page.waitForFunction(()=>!!window.swup);
 const friend=page.locator('[data-sidebar-pages]').filter({hasText:'友人账概览'}).first();
 const vinyl=page.locator('[data-sidebar-pages]').filter({hasText:'黑胶唱片机'}).first();
 const player=vinyl.locator('astro-island').first();
 assert.ok(await friend.isVisible());assert.ok(!(await vinyl.isVisible()));
 assert.equal(await player.getAttribute('client'),'visible');assert.ok(await player.getAttribute('ssr')!==null,'hidden island hydrated before visibility');
 await page.evaluate(()=>{document.querySelector('#sidebar')?.setAttribute('data-portable-node-persist','yes')});
 await page.locator('.m3-blog-postcard__title').first().click();
 await page.locator('#swup-container[data-current-page="post"]').waitFor();assert.ok(!(await friend.isVisible()));assert.ok(await vinyl.isVisible());
 assert.equal(await page.locator('#sidebar').getAttribute('data-portable-node-persist'),'yes','full reload instead of swup');
 await page.waitForFunction(()=>[...document.querySelectorAll('[data-sidebar-pages] astro-island')].some(e=>e.textContent.includes('黑胶唱片机')&&!e.hasAttribute('ssr')));
 assert.equal(audio,0,'portable player requested audio without action');
 await page.goBack();await page.locator('#swup-container[data-current-page="home"]').waitFor();assert.ok(await friend.isVisible());assert.ok(!(await vinyl.isVisible()));
 assert.equal(await page.locator('#sidebar').getAttribute('data-portable-node-persist'),'yes');
 for(const [route,title] of [['friends','总技能数'],['circle','内容概览'],['music','友链申请须知'],['skills','友圈数据概览'],['dashboard','友链申请须知']]){await page.goto(front+'/'+route+'/');await page.locator('#swup-container[data-current-page="'+route+'"]').waitFor();assert.ok(await page.getByText(title,{exact:true}).last().isVisible(),route+' missing '+title)}
 assert.equal(audio,0);
 console.log(JSON.stringify({registryScopes:PAGE_WIDGET_SCOPES.length,portableIds:ids.length,homePostBack:true,foreignSpecialRoutes:5,hiddenPlayerNotHydrated:true,audioRequests:audio,errors:error}));
}finally{await browser?.close();server.kill();await new Promise(ok=>api.close(ok))}
