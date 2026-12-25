import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
const entry=process.env.STUDIO_SSR_ENTRY;
assert.ok(entry,'Provide STUDIO_SSR_ENTRY for isolated build');
const apiPort=Number(process.env.ANALYTICS_FIXTURE_API_PORT||13505), port=Number(process.env.ANALYTICS_FIXTURE_FRONT_PORT||13506), front='http://127.0.0.1:'+port;
let enabled=true, empty=false, withSidebars=false;
const same={mode:'gradient',gradient:'sakura-mist',opacity:95};
let saved={layout:{cardDecorMode:'watermark',cardDecorOpacity:24,centerCardBackgrounds:{'home-post-card':same}},pageWidgets:{home:{left:[{id:'profile',slot:'top',cardBg:same},{id:'calendar',slot:'top',cardBg:same}],right:[{id:'tags',slot:'sticky',cardBg:{mode:'transparent'}}]}}};const initial=structuredClone(saved);
const articles=Array.from({length:12},(_,i)=>({id:100+i,slug:'article-'+(100+i),title:'Public fixture article '+(i+1),published:'2026-01-'+String(i+1).padStart(2,'0'),updated:'2026-01-20',tags:['教程'],category:'Markdown',description:'Public demo summary',pinned:false,image:'',raw_image:'',words:100,body:'# Public safe demo',is_public:true}));
const api=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1'), path=url.pathname;
 let payload;
 if(path==='/api/v1/visit-analytics/public/dashboard'){
  const days=Number(url.searchParams.get('days')||30);
  const trend=Array.from({length:days},(_,i)=>{const visits=38+((i*29+11)%71)+Math.round(i/3)+((i%7===5)?26:0);return {date:new Date(Date.UTC(2026,11,24-days+i+1)).toISOString().slice(0,10),pageviews:empty?0:visits,visitors:empty?0:Math.round(visits*.46),sessions:empty?0:Math.round(visits*.57)}});
  const rank=empty?[]:[{name:'desktop',count:140},{name:'mobile',count:62}];
  payload={enabled,publicEnabled:enabled,dashboardEnabled:enabled,articlePublicEnabled:false,days,timezone:'Asia/Shanghai',pageviews:trend.reduce((n,r)=>n+r.pageviews,0),visitors:trend.reduce((n,r)=>n+r.visitors,0),sessions:trend.reduce((n,r)=>n+r.sessions,0),averageDuration:empty?0:78,online:empty?0:5,bounceRate:empty?null:42,trend:enabled?trend:[],pages:rank.map((r,i)=>({...r,name:i?'/archive/':'/'})),sources:rank.map((r,i)=>({...r,name:i?'example.invalid':'direct'})),devices:rank,browsers:rank.map((r,i)=>({...r,name:i?'firefox':'chrome'})),countries:rank.map((r,i)=>({...r,name:i?'日本':'中国'})),articles:[],activity:empty?[]:Array.from({length:168},(_,i)=>{const day=Math.floor(i/24),hour=i%24,count=hour<7?0:Math.max(0,Math.round(16*Math.sin((hour-6)*Math.PI/18)+(i*17%19)+(day>=5?10:0)));return{day,hour,count}}).filter(row=>row.count>=3),geoAvailable:true,through:null};
 }else if(path==='/api/v1/site-config/public')payload={site_name:'Eysnter Blog · 隔离验收示例',site_signature:'独立测试数据',appearance_settings:{...saved,sidebar:{enable:false},extras:{mascot:{enable:false}},pageWidgets:{...saved.pageWidgets,dashboard:withSidebars?{left:[{id:'dash-status',slot:'top'},{id:'dash-traffic',slot:'top'}],right:[{id:'dash-today',slot:'top'},{id:'dash-sources',slot:'top',collapseAfter:1}]}:{left:[],right:[]}}},visitAnalytics:{enabled:false,publicEnabled:false}};
 else if(path==='/public/dashboard')payload={uptime_days:90,uptime_hours:2,total_requests:99999,today_requests:88888,total_visitors:77777,today_visitors:66666,average_requests_per_day:0,album_count:2,photo_count:5,diary_count:0,article_count:2,top_pages:[{path:'/private-should-not-show/',count:9999}]};
 else if(path==='/articles')payload=articles;else if(path.startsWith('/articles/'))payload=articles.find(a=>a.id===Number(path.split('/').at(-1)));else if(path.startsWith('/public/'))payload=[];
 if(payload===undefined){res.writeHead(404).end();return}
 res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(payload));
});
await new Promise((ok,no)=>{api.once('error',no);api.listen(apiPort,'127.0.0.1',ok)});
const env={...process.env,HOST:'127.0.0.1',PORT:String(port),BLOG_API_ORIGIN:'http://127.0.0.1:'+apiPort,ASTRO_NODE_LOGGING:'disabled'};
delete env.BLOG_PUBLIC_ORIGIN;
const server=spawn(process.execPath,[entry],{cwd:fileURLToPath(new URL('../',import.meta.url)),env,windowsHide:true,stdio:['ignore','ignore','pipe']});
server.stderr.on('data',c=>console.error(String(c).slice(0,1000)));

