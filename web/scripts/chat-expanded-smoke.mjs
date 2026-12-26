import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.env.CHAT_UI_TEST_BASE;
assert.ok(process.env.CHAT_ISOLATED_TEST==="1"&&/^http:\/\/127\.0\.0\.1:13487$/.test(base||""),"explicit isolated fixture required");
const room=(await (await fetch(base+"/api/chat/rooms/")).json()).items[0];assert.ok(room);
const browser=await chromium.launch({channel:"chrome",headless:true});const faults=[],tag=Date.now().toString().slice(-6);
async function open(name,width=1440){const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"}),p=await ctx.newPage();p.on("pageerror",e=>faults.push(e.message));p.on("response",async r=>{if(r.status()>=400&&r.url().includes("/api/chat/"))console.log("HTTP",r.status(),new URL(r.url()).pathname,await r.text().catch(()=>""))});await p.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());await p.goto(base+"/chat/");await p.getByRole("heading",{name:room.title,exact:true}).waitFor();await p.locator(".ec-topbar").getByRole("button",{name:"加入聊天"}).click();await p.getByRole("textbox",{name:"昵称",exact:true}).fill(name);await p.getByRole("dialog").getByRole("button",{name:"加入聊天"}).click();await p.getByText("实时在线",{exact:true}).waitFor({timeout:20000});return p;}
const compose=p=>p.getByRole("textbox",{name:"消息内容"});
async function send(p,text){await compose(p).fill(text);await p.getByRole("button",{name:"发送",exact:true}).click()}
async function menu(p,row,label){await row.hover();await row.getByRole("button",{name:"消息操作"}).click();await row.getByRole("button",{name:label,exact:true}).click()}
const close=p=>p.getByRole("dialog").getByRole("button",{name:"关闭",exact:true}).click();
async function quick(p,label){await p.getByRole("button",{name:"房间资料与收藏"}).click();await p.getByRole("button",{name:label,exact:true}).click()}
try{
 const A=await open("测试溪 "+tag),B=await open("测试云 "+tag);
 await A.locator(".ec-online-list").getByText("测试云 "+tag).waitFor();
 await A.getByRole("button",{name:"Markdown 格式"}).click();
 await send(A,"**富文本 "+tag+"**\n\n> 引用\n\n```js\nconst x=1;\n```\n<script>alert(1)</script>");
 const row=B.locator(".ec-message").filter({hasText:"富文本 "+tag}).first();
 await row.locator("strong").filter({hasText:"富文本 "+tag}).waitFor({timeout:15000});assert.equal(await row.locator("pre").count(),1);assert.equal(await row.locator("script").count(),0);
 const own=A.locator(".ec-message").filter({hasText:"富文本 "+tag}).first();
 await menu(A,own,"编辑消息");await A.getByRole("dialog").getByRole("textbox",{name:"消息"}).fill("**编辑 "+tag+"**");await A.getByRole("button",{name:"保存修改"}).click();
 const edited=B.locator(".ec-message").filter({hasText:"编辑 "+tag}).first();await edited.getByText("已编辑").waitFor();console.log("PASS Markdown, unsafe raw HTML, live edit");
 await menu(B,edited,"收藏消息");await quick(B,"我的收藏");await B.getByRole("dialog").getByText("**编辑 "+tag+"**",{exact:true}).waitFor();await close(B);
 await menu(B,edited,"讨论串");await B.getByRole("button",{name:"回复讨论串"}).click();await send(B,"讨论 "+tag);
 await A.locator(".ec-message-text").getByText("讨论 "+tag,{exact:true}).waitFor();await menu(A,A.locator(".ec-message").filter({hasText:"编辑 "+tag}).first(),"讨论串");await A.getByRole("dialog").locator(".ec-thread-row").filter({hasText:"讨论 "+tag}).waitFor();await close(A);console.log("PASS favorites and discussion thread");
 await A.getByRole("button",{name:"创建投票"}).click();let dialog=A.getByRole("dialog");await dialog.getByRole("textbox",{name:"问题"}).fill("选择 "+tag);await dialog.getByRole("textbox",{name:"选项 1"}).fill("苹果");await dialog.getByRole("textbox",{name:"选项 2"}).fill("梨");await dialog.getByRole("button",{name:"发送投票"}).click();
 const poll=B.locator(".ec-poll").filter({hasText:"选择 "+tag});await poll.getByRole("button",{name:/苹果/}).click();await A.locator(".ec-poll").filter({hasText:"选择 "+tag}).getByText("1 人参与",{exact:false}).waitFor();assert.equal(await poll.getByRole("button",{name:/苹果/}).getAttribute("aria-pressed"),"true");console.log("PASS real poll creation and real-time vote");
 await A.getByRole("button",{name:"Markdown 格式"}).click();await compose(A).fill("@测试云");await A.locator(".ec-mentions").getByRole("button",{name:"测试云 "+tag}).click();await compose(A).press("End");await compose(A).type("提及 "+tag);await A.getByRole("button",{name:"发送",exact:true}).click();await quick(B,"提到我的");await B.getByRole("dialog").getByText("提及 "+tag,{exact:false}).waitFor();await close(B);console.log("PASS mentions");
 await A.getByRole("button",{name:"分享本站页面"}).click();dialog=A.getByRole("dialog");await dialog.getByRole("textbox",{name:"标题"}).fill("分享文章 "+tag);await dialog.getByRole("textbox",{name:"本站公开链接"}).fill("/posts/example/");await dialog.getByRole("button",{name:"插入草稿"}).click();await A.getByRole("button",{name:"发送",exact:true}).click();await B.locator(".ec-share-card").filter({hasText:"分享文章 "+tag}).waitFor();console.log("PASS same-site card");
 await A.waitForTimeout(4200);await A.getByRole("button",{name:"上传图片"}).click();await A.getByRole("dialog").getByRole("button",{name:"开心"}).click();await A.locator(".ec-attachment-preview").waitFor({timeout:20000});await A.getByRole("button",{name:"发送",exact:true}).click();await B.locator(".ec-sticker img").last().waitFor({timeout:20000});await quick(B,"图片画廊");await B.getByRole("dialog").getByAltText("画廊图片").waitFor({timeout:20000});await close(B);console.log("PASS original sticker and gallery");
 await A.getByRole("button",{name:"进入专注模式"}).click();assert.equal(await A.locator(".ec-room-panel").isVisible(),false);await A.getByRole("button",{name:"退出专注模式"}).click();assert.equal(await A.locator(".ec-room-panel").isVisible(),true);
 await quick(B,"房间统计");await B.getByText("正在加载真实记录…").waitFor({state:"hidden",timeout:15000}).catch(()=>{});await B.screenshot({path:".local/chat-expanded-stats.png"});await B.getByRole("button",{name:"成员",exact:true}).click();await B.locator(".ec-online-list").getByText("测试溪 "+tag).click();await B.getByRole("dialog",{name:"成员资料"}).waitFor();await close(B);
 await B.getByRole("button",{name:"聊天室设置"}).click();await B.getByRole("region",{name:"设备与通知"}).waitFor();await B.getByRole("button",{name:"成员",exact:true}).click();
 await A.locator(".ec-timeline").evaluate(e=>{e.scrollTop=e.scrollHeight});await A.waitForTimeout(250);await A.screenshot({path:".local/chat-expanded-desktop.png"});await B.setViewportSize({width:390,height:844});await B.waitForTimeout(300);if(await B.locator(".ec-inspector.is-open").isVisible())await B.getByRole("button",{name:"关闭信息面板"}).click();await B.locator(".ec-timeline").evaluate(e=>{e.scrollTop=e.scrollHeight});await B.waitForTimeout(300);assert.ok(await B.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await B.screenshot({path:".local/chat-expanded-mobile.png"});assert.deepEqual(faults,[]);console.log("PASS focus mode, profile, stats, device and mobile");
}catch(e){console.log("FAIL",e.message,faults);throw e}finally{await browser.close()}

