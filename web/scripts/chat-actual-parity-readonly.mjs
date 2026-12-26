import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base='http://127.0.0.1:13471';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{for(const [width,height] of [[1440,900],[390,844]]){
 const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
 let writes=0;const errors=[];
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin!==base||req.resourceType()==='media')return r.abort();if(req.method()!=='GET'){if(u.pathname.startsWith('/api/chat/'))writes++;return r.abort()}return r.continue()});
 await ctx.routeWebSocket('**/*',ws=>ws.close());
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/chat/',{waitUntil:'domcontentloaded'});
 await page.getByText('公共大厅',{exact:true}).filter({visible:true}).first().waitFor({timeout:15000});
 await page.waitForTimeout(500);
 const proof=await page.evaluate(()=>({title:document.title,viewport:innerWidth,scroll:document.documentElement.scrollWidth,body:document.body.innerText.includes('公共大厅')}));
 assert.ok(proof.body);assert.ok(proof.scroll<=proof.viewport+1);assert.equal(writes,0);assert.deepEqual(errors,[]);
 console.log('actual chat',width,JSON.stringify(proof),'no writes, no browser errors');
 await ctx.close()
}}finally{await browser.close()}


