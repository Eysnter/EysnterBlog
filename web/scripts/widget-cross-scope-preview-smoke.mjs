import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const stage = process.env.STUDIO_SSR_ENTRY;
assert.ok(stage,'Provide isolated staged server entry through STUDIO_SSR_ENTRY');
const apiPort=Number(process.env.DESIGN_FIXTURE_API_PORT||13511);
const frontPort=Number(process.env.DESIGN_FIXTURE_FRONT_PORT||13512);
const front='http://127.0.0.1:'+frontPort;
const origin='http://127.0.0.1:15173';
const requests=[]; let currentCount=12; let failArticles=false; let visitMode="none";
const articles=Array.from({length:12},(_,i)=>({id:12-i,slug:'article-'+(12-i),title:'Isolated Design Fixture Article '+String(12-i).padStart(2,'0'),published:'2026-01-10',updated:'2026-01-11',tags:['SECRET_REAL_TAG'],category:'SECRET_REAL_CATEGORY',description:'Safe test content',pinned:i===0,image:'https://example.invalid/never-load.jpg',raw_image:'https://example.invalid/never-load.jpg',words:20,revision:'SECRET_REAL_REVISION-'+i,body:'# SECRET_REAL_BODY'}));
const api=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname; requests.push(path);
 if(path==='/public/assets/site_images/avatar-test.webp'){res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(readFileSync(new URL('../public/images/design-preview-avatar-1.svg',import.meta.url)));return}
 if(path==='/articles'&&failArticles){res.writeHead(503).end();return} let data=path==='/articles'?articles.slice(0,currentCount):path.startsWith('/articles/')?articles.find(p=>p.id===Number(path.split('/').at(-1))):path==='/api/v1/site-config/public'?{site_name:'Fixture site',site_signature:'Fixture profile',profile_image:'/api/v1/proxy/oss/site_images/avatar-test.webp',visitAnalytics:{enabled:visitMode!=='none'&&visitMode!=='off',publicEnabled:visitMode!=='none'&&visitMode!=='off'},appearance_settings:visitMode==='none'?{}:{pageWidgets:{home:{left:[{id:'visit-stats',slot:'top'}],right:[]}}}}:path==='/api/v1/visit-analytics/public'?{enabled:true,publicEnabled:visitMode!=='denied',days:30,timezone:'Asia/Shanghai',pageviews:12345,visitors:6789,sessions:7890,averageDuration:90,through:'2026-01-23',privateMarker:'NEVER_RENDER_VISIT_SECRET'}:path==='/public/friends'?[]:path==='/public/circle'?{stats:{total_friends:0,subscribed_friends:0,total_articles:0,recent_week_articles:0,last_sync_at:null},sources:[],unsubscribed:[],articles:[]}:path==='/public/dashboard'?{uptime_days:90,uptime_hours:3,total_requests:1234,today_requests:23,total_visitors:321,today_visitors:12,average_requests_per_day:19,album_count:2,photo_count:9,diary_count:4,article_count:12,top_pages:[{path:'/',count:12}]}:path.startsWith('/public/')?[]:undefined;
 res.writeHead(data===undefined?404:200,{'Content-Type':'application/json'}).end(JSON.stringify(data??null));
});
await new Promise((ok,no)=>{api.on('error',no);api.listen(apiPort,'127.0.0.1',ok)});
const env={...process.env,HOST:'127.0.0.1',PORT:String(frontPort),BLOG_API_ORIGIN:'http://127.0.0.1:'+apiPort,ASTRO_NODE_LOGGING:'disabled'};
delete env.BLOG_PUBLIC_ORIGIN;
const server=spawn(process.execPath,[stage],{cwd:fileURLToPath(new URL('../',import.meta.url)),env,windowsHide:true,stdio:['ignore','ignore','pipe']});
server.stderr.on('data',c=>console.error(String(c).slice(0,1000)));
try {
 for(let i=0;i<80;i++){try{if((await fetch(front+'/')).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 const post=async (page,purpose='design',appearance={})=> {
  const response=await fetch(front+'/_appearance-preview/', {method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({page,mode:'light',purpose,appearance})});
  assert.equal(response.status,200,page+' failed');
  assert.match(response.headers.get('x-robots-tag')||'',/noindex/);
  return response.json();
 };
 const actual=async()=>{const r=await fetch(front+'/');assert.equal(r.status,200);return r.text()};
 let begin=requests.length;let html=await actual();assert.doesNotMatch(html,/data-visit-stats-state=/);assert.ok(!requests.slice(begin).includes('/api/v1/visit-analytics/public'));
 visitMode='off';begin=requests.length;html=await actual();assert.match(html,/data-visit-stats-state="disabled"/);assert.ok(!requests.slice(begin).includes('/api/v1/visit-analytics/public'));
 visitMode='ready';begin=requests.length;html=await actual();assert.match(html,/data-visit-stats-state="ready"/);assert.match(html,/12,345/);assert.doesNotMatch(html,/NEVER_RENDER_VISIT_SECRET/);assert.equal(requests.slice(begin).filter(p=>p==='/api/v1/visit-analytics/public').length,1);
 visitMode='denied';html=await actual();assert.match(html,/data-visit-stats-state="disabled"/);assert.doesNotMatch(html,/NEVER_RENDER_VISIT_SECRET/);
 visitMode='none';
 const globalIds=['profile','announcement','music','latest-moments','weather','quote','categories','series','tags','stats','visit-stats','calendar'];
 const reusable=['friend-site-card','friend-rules','friend-stats','friend-rss-mini','friend-status','friend-tags','circle-stats','circle-sources','circle-rank','circle-unsub','music-overview','music-player','music-categories','music-playlists','music-recent','skill-summary','skill-levels','skill-learning','skill-categories','skill-projects','dash-status','dash-content','dash-today'];
 const scopes=['default','home','post','friends','circle','music','skills','dashboard'];const summaries=[];
 for(const scope of scopes){
  const ids=[...globalIds,...reusable,...(scope==='post'?['toc']:[])],layout={left:ids.filter((_,i)=>i%2===0).map(id=>({id,slot:'top'})),right:ids.filter((_,i)=>i%2===1).map(id=>({id,slot:'top'}))};
  const before=requests.length,output=await post(scope,'design',{sidebar:{enable:true,arrangement:'dual',profileCardStyle:'minimal'},pageWidgets:{[scope]:layout}});
  const markers=[...output.html.matchAll(/data-design-widget="([^"]+)"/g)].map(x=>x[1]);
  for(const id of ids)assert.ok(markers.includes(id),scope+' missing '+id);
  assert.match(output.html,/data-visit-stats-state/);assert.match(output.html,/设计示例/);assert.ok(!requests.slice(before).includes('/api/v1/visit-analytics/public'));assert.match(output.html,/m3-profile--minimal/);assert.match(output.html,/data-design-profile-posts="\d+"/);assert.match(output.html,/data-design-profile-moments="\d+"/);assert.match(output.html,/data-design-profile-days="\d+"/);
  assert.ok(!requests.slice(before).some(p=>p==='/public/friends'||p==='/public/circle'),'design sample fetched actual social endpoints');
  assert.doesNotMatch(output.html,/SECRET_REAL_|never-load\.jpg/);
  summaries.push({scope,requested:ids.length,markers:[...new Set(markers)].length,bytes:Buffer.byteLength(output.html)});
 }
 for(const scope of ['home','music','skills','dashboard']){
  for(const profileCardStyle of ['shirone','reference','witchcat','minimal']){
   const output=await post(scope,'design',{sidebar:{enable:true,arrangement:'dual',profileCardStyle},pageWidgets:{[scope]:{left:[{id:'profile',slot:'top'}],right:[]}}});
   if(profileCardStyle==='shirone')assert.match(output.html,/class="[^"]*m3-profile p-3/);else assert.match(output.html,new RegExp('m3-profile--'+profileCardStyle));
   assert.match(output.html,/data-design-profile-posts="\d+"/);
  }
 }
 console.log(JSON.stringify({summaries,profileVariants:16}));
}finally{
 server.kill();await new Promise(ok=>api.close(ok));
}