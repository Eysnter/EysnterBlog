import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {mkdir} from "node:fs/promises";
const front=process.env.ISLAND_CONFIG_FRONT||"http://127.0.0.1:13476";
const out=process.env.ISLAND_SUMMER_SCREENSHOTS||".local/island-summer-letter";
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true});
const errors=[];
async function setup(width,height){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>{const q=r.request();return new URL(q.url()).origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(new URL(q.url()).pathname)?r.continue():r.abort()});
 return page;
}
try{
 const p=await setup(1440,900);
 // A fresh page starts without a visitor override, so remember the site's actual existing card.
 await p.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
 await p.locator(".ij-hero-card").first().waitFor();
 const initial=await p.locator(".ij-hero-card").first().getAttribute("class");
 await p.locator("#ij-display-settings-switch").click();
 await p.getByRole("button",{name:"夏日信笺",exact:true}).click();
 await p.keyboard.press("Escape");
 const letter=p.locator('[data-hero-card-style="summer-letter"]');
 await letter.waitFor();
 assert.equal(await letter.locator("h1").count(),1);
 assert.equal(await letter.locator("nav a").count(),6);
 const geom=await letter.evaluate(el=>({rect:el.getBoundingClientRect().toJSON(),vw:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1}));
 assert.ok(geom.rect.x>=0&&geom.rect.right<=geom.vw&&!geom.overflow,JSON.stringify(geom));
 await p.screenshot({path:out+"/desktop.png",animations:"disabled"});
 await p.reload({waitUntil:"domcontentloaded"});await letter.waitFor();
 await letter.locator(".ij-summer-letter__open").click();
 await p.waitForFunction(()=>scrollY>0);
 await p.evaluate(()=>scrollTo(0,0));
 await p.locator("#ij-display-settings-switch").click();
 await p.getByRole("button",{name:"透明玻璃",exact:true}).click();
 await p.keyboard.press("Escape");
 await p.locator(".ij-hero-card--reference-glass").waitFor();
 assert.equal(await letter.count(),0);
 await p.locator("#ij-display-settings-switch").click();

 await p.getByRole("button",{name:"恢复首页卡片默认设置"}).click();
 await p.keyboard.press("Escape");
 await p.waitForFunction(before=>document.querySelector(".ij-hero-card")?.className===before,initial);
 await p.close();
 // Setting a visitor cookie before navigation tests the first paint (not only hydration) in small viewports.
 for(const [w,h] of [[390,844],[320,640],[800,600]]){
   const page=await setup(w,h);
   await page.context().addCookies([{name:"eysnter_island_display",value:encodeURIComponent(JSON.stringify({cardStyle:"summer-letter",wallpaperMode:"fullscreen",entrance:false})),url:front}]);
   await page.addInitScript(()=>{localStorage.setItem("eysnter-island-display-v1",JSON.stringify({cardStyle:"summer-letter",wallpaperMode:"fullscreen",entrance:false}))}); await page.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
   await page.locator('[data-hero-card-style="summer-letter"]').waitFor();
   const rect=await page.locator(".ij-summer-letter").evaluate(e=>({x:e.getBoundingClientRect().x,right:e.getBoundingClientRect().right,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,links:[...e.querySelectorAll("nav a")].map(a=>({w:a.clientWidth,sw:a.scrollWidth}))}));
   assert.ok(rect.x>=-1&&rect.right<=w+1&&rect.scrollWidth<=w+1&&rect.links.every(l=>l.sw<=l.w+2),JSON.stringify(rect));
   const avoid=await page.locator(".ij-summer-letter").evaluate(e=>{const box=e.getBoundingClientRect();const tools=document.querySelector(".ij-wp-tools")?.getBoundingClientRect();const cue=document.querySelector(".ij-wp-scroll-cue")?.getBoundingClientRect();return {cardTop:box.top,cardBottom:box.bottom,toolsBottom:tools?.bottom,cueTop:cue?.top}});
   assert.ok(!avoid.toolsBottom||avoid.toolsBottom<=avoid.cardTop,JSON.stringify(avoid));
   assert.ok(!avoid.cueTop||avoid.cueTop>=avoid.cardBottom,JSON.stringify(avoid));
   await page.screenshot({path:out+"/viewport-"+w+".png",animations:"disabled"});await page.close();
 }
 // Draft preview verifies explicit admin value passing to actual SSR, without saving.
 for(const style of ["summer-letter","journal","glass"]){
   const response=await fetch(front+"/_appearance-preview/",{method:"POST",headers:{"Content-Type":"application/json",Origin:"http://127.0.0.1:15173"},body:JSON.stringify({page:"home",purpose:"live",mode:"light",siteTheme:"island-journal",viewport:"desktop",appearance:{theme:{siteTheme:"island-journal"},island:{wallpaperStyle:"aemeath-hero",homeCardStyle:style}}})});
   assert.equal(response.status,200);
   const {html}=await response.json();
   if(style==="summer-letter")assert.match(html,/data-hero-card-style="summer-letter"/);
   else assert.doesNotMatch(html,/data-hero-card-style="summer-letter"/);
 }
 assert.equal(errors.length,0,errors.join("\n"));
 console.log("PASS Summer Letter visitor selection + persisted reload + reset + reading CTA + native desktop/mobile responsive + admin live draft SSR");
}finally{await browser.close()}
