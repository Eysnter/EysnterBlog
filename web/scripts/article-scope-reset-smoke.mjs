import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:15173';
const browser=await chromium.launch({channel:'chrome',headless:true});
const metrics=[];
try{
for(const layoutMode of ['cozy','paper-island']){
 const ctx=await browser.newContext({viewport:{width:1600,height:1000}});
 const requests=[];
 await ctx.route('**/*',async r=>{
  const q=r.request(),u=new URL(q.url()),m=q.method(),p=u.pathname;
  if(u.origin!==base)return r.abort();
  if(!p.startsWith('/api/'))return m==='GET'?r.continue():r.abort();
  const answer=v=>r.fulfill({json:v});
  if(p.endsWith('/auth/refresh'))return answer({access_token:'fixture'});
  if(p.endsWith('/users/me'))return answer({id:17,username:'fixture',is_superuser:true,is_active:true});
  if(!['GET','HEAD','OPTIONS'].includes(m)){requests.push(m+' '+p);return r.fulfill({status:405,json:{}})}
  const settings={adminUi:{layoutMode},theme:{siteTheme:'island-journal'},island:{fonts:{baseFontSize:19,cardTitleSize:24}},fonts:{baseFontSize:18},article:{relatedCount:7,entranceMotion:'none'}};
  if(p.endsWith('/site-config/appearance'))return answer({settings});
  if(p.endsWith('/site-config/public'))return answer({site_name:'fixture',appearance_settings:settings});
  return answer({});
 });
 const page=await ctx.newPage();
 const scopes=[['仅样式二 海岛风','island'],['仅样式一 Shirone','shirone'],['双主题共用','shared'],['全部配置','all']];
 for(const [scope,key] of scopes){
  await page.goto(base+'/appearance?tab=article');
  await page.getByRole('button',{name:scope,exact:true}).click({timeout:25000});
  await page.getByRole('button',{name:'恢复本板块默认',exact:true}).click();
  await page.getByRole('button',{name:'恢复默认',exact:true}).click();
  await page.getByRole('button',{name:'全部配置',exact:true}).click();
  const island=await page.locator('[data-island-typography=post]').getByRole('slider',{name:'正文字号',exact:true}).inputValue();
  const shirone=await page.getByRole('slider',{name:'全站桌面基准字号',exact:true}).inputValue();
  const shared=await page.getByRole('spinbutton',{name:'相关推荐文章条数 (0-8)',exact:true}).inputValue();
  const entrance=await page.getByRole('button',{name:/^无动画/}).getAttribute('aria-pressed');
  const result={layoutMode,key,island,shirone,shared,entrance};metrics.push(result);
  console.log(JSON.stringify(result));
  assert.equal(island,['all','island'].includes(key)?'15.5':'19');
  assert.equal(shirone,['all','shirone'].includes(key)?'16':'18');
  assert.equal(shared,['all','shared'].includes(key)?'4':'7');
  assert.equal(entrance,['all','shirone'].includes(key)?'false':'true');
 }
 assert.deepEqual(requests,[],'Reset must stay in draft; no API mutation.');
 await ctx.close();
}
console.log('PASS scope reset',metrics.length);
}finally{await browser.close()}
