import assert from "node:assert/strict";
import fs from "node:fs";
import {chromium} from "@playwright/test";
const browser=await chromium.launch({channel:"chrome",headless:true});
const page=await browser.newPage({viewport:{width:1000,height:800},reducedMotion:"reduce"});
await page.route("**/*",r=>r.abort());
const root=new URL("../src/",import.meta.url);
const island=fs.readFileSync(new URL("components/island-journal/island-journal.css",root),"utf8"),ui=fs.readFileSync(new URL("styles/ui-links.css",root),"utf8");
const body='<div class="ij-widget-card" style="margin:20px;width:280px"><div class="ij-widget-head"><a class="ij-widget-jump" href="#all">全部</a></div><a class="ij-rank-bars__name" href="#rank">排行姓名</a></div><article class="ij-prose"><p>正文 <a id="island-prose" href="#article">真正行内链接</a></p><p><a class="no-styling" id="island-no-styling" href="#card">嵌入卡片专用链接</a></p></article><p><a class="ij-post-title-link" href="#title">卡片标题</a></p><p><a class="ij-nav-pill" href="#nav">导航</a></p>';
const sty=el=>el.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {decoration:s.textDecorationLine,bg:s.backgroundColor,shadow:s.boxShadow,outline:s.outlineStyle,width:r.width,height:r.height,color:s.color}});
const compare=async(sel,halo=true)=>{const link=page.locator(sel);await page.mouse.move(2,2);await link.evaluate(e=>e.blur());const before=await sty(link);assert.equal(before.decoration,"none",sel+" idle");await link.hover();const after=await sty(link);assert.equal(after.decoration,"none",sel+" hover");assert.equal(after.width,before.width,sel+" width");assert.equal(after.height,before.height,sel+" height");if(halo)assert.ok(after.bg!==before.bg||after.shadow!==before.shadow,sel+" has no hover halo");await page.keyboard.press("Tab");await link.focus();assert.equal((await sty(link)).outline,"solid",sel+" keyboard focus");return {before,after}};
try{
 await page.setContent('<!doctype html><html data-site-theme="island-journal"><body class="ij-body">'+body+'</body></html>');
 await page.addStyleTag({content:island});await page.addStyleTag({content:ui});
 // Actual authored theme CSS: UI shortcuts no underline, links keep original box, Markdown is dashed.
 for(const sel of [".ij-widget-jump",".ij-rank-bars__name"])await compare(sel);
 await compare(".ij-post-title-link",false);await compare(".ij-nav-pill",false);
 const prose=await sty(page.locator("#island-prose"));assert.equal(prose.decoration,"underline");assert.equal(await page.locator("#island-prose").evaluate(e=>getComputedStyle(e).textDecorationStyle),"dashed");
 assert.equal((await sty(page.locator("#island-no-styling"))).decoration,"none");
 await page.evaluate(()=>document.documentElement.classList.add("dark"));
 await compare(".ij-widget-jump");
 console.log("PASS Island source CSS: UI no line, halo/focus, unchanged geometry, dark and semantic Markdown");
 // Clean theme's compiled typography already underlines inline prose; preserve that
 // while overriding legacy component-scoped UI hover rules (higher specificity).
 await page.setContent('<!doctype html><html><body><div class="analytics-side"><a class="more" href="#more">更多</a></div><div class="rank-label"><a href="#rank">排行</a></div><div class="nc-list"><a class="nc-name" href="#author">评论作者</a></div><p><a class="m3-blog-postcard__title" href="#post">卡片标题</a></p><nav><a class="top-app-bar__nav-link" href="#nav">导航控制</a></nav><article class="prose custom-md"><a id="shirone-prose" href="#article">正文链接</a></article></body></html>');
 await page.addStyleTag({content:'html{--primary:#6951a5;--btn-plain-bg-hover:#e1d8f1;} body{font-family:sans-serif;} body > div,body > p,nav,article{margin:24px;} a{text-decoration:none;color:#4b4260;} .analytics-side a.more:hover,.rank-label a:hover,.nc-list a.nc-name:hover{color:#6951a5;text-decoration:underline;} .custom-md a{text-decoration:underline dashed;color:#6951a5;}'});
 await page.addStyleTag({content:ui});
 // Old component-specific CSS is loaded after the common stylesheet in some SSR routes.
 await page.addStyleTag({content:".analytics-side a.more:hover,.rank-label a:hover,.nc-list a.nc-name:hover{text-decoration:underline;}"});
 for(const sel of [".analytics-side a.more",".rank-label > a",".nc-name"])await compare(sel);
 await compare(".m3-blog-postcard__title",false);await compare(".top-app-bar__nav-link",false);
 assert.equal((await sty(page.locator("#shirone-prose"))).decoration,"underline");
 console.log("PASS Shirone common source CSS: component-specific underlines removed, halo/focus, geometry and Markdown retained");
}finally{await browser.close()}
