import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "@playwright/test";
const base=process.env.FRONTEND_SMOKE_URL||"http://127.0.0.1:13471";
const paths=["/","/posts/article-6/","/archive/","/categories/","/tags/","/friends/","/series/","/music/","/about/","/dashboard/","/timeline/","/skills/","/projects/","/anime/","/compass/","/guestbook/","/changelog/","/bills/","/sponsors/","/circle/","/albums/","/moments/"];
const results=[];const b=await chromium.launch({channel:"chrome",headless:true});
const batches=[{width:390,mode:"light",paths},{width:768,mode:"light",paths},{width:1440,mode:"light",paths},{width:390,mode:"dark",paths:["/","/posts/article-6/","/dashboard/","/skills/","/bills/","/music/","/friends/","/archive/"]}];
try{
 for(const batch of batches){
  const run=async(theme)=>{
   const p=await b.newPage({viewport:{width:batch.width,height:900},colorScheme:batch.mode,reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
   if(batch.mode==="dark")await p.addInitScript(()=>localStorage.setItem("theme","dark"));
   await p.route("**/*",r=>{let q=r.request(),u=new URL(q.url());return u.origin===base&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|m4a|flac|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort()});
   let errors=[];p.on("pageerror",e=>errors.push(e.message));
   for(const path of batch.paths){
    errors=[];let response=await p.goto(base+path+"?siteTheme="+theme,{waitUntil:"domcontentloaded",timeout:15000});await p.waitForTimeout(350);
    let geometry=await p.evaluate(()=>{const main=document.querySelector(".ij-col-main,#main-content-column");if(!main)return {main:false,overflows:[]};const bound=main.getBoundingClientRect(),targets=main.querySelectorAll(".ij-tape-wrap,.ij-dash-kpi-grid,.ij-widget-card,.ij-post-card,.wc3-card,.m3-blog-postcard");return{main:true,width:Math.round(bound.width),pageOverflow:document.documentElement.scrollWidth>innerWidth+2,overflows:[...targets].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.width>bound.width+3&&getComputedStyle(e).visibility!=="hidden"}).map(e=>({cls:String(e.className).slice(0,80),w:Math.round(e.getBoundingClientRect().width)})).slice(0,5)}});
    const row={theme,width:batch.width,mode:batch.mode,path,status:response?.status(),errors:[...errors],...geometry};
    results.push(row);if(row.status!==200||row.errors.length||row.pageOverflow||row.overflows.length||!row.main)console.log("ISSUE",JSON.stringify(row));
   }
   await p.close();console.log("CHECKED",theme,batch.width,batch.mode,batch.paths.length);
  };
  await Promise.all(["shirone","island-journal"].map(run));
 }
}finally{await b.close();await fs.writeFile(".local/frontend-audit-route-regression.json",JSON.stringify(results,null,2));}
const failed=results.filter(r=>r.status!==200||r.errors.length||r.pageOverflow||r.overflows.length||!r.main);
console.log("TOTAL",results.length,"FAILED",failed.length);
assert.deepEqual(failed,[]);
