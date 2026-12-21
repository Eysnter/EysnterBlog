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

 const errors=[];
 p.on('pageerror',e=>errors.push([p.url(),e.message.slice(0,120)]));
 p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(admin+'/api/'))errors.push([new URL(r.url()).pathname,r.status()])});
 for(const route of 'dashboard visitors live-logs profile md-files diaries links resource-links timelines users skills projects anime-watchlist albums music games scheduled-tasks about-files archives site-config sponsors admin'.split(' ')){
  await p.goto(admin+'/'+route,{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(500);
  if(!p.url().endsWith('/'+route)||!(await p.locator('body').innerText()).trim())errors.push([route,'blank or redirected']);
 }
 console.log(errors);assert.equal(errors.length,0);
}finally{await browser.close()}
