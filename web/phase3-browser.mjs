import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const site='http://127.0.0.1:13471';
 const p=await browser.newPage({viewport:{width:1440,height:960}});
 await p.route('**/*',route=>route.request().url().startsWith(site+'/')?route.continue():route.abort());
 for(const [path,name] of [['/','home'],['/zh/posts/note-mysql','mysql']]){
  const response=await p.goto(site+path,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  if(name==='home'){
   await p.locator('#post-list a').first().waitFor();
   assert.match(await p.locator('#site-stats').innerText(),/14/);
  }else{
   assert.equal(p.url(),site+'/posts/article-13/');
   await p.locator('article[data-revision] .expressive-code').first().waitFor();
   assert.match(await p.locator('article[data-revision] h1').first().innerText(),/MySQL/i);
  }
  await p.waitForTimeout(800);
  await p.screenshot({path:'../.local/phase3/'+name+'.png'});
  console.log('PASS',name,p.url());
 }
}finally{await browser.close()}
