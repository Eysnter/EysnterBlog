import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const stage = process.env.STUDIO_SSR_ENTRY;
assert.ok(stage,'Provide isolated staged server entry through STUDIO_SSR_ENTRY');
const apiPort=Number(process.env.DESIGN_FIXTURE_API_PORT||13491);
const frontPort=Number(process.env.DESIGN_FIXTURE_FRONT_PORT||13492);
const front='http://127.0.0.1:'+frontPort;
const origin='http://127.0.0.1:15173';
const requests=[]; let currentCount=12; let failArticles=false;
const articles=Array.from({length:12},(_,i)=>({id:12-i,slug:'article-'+(12-i),title:'Isolated Design Fixture Article '+String(12-i).padStart(2,'0'),published:'2026-01-10',updated:'2026-01-11',tags:['SECRET_REAL_TAG'],category:'SECRET_REAL_CATEGORY',description:'Safe test content',pinned:i===0,image:'https://example.invalid/never-load.jpg',raw_image:'https://example.invalid/never-load.jpg',words:20,revision:'SECRET_REAL_REVISION-'+i,body:'# SECRET_REAL_BODY'}));
const api=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname; requests.push(path);
 if(path==='/public/assets/site_images/avatar-test.webp'){res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(readFileSync(new URL('../public/images/design-preview-avatar-1.svg',import.meta.url)));return}
 if(path==='/articles'&&failArticles){res.writeHead(503).end();return} let data=path==='/articles'?articles.slice(0,currentCount):path.startsWith('/articles/')?articles.find(p=>p.id===Number(path.split('/').at(-1))):path==='/api/v1/site-config/public'?{site_name:'Fixture site',site_signature:'Fixture profile',profile_image:'/api/v1/proxy/oss/site_images/avatar-test.webp',appearance_settings:{}}:path==='/public/friends'?[]:path==='/public/circle'?{stats:{total_friends:0,subscribed_friends:0,total_articles:0,recent_week_articles:0,last_sync_at:null},sources:[],unsubscribed:[],articles:[]}:path==='/public/dashboard'?{uptime_days:90,uptime_hours:3,total_requests:1234,today_requests:23,total_visitors:321,today_visitors:12,average_requests_per_day:19,album_count:2,photo_count:9,diary_count:4,article_count:12,top_pages:[{path:'/',count:12}]}:path.startsWith('/public/')?[]:undefined;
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
 const home=await post('home','design',{layout:{globalCoverDisplay:'show',pageSize:2},pageWidgets:{home:{left:[{id:'profile',slot:'top'}],right:[]}}});
 assert.equal(home.purpose,'design');
 assert.match(home.html,/data-appearance-preview-purpose="design"/);
 assert.match(home.html,/design-preview-cover\.svg/);
 assert.match(home.html,/\/media\/assets\/site_images\/avatar-test\.webp\//);
 let last=-1;
 for(let i=12;i>=3;i--){const offset=home.html.indexOf('Isolated Design Fixture Article '+String(i).padStart(2,'0'));assert.ok(offset>last,'must show canonical first ten in order');last=offset;}
 assert.doesNotMatch(home.html,/Isolated Design Fixture Article 0[12]|never-load\.jpg|SECRET_REAL_|\/posts\/article-\d+\//,'design feed excludes records 11+ and remote metadata');
 currentCount=3;
 const smaller=await post('home');
 assert.doesNotMatch(smaller.html,/data-design-feed-empty|示例 · 把想法整理成文章|Isolated Design Fixture Article 09/);
 assert.match(smaller.html,/Isolated Design Fixture Article 10/);
 currentCount=0;
 const empty=await post('home');
 assert.match(empty.html,/data-design-feed-empty/);
 assert.match(empty.html,/示例 · 把想法整理成文章/);
 failArticles=true;
 const failed=await fetch(front+'/_appearance-preview/',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({page:'home',mode:'light',purpose:'design',appearance:{}})});
 assert.equal(failed.status,503);
 failArticles=false;currentCount=12;
 const validBanner=await post('home','design',{theme:{wallpaperMode:'banner'},banner:{desktopImages:['/images/design-preview-cover.svg']}});
 assert.ok(validBanner.html.includes('data-design-banner-valid="true"'),'existing local design banner not verified');
 const invalidBanner=await post('home','design',{theme:{wallpaperMode:'banner'},banner:{desktopImages:['/images/no-such-design-image.svg']}});
 assert.ok(invalidBanner.html.includes('data-design-banner-valid="false"'),'missing design banner was not marked unavailable');
 const hidden=await post('home','design',{layout:{globalCoverDisplay:'hide'}});
 assert.doesNotMatch(hidden.html,/design-preview-cover\.svg/);
 const article=await post('post','design',{pageWidgets:{post:{left:[{id:'profile',slot:'top'}],right:[{id:'toc',slot:'top'}]}}});
 assert.match(article.html,/Markdown 写作手册/); assert.doesNotMatch(article.html,/SECRET_REAL_|never-load\.jpg|Isolated Design Fixture Article/);
 for(const marker of [/data-appearance-preview-purpose="design"/,/<table[ >]/,/<mark[ >]/,/expressive-code/,/class="katex/,/class="image-grid/,/m3-marker/,/footnote/,/m3-collapse/,/m3-field/,/m3-code-tree/,/m3-abbreviation/,/m3-spoiler/,/设计预览/]) assert.match(article.html,marker,String(marker));
 assert.equal((await fetch(front+article.path)).status,404,'demo article must remain inaccessible via public GET');
 assert.equal((await fetch(front+'/_appearance-preview/')).status,403);
 const calls=requests.length;
 const friends=await post('friends');
 assert.match(friends.html,/示例 · 云间笔记/);
 const circle=await post('circle');
 assert.match(circle.html,/样例：把灵感写成清单/);
 assert.ok(!requests.slice(calls).some(p=>p==='/public/friends'||p==='/public/circle'),'design mode fetched real social APIs');
 const live=await post('friends','live');
 assert.doesNotMatch(live.html,/示例 · 云间笔记/);
 assert.ok(requests.slice(calls).includes('/public/friends'),'live mode did not read ordinary public data');
 const ordinary=await fetch(front+'/').then(r=>r.text());
 assert.doesNotMatch(ordinary,/data-appearance-preview-purpose="design"|design-preview-cover\.svg/);
 for(const scope of ['default','music','skills','dashboard']){const fixture=await post(scope);assert.match(fixture.html,/data-appearance-preview-purpose="design"/);}
 // All catalog styles must be present as actual SSR DOM, including dynamic widgets.
 const universal=['profile','announcement','music','latest-moments','weather','quote','categories','series','tags','stats','visit-stats','calendar'];
 const dedicated={friends:['friend-site-card','friend-rules','friend-stats','friend-rss-mini','friend-status','friend-tags'],circle:['circle-stats','circle-sources','circle-rank','circle-unsub'],music:['music-overview','music-player','music-categories','music-playlists','music-recent'],skills:['skill-summary','skill-levels','skill-learning','skill-categories','skill-projects'],dashboard:['dash-status','dash-content','dash-today','dash-traffic','dash-activity','dash-popular','dash-sources','dash-devices','dash-browsers','dash-regions']};
 const catalogScopes={post:[...universal,'toc'],...dedicated};
 const pageWidgets=Object.fromEntries(Object.entries(catalogScopes).map(([scope,ids])=>[scope,{left:ids.filter((_,i)=>i%2===0).map(id=>({id,slot:'top'})),right:ids.filter((_,i)=>i%2!==0).map(id=>({id,slot:'top'}))}]));
 const socialLinks=['bilibili','pixiv','github','twitter'].map(name=>({name,icon:'fa7-brands:'+name,url:'https://example.invalid/'}));
 const catalogAppearance={sidebar:{enable:true,arrangement:'dual',side:'left',socialLinks},pageWidgets};
 const {chromium}=await import('@playwright/test');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const browserPage=await browser.newPage();
  await browserPage.route('**/*',route=>route.abort());
  const all=new Set();
  for(const [scope,ids] of Object.entries(catalogScopes)){
   const response=await post(scope,'design',catalogAppearance);
   const missing=await browserPage.evaluate(({html,ids})=>{const doc=new DOMParser().parseFromString(html,'text/html');return ids.filter(id=>{const wrapper=doc.querySelector('[data-design-widget="'+id+'"]');return !wrapper||!wrapper.querySelector('widget-layout,.wc3-card,.m3-profile')})},{html:response.html,ids});
   assert.deepEqual(missing,[],scope+' preview wrappers are absent or empty');
   for(const id of ids)all.add(id);
   if(scope==='post'){
    for(const mark of ['data-design-brand="bilibili"','data-design-brand="pixiv"','data-design-brand="github"','data-design-brand="twitter"','m3-calendar__day--has-posts','示例城市','示例 · 晨间旋律','写作入门（示例）','示例 · 整理新的学习笔记。']) assert.ok(response.html.includes(mark),mark+' missing from real SSR');
   }
   if(scope==='friends'){
    for(const mark of ['fr-tag-cloud','fr-cloud-tag','fr-mini-stat','fr-status-form','fr-status-url','fr-my-avatar','/media/assets/site_images/avatar-test.webp/'])assert.ok(response.html.includes(mark),mark+' missing');
   }
  }
  assert.equal(all.size,43);
  const cross=await post('home','design',{pageWidgets:{home:{left:[{id:'dash-sources',slot:'top',collapseAfter:1}],right:[{id:'dash-traffic',slot:'top'}]}}});
  const crossResult=await browserPage.evaluate(html=>{const doc=new DOMParser().parseFromString(html,'text/html');return {rows:doc.querySelectorAll('[data-design-widget="dash-sources"] .rank-body li').length,chart:!!doc.querySelector('[data-design-widget="dash-traffic"] .trend-panel')}},cross.html);
  assert.deepEqual(crossResult,{rows:1,chart:true},'cross-scope statistics card must respect its own row limit');
  console.log('43 real, populated widget DOM wrappers verified; cross-page analytics settings verified');
 } finally { await browser.close(); }

 console.log('Design fixture all eight scopes and isolation passed at '+front);
 if(process.argv.includes('--serve-only')){console.log('DESIGN_FIXTURE_READY '+front);await new Promise(resolve=>{process.once('SIGTERM',resolve);process.once('SIGINT',resolve)});}
} finally {server.kill();api.closeAllConnections();api.close();}
