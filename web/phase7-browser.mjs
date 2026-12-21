import {chromium} from '@playwright/test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const p=await browser.newPage({viewport:{width:1440,height:950}});
 const admin='http://127.0.0.1:15173';
 const site='http://127.0.0.1:13471';
 p.setDefaultTimeout(8000);
 await p.goto(admin+'/login',{waitUntil:'domcontentloaded'});
 await p.getByPlaceholder('请输入用户名').fill('preview');
 await p.getByPlaceholder('请输入密码').fill(readFileSync('../.local/admin.txt','utf8').trim());
 await p.locator('button[type=submit]').click();
 await p.waitForURL('**/dashboard',{waitUntil:'domcontentloaded'});

 const navigate=async path=>{
  await p.evaluate(path=>{
   history.pushState({},'',path);
   dispatchEvent(new PopStateEvent('popstate'));
  },path);
 };
 const errors=[];
 p.on('pageerror',e=>errors.push([p.url(),e.message.slice(0,120)]));
 p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(admin+'/api/'))errors.push([new URL(r.url()).pathname,r.status()])});
 for(const route of 'dashboard visitors live-logs profile md-files diaries moments links resource-links timelines users skills projects anime-watchlist albums music games scheduled-tasks about-files archives site-config sponsors admin appearance'.split(' ')){
  await navigate('/'+route);
  await p.locator('body').filter({hasText:/\S/}).waitFor();
  if(route==='appearance') await p.locator('.appearance-section-title').first().waitFor();
  await p.waitForTimeout(500);
  if(new URL(p.url()).pathname!=='/'+route||!(await p.locator('body').innerText()).trim())errors.push([route,new URL(p.url()).pathname,'blank or redirected']);
 }
 for(const [tab,label] of Object.entries({theme:'配色与背景',layout:'页面与列表布局',sidebar:'侧栏与卡片',fonts:'字体与排版',article:'文章与代码块',extras:'交互与页脚',manage:'个性化配置管理'})){
  await navigate('/appearance?tab='+tab);
  await p.locator('.appearance-title-row').filter({hasText:label}).waitFor();
  await p.locator(tab==='manage'?'.appearance-manage-card':'.appearance-section-title').first().waitFor();
 }
 await p.goto(site+'/skills/',{waitUntil:'domcontentloaded'});
 const toggle=p.locator('#ws-toggle-view');
 for(const state of ['1','0']){
  await toggle.click();
  assert.equal(await toggle.getAttribute('data-expanded'),state);
  assert.equal(await toggle.locator('[data-ws-btn-label]').textContent(),
   await p.locator('#ws-root').getAttribute(state==='1'?'data-back':'data-expand'));
 }
 await p.goto(site+'/music/',{waitUntil:'domcontentloaded'});
 const collapse=p.locator('[data-wm-collapse]');
 if(await collapse.count()){
  await p.locator('[data-wm-pl]').last().click();
  assert.ok(!/undefined|\{count\}/.test(await p.locator('#wm-list-sub').innerText()));
  const wrap=p.locator('#wm-panels-wrap');
  const track=wrap.locator('[data-wm-panel]:not([style*="display: none"]) [data-wm-track]').first();
  const hasTrack=await track.isVisible();
  for(const hidden of [true,false]){
   await collapse.click();
   assert.equal(await wrap.evaluate(el=>getComputedStyle(el).display==='none'),hidden);
   assert.equal(await collapse.innerText(),await collapse.getAttribute(hidden?'data-expand':'data-collapse'));
   if(hasTrack) assert.equal(await track.isVisible(),!hidden);
  }
 }else console.log('No playlist fixture, music controls skipped');
 console.log(errors);assert.equal(errors.length,0);
}finally{await browser.close()}
