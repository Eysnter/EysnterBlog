import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const base=process.env.TEST_ORIGIN||"http://127.0.0.1:13471";
const browser=await chromium.launch({channel:"chrome",headless:true});
const page=await browser.newPage({viewport:{width:1600,height:1000},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
await page.route("**/*",r=>{
 const q=r.request(), url=new URL(q.url());
 return url.origin===base && ["GET","HEAD"].includes(q.method()) && q.resourceType()!=="media" && !/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(url.pathname)?r.continue():r.abort();
});
const selector=".ij-widget-head a[href], .ij-widget-jump[href], .ij-friend-link[href], .ij-music-link[href], .ij-journal-stats-link[href], .ij-metric-ribbon a[href], .ij-rhythm-compact__foot a[href]";
const props=el=>{
 const cs=getComputedStyle(el),box=el.getBoundingClientRect();
 return {color:cs.color,decoration:cs.textDecorationLine,style:cs.textDecorationStyle,bg:cs.backgroundColor,shadow:cs.boxShadow,width:box.width,height:box.height,outline:cs.outlineStyle};
};
try{
 let checked=0;
 const visited=[];
 for(const path of ["/","/friends/","/circle/","/skills/","/music/","/dashboard/"]){
  await page.goto(base+path+"?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
  await page.locator("html[data-site-theme='island-journal']").waitFor();
  await page.waitForTimeout(250);
  let links=page.locator(selector).filter({visible:true});
  const n=await links.count();
  console.log(path,n,"visible shortcuts");
  for(let i=0;i<n;i++){
   const link=links.nth(i);
   await link.scrollIntoViewIfNeeded();
   await page.mouse.move(1,1);
   const before=await link.evaluate(props);
   assert.equal(before.decoration,"underline",path+" "+await link.textContent());
   assert.equal(before.style,"dotted");
   await link.hover({timeout:5000});
   const after=await link.evaluate(props);
   assert.notEqual(after.bg,before.bg,path+" "+await link.textContent()+" hover");
   assert.notEqual(after.shadow,before.shadow);
   assert.equal(after.style,"solid");
   assert.equal(after.width,before.width,"hover must not alter link size");
   assert.equal(after.height,before.height);
   checked++;
  }
  if(n){visited.push(path)}
 }
 assert.ok(checked>=5,"should exercise several native shortcuts");
 assert.ok(visited.length>=2);
 await page.goto(base+"/friends/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
 const friend=page.locator(".ij-friend-overview .ij-friend-link").first();
 await friend.waitFor();
 await page.evaluate(()=>document.documentElement.classList.add("dark"));
 await friend.hover();
 const dark=await friend.evaluate(props);assert.equal(dark.style,"solid");
 await page.mouse.move(1,1);
 // Generate genuine keyboard focus-visible, not a forced class.
 await page.keyboard.press("Tab");
 await friend.focus();
 assert.ok((await friend.evaluate(props)).outline==="solid");
 const href=await friend.getAttribute("href");
 await friend.click();await page.waitForURL(url=>url.pathname==="/friends/"&&url.hash==="#ij-friend-results");
 assert.ok(href.includes("/friends/"));
 assert.equal(errors.length,0,errors.join("\n"));
 console.log("PASS",checked,"accessible island component jump links, hover without resizing, dark keyboard focus and actual page navigation");
}finally{await browser.close()}