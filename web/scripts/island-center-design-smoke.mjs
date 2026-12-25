import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
// Uses only isolated synthetic service, never the user's running database.
const entry=process.env.STUDIO_SSR_ENTRY;
assert.ok(entry,'Provide STUDIO_SSR_ENTRY pointing at staged SSR');
const apiPort=Number(process.env.ISLAND_CENTER_FIXTURE_API_PORT||13571);
const frontPort=Number(process.env.ISLAND_CENTER_FIXTURE_FRONT_PORT||13572);
const origin='http://127.0.0.1:15173',base='http://127.0.0.1:'+frontPort;
const requests=[];
const assets=readFileSync(new URL('../public/images/design-preview-avatar-1.svg',import.meta.url));
let articleCount=12;
const articles=Array.from({length:12},(_,i)=>({id:100+i,slug:'article-'+(100+i),title:'Public Fixture '+(i+1),published:'2026-02-05',updated:'2026-02-06',tags:['SECRET_FIXTURE_TAG'],category:'SECRET_FIXTURE_CATEGORY',description:'Fixture description',pinned:i===0,image:'https://example.invalid/never-load.jpg',words:12,revision:'SECRET_FIXTURE_REVISION',body:'SECRET_FIXTURE_BODY'}));
const api=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 requests.push(path);
 if(path==='/public/assets/site_images/avatar-test.webp'){res.writeHead(200,{'content-type':'image/svg+xml'}).end(assets);return}
 const payload=path==='/articles'?articles.slice(0,articleCount):path==='/api/v1/site-config/public'?{site_name:'Fixture Island',site_signature:'Fixture profile',profile_image:'/api/v1/proxy/oss/site_images/avatar-test.webp',appearance_settings:{theme:{siteTheme:'island-journal'}}}:path.startsWith('/public/')?[]:undefined;
 res.writeHead(payload===undefined?404:200,{'Content-Type':'application/json'}).end(JSON.stringify(payload??null));
});
await new Promise((ok,no)=>{api.on('error',no);api.listen(apiPort,'127.0.0.1',ok)});
const env={...process.env,HOST:'127.0.0.1',PORT:String(frontPort),BLOG_API_ORIGIN:'http://127.0.0.1:'+apiPort,ASTRO_NODE_LOGGING:'disabled'};
delete env.BLOG_PUBLIC_ORIGIN;
const server=spawn(process.execPath,[entry],{cwd:fileURLToPath(new URL('../',import.meta.url)),env,windowsHide:true,stdio:['ignore','ignore','pipe']});
server.stderr.on('data',chunk=>console.error(String(chunk).slice(0,700)));
try {
 for(let i=0;i<80;i++){try{if((await fetch(base+'/')).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 const post=async(page,siteTheme='island-journal',appearance={})=>{
  const response=await fetch(base+'/_appearance-preview/',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({page,mode:'light',purpose:'design',...(siteTheme===null?{}:{siteTheme}),appearance})});
  assert.equal(response.status,200,page+' '+siteTheme+' returned '+response.status);
  const value=await response.json();
  assert.match(value.html,/data-appearance-preview-purpose="design"/);
  if(siteTheme==='island-journal')assert.match(value.html,/data-site-theme="island-journal"/);
  return value;
 };
 const {html:old}=await post('home',null);
 assert.doesNotMatch(old,/data-site-theme="island-journal"/,'omitted selector must continue to render Shirone, even if saved default is Island');
 const instance='home-post-card--'+createHash('sha256').update('eysnter-center-card-v1:home-post-card:100').digest('hex').slice(0,24);
 const home=(await post('home','island-journal',{layout:{showCategoryBar:false,centerCardBackgrounds:{'home-post-card':{mode:'color',color:'#123abc',opacity:90}}}})).html;
 assert.match(home,new RegExp('data-center-card-instance="'+instance+'"'));
 assert.equal((home.match(/data-center-card-instance="home-post-card--[a-f0-9]{24}"/g)||[]).length,10);
 assert.doesNotMatch(home,/SECRET_FIXTURE_|never-load\.jpg|\/posts\/article-\d+\//);
 assert.match(home,/#123abc/,'configured center card background must be present');
 assert.doesNotMatch(home,/全部本页 \(/);
 const start=requests.length;
 const expected={post:['post-body-card'],friends:['friends-hero','friends-filter','friends-card','friends-apply'],circle:['circle-hero','circle-random','circle-toolbar','circle-article'],music:['music-header','music-playlists','music-playlist-card','music-tracks'],skills:['skills-main'],dashboard:['dashboard-hero','dashboard-pageviews','dashboard-visitors','dashboard-today-visitors','dashboard-today-pageviews','dashboard-trend','dashboard-rhythm','dashboard-activity','dashboard-devices','dashboard-browsers','dashboard-sources','dashboard-region','dashboard-popular','dashboard-footer'],default:[]};
 for(const [scope,markers] of Object.entries(expected)){
   const response=await post(scope,'island-journal',{pageWidgets:{[scope]:{left:[],right:[]}}});
   for(const marker of markers)assert.match(response.html,new RegExp('data-center-card="'+marker+'"'),scope+' missing '+marker);
   if(['friends','circle','music'].includes(scope))assert.doesNotMatch(response.html,/data-center-card-instance=/,scope+' fixture must not invent instance IDs');
   if(scope==='music')assert.doesNotMatch(response.html,/<audio\b/,'design must not deliver a player');
   if(scope==='post')assert.match(response.html,/Markdown/);
 }
 assert.ok(!requests.slice(start).some(p=>['/public/friends','/public/circle','/public/music','/public/comments/recent'].includes(p)),'private fixture path leaked a live public content request');
 const arranged=(await post('dashboard','island-journal',{pageWidgets:{dashboard:{left:[],right:[]}},layout:{dashboardSections:[{id:'trend',visible:false},{id:'metrics',visible:true},{id:'map',visible:false},{id:'activity',visible:true},{id:'rhythm',visible:true},{id:'donuts',visible:true}]}})).html;
 assert.doesNotMatch(arranged,/data-center-card="dashboard-(trend|region)"/);
 assert.ok(arranged.indexOf('data-center-card="dashboard-activity"')<arranged.indexOf('data-center-card="dashboard-rhythm"'));
 articleCount=0;
 const empty=(await post('home')).html;
 assert.match(empty,/data-design-feed-empty/);
 assert.doesNotMatch(empty,/data-center-card-instance=/);
 console.log('Island native design scope, stable post IDs, privacy, carousel controls, center config and dashboard ordering verified.');
}finally{server.kill();api.closeAllConnections();api.close();}
