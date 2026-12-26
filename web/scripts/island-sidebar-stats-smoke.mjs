import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.env.FRONTEND_SMOKE_URL||"http://127.0.0.1:13471";
const browser=await chromium.launch({channel:"chrome",headless:true});
const ids=["dash-sources","dash-browsers","dash-devices"];
const results=[];
async function preview(theme,width,mode,limit=5,withSidebars=true) {
 const res=await fetch(base+"/_appearance-preview/",{method:"POST",headers:{"Content-Type":"application/json",Origin:"http://127.0.0.1:15173"},body:JSON.stringify({page:"dashboard",purpose:"design",mode,siteTheme:theme,viewport:width<600?"mobile":"desktop",appearance:{theme:{siteTheme:theme},sidebar:{enable:true,arrangement:"dual"},island:{sidebarEnable:true,sidebarArrangement:"dual"},[theme==="island-journal"?"islandPageWidgets":"pageWidgets"]:{dashboard:{left:withSidebars?ids.slice(0,2).map(id=>({id,slot:"top",collapseAfter:limit})):[],right:withSidebars?[{id:ids[2],slot:"top",collapseAfter:limit}]:[]}}}})});
 assert.equal(res.status,200);const {html}=await res.json();const p=await browser.newPage({viewport:{width,height:900},colorScheme:mode,reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 const target=base+"/__side-stats-preview/";const faults=[];p.on("pageerror",e=>faults.push(e.message));
 await p.route("**/*",async r=>{const q=r.request(),u=new URL(q.url());if(q.url()===target)return r.fulfill({contentType:"text/html; charset=utf-8",body:html});if(q.method()!=="GET"||q.resourceType()==="media"||/\.(mp3|wav|ogg|m4a|flac|mp4|webm)$/i.test(u.pathname))return r.abort();if(u.origin===base)return r.continue();if(u.origin==="http://127.0.0.1:13471"){try{return r.fulfill({response:await r.fetch({url:base+u.pathname+u.search})})}catch{return r.abort()}}return r.abort()});
 await p.goto(target,{waitUntil:"domcontentloaded"});await p.waitForTimeout(250);
 return {p,faults,html};
}
try{
 for(const [width,mode,limit] of [[1440,"light",5],[390,"light",5],[1440,"dark",5],[390,"dark",1]]){
  const {p,faults,html}=await preview("island-journal",width,mode,limit);
  for(const [i,kind] of ["sources","browsers","devices"].entries()){
   const root=p.locator('[data-island-side-stats="'+kind+'"]');assert.equal(await root.count(),1,kind);
   const data=await root.evaluate(el=>{const card=el.closest(".ij-widget-card");const a=el.getBoundingClientRect(),b=card.getBoundingClientRect();return{buttons:el.querySelectorAll("button").length,width:a.width,cardWidth:b.width,widthOverflow:el.scrollWidth-el.clientWidth,logoCount:el.querySelectorAll(".ij-side-stats-brand").length,text:el.innerText,role:card.className}});
   assert.ok(data.buttons>0&&data.buttons<=limit,JSON.stringify({kind,limit,data}));assert.ok(data.width>0&&data.width<=data.cardWidth+1&&data.widthOverflow<=2,JSON.stringify(data));
   assert.ok(data.text.includes("%"));if(kind==="browsers")assert.ok(data.logoCount>0);
   if(width===1440){await root.scrollIntoViewIfNeeded();await root.locator("..").screenshot({path:".local/island-side-stats-"+kind+"-"+mode+".png"});}
   results.push({width,mode,kind,buttons:data.buttons,cardWidth:data.cardWidth,overflow:data.widthOverflow});
  }
  assert.deepEqual(faults,[]);await p.close();
 }
 const central=await preview("island-journal",1440,"light",5,false);assert.ok(central.html.includes("ij-dash-donut-grid"),"central design remains when dashboard sidebar duplication is absent");assert.ok(central.html.includes("ij-custom-chart"),"old center chart preserved");await central.p.close();
 const fresh=await preview("shirone",1440,"light");assert.equal(await fresh.p.locator("[data-island-side-stats]").count(),0);await fresh.p.close();
 console.log("PASS",JSON.stringify(results));
}finally{await browser.close()}
