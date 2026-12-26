import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const admin='http://127.0.0.1:15173';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(const style of ['cozy','paper-island']){
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const methods=[],oldReads=[];
  const row={id:1,user_id:17,title:'Legacy diary title',content:'Fixture journal body',is_public:false,created_at:'2026-01-01T12:00:00Z',updated_at:'2026-01-01T12:00:00Z',gallery_images:[],images:[{id:2,image_url:'/fixture-diary.png',original_filename:'Legacy photo.png'}],tags:[]};
  await context.addInitScript(s=>localStorage.setItem('eysnter-admin-ui-style-v1',JSON.stringify({layoutMode:s})),style);
  await context.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url()),p=u.pathname;
    if(u.origin!==admin)return route.abort();
    if(!p.startsWith('/api/'))return r.method()==='GET'?route.continue():route.abort();
    if(p.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'fixture'}});
    if(r.method()!=='GET'){methods.push(r.method()+' '+p);return route.fulfill({status:403,json:{}})}
    if(p.endsWith('/users/me'))return route.fulfill({json:{id:17,username:'fixture',is_superuser:true,is_active:true}});
    if(p.endsWith('/site-config/public')||p.endsWith('/site-config/active'))return route.fulfill({json:{appearance_settings:{adminUi:{layoutMode:style}}}});
    if(p.endsWith('/site-config/appearance'))return route.fulfill({json:{settings:{adminUi:{layoutMode:style}}}});
    if(p==='/api/v1/diaries/manage')return route.fulfill({json:{diaries:[row],total:1,counts:{all:1,private:1,public:0}}});
    if(/\/diaries\/?$/.test(p)){oldReads.push(p);return route.fulfill({json:{diaries:[row],total:1}})}
    return route.fulfill({json:{}});
  });
  const page=await context.newPage();
  await page.goto(admin+'/diaries');
  await page.locator(style==='paper-island'?'main.paper-main':'main.cozy-main').waitFor();
  await page.waitForTimeout(350);
  assert.equal(new URL(page.url()).pathname,'/moments','legacy diary list must redirect to unified owner-scoped management');
  await page.locator('[data-moment-id]').getByText('Legacy diary title',{exact:true}).waitFor();
  await page.locator('[data-moment-id] img[alt="Legacy photo.png"]').waitFor();
  await page.keyboard.press('Control+k');
  const input=page.locator('.cmd-palette-input');await input.waitFor();
  for(const term of ['访客分析','实时日志','更新日志','赞助鸣谢','建站账单','主题与背景','布局与卡片','字体与文章','高级与配置','日记动态']){
    await input.fill(term);
    assert.ok(await page.locator('.cmd-palette-item').count(),term+' missing from global search');
  }
  await input.fill('日记动态');await input.press('Enter');await page.waitForURL('**/moments');
  assert.deepEqual(oldReads,[]);assert.deepEqual(methods,[]);
  console.log(style+' PASS unified diary route, title and legacy photo, all formerly omitted navigation, zero real mutations');
  await context.close();
 }
}finally{await browser.close();}
