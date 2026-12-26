/** Real built ChatApp + admin HMR owner handoff, with all chat API/WS requests mocked. */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const admin='http://127.0.0.1:15173',publicOrigin='http://127.0.0.1:13471',candidate='http://127.0.0.1:13487';
const jwt='fixture-backend-jwt-never-public',token='eychat_'+('S'.repeat(43));
const identity={id:133,public_id:'owner-fixture',nickname:'测试站主',avatar_url:null,role:'admin',source:'local'};
const session={token,identity,expires_at:new Date(Date.now()+15*60000).toISOString()};
const rooms=[{id:1,slug:'pub',title:'公开大厅',description:'公开',kind:'text',is_public:true,is_active:true,created_at:new Date().toISOString()},{id:2,slug:'private',title:'站主密室',description:'仅站主',kind:'text',is_public:false,is_active:true,created_at:new Date().toISOString()}];
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
let exchanges=0,ownerRoomReads=0,privateHistory=0,wsAuth=0,errors=[],leaks=[],unexpected=[];
const prove=async(fn,label,ms=20000)=>{const stop=Date.now()+ms;while(Date.now()<stop){try{if(await fn())return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error(label)};
await ctx.routeWebSocket('**/*',ws=>{
 const url=ws.url(),parsed=new URL(url);if(!['/public/chat/ws','/api/chat/ws'].includes(parsed.pathname))return;assert.equal(parsed.search,'','chat socket URL must not contain token');
 ws.onMessage(raw=>{const data=JSON.parse(String(raw));if(JSON.stringify(data).includes(jwt))leaks.push('admin jwt in socket');if(data.type==='auth'){assert.equal(data.token,token);wsAuth++;ws.send(JSON.stringify({type:'ready',identity,room_id:data.room_id}));ws.send(JSON.stringify({type:'presence',room_id:data.room_id,items:[identity],online_count:1}))}else if(data.type==='subscribe')ws.send(JSON.stringify({type:'presence',room_id:data.room_id,items:[identity],online_count:1}));else if(data.type==='ping')ws.send(JSON.stringify({type:'pong'}))})
});
await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/\/$/,'')||'/',method=req.method();
 if(u.origin===publicOrigin){
  const h=await req.allHeaders();
  if(JSON.stringify({h,url:req.url(),body:req.postData()}).includes(jwt))leaks.push('admin JWT public request '+p);
  if(p.startsWith('/api/chat/')){
   if(h.authorization&&h.authorization!=='Bearer '+token)leaks.push('unexpected public auth '+p);
   if(method!=='GET'){unexpected.push(method+' '+p);return route.fulfill({status:403,json:{detail:'blocked fixture mutation'}})}
   if(p.endsWith('/settings'))return route.fulfill({json:{enabled:true,allow_guest_read:false,allow_guest_write:true,allow_uploads:false,radio_enabled:false,matrix_enabled:false}});
   if(p.endsWith('/rooms')){if(h.authorization==='Bearer '+token){ownerRoomReads++;return route.fulfill({json:{items:rooms,server_time:new Date().toISOString()}})}return route.fulfill({json:{items:[],server_time:new Date().toISOString()}})}
   if(p.endsWith('/matrix/public-status'))return route.fulfill({json:{enabled:false,connection_state:'disabled'}});
   if(/\/rooms\/[12]\/messages$/.test(p)){
    const privateRoom=p.includes('/rooms/2/');
    if(privateRoom){assert.equal(h.authorization,'Bearer '+token);privateHistory++}
    return route.fulfill({json:{items:privateRoom?[{id:1,room_id:2,client_id:'fixture',author:identity,text:'仅站主历史夹具',created_at:new Date().toISOString(),is_pinned:false,reactions:[]}]:[],next_before:null,has_more:false}})
   }
   if(p.endsWith('/presence'))return route.fulfill({json:{items:[identity],online_count:1}});
   if(p.endsWith('/radio'))return route.fulfill({json:{enabled:false,current:null,queue:[],paused:true}});
   return route.fulfill({json:{}});
  }
  if(p==='/chat'||/^\/(?:_astro|images|fonts|assets|static)\//.test(p)){
   assert.ok(!h.authorization,'no credential on candidate assets');
   const response=await route.fetch({url:candidate+u.pathname+u.search});return route.fulfill({response});
  }
  return route.abort();
 }
 if(u.origin!==admin)return route.abort();
 if(!p.startsWith('/api/'))return ['GET','HEAD','OPTIONS'].includes(method)?route.continue():route.abort();
 if(p.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:jwt}});
 if(p.endsWith('/users/me'))return route.fulfill({json:{id:21,username:'fixture-admin',is_active:true,is_superuser:true,email:'fixture@example.invalid'}});
 if(p.endsWith('/site-config/public'))return route.fulfill({json:{site_name:'测试',appearance_settings:{adminUi:{layoutMode:'paper-island'}}}});
 if(p==='/api/v1/chat-admin/owner-session'){exchanges++;assert.equal((await req.allHeaders()).authorization,'Bearer '+jwt);return route.fulfill({status:201,json:session,headers:{'Cache-Control':'no-store'}})}
 if(p==='/api/v1/chat-admin/settings')return route.fulfill({json:{enabled:true,allow_guest_read:false,allow_guest_write:true,allow_uploads:false,max_message_length:1000,radio_enabled:false,radio_name:'',radio_description:''}});
 if(p==='/api/v1/chat-admin/rooms')return route.fulfill({json:rooms});
 if(p==='/api/v1/chat-admin/stats')return route.fulfill({json:{rooms:2,active_rooms:2,messages:0,online_by_room:{},online_room_seats:0,pending_reports:0,active_restrictions:0}});
 return route.fulfill({json:{}})
});
try{
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(admin+'/chat-admin');
 const button=p.getByRole('button',{name:'以站主身份进入聊天室',exact:true});await button.waitFor({state:'visible'});
 const [popup]=await Promise.all([ctx.waitForEvent('page'),button.click()]);popup.on('pageerror',e=>errors.push(e.message));
 await prove(()=>popup.evaluate(()=>{const v=JSON.parse(sessionStorage.getItem('eysnter-chat-session-v1')||'null');return v?.identity.role==='admin'&&location.hash===''&&window.opener===null}),'real popup persisted owner identity');
 await popup.getByRole('button',{name:/站主密室/}).waitFor({timeout:20000});
 assert.ok(exchanges===1&&ownerRoomReads>=1,'owner token refreshed room list');
 await popup.getByRole('button',{name:/站主密室/}).click();
 await popup.locator('.ec-message-text').getByText('仅站主历史夹具',{exact:true}).waitFor({timeout:20000});
 await prove(()=>wsAuth>0,'chat websocket uses dedicated token');
 assert.ok(privateHistory>0);
 assert.ok(!popup.url().includes(token)&&!popup.url().includes(jwt));
 await popup.reload({waitUntil:'domcontentloaded'});await popup.getByRole('button',{name:/站主密室/}).waitFor({timeout:20000});
 assert.equal(exchanges,1,'reload reused dedicated tab session');
 assert.deepEqual(leaks,[]);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log('PASS real candidate ChatApp owner popup, private room refresh, isolated WS dedicated token, reload; no admin JWT or real DB mutation',{exchanges,ownerRoomReads,privateHistory,wsAuth})
}finally{await ctx.close();await browser.close()}
