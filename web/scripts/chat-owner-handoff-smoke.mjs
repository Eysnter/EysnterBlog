/** Cross-origin owner-session handoff. All credentials and public pages are fixtures. */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../admin/package.json',import.meta.url));
const ts=require('typescript');
const receiver=ts.transpileModule(await readFile(new URL('../src/components/chat/chat-owner-handoff.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471',attacker='https://evil.example.invalid';
const adminJWT='fixture-admin-jwt-do-not-leak',token='eychat_'+('A'.repeat(43));
let ownerCalls=0,errors=[],publicRequests=[],wrongNonceReceived=false,delayedReady=false;
const session={token,identity:{id:123,public_id:'fixture-owner',nickname:'站主夹具',role:'admin'},expires_at:new Date(Date.now()+600000).toISOString()};
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
const wait=async(fn,label,ms=15000)=>{const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error(label)};
await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),path=u.pathname.replace(/\/$/,'')||'/',method=req.method();
 if(u.origin===front){
   const headers=await req.allHeaders();publicRequests.push({url:req.url(),authorization:headers.authorization||''});
   assert.ok(!JSON.stringify({url:req.url(),headers}).includes(adminJWT),'JWT leaked to public front');
   if(path==='/chat'){
    const html='<!doctype html><html><body><h1>站主交接夹具</h1><script type="module">'+receiver+'\n'+
      'const nonce=location.hash.slice("#chat-owner=".length); const opener=window.opener; if(opener)opener.postMessage({type:"eysnter:chat-owner-ready",nonce:"0".repeat(48)},"'+admin+'");'+
      'window.__wrongNonceSent=true; setTimeout(()=>{window.__validReady=true; installOwnerHandoff("'+admin+'",s=>{sessionStorage.setItem("owner-test",JSON.stringify(s));document.body.dataset.accepted="true"},()=>{document.body.dataset.failed="true"});},500);</script></body></html>';
    return route.fulfill({contentType:'text/html',body:html})
   }
   return route.abort();
 }
 if(u.origin===attacker&&path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><button id="open">open</button><script>document.querySelector("#open").onclick=()=>{const x=window.open("'+front+'/chat/#chat-owner='+'b'.repeat(48)+'","_blank");setTimeout(()=>x.postMessage({type:"eysnter:chat-owner-session",nonce:"'+'b'.repeat(48)+'",session:'+JSON.stringify(session)+'},"'+front+'"),1500)}</script>'});
 if(u.origin!==admin)return route.abort();
 if(!path.startsWith('/api/'))return ['GET','HEAD','OPTIONS'].includes(method)?route.continue():route.abort();
 if(path.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:adminJWT}});
 if(path.endsWith('/users/me'))return route.fulfill({json:{id:21,username:'fixture-admin',is_active:true,is_superuser:true,email:'fixture@example.invalid'}});
 if(path.endsWith('/site-config/public'))return route.fulfill({json:{site_name:'测试',appearance_settings:{adminUi:{layoutMode:'paper-island'}}}});
 if(path==='/api/v1/chat-admin/owner-session'){
   ownerCalls++;const h=await req.allHeaders();assert.equal(h.authorization,'Bearer '+adminJWT);
   return route.fulfill({status:201,json:session,headers:{'Cache-Control':'no-store'}})
 }
 if(path==='/api/v1/chat-admin/settings')return route.fulfill({json:{enabled:true,allow_guest_read:true,allow_guest_write:true,allow_uploads:true,max_message_length:1000,radio_enabled:false,radio_name:'',radio_description:''}});
 if(path==='/api/v1/chat-admin/rooms')return route.fulfill({json:[]});
 if(path==='/api/v1/chat-admin/stats')return route.fulfill({json:{rooms:0,active_rooms:0,messages:0,online_by_room:{},online_room_seats:0,pending_reports:0,active_restrictions:0}});
 return route.fulfill({json:{}})
});
try{
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(admin+'/chat-admin');
 const ownerButton=page.getByRole('button',{name:'以站主身份进入聊天室',exact:true});await ownerButton.waitFor({state:'visible',timeout:30000});
 const [popup]=await Promise.all([ctx.waitForEvent('page'),ownerButton.click()]);popup.on('pageerror',e=>errors.push(e.message));
 await wait(()=>popup.evaluate(()=>window.__wrongNonceSent===true),'incorrect nonce sent');assert.equal(ownerCalls,0,'wrong nonce must not mint owner session');
 await wait(()=>popup.locator('body').getAttribute('data-accepted').then(x=>x==='true'),'trusted popup receives dedicated token');
 assert.equal(ownerCalls,1);const result=await popup.evaluate(()=>({session:JSON.parse(sessionStorage.getItem('owner-test')),hash:location.hash,opener:window.opener===null,url:location.href}));
 assert.equal(result.session.token,token);assert.equal(result.session.identity.role,'admin');assert.equal(result.hash,'');assert.equal(result.opener,true);assert.ok(!result.url.includes(token)&&!result.url.includes(adminJWT));
 assert.ok(!JSON.stringify(publicRequests).includes(adminJWT));
 await page.getByText('已在聊天室建立站主身份',{exact:true}).waitFor();
 await popup.close();
 // An unrelated opener sends a valid-looking session with the correct nonce; origin must reject it.
 const bad=await ctx.newPage();await bad.goto(attacker);const [wrong]=await Promise.all([ctx.waitForEvent('page'),bad.getByRole('button',{name:'open'}).click()]);
 await wait(()=>wrong.evaluate(()=>window.__validReady===true),'malicious opener receiver initialized');await wrong.waitForTimeout(1800);
 assert.equal(await wrong.evaluate(()=>sessionStorage.getItem('owner-test')),null);assert.equal(await wrong.evaluate(()=>location.hash),'');assert.equal(ownerCalls,1);
 assert.deepEqual(errors,[]);console.log('PASS real popup cross-origin nonce handshake, one dedicated session, bad nonce and malicious origin denied, fragment/opener cleared, no admin JWT');
}finally{await ctx.close();await browser.close()}
