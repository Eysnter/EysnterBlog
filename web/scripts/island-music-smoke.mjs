import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const front=process.env.OWN_FRONT||"http://127.0.0.1:13471";
const out=process.env.OWN_SCREENSHOTS||".local";
const browser=await chromium.launch({channel:"chrome",headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
// Synthetic silence, never fetch the user's actual music or external assets.
const samples=8000*30;
const wav=Buffer.alloc(44+samples*2);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(samples*2,40);
await page.addInitScript(()=>{const AudioOriginal=window.Audio;window.__testMusicAudio=[];window.Audio=function(...args){const audio=new AudioOriginal(...args);window.__testMusicAudio.push(audio);return audio};window.Audio.prototype=AudioOriginal.prototype});
await page.route("**/*",async route=>{
 const req=route.request(),url=new URL(req.url());
 if(req.resourceType()==="media"||/\.(?:mp3|wav|ogg|flac|m4a)$/i.test(url.pathname)){
  assert.ok(!/music\.163\.com$/.test(url.hostname)||url.pathname.includes("/media/"), "song-detail webpage must never be used as audio source");
  const range=req.headers()["range"]?.match(/bytes=(\d+)-(\d*)/);
  if(range){const start=Number(range[1]),end=Math.min(wav.length-1,range[2]?Number(range[2]):wav.length-1);return route.fulfill({status:206,headers:{"Content-Type":"audio/wav","Accept-Ranges":"bytes","Content-Range":"bytes "+start+"-"+end+"/"+wav.length},body:wav.subarray(start,end+1)})}
  return route.fulfill({status:200,contentType:"audio/wav",body:wav});
 }
 return url.origin===front&&req.method()==="GET"?route.continue():route.abort();
});
const safeWait=async selector=>{await page.locator(selector).first().waitFor({timeout:12000});await page.waitForTimeout(600);};
try{
 await page.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
 await safeWait('[data-island-player="mini"]');
 const mini=page.locator('[data-island-player="mini"]').first();
 // Reduced motion skips intro; use Escape in case first visit animation was already scheduled.
 await page.keyboard.press("Escape");
 let queueCount=null;const disclosure=mini.locator("..").getByRole("button",{name:"展开播放列表",exact:true});
 if(await disclosure.count()){await disclosure.click();queueCount=await mini.locator(".ij-music-queue .ij-music-entry").count();assert.ok(queueCount>0);await mini.locator("..").getByRole("button",{name:"收起播放列表",exact:true}).click();}
 const first=await mini.locator(".ij-music-info strong").textContent();
 await mini.getByRole("button",{name:"播放",exact:true}).click();
 await mini.getByRole("button",{name:"暂停",exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.__testMusicAudio.filter(a=>!a.paused).length),1);
 await mini.getByRole("button",{name:"下一曲",exact:true}).click();
 await mini.getByRole("button",{name:"暂停",exact:true}).waitFor();
 assert.notEqual(await mini.locator(".ij-music-info strong").textContent(),first);
 const second=await mini.locator(".ij-music-info strong").textContent();
 await mini.locator("..").getByRole("link",{name:"音乐馆",exact:true}).click();
 await safeWait(".ij-music-hall");
 const hero=page.locator(".ij-music-hero");
 if(queueCount!==null){const total=Number((await page.getByRole("button",{name:/全部曲目/}).first().textContent()).match(/\d+$/)?.[0]);assert.equal(queueCount,total,"sidebar queue includes the full hall library");console.log("Full sidebar queue:",queueCount);}
 assert.equal(await hero.locator("h1").textContent(),second);
 assert.ok(await page.evaluate(()=>window.__eysnterIslandMusic?.snapshot.playlist.some(t=>t.source.includes("/song/media/outer/url"))),"backend src selected");
 await hero.getByRole("button",{name:"暂停",exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.__testMusicAudio.filter(a=>!a.paused).length),1);
 await hero.getByRole("button",{name:"暂停",exact:true}).click();
 await hero.getByRole("button",{name:"播放",exact:true}).waitFor();
 const row=page.locator(".ij-music-track").first();
 const rowTitle=await row.locator("strong").textContent();
 await row.click();await hero.getByRole("button",{name:"暂停",exact:true}).waitFor();
 assert.equal(await hero.locator("h1").textContent(),rowTitle);
 console.log("Music dedicated cards:",await page.locator("[data-island-widget]").evaluateAll(els=>els.map(el=>el.getAttribute("data-island-widget")).filter(id=>id.startsWith("music-"))));
 const dedicated=page.locator('[data-island-player="full"]');
 if(await dedicated.count()){assert.equal(await dedicated.first().locator(".ij-music-info strong").textContent(),rowTitle);await dedicated.first().getByRole("button",{name:"暂停",exact:true}).click();await hero.getByRole("button",{name:"播放",exact:true}).waitFor();await hero.getByRole("button",{name:"播放",exact:true}).click();}
 await hero.getByRole("button",{name:"顺序循环",exact:true}).click();await hero.getByRole("button",{name:"单曲循环",exact:true}).waitFor();
 await hero.getByRole("button",{name:"单曲循环",exact:true}).click();await hero.getByRole("button",{name:"随机漫游",exact:true}).waitFor();
 await hero.getByRole("button",{name:"静音",exact:true}).click();await hero.getByRole("button",{name:"取消静音",exact:true}).waitFor();
 await hero.getByRole("button",{name:"取消静音",exact:true}).click();
 await hero.getByRole("slider",{name:"调整音量"}).fill("0.35");
 assert.equal(await page.evaluate(()=>window.__testMusicAudio.find(a=>!a.paused)?.volume),.35);
 await page.getByRole("textbox",{name:"搜索曲目"}).fill("no-such-song-123");
 assert.equal(await page.locator(".ij-music-track").count(),0);
 await page.getByRole("button",{name:"清除搜索"}).click();assert.ok(await page.locator(".ij-music-track").count()>0);
 const playlist=page.locator(".ij-music-shelf-item").first();
 await playlist.click();assert.equal(await playlist.getAttribute("aria-pressed"),"true");
 const genre=page.locator(".ij-music-genre").first();
 if(await genre.count()){
  await genre.click();await safeWait(".ij-music-hall");await page.getByRole("button",{name:"清除分类"}).waitFor();await page.getByRole("button",{name:"清除分类"}).click();
 }
 const recent=page.locator(".ij-music-dedicated button.ij-music-entry").first();
 if(await recent.count()&&await recent.isEnabled()){const title=await recent.locator("strong").textContent();await recent.click();await page.waitForTimeout(300);assert.equal(await hero.locator("h1").textContent(),title);}
 assert.equal(await page.evaluate(()=>window.__testMusicAudio.filter(a=>!a.paused).length),1);
 await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(250);
 await page.screenshot({path:out+"/island-music-desktop.png",animations:"disabled"});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,"mobile horizontal overflow");
 await page.screenshot({path:out+"/island-music-mobile.png",animations:"disabled",fullPage:true});
 await page.setViewportSize({width:1440,height:900});
 await hero.getByRole("slider",{name:"拖动调整播放进度"}).fill("10");
 await page.waitForFunction(()=>window.__eysnterIslandMusic.snapshot.currentTime>=9);
 const before=await page.evaluate(()=>{window.__audioBeforeLeaving=window.__testMusicAudio.find(a=>!a.paused); return {id:window.__eysnterIslandMusic.snapshot.currentTrack.id,time:window.__eysnterIslandMusic.snapshot.currentTime};});
 await page.locator("a[href=\"/\"]").filter({visible:true}).first().click();
 await safeWait("[data-island-player=mini]");
 await page.locator("[data-island-player=mini]").first().getByRole("button",{name:"暂停",exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.__eysnterIslandMusic.snapshot.currentTrack.id),before.id);
 assert.ok(await page.evaluate(()=>window.__eysnterIslandMusic.snapshot.currentTime)>=before.time-.3);
 assert.ok(await page.evaluate(()=>window.__audioBeforeLeaving===window.__testMusicAudio.find(a=>!a.paused)));
 assert.equal(errors.length,0,errors.join("\n"));console.log("PASS synthetic audio: single active runtime, route continuity, shared playback, next track, controls, search, playlist, available dedicated cards and mobile");
}finally{await browser.close();}