let browser;
const admin='http://127.0.0.1:15173', localFront='http://127.0.0.1:13471';
const wait=async(f,label,ms=30000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await f();if(last)return last}catch(e){last=e.message}await new Promise(r=>setTimeout(r,180))}throw Error(label+' '+last)};
try{
 await wait(async()=>{const r=await fetch(front+'/dashboard/');return r.ok},'server startup');
 browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:1600,height:1000},extraHTTPHeaders:{DNT:'1'},reducedMotion:'reduce'});
 const errors=[],writes=[],leaks=[];
 await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname,m=req.method();
   if(req.resourceType()==='media'||/\.(mp3|flac|ogg|m4a|wav|mp4|webm)(?:$|\?)/i.test(p))return route.abort();
   if(u.origin===front)return ['GET','HEAD'].includes(m)?route.continue():route.abort();
   if(u.origin===localFront){
     const headers=await req.allHeaders();if(headers.authorization||headers.cookie)leaks.push(p);
     if(p.startsWith('/_workbench-font')||p.startsWith('/_appearance-preview')||/^\/(_astro|assets|images|fonts|media\/assets|shell-styles|_workbench-frame)\//.test(p)){
       if(p.startsWith('/_appearance-preview')&&m==='POST'){const d=req.postDataJSON();assert.equal(d.purpose,'design');assert.ok(!d.appearance?.extras)}
       if(m==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
       return route.fulfill({response:await route.fetch({url:front+p+u.search})});
     }
     return route.abort();
   }
   if(u.origin!==admin)return route.abort();
   if(!p.includes('/api/v1/'))return ['GET','HEAD'].includes(m)?route.continue():route.abort();
   let data={};
   if(p.endsWith('/auth/refresh'))data={access_token:'fixture-center-token'};
   else if(p.endsWith('/users/me'))data={id:17,username:'fixture',is_superuser:true,is_active:true};
   else if(p.endsWith('/md-files/'))data={files:articles,total:articles.length};
   else if(p.endsWith('/site-config/appearance')){if(m==='PUT'){writes.push(p);saved=req.postDataJSON().settings;}data={settings:saved}}
   else if(!['GET','HEAD','OPTIONS'].includes(m))return route.abort();
   return route.fulfill({json:data});
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));

 await page.goto(front+'/dashboard/',{waitUntil:'domcontentloaded'});await page.locator('[data-public-analytics-state="ready"]').waitFor();
 await page.goto(admin+'/appearance?tab=widgets',{waitUntil:'domcontentloaded'});
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');
 const frame=page.frameLocator('.wsp-live-center');
 const post=frame.locator('[data-center-card-instance^="home-post-card--"]').first();
 await post.waitFor({timeout:40000});
 await wait(async()=>await post.getAttribute("tabindex")==="0","individual selection shim ready",40000);
 const ids=await frame.locator('[data-center-card-instance^="home-post-card--"]').evaluateAll(els=>els.map(e=>e.getAttribute('data-center-card-instance')));
 assert.equal(ids.length,10);assert.equal(new Set(ids).size,ids.length);
 await post.click();await page.getByText('仅此卡片',{exact:true}).waitFor({timeout:15000});
 await page.getByRole('radio',{name:'纯色',exact:true}).click();await page.getByRole('button',{name:'薄荷冰绿',exact:true}).click();
 await wait(async()=>/color\(srgb|238, 249, 244/.test(await frame.locator('[data-center-card-instance="'+ids[0]+'"]').evaluate(el=>getComputedStyle(el).backgroundColor)),'individual color preview',40000);
 await page.getByRole('button',{name:'保存配置',exact:true}).click();const confirm=page.getByRole('button',{name:'确认保存',exact:true});if(await confirm.isVisible())await confirm.click();
 await wait(()=>writes.length>0,'fixture save');
 assert.equal(saved.layout.centerCardBackgrounds[ids[0]].color,'#eef9f4');
 assert.deepEqual(saved.pageWidgets.home,initial.pageWidgets.home,'single main card mutated sidebar');
 assert.equal(saved.layout.centerCardBackgrounds['home-post-card'].gradient,'sakura-mist');
 console.log('Individual published card selected, saved by stable token; side and type settings unchanged');
 await page.getByRole('button',{name:'编辑同类默认背景',exact:true}).click();
 await page.getByRole('radio',{name:'原始样式',exact:true}).click();
 await wait(async()=>{const p=frame.locator('[data-center-card-instance="'+ids[1]+'"]');return (await p.evaluate(el=>getComputedStyle(el).backgroundImage))==='none'},'original background on another article',40000);
 const patterns=await frame.locator('[data-center-card="home-post-card"]').evaluateAll(els=>els.map(el=>({marker:el.hasAttribute('data-card-decor'),mask:getComputedStyle(el,'::after').maskImage})));
 assert.ok(patterns.every(p=>!p.marker&&!p.mask.includes('card-decor')));
 console.log('Article default background restored without a decorative pattern; individual custom setting preserved');
 const undo=page.getByRole('button',{name:/撤销/}).first();await undo.click();
 await page.getByRole('button',{name:'清理这组左右栏重复背景',exact:true}).waitFor({timeout:15000});await page.getByRole('button',{name:'清理这组左右栏重复背景',exact:true}).click();
 await page.getByRole('button',{name:'仅清理重复背景',exact:true}).click();
 await page.getByRole('button',{name:'保存配置',exact:true}).click();if(await confirm.isVisible())await confirm.click();
 await wait(()=>writes.length>1,'repair save');assert.equal(saved.pageWidgets.home.left[0].cardBg,undefined);assert.equal(saved.pageWidgets.home.left[1].cardBg,undefined);assert.equal(saved.pageWidgets.home.right[0].cardBg.mode,'transparent');assert.equal(saved.layout.centerCardBackgrounds[ids[0]].color,'#eef9f4');
 console.log('Targeted repair removed only duplicates, preserving other custom backgrounds and article override');
 await page.getByText('选择单篇公开文章',{exact:true}).click();await page.getByRole('button',{name:'Public fixture article 1',exact:true}).waitFor({timeout:15000});
 console.log('Authenticated picker includes beyond the first ten preview');
 await page.screenshot({path:'../.local/workbench-v2-instance-repair.png'});
 assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);
 await context.unrouteAll({behavior:'wait'});console.log('WORKBENCH V2 integration passed');
}finally{await browser?.close();server.kill();api.close()}
