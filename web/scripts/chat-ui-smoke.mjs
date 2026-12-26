import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
// This test creates visitors/messages. Use ONLY the isolated chat test database.
const base=process.env.CHAT_UI_TEST_BASE;
assert.ok(process.env.CHAT_ISOLATED_TEST==="1"&&/^http:\/\/127\.0\.0\.1:13487$/.test(base||""),"explicit isolated fixture required");
const roomResponse=await fetch(base+"/api/chat/rooms/");assert.equal(roomResponse.status,200);const roomTitle=(await roomResponse.json()).items[0]?.title;assert.ok(roomTitle,"fixture contains a public room");
const browser=await chromium.launch({channel:"chrome",headless:true});
const faults=[],sockets=[],tag=Date.now().toString().slice(-5);
async function open(width=1440){
 const c=await browser.newContext({viewport:{width,height:900},colorScheme:"light",reducedMotion:"reduce"}),p=await c.newPage();
 p.on("pageerror",e=>faults.push(e.message));p.on("websocket",ws=>sockets.push(ws.url()));
 await p.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.goto(base+"/chat/",{waitUntil:"domcontentloaded"});await p.getByRole("heading",{name:roomTitle,exact:true}).waitFor({timeout:25000});
 return {p,c};
}
async function join(p,name){
 await p.locator(".ec-topbar").getByRole("button",{name:"加入聊天"}).click();
 await p.getByRole("textbox",{name:"昵称",exact:true}).fill(name);
 await p.getByRole("button",{name:"预设头像 1"}).click();
 await p.getByRole("dialog").getByRole("button",{name:"加入聊天"}).click();
 await p.getByText("实时在线",{exact:true}).waitFor({timeout:20000});
}
async function send(p,text){await p.getByRole("textbox",{name:"消息内容"}).fill(text);await p.getByRole("textbox",{name:"消息内容"}).press("Enter")}
try{
 const A=await open(),B=await open();
 await join(A.p,"星河测试"+tag);await join(B.p,"森林测试"+tag);await A.p.locator(".ec-online-list").getByText("森林测试"+tag,{exact:true}).waitFor();await B.p.locator(".ec-online-list").getByText("星河测试"+tag,{exact:true}).waitFor();console.log("PASS identities, sockets and live presence");
 await A.p.getByRole("textbox",{name:"消息内容"}).fill("正在输入"+tag);
 await B.p.getByText("星河测试"+tag+" 正在输入…").waitFor({timeout:10000});
 await A.p.getByRole("textbox",{name:"消息内容"}).fill("");
 const first="你好，今晚的星河 "+tag;
 await send(A.p,first);
 await B.p.locator(".ec-message-text").getByText(first,{exact:true}).waitFor({timeout:15000});
 const firstRow=B.p.locator(".ec-message").filter({hasText:first}).first();
 await firstRow.hover();await firstRow.getByRole("button",{name:"回复消息"}).click();await B.p.locator(".ec-reply-preview").waitFor();
 const second="欢迎来聊天 "+tag;
 await send(B.p,second);
 await A.p.locator(".ec-message-text").getByText(second,{exact:true}).waitFor({timeout:15000});
 assert.match(await A.p.locator(".ec-reply-quote").last().innerText(),new RegExp(tag));
 console.log("PASS live messages, typing, reply");
 const secondGroup=A.p.locator(".ec-message-group").filter({hasText:second}).first();
 await secondGroup.locator(".ec-reaction-add summary").click();await secondGroup.getByRole("button",{name:"回应 👍"}).click();
 await B.p.locator(".ec-message-group").filter({hasText:second}).getByRole("button",{name:"👍 1"}).waitFor({timeout:15000});
 await A.p.getByRole("button",{name:"搜索历史消息"}).click();
 await A.p.getByPlaceholder("搜索当前房间的聊天内容").fill(first);
 await A.p.getByRole("dialog").getByRole("button",{name:"搜索",exact:true}).click();
 await A.p.locator(".ec-search-results").getByText(first,{exact:true}).waitFor({timeout:10000});
 await A.p.getByRole("dialog").getByRole("button",{name:"关闭"}).click();
 console.log("PASS reaction and search");
 const dataUrl=await A.p.evaluate(()=>{const c=document.createElement("canvas");c.width=160;c.height=100;const x=c.getContext("2d");x.fillStyle="#cdecdc";x.fillRect(0,0,160,100);x.fillStyle="#427a6b";x.fillRect(30,25,100,50);x.fillStyle="#fff";x.font="14px sans-serif";x.fillText("CHAT TEST",43,56);return c.toDataURL("image/png")});
 await A.p.locator('input[type=file][accept*="image/gif"]').setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:Buffer.from(dataUrl.split(",")[1],"base64")});
 await A.p.locator(".ec-attachment-preview").waitFor({timeout:14000});await A.p.getByRole("button",{name:"发送"}).click();
 await B.p.getByRole("button",{name:"查看原图"}).last().waitFor({timeout:14000});
 await B.p.getByRole("button",{name:"查看原图"}).last().click();await B.p.getByRole("dialog",{name:"聊天图片"}).waitFor();await B.p.getByRole("dialog").getByRole("button",{name:"关闭"}).click();
 console.log("PASS upload, authenticated image, lightbox");
 assert.equal(await A.p.getByText("同时发到 Matrix",{exact:true}).count(),0);
 await A.p.getByRole("button",{name:"电台",exact:true}).click();
 await A.p.getByText("电台尚未开启",{exact:true}).waitFor({timeout:12000});
 assert.equal(await A.p.getByRole("button",{name:"收听",exact:true}).isDisabled(),true);
 assert.equal(await A.p.locator("audio").evaluate(el=>el.paused&&!el.currentSrc),true);
 await A.p.getByRole("button",{name:"成员",exact:true}).click();
 console.log("PASS Matrix absent by default, disabled radio not playing");
 await A.p.getByRole("button",{name:"聊天室设置"}).click();
 await A.p.getByRole("button",{name:"薰衣草"}).click();await A.p.getByRole("button",{name:"极光"}).click();await A.p.getByRole("button",{name:"深色",exact:true}).click();
 assert.equal(await A.p.locator(".ec-root").getAttribute("data-chat-scheme"),"dark");assert.equal(await A.p.locator(".ec-root").getAttribute("data-chat-background"),"glow");
 await A.p.screenshot({path:".local/chat-candidate-dark-settings.png"});await A.p.reload({waitUntil:"domcontentloaded"});
 await A.p.getByText("实时在线",{exact:true}).waitFor({timeout:20000});assert.equal(await A.p.locator(".ec-root").getAttribute("data-chat-scheme"),"dark");await A.p.getByRole("button",{name:"切换浅色"}).click();await A.p.locator(".ec-online-list").getByText("星河测试"+tag,{exact:true}).waitFor();await A.p.locator(".ec-online-list").getByText("森林测试"+tag,{exact:true}).waitFor();await A.p.mouse.move(500,70);await A.p.screenshot({path:".local/chat-candidate-desktop.png"});
 const firstOwn=A.p.locator(".ec-message.is-own").filter({hasText:first}).first();await firstOwn.hover();await firstOwn.getByRole("button",{name:"消息操作"}).click();await firstOwn.getByRole("button",{name:"撤回"}).click();await A.p.getByRole("dialog").getByRole("button",{name:"确认撤回"}).click();
 await B.p.getByText("此消息已撤回",{exact:true}).last().waitFor({timeout:12000});
 console.log("PASS reload prefs, session, retraction");
 await B.p.setViewportSize({width:390,height:844});await B.p.waitForTimeout(250);assert.ok(await B.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await B.p.getByRole("button",{name:"打开房间列表"}).click();await B.p.locator(".ec-room-panel.is-open").waitFor();await B.p.getByRole("button",{name:"关闭房间列表"}).click();
 await B.p.getByRole("button",{name:"查看在线成员"}).click();await B.p.locator(".ec-inspector.is-open").waitFor();await B.p.getByRole("button",{name:"关闭信息面板"}).click();const overlaps=await B.p.evaluate(()=>{const a=document.querySelector(".ec-toast")?.getBoundingClientRect(),b=document.querySelector(".ec-send")?.getBoundingClientRect();return Boolean(a&&b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)});assert.equal(overlaps,false,"toast must not cover mobile send button");await B.p.screenshot({path:".local/chat-candidate-mobile.png"});
 console.log("PASS mobile drawers, screenshots, no token in WebSocket URL",sockets.map(s=>new URL(s).pathname),faults);
 assert.ok(sockets.length>=3);assert.ok(sockets.every(s=>!new URL(s).search));assert.deepEqual(faults,[]);
} catch(e){console.log("FAILED",e.message,"page errors",faults);throw e}finally{await browser.close()}