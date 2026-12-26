import {chromium} from "@playwright/test";
import assert from "node:assert/strict";
const origin=process.env.OWN_FRONT||"http://127.0.0.1:13471";
const browser=await chromium.launch({channel:"chrome",headless:true,args:["--mute-audio"]});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 await page.route("**/*",route=>route.request().url().startsWith(origin+"/")&&route.request().method()==="GET"?route.continue():route.abort());
 await page.goto(origin+"/music/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
 await page.locator(".ij-music-track").first().waitFor();
 await page.waitForTimeout(800);
 const titles=await page.locator(".ij-music-track strong").allTextContents();
 assert.equal(titles.length,6);
 const hero=page.locator(".ij-music-hero");
 await page.locator(".ij-music-track").nth(1).click();
 await hero.getByRole("button",{name:"暂停",exact:true}).waitFor({timeout:15000});
 await page.waitForFunction(()=>window.__eysnterIslandMusic.snapshot.currentTime>0.8);
 const first=await page.evaluate(()=>window.__eysnterIslandMusic.snapshot);
 assert.ok(first.currentTrack.source.startsWith("/assets/music/local-default/"));assert.ok(first.duration>60);
 const full=page.locator("[data-island-player=full]").first();
 if(await full.count()){
  assert.equal(await full.locator(".ij-music-info strong").textContent(),first.currentTrack.title);
  await full.getByRole("button",{name:"暂停",exact:true}).click();
  await hero.getByRole("button",{name:"播放",exact:true}).waitFor();
  await hero.getByRole("button",{name:"播放",exact:true}).click();
 }
 await page.locator("a[href='/']").filter({visible:true}).first().click();
 const mini=page.locator("[data-island-player=mini]").first();
 await mini.getByRole("button",{name:"暂停",exact:true}).waitFor();
 const resumed=await page.evaluate(()=>window.__eysnterIslandMusic.snapshot);
 assert.equal(resumed.currentTrack.id,first.currentTrack.id);assert.ok(resumed.currentTime>=first.currentTime-.2);
 await mini.getByRole("button",{name:"暂停",exact:true}).click();
 await mini.getByRole("button",{name:"播放",exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>window.__eysnterIslandMusic.snapshot.currentTime)>=first.currentTime-.2);
 console.log("PASS local authorized existing source, true media decoding, hall/shared widget, route continuation, pause/resume");
 await page.screenshot({path:".local/island-music-local-widget.png"});
}finally{await browser.close()}
