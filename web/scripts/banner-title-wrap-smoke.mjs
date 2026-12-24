import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const front=process.env.BANNER_TITLE_FIXTURE_FRONT;
assert.ok(front&&/^http:\/\/127\.0\.0\.1:\d+$/.test(front));
assert.notEqual(front,'http://127.0.0.1:13471');
const browser=await chromium.launch({channel:'chrome',headless:true});
const titles=['Markdown 写作手册 · 从入门到进阶：用优雅的排版写出真正清晰的技术文档','从入门到进阶：Markdown 写作与排版教程'.repeat(7),'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.repeat(6)];
let count=0;
try{
 for(const font of [13,20])for(const viewport of [{width:1366,height:850},{width:1024,height:600},{width:390,height:844}]){
  const response=await fetch(front+'/_appearance-preview/',{method:'POST',headers:{Origin:'http://127.0.0.1:15173','Content-Type':'application/json'},body:JSON.stringify({page:'post',purpose:'design',mode:'light',viewport:viewport.width>=1024?'desktop':'mobile',appearance:{theme:{wallpaperMode:'banner',textureEnable:false},fonts:{baseFontSize:font},banner:{desktopImages:['/images/design-preview-cover.svg'],mobileImages:['/images/design-preview-cover.svg']}}})});
  assert.equal(response.status,200);const {html}=await response.json();
  const ctx=await browser.newContext({viewport,javaScriptEnabled:false});await ctx.route('**/*',r=>new URL(r.request().url()).origin===front&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
  for(const title of [null,...titles]){
   const body=title?html.replace(/(<div[^>]*data-banner-context-title[^>]*>)[\s\S]*?<\/div>/,(all,open)=>open.replace(/data-title-density="[^"]+"/,'data-title-density="'+(title.length>100?'dense':title.length>48?'long':title.length>22?'medium':'short')+'"')+title+'</div>'):html;
   const p=await ctx.newPage();await p.route(front+'/__title_fixture',r=>r.fulfill({status:200,contentType:'text/html',body}));await p.goto(front+'/__title_fixture');await p.evaluate(()=>document.fonts.ready);
   const m=await p.evaluate(()=>{const stage=document.querySelector('#banner-wrapper'),t=stage.querySelector('[data-banner-context-title]'),copy=t.parentElement;const range=new Range();range.selectNodeContents(t);const b=stage.getBoundingClientRect(),r=t.getBoundingClientRect(),lines=[...range.getClientRects()];return {visible:getComputedStyle(stage).display!=='none',text:t.textContent.trim(),font:getComputedStyle(t).fontSize,ws:getComputedStyle(t).whiteSpace,center:Math.abs((r.left+r.right)/2-(b.left+b.right)/2),titleRect:{x:r.x,y:r.y,w:r.width,h:r.height},stageRect:{x:b.x,y:b.y,w:b.width,h:b.height},overflow:t.scrollWidth>t.clientWidth+1,lines:lines.length,allInside:lines.every(l=>l.left>=b.left-1&&l.right<=b.right+1&&l.top>=b.top-1&&l.bottom<=b.bottom+1),docOverflow:document.documentElement.scrollWidth>innerWidth+1,copyOverflow:copy.scrollHeight>copy.clientHeight+1,rects:lines.map(l=>({l:l.left,r:l.right,t:l.top,b:l.bottom}))}});
   if(title)assert.equal(m.text,title);
   if(viewport.width>=1024){console.log(font,viewport.width,m.text.length,m.font,m.lines,m.center,m.allInside,m.overflow,m.copyOverflow);assert.equal(m.visible,true);assert.equal(m.ws,'normal');assert.equal(m.overflow,false);assert.ok(m.center<2);if(!m.allInside)console.log(JSON.stringify(m));assert.ok(m.allInside);assert.ok(m.lines>=1);}
   else {assert.equal(m.visible,false);assert.equal(m.docOverflow,false)}
   count++;await p.close();
  }
  await ctx.close();
 }
 console.log(count+' SSR responsive title geometry cases passed');
}finally{await browser.close()}