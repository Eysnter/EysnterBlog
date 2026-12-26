import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const origin=process.env.ADMIN_STYLE_FRONT||'http://127.0.0.1:15173';
const user={id:991,username:'style-fixture',email:'fixture@example.test',is_active:true,is_superuser:true,created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z'};
const original={layoutMode:'cozy',cozyPalette:'peach',cozyNavStyle:'notebook',bgMode:'default',bgOverlayOpacity:0,bgBlur:0,bgDrift:false,cardOpacity:84,cardBlur:12,cardRadius:'standard',contentMaxWidth:'wide',density:'comfortable',defaultTheme:'follow',defaultHue:null};
const state={version:1,theme:{hue:270},adminUi:{...original}};
const writes=[];let failNext=false;
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1380,height:900}});
 await page.addInitScript(style=>{localStorage.setItem('eysnter-admin-ui-style-v1',JSON.stringify(style));localStorage.setItem('witchcat-theme','light');localStorage.setItem('witchcat-hue','350');localStorage.setItem('witchcat-hue-migrated-v3','1');},original);
 await page.route('**/*',async r=>{
  const q=r.request(),u=new URL(q.url()),m=q.method(),answer=(v,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(v)});
  if(u.origin!==origin)return r.abort();
  if(u.pathname.startsWith('/api/')){
   if(u.pathname.endsWith('/auth/refresh'))return answer({access_token:'fixture-token'});
   if(u.pathname.endsWith('/users/me'))return answer(user);
   if(u.pathname.endsWith('/site-config/public'))return answer({site_name:'Fixture',appearance_settings:state});
   if(u.pathname.endsWith('/site-config/appearance')){
    if(m==='PUT'){const body=q.postDataJSON();writes.push({path:u.pathname,body});Object.assign(state,body.settings);}
    return answer({settings:state});
   }
   if(u.pathname.endsWith('/site-config/admin-ui')&&m==='PUT'){const body=q.postDataJSON();writes.push({path:u.pathname,body});if(failNext){failNext=false;await new Promise(r=>setTimeout(r,350));return answer({detail:'fixture failing save'},500)}Object.assign(state.adminUi,body.patch);return answer({adminUi:state.adminUi});}
   return answer({});
  }
  return m==='GET'?r.continue():r.abort();
 });
 await page.goto(origin+'/admin-style',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'浅色模式',exact:true}).waitFor();
 await page.getByRole('button',{name:'深色模式',exact:true}).click();
 await page.getByRole('button',{name:'雾蓝',exact:true}).click();
 const preview=await page.evaluate(()=>({theme:localStorage.getItem('witchcat-theme'),hue:localStorage.getItem('witchcat-hue'),domTheme:document.documentElement.getAttribute('data-theme'),domHue:document.documentElement.style.getPropertyValue('--hue')}));
 await page.getByRole('button',{name:'放弃',exact:true}).click();
 const discarded=await page.evaluate(()=>({theme:localStorage.getItem('witchcat-theme'),hue:localStorage.getItem('witchcat-hue'),domTheme:document.documentElement.getAttribute('data-theme'),domHue:document.documentElement.style.getPropertyValue('--hue')}));
 await page.getByRole('button',{name:'纯色渐变',exact:true}).click();
 await page.getByRole('button',{name:/纸岛工作室/}).click();
 await page.waitForTimeout(500);
 console.log(JSON.stringify({preview,discarded,writes}));
 assert.equal(preview.theme,'light');assert.equal(preview.hue,'350');
 assert.notEqual(discarded.domTheme,'dark');assert.equal(discarded.domHue,'350');
 assert.equal(state.adminUi.bgMode,'default');assert.equal(state.adminUi.layoutMode,'paper-island');
 assert.deepEqual(writes[0].body,{patch:{layoutMode:'paper-island'}});
 // Shell replacement must not destroy the unrelated background draft.
 await page.locator('.paper-island-shell').waitFor();
 await page.getByRole('button',{name:'放弃',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('data-admin-bg-mode'),'gradient');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('eysnter-admin-ui-style-v1')).bgMode),'default');
 failNext=true;
 await page.getByRole('button',{name:'保存样式',exact:true}).first().click();
 await page.getByRole('button',{name:'保存中...',exact:true}).first().waitFor();
 assert.ok(await page.getByRole('button',{name:'保存中...',exact:true}).first().isDisabled());
 await page.getByRole('button',{name:'保存样式',exact:true}).first().waitFor();
 assert.equal(await page.locator('html').getAttribute('data-admin-bg-mode'),'gradient');
 assert.equal(state.adminUi.bgMode,'default');
 assert.equal(writes.length,2);
 await page.getByRole('button',{name:'保存样式',exact:true}).first().click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('eysnter-admin-ui-style-v1')).bgMode==='gradient');
 assert.equal(state.adminUi.bgMode,'gradient');assert.deepEqual(writes[2].body,{patch:{bgMode:'gradient'}});
 assert.equal(await page.getByRole('button',{name:'放弃',exact:true}).count(),0);
 await page.getByRole('button',{name:'深色模式',exact:true}).click();
 assert.equal(await page.evaluate(()=>localStorage.getItem('witchcat-theme')),'light');
 await page.getByRole('button',{name:'保存样式',exact:true}).first().click();
 await page.waitForFunction(()=>localStorage.getItem('witchcat-theme')==='dark');
 assert.equal(state.adminUi.defaultTheme,'dark');assert.deepEqual(writes[3].body,{patch:{defaultTheme:'dark'}});
 // Leaving the settings route through SPA navigation restores confirmed colors/layout.
 await page.getByRole('button',{name:'浅色模式',exact:true}).click();
 assert.equal(await page.locator('html').getAttribute('data-theme'),null);
 await page.getByRole('link',{name:/PAPER ISLAND/}).first().click();
 await page.waitForURL('**/dashboard');
 await page.waitForFunction(()=>document.documentElement.getAttribute('data-theme')==='dark');
 assert.equal(writes.length,4);
 console.log('PASS reversible previews, scoped shell change preserves draft across remount, failed save retains unsaved draft, duplicate disabled, retry commits only touched field, leaving editor restores saved style');
}finally{await browser.close()}
