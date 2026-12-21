import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage();
 page.setDefaultTimeout(8000);
 await page.goto('http://127.0.0.1:13471/posts/article-2/');
 for(const selector of ['.katex','.expressive-code','h2#section-1','table']){
  await page.locator('article[data-revision] '+selector).first().waitFor();
  console.log('Visible',selector);
 }
 assert.equal(await page.locator('article[data-revision] script').count(),0);
 await page.screenshot({path:'../.local/verified-post.png'});
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({colorScheme:'dark'});
 await page.reload();
 console.log('mobile',await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]));
 await page.screenshot({path:'../.local/mobile.png'});
} finally {await browser.close()}
