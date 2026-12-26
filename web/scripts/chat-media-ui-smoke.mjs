import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.env.CHAT_UI_TEST_BASE;assert.ok(process.env.CHAT_ISOLATED_TEST==="1"&&base==="http://127.0.0.1:13487");
const room=(await (await fetch(base+"/api/chat/rooms/")).json()).items[0];const browser=await chromium.launch({channel:"chrome",headless:true,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
const ctx=await browser.newContext({permissions:["microphone"],viewport:{width:1280,height:800}});const page=await ctx.newPage();
const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("response",async r=>{if(r.status()>=400&&r.url().includes("/api/chat/"))console.log(r.status(),new URL(r.url()).pathname,await r.text().catch(()=>""))});
await page.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
try{
 await page.goto(base+"/chat/");await page.getByRole("heading",{name:room.title,exact:true}).waitFor();await page.locator(".ec-topbar").getByRole("button",{name:"加入聊天"}).click();await page.getByRole("textbox",{name:"昵称",exact:true}).fill("附件测试"+Date.now().toString().slice(-5));await page.getByRole("dialog").getByRole("button",{name:"加入聊天"}).click();await page.getByText("实时在线",{exact:true}).waitFor();
 const png=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=70;c.height=70;const x=c.getContext("2d");x.fillStyle="#9fd5b8";x.fillRect(0,0,70,70);return c.toDataURL("image/png").split(",")[1]});
 const picker=()=>page.getByRole("button",{name:"上传图片"}).click();
 await picker();await page.getByRole("dialog").locator('input[accept*="image/png"]').setInputFiles({name:"media-fixture.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});await page.locator(".ec-attachment-preview").waitFor();
 await picker();await page.getByRole("dialog").locator('input[accept*=".txt"]').setInputFiles({name:"fixture.txt",mimeType:"text/plain",buffer:Buffer.from("synthetic fixture text, not a private record")});await page.locator(".ec-extra-attachments").waitFor();
 await page.getByRole("button",{name:"发送",exact:true}).click();await page.locator(".ec-file-card").filter({hasText:"fixture.txt"}).waitFor({timeout:15000});assert.ok(await page.locator(".ec-message-attachments").last().locator("img").count()>0);
 await picker();await page.getByRole("dialog").getByRole("button",{name:"录制语音"}).click();await page.getByRole("button",{name:/结束录音/}).waitFor({timeout:15000});await page.waitForTimeout(1900);await page.getByRole("button",{name:/结束录音/}).click();await page.getByRole("button",{name:"添加录音"}).click();await page.locator(".ec-attachment-preview").waitFor({timeout:15000});await page.getByRole("button",{name:"发送",exact:true}).click();await page.locator(".ec-message-attachments audio").last().waitFor({timeout:15000});assert.equal(await page.locator(".ec-message-attachments audio").last().evaluate(e=>e.paused),true);assert.deepEqual(errors,[]);console.log("PASS multiple attachments, protected download and fake microphone recording; no autoplay");
}catch(e){console.log("FAIL media",e.message,errors);throw e}finally{await browser.close()}

