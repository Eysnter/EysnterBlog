import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const out=new URL('../../admin/public/widget-studio/',import.meta.url);
await mkdir(out,{recursive:true});
const item=(id,collapseAfter=undefined)=>({id,slot:'top',...(collapseAfter?{collapseAfter}:{})});
const group=(left,right)=>({left:left.map(x=>item(x)),right:right.map(x=>item(x))});
const base=group(['profile','announcement','categories','series','music','latest-moments'],['tags','stats','calendar','weather','quote']);
const pageWidgets={home:base,default:base,post:group(['profile','tags'],['toc','calendar']),friends:group(['friend-site-card','friend-rules','friend-stats'],['friend-rss-mini','friend-status','friend-tags']),circle:group(['circle-stats','circle-sources'],['circle-rank','circle-unsub']),music:group(['music-overview'],['music-player','music-categories','music-playlists','music-recent']),skills:group(['skill-summary','skill-levels'],['skill-learning','skill-categories','skill-projects']),dashboard:group(['dash-status'],['dash-content','dash-today'])};
const dt='2026-05-23T12:00:00.000Z';
const articles=['写在博客开始的地方','用 Astro 构建个人博客','一个春日的随笔','从零开始学习 TypeScript','网页设计中的留白','关于阅读和写作的习惯','记录生活里的小美好'].map((title,i)=>({id:i+1,slug:'article-'+(i+1),title,published:dt,updated:dt,tags:[['生活','随笔','日常'],['前端','Astro','开发'],['随笔','日常'],['TypeScript','开发','前端']][i%4],category:['生活随笔','技术笔记','学习记录'][i%3],description:'在这里记录学习、生活和有趣的想法。一起探索热爱，发现更多的可能。',pinned:i===0,image:'',words:430+i*123,revision:'studio-fixture-'+(i+1),body:'# 开始探索\n\n记录每一次思考，让知识和灵感相遇。\n\n## 学习与实践\n\n保持好奇心，不断尝试新的事物。\n\n### 小小的发现\n\n在平凡生活中寻找可爱的细节。\n\n## 总结\n\n希望每一次记录都带来新的收获。'}));
const friends=['星空漫游','小小日记','青柠空间'].map((name,i)=>({id:i+1,name,title:name,desc:'分享日常与学习笔记的小站',siteurl:'https://example.com/'+i,imgurl:'',url:'https://example.com/'+i,avatar:'',avatar_url:'',description:'分享日常与学习笔记的小站',tags:['博客','生活'],category:'个人博客',rss_url:'',rss_status:'active',is_mutual:true,last_article_at:dt}));
const circleAr=articles.slice(0,4).map((a,i)=>({id:i+1,link_id:1,friend_name:friends[0].name,friend_url:friends[0].url,friend_avatar:'',title:a.title,article_url:'https://example.com/article/'+i,summary:a.description,published_at:dt,is_own_site:false,is_recommended:false}));
const sources=friends.map(f=>({...f,article_count:2,rss_error:'',is_recommended:false}));
const sections={friends,circle:{stats:{total_friends:3,subscribed_friends:2,total_articles:7,own_articles:3,recent_week_articles:3,last_sync_at:dt},articles:circleAr,sources,unsubscribed:sources.slice(2)},music:[{id:'1',title:'轻音乐精选',description:'在安静时刻聆听',url:'',track_count:3,tracks:['晴空','森林漫步','晚风'].map((title,i)=>({id:String(i+1),title,artist:'示例艺人',duration:187,category:'pop',play_count:6-i,is_favorite:!i,url:'',src:''}))}],skills:['JavaScript','HTML / CSS','TypeScript','Git'].map((name,i)=>({id:i+1,name,category:i===3?'开发工具':'前端开发',description:'持续学习与项目实践',level:['advanced','intermediate','beginner'][i%3],learning_days:180+i*120,project_ids:[1,2]})),dashboard:{uptime_days:365,uptime_hours:4,total_requests:12400,today_requests:36,total_visitors:860,today_visitors:14,average_requests_per_day:35,album_count:3,photo_count:28,diary_count:12,article_count:7,top_pages:[{path:'/',count:44},{path:'/about/',count:12}]},moments:[],albums:[]};
let sidebar={profileCardStyle:'shirone',tagChipStyle:'shirone',tagSortMode:'shirone',announcementClosable:true};
const profile=()=>({site_name:'示例博客',site_signature:'记录生活 · 分享热爱',site_announcement:'欢迎来到我的博客。一起记录生活与学习中的点滴吧！',appearance_settings:{sidebar,pageWidgets,extras:{},layout:{},article:{}}});
const proxy=createServer((req,res)=>{let path=new URL(req.url,'http://localhost').pathname;let data=path==='/api/v1/site-config/public'?profile():path==='/articles'?articles:path.startsWith('/articles/')?articles.find(x=>x.id===Number(path.split('/').at(-1))):path.startsWith('/public/')?sections[path.split('/')[2]]??[]:undefined;res.writeHead(data===undefined?404:200,{'Content-Type':'application/json'}).end(JSON.stringify(data??null))});
const fixtureApiPort=Number(process.env.STUDIO_FIXTURE_API_PORT||13483),fixtureFrontPort=Number(process.env.STUDIO_FIXTURE_FRONT_PORT||13484);await new Promise((ok,no)=>{proxy.on('error',no);proxy.listen(fixtureApiPort,'127.0.0.1',ok)});
const service=spawn(process.execPath,[process.env.STUDIO_SSR_ENTRY||'dist/server/entry.mjs'],{cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,ASTRO_NODE_LOGGING:'disabled',BLOG_API_ORIGIN:'http://127.0.0.1:'+fixtureApiPort,PORT:String(fixtureFrontPort),HOST:'127.0.0.1'},windowsHide:true,stdio:['ignore','ignore','pipe']});
service.stderr.on('data',c=>console.error(String(c).slice(0,800)));
const origin='http://127.0.0.1:'+fixtureFrontPort;
let b;
const manifest={};
let p;
async function save(key,sel,cap){try{let el=p.locator(sel).filter({visible:true}).first();if(!await el.count())return console.log('missing',key,sel);let box=await el.boundingBox();if(!box||box.width<20||box.height<15)return; if(cap&&box.height>cap){await el.evaluate((e,c)=>{e.style.maxHeight=c+'px';e.style.overflow='hidden'},cap)};await el.scrollIntoViewIfNeeded();await p.waitForTimeout(100);const shots=await el.screenshot({type:'jpeg',quality:75,timeout:4000,animations:'disabled'});await writeFile(new URL(key+'.jpg',out),shots);manifest[key]=key+'.jpg';console.log('saved',key);}catch(e){console.log('skip',key,String(e).slice(0,140))}}
async function navigate(path){await p.goto(origin+path,{waitUntil:'domcontentloaded',timeout:18000});await p.addStyleTag({content:'*{animation-duration:0s!important;transition-duration:0s!important} .onload-animation{opacity:1!important;transform:none!important} html{scroll-behavior:auto!important} #eysnter-langcore-mascot,#floating-controls,.mascot-root,.mascot-bubble{display:none!important}'});await p.waitForTimeout(950);await p.evaluate(()=>document.fonts.ready);}
try{for(let n=0;n<45;n++){try{const r=await fetch(origin+'/');if(r.ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
if(process.argv.includes('--serve-only')){console.log('STUDIO_FIXTURE_READY '+origin);await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve)});process.exitCode=0;}else{
b=await chromium.launch({channel:'chrome',headless:true});
p=await b.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1,colorScheme:'light',reducedMotion:'reduce'});
await p.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===origin||u.protocol==='data:'||u.protocol==='blob:'?r.continue():r.abort()});
if(!process.argv.includes('--responsive-only')){
await navigate('/');
console.log('home selectors:',await p.locator('widget-layout').evaluateAll(es=>es.map(e=>e.dataset.id)));
await save('nav','#navbar',80);await save('avatar','.m3-profile img',180);await save('page-home','#swup-container',760);
for(const k of ['announcement','categories','series','latest-moments','tags','calendar'])await save(k,'widget-layout[data-id="'+k+'"]',380);
for (const [key,actual] of Object.entries({music:'sidebar-music-player',stats:'site-stats',weather:'weather-widget',quote:'quote-of-the-day'})) await save(key,'widget-layout[data-id="'+actual+'"]',380); await save('profile-shirone','.m3-profile',500);
for(const style of ['reference','minimal','witchcat']){sidebar={...sidebar,profileCardStyle:style};await navigate('/');await save('profile-'+style,'.m3-profile',500)}
await navigate('/posts/article-1/');await save('page-post','#swup-container',760);await save('toc','widget-layout[data-id="toc"],#toc',360);
for(const scope of ['friends','circle','music','skills','dashboard']){
 try{await navigate('/'+scope+'/')}catch(e){console.log('scope skipped',scope,String(e).slice(0,100));continue} await save('page-'+scope,'.wc3-center',760);
 console.log(scope,await p.locator('.wc3-left .wc3-top-group > div, .wc3-right .wc3-top-group > div').evaluateAll(es=>es.map(e=>e.textContent?.replace(/\s+/g,' ').slice(0,45))));
 const pair=pageWidgets[scope];
 for(const col of ['left','right'])for(const [i,entry] of pair[col].entries()){
 const sels='.wc3-'+col+' .wc3-top-group > div';
 await save(entry.id,sels+':nth-child('+(i+1)+')',360);
 }
}
}else{Object.assign(manifest,JSON.parse(await (await import('node:fs/promises')).readFile(new URL('manifest.json',out),'utf8')))}
for(const [device,width] of [['tablet',820],['mobile',390]]){
 await p.setViewportSize({width,height:900});
 for(const scope of ['home','post','friends','circle','music','skills','dashboard']){
  const path=scope==='home'?'/':scope==='post'?'/posts/article-1/':'/'+scope+'/';
  try{await navigate(path)}catch(e){console.log('responsive skip',device,scope);continue}
  if(scope==='home')await save('nav-'+device,'#navbar',80);
  await save('page-'+scope+'-'+device,scope==='home'||scope==='post'?'#swup-container':'.wc3-center',760);
 }
}
await writeFile(new URL('manifest.json',out),JSON.stringify(manifest,null,2)+'\n');
}}finally{await b?.close();service.kill();proxy.closeAllConnections();proxy.close();}
