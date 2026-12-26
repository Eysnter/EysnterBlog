import {test} from "node:test";
import assert from "node:assert/strict";
import {handleChatProxy} from "../src/utils/chat-proxy.ts";
import {chatSocketUrl,chatAdminOrigin} from "../src/utils/chat-socket-url.ts";
const origin="http://127.0.0.1:13471",upstream="http://api:8000";
const req=(path,method="GET",headers={},body)=>new Request(origin+"/api/chat/"+path,{method,headers,body});
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});
test("routes/queries are bounded, exact and never redirect to supplied target",async()=>{
 let called=0;
 const ok=async(u,opts)=>{called++;assert.equal(u.origin,upstream);assert.equal(u.pathname,"/public/chat/rooms/12/messages");assert.equal(u.searchParams.get("q"),"岛屿 ☕");assert.equal(u.searchParams.get("limit"),"50");assert.equal(opts.redirect,"manual");return json({items:[]})};
 assert.equal((await handleChatProxy(req("rooms/12/messages?q="+encodeURIComponent("岛屿 ☕")+"&limit=50"),"rooms/12/messages",upstream,ok)).status,200);
 for(const [path,query] of [["../admin",""],["ws",""],["rooms/0/presence",""],["rooms/9999999999999999999/presence",""],["attachments/../../secret",""],["rooms/12/messages","?q="+encodeURIComponent("字".repeat(101))],["rooms/12/messages","?before=1&before=2"],["rooms/12/messages","?limit=101"],["rooms","?url=https://example.com"]]){
  assert.ok([400,404].includes((await handleChatProxy(req(path+query),path,upstream,ok)).status),path+query)
 }
 assert.equal(called,1);
});
test("bearer forwarded only, private responses no-store, cross-site and unapproved methods blocked",async()=>{
 let count=0;
 const h={"Origin":origin,"Content-Type":"application/json","Authorization":"Bearer fixture.token","Cookie":"private=test","X-Forwarded-For":"10.0.0.1","X-Forwarded-Host":"evil.example"};
 const fetcher=async(u,opts)=>{count++;assert.equal(opts.headers.get("authorization"),"Bearer fixture.token");assert.equal(opts.headers.get("origin"),origin);assert.equal(opts.headers.get("cookie"),null);assert.equal(opts.headers.get("x-forwarded-for"),null);assert.equal(JSON.parse(new TextDecoder().decode(opts.body)).emoji,"👍");return json({message_id:5,reactions:[]})};
 const path="rooms/2/messages/5/reactions";
 const result=await handleChatProxy(req(path,"POST",h,JSON.stringify({emoji:"👍",active:true})),path,upstream,fetcher);
 assert.equal(result.status,200);assert.match(result.headers.get("cache-control"),/no-store/);assert.equal(result.headers.get("x-content-type-options"),"nosniff");
 assert.equal((await handleChatProxy(req(path,"POST",{...h,Origin:"https://evil.test"},"{}"),path,upstream,fetcher)).status,403);
 assert.equal((await handleChatProxy(req(path,"POST",{"Origin":origin},""),path,upstream,fetcher)).status,401);
 assert.equal((await handleChatProxy(req(path,"DELETE",h),path,upstream,fetcher)).status,405);
 assert.equal((await handleChatProxy(req(path,"POST",{...h,"Sec-Fetch-Site":"cross-site"},"{}"),path,upstream,fetcher)).status,403);
 assert.equal(count,1);
});
test("Astro normalised loopback and exact configured HTTPS origin preserve CSRF boundary",async()=>{
 const never=async()=>assert.fail("invalid body must not reach upstream"),path="session",body="wrong content type";
 const testCase=(url,host,origin,publicOrigin)=>handleChatProxy(new Request(url+"/api/chat/session/",{method:"POST",headers:{Host:host,Origin:origin,"Content-Type":"text/plain","Sec-Fetch-Site":"same-origin"},body}),path,upstream,never,publicOrigin);
 assert.equal((await testCase("http://localhost:13487","127.0.0.1:13487","http://127.0.0.1:13487")).status,415);
 assert.equal((await testCase("http://localhost:13487","127.0.0.1:13487","http://localhost:13487")).status,403);
 assert.equal((await testCase("http://localhost:13487","127.0.0.1:13471","http://127.0.0.1:13471")).status,403);
 assert.equal((await testCase("http://localhost:3000","blog.eysnter.cn","https://blog.eysnter.cn","https://blog.eysnter.cn")).status,415);
 assert.equal((await testCase("http://localhost:3000","blog.eysnter.cn:8443","https://blog.eysnter.cn:8443","https://blog.eysnter.cn:8443")).status,415);
 assert.equal((await testCase("http://localhost:3000","blog.eysnter.cn","https://blog.eysnter.cn:8443","https://blog.eysnter.cn:8443")).status,403);
 assert.equal((await testCase("http://localhost:3000","evil.test","https://evil.test","https://blog.eysnter.cn")).status,403);
 assert.equal((await testCase("http://localhost:3000","blog.eysnter.cn","https://evil.test","https://blog.eysnter.cn")).status,403);
});
test("limits JSON and multipart bytes; permits only generated safe image response",async()=>{
 const h={"Origin":origin,"Content-Type":"application/json","Authorization":"Bearer fixture"};
 const never=async()=>assert.fail("should have rejected before upstream");
 assert.equal((await handleChatProxy(req("session","POST",h," ".repeat(65537)),"session",upstream,never)).status,413);
 const streamed=new Request(origin+"/api/chat/session",{method:"POST",headers:h,duplex:"half",body:new ReadableStream({start(c){c.enqueue(new Uint8Array(40000));c.enqueue(new Uint8Array(40000));c.close()}})});
 assert.equal((await handleChatProxy(streamed,"session",upstream,never)).status,413);

 assert.equal((await handleChatProxy(req("session","POST",{...h,"Content-Type":"text/plain"},"{}"),"session",upstream,never)).status,415);
 const form=new FormData();form.set("room_id","2");form.set("file",new Blob([new Uint8Array(13*1024*1024)],{type:"image/png"}),"ignored.png");
 assert.equal((await handleChatProxy(req("attachments","POST",{"Origin":origin,"Authorization":"Bearer fixture","Content-Length":"13632000"},form),"attachments",upstream,never)).status,413);
 const ok=new FormData();ok.set("room_id","2");ok.set("file",new Blob([new Uint8Array([1,2,3])],{type:"image/png"}),"fixture.png");
 const upload=await handleChatProxy(req("attachments","POST",{"Origin":origin,"Authorization":"Bearer fixture"},ok),"attachments",upstream,async(u,opts)=>{assert.equal(u.pathname,"/public/chat/attachments");assert.match(opts.headers.get("content-type"),/^multipart\/form-data;/);return json({url:"/api/chat/attachments/8"})});
 assert.equal(upload.status,200);assert.equal((await upload.json()).url,"/api/chat/attachments/8");
 const image=await handleChatProxy(req("attachments/8","GET",{"Authorization":"Bearer fixture"}),"attachments/8",upstream,async()=>new Response(new Uint8Array([1,2]),{headers:{"content-type":"image/webp"}}));
 assert.equal(image.status,200);assert.equal(image.headers.get("content-type"),"image/webp");assert.equal(image.headers.get("cross-origin-resource-policy"),"same-origin");
 for(const response of [new Response("<script>alert(1)</script>",{headers:{"content-type":"text/html"}}),Response.redirect("https://outside.test")]){
  assert.equal((await handleChatProxy(req("attachments/8"),"attachments/8",upstream,async()=>response)).status,502);
 }
});
test("Matrix status only reveals a public boolean status, never credentials or admin routes",async()=>{
 const path="matrix/public-status",fetcher=async(u)=>{assert.equal(u.pathname,"/public/chat/matrix/public-status");assert.equal(u.searchParams.get("room_id"),"21");return json({enabled:true,connected:false,connection_state:"unavailable",homeserver:"secret",access_token:"must not leak"})};
 const result=await handleChatProxy(req(path+"?room_id=21"),path,upstream,fetcher);
 assert.deepEqual(await result.json(),{enabled:true,connected:false,connection_state:"unavailable"});
 for(const query of ["","?room_id=0","?room_id=9999999999999999999","?room_id=21&room_id=22","?room_id=21&token=secret"])assert.equal((await handleChatProxy(req(path+query),path,upstream,fetcher)).status,400);
 assert.equal((await handleChatProxy(req("admin/matrix"),"admin/matrix",upstream,fetcher)).status,404);
});
test("independent chat WS runtime URL never includes tokens or a foreign host",()=>{
 assert.equal(chatSocketUrl(new URL(origin+"/chat/")),"ws://127.0.0.1:18001/public/chat/ws");
 assert.equal(chatSocketUrl(new URL(origin+"/chat/"),"ws://127.0.0.1:18009/public/chat/ws"),"ws://127.0.0.1:18009/public/chat/ws");
 for(const url of ["ws://evil.test:18009/public/chat/ws","ws://127.0.0.1:18009/public/chat/ws?token=secret","https://127.0.0.1/public/chat/ws"])assert.equal(chatSocketUrl(new URL(origin),url),"ws://127.0.0.1:18001/public/chat/ws");
 assert.equal(chatSocketUrl(new URL("https://blog.eysnter.cn/chat/")),"/api/chat/ws");
 assert.equal(chatSocketUrl(new URL("http://localhost:3000/chat/"),undefined,"https://blog.eysnter.cn"),"/api/chat/ws");
 assert.equal(chatSocketUrl(new URL("https://blog.eysnter.cn/chat/"),"wss://blog.eysnter.cn/api/chat/ws"),"wss://blog.eysnter.cn/api/chat/ws");
 assert.equal(chatSocketUrl(new URL("http://localhost:3000/chat/"),"wss://blog.eysnter.cn:8443/api/chat/ws","https://blog.eysnter.cn:8443"),"wss://blog.eysnter.cn:8443/api/chat/ws");
 assert.equal(chatSocketUrl(new URL("http://localhost:3000/chat/"),"wss://blog.eysnter.cn:9443/api/chat/ws","https://blog.eysnter.cn:8443"),"/api/chat/ws");
 assert.equal(chatSocketUrl(new URL("https://blog.eysnter.cn/chat/"),"ws://127.0.0.1:18001/public/chat/ws"),"/api/chat/ws");
});
test("admin handoff origin cannot be chosen by visitor URL or mismatching Host",()=>{
 const local=new URL("http://localhost:13487/chat/");
 assert.equal(chatAdminOrigin(local,"127.0.0.1:13487"),"http://127.0.0.1:15173");
 assert.equal(chatAdminOrigin(local,"localhost:13487"),"http://localhost:15173");
 assert.equal(chatAdminOrigin(local,"127.0.0.1:13471"),"https://admin.eysnter.cn");
 assert.equal(chatAdminOrigin(local,"evil.test:13487"),"https://admin.eysnter.cn");
 assert.equal(chatAdminOrigin(local,"blog.eysnter.cn","https://blog.eysnter.cn"),"https://admin.eysnter.cn");
 assert.equal(chatAdminOrigin(local,"blog.eysnter.cn","https://blog.eysnter.cn","https://admin.example.test:8443"),"https://admin.example.test:8443");
 assert.equal(chatAdminOrigin(local,"blog.eysnter.cn","https://blog.eysnter.cn","https://admin.example.test/?token=no"),"https://admin.eysnter.cn");
});
test("enhanced radio and profile routes constrain methods, query and size",async()=>{
 const h={Origin:origin,Authorization:"Bearer fixture",'Content-Type':'application/json'};
 const fetcher=async(u)=>json({path:u.pathname,query:u.search});
 const yes=[['rooms/1/radio/tracks','?q=海&page=1000&size=100','GET'],['rooms/1/radio/history','?limit=100','GET'],['rooms/1/radio/library','','GET'],['rooms/1/radio/library','','PUT'],['rooms/1/radio/tracks/2/lyrics','','GET'],['profile/me','?room_id=2','GET'],['profile/me','?room_id=2','PATCH'],['profile/users/1','?room_id=2','GET'],['profile/stats','?room_id=2&days=90','GET'],['profile/records','?room_id=2&before=3','GET'],['matrix/account/status','','GET'],['matrix/account/connect','','POST'],['matrix/account/disconnect','','POST'],['assistant/status','?room_id=2','GET'],['assistant/ask','','POST'],['assistant/tasks/3','','GET']];
 for(const [path,q,method] of yes){const r=await handleChatProxy(req(path+encodeURI(q),method,h,method==='GET'?undefined:'{}'),path,upstream,fetcher);assert.equal(r.status,200,path+q+' '+method)}
 const bad=[['rooms/1/radio/tracks','?page=1001'],['rooms/1/radio/tracks','?size=101'],['rooms/1/radio/history','?limit=101'],['profile/me',''],['profile/stats','?room_id=2&days=9'],['profile/records','?room_id=1&before=0'],['profile/me','?room_id=1&token=no'],['assistant/status','?room_id=0']];for(const [path,q] of bad)assert.equal((await handleChatProxy(req(path+q,'GET',h),path,upstream,fetcher)).status,400,path+q);
 for(const path of ['profile/me','matrix/account/status','assistant/tasks/3','rooms/1/radio/library'])assert.equal((await handleChatProxy(req(path+(path==='profile/me'?'?room_id=1':'')),path,upstream,fetcher)).status,401,path);
 assert.equal((await handleChatProxy(req('profile/me?room_id=1','PATCH',h,' '.repeat(4097)),'profile/me',upstream,fetcher)).status,413);
 assert.equal((await handleChatProxy(req('rooms/1/radio/library','PUT',h,' '.repeat(32769)),'rooms/1/radio/library',upstream,fetcher)).status,413);
});
test("core records and poll routes remain exact and protected",async()=>{
 const h={Origin:origin,Authorization:"Bearer fixture",'Content-Type':'application/json'},fetcher=async(u)=>json({ok:true});
 for(const path of ['rooms/1/messages/3','rooms/1/messages/3/thread?before=4&limit=50','rooms/1/pinned','rooms/1/favorites?limit=10','rooms/1/mentions?before=3','rooms/1/read'])assert.equal((await handleChatProxy(req(path,'GET',h),path.split('?')[0],upstream,fetcher)).status,200,path);
 for(const path of ['rooms/1/messages/3/edit','rooms/1/messages/3/poll/vote','rooms/1/messages/3/poll/close','rooms/1/messages/3/favorite','rooms/1/messages/3/pin','rooms/1/read'])assert.equal((await handleChatProxy(req(path,'POST',h,'{}'),path,upstream,fetcher)).status,200,path);
 assert.equal((await handleChatProxy(req('rooms/1/favorites'),'rooms/1/favorites',upstream,fetcher)).status,401);
 assert.equal((await handleChatProxy(req('rooms/1/messages/3/thread?q=private'),'rooms/1/messages/3/thread',upstream,fetcher)).status,400);
});
test("attachment range, download disposition and small Matrix avatar safety",async()=>{
 const path='attachments/8';
 const ok=await handleChatProxy(req(path,'GET',{Range:'bytes=2-3'}),path,upstream,async(u,o)=>{assert.equal(o.headers.get('range'),'bytes=2-3');return new Response(new Uint8Array([5,6]),{status:206,headers:{'Content-Type':'audio/webm','Content-Range':'bytes 2-3/8'}})});
 assert.equal(ok.status,206);assert.equal(ok.headers.get('Content-Range'),'bytes 2-3/8');assert.match(ok.headers.get('Cache-Control'),/no-store/);
 assert.equal((await handleChatProxy(req(path,'GET',{Range:'bytes=0-1,4-6'}),path,upstream,async()=>assert.fail('multiple ranges denied'))).status,416);
 assert.equal((await handleChatProxy(req(path,'GET',{Range:'bytes=0-1'}),path,upstream,async()=>new Response(new Uint8Array(2),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes 0-4/8'}}))).status,502);
 const pdf=await handleChatProxy(req(path),path,upstream,async()=>new Response(new Uint8Array(8),{headers:{'Content-Type':'application/pdf','Content-Disposition':'inline; filename="secret.pdf"'}}));assert.equal(pdf.headers.get('Content-Disposition'),'attachment; filename="chat-file.pdf"');
 const avatar='matrix/avatars/8';assert.equal((await handleChatProxy(req(avatar),avatar,upstream,async()=>new Response(new Uint8Array(128*1024+1),{headers:{'Content-Type':'image/webp'}}))).status,502);
 assert.equal((await handleChatProxy(req(avatar),avatar,upstream,async()=>new Response(new Uint8Array(2),{headers:{'Content-Type':'audio/webm'}}))).status,502);
});
test("push opt-in is bounded, explicit and no arbitrary endpoint proxy",async()=>{
 const h={Origin:origin,Authorization:'Bearer fixture','Content-Type':'application/json'};const forward=async(u)=>json({path:u.pathname});
 assert.equal((await handleChatProxy(req('push/config?room_id=1'),'push/config',upstream,forward)).status,200);
 for(const p of ['push/subscribe','push/unsubscribe','push/test']){assert.equal((await handleChatProxy(req(p,'POST',h,'{}'),p,upstream,forward)).status,200);assert.equal((await handleChatProxy(req(p,'POST',{Origin:origin},'{}'),p,upstream,forward)).status,401)}
 assert.equal((await handleChatProxy(req('push/subscribe','POST',h,' '.repeat(4097)),'push/subscribe',upstream,forward)).status,413);
 assert.equal((await handleChatProxy(req('push/config?room_id=1&url=https://bad'),'push/config',upstream,forward)).status,400);
 const uuid='815e3bbb-83b7-4581-a0a2-dfcca7a24fee';const radio=`rooms/1/radio/requests/${uuid}`;
 assert.equal((await handleChatProxy(req(radio,'DELETE',h),radio,upstream,forward)).status,200);
 assert.equal((await handleChatProxy(req(radio+'/vote','POST',h,'{}'),radio+'/vote',upstream,forward)).status,200);
 assert.equal((await handleChatProxy(req('rooms/1/radio/requests/123/vote','POST',h,'{}'),'rooms/1/radio/requests/123/vote',upstream,forward)).status,404);
});
