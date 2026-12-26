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
   assert.equal(before.decoration,"none",path+" "+await link.textContent()+" UI shortcut should not be underlined");
   await link.hover({timeout:5000});
   const after=await link.evaluate(props);
   assert.notEqual(after.bg,before.bg,path+" "+await link.textContent()+" hover");
   assert.notEqual(after.shadow,before.shadow);
   assert.equal(after.decoration,"none","hover must not restore an underline");
   assert.equal(after.width,before.width,"hover must not alter link size");
   assert.equal(after.height,before.height);
   checked++;
  }
  if(n){visited.push(path)}
 }
 assert.ok(checked>=5,"should exercise several native shortcuts");
 assert.ok(visited.length>=2);
 await page.goto(base+"/friends/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
 const friend=page.locator('.ij-friend-overview .ij-friend-link[href],.ij-friend-link[href]').filter({visible:true}).first();
 await friend.waitFor();
 await page.evaluate(()=>document.documentElement.classList.add("dark"));
 await friend.hover();
 const dark=await friend.evaluate(props);assert.equal(dark.decoration,"none");
 await page.mouse.move(1,1);
 // Generate genuine keyboard focus-visible, not a forced class.
 await page.keyboard.press("Tab");
 await friend.focus();
 assert.ok((await friend.evaluate(props)).outline==="solid");
 const href=await friend.getAttribute("href");const target=new URL(href,base);
 assert.equal(target.origin,base);assert.ok(target.pathname==="/friends/"||target.pathname==="/circle/");
 await friend.click();await page.waitForURL(url=>url.pathname===target.pathname&&url.hash===target.hash);
 // A real Markdown link remains an identifiable inline link in both themes.
 for(const theme of ['shirone','island-journal']){
  await page.goto(base+'/about/?siteTheme='+theme,{waitUntil:'domcontentloaded'});
  const prose=page.locator('.ij-prose a[href]:not(.anchor,.no-styling),.markdown-content a[href]:not(.anchor,.no-styling)').filter({visible:true}).first();
  await prose.waitFor();await page.mouse.move(1,1);
  const textLink=await prose.evaluate(props);assert.equal(textLink.decoration,'underline',theme+' inline Markdown link lost its semantic underline');
 }
 // Public card titles, author/navigation controls and other explicit UI anchors
 // must remain un-underlined in either theme, even when hovered.
 for(const theme of ['shirone','island-journal']){
  await page.goto(base+'/?siteTheme='+theme,{waitUntil:'domcontentloaded'});
  const controls=page.locator(theme==='shirone'?'a.m3-blog-postcard__title,a.top-app-bar__nav-link':'a.ij-post-title-link,a.ij-nav-pill').filter({visible:true});
  const count=Math.min(await controls.count(),6);assert.ok(count>0,theme+' no UI title/nav controls');
  for(let i=0;i<count;i++){const control=controls.nth(i);await control.scrollIntoViewIfNeeded();await page.mouse.move(1,1);const normal=await control.evaluate(props);await control.hover();const hovering=await control.evaluate(props);assert.equal(normal.decoration,'none');assert.equal(hovering.decoration,'none');assert.equal(hovering.width,normal.width);assert.equal(hovering.height,normal.height);}
 }
 assert.equal(errors.length,0,errors.join("\n"));
 console.log("PASS",checked,"un-underlined shortcuts, hover without resizing, dark keyboard focus, navigation, two-theme card/nav UI and semantic Markdown links");
}finally{await browser.close()}