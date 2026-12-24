
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const admin=process.env.LIVE_PREVIEW_ADMIN || 'http://127.0.0.1:15173';
const front=process.env.LIVE_PREVIEW_FRONT || 'http://127.0.0.1:13471';
const endpoint=front+'/_appearance-preview/';
const renderer=process.env.LIVE_PREVIEW_FIXTURE_FRONT;
assert.ok(renderer,'LIVE_PREVIEW_FIXTURE_FRONT must point to an isolated renderer; never test against the live backend');
const fakeToken='isolation-test-admin-token-NEVER-FORWARD';
const privateMarker='isolated-private-config-NEVER-FORWARD';
let settings={theme:{hue:121,defaultMode:'light',wallpaperMode:'none'},banner:{desktopImages:['/assets/anime/cmmn.webp'],mobileImages:['/assets/anime/lkls.webp']},fonts:{baseFontSize:19,cardTitleSize:28},sidebar:{arrangement:'dual',side:'left',enable:true,profileCardStyle:'reference',tagChipStyle:'outlined'},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'}],right:[{id:'tags',slot:'sticky',collapseAfter:6}]},post:{left:[{id:'profile',slot:'top'}],right:[{id:'toc',slot:'sticky'}]}}};
settings.extras={cursorCustomUrl:'https://example.invalid/'+privateMarker};
settings.sidebar.socialLinks=[{name:'Test Fixture',icon:'fa7-brands:github',url:'https://example.invalid/'+privateMarker}];
settings.article={licenseEnable:true,licenseName:'Public example',licenseUrl:'https://example.invalid/'+privateMarker};
const initial=structuredClone(settings);
let writes=0;
const previewPosts=[], unexpectedMutations=[], leaked=[];
const baseline=await fetch(renderer+'/').then(r=>{assert.ok(r.ok,'normal public preview online');return r.text();});
function visitorSignature(html) {
  // Extract actual SSR class attributes, not strings appearing in styles/scripts.
  return [...html.matchAll(/\bclass=(?:"([^"]*)"|'([^']*)')/g)].map(m=>m[1]||m[2]).flatMap(c=>c.split(/\s+/)).filter(c=>/^m3-profile(?:--\w+)?$/.test(c)).sort().join(',');
}
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1000}});
const page=await context.newPage();
const errors=[];
const net=[];
context.on('response',r=>{if(r.url().includes('.css'))net.push('CSS '+r.status()+' '+r.url())});
context.on('requestfailed',r=>{if(r.url().includes('.css'))net.push('FAIL '+r.failure()?.errorText+' '+r.url())});
page.on('console',c=>{if(c.type()==='error'||c.type()==='warning')net.push(c.text().slice(0,220))});
page.on('pageerror',error=>errors.push(error.message));
await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
  if(u.origin===front&&/^\/_appearance-preview\/?$/.test(path)&&method==='POST'){
    const headers=await req.allHeaders(),body=req.postDataJSON();
    if(body.purpose==='live')previewPosts.push(body);
    if(headers.authorization || headers.cookie || JSON.stringify(body).includes(fakeToken) || JSON.stringify(body).includes(privateMarker) || Object.hasOwn(body.appearance ?? {},'extras'))leaked.push('credentials forwarded to preview');
    return route.fulfill({response:await route.fetch({url:renderer+u.pathname+u.search})});
  }
  if(u.origin===admin&&path.includes('/api/v1/')){
    let data={};
    if(path.endsWith('/auth/refresh'))data={access_token:fakeToken};
    if(path.endsWith('/users/me'))data={id:1,username:'fixture',is_active:true,is_superuser:true};
    if(path.endsWith('/site-config/appearance')){
      if(method==='PUT'){writes++;settings=req.postDataJSON().settings;}
      data={settings};
    }else if(!['GET','HEAD','OPTIONS'].includes(method)&&!path.endsWith('/auth/refresh'))unexpectedMutations.push(method+' '+path);
    return route.fulfill({json:data});
  }
  if(!['GET','HEAD','OPTIONS'].includes(method)){
    unexpectedMutations.push(method+' '+req.url());
    return route.abort();
  }
  if(u.origin!==admin){
    const h=await req.allHeaders();
    if(h.authorization?.includes(fakeToken) || h.cookie?.includes(fakeToken) || req.url().includes(fakeToken)) leaked.push('admin token on public request');
  }
  if(u.origin===front)return route.fulfill({response:await route.fetch({url:renderer+u.pathname+u.search})});
  if(u.origin!==admin && !['data:','blob:','about:'].includes(u.protocol))return route.abort();
  return route.continue();
});
const wait=async locator=>{await locator.waitFor({state:'visible',timeout:30000}); assert.ok(await locator.isVisible());};
let previewPage=page, panel,frame,contents,root;
function bindPreview(target){
  previewPage=target;panel=target.locator('.alp-panel');frame=target.locator('[data-appearance-live-frame]');
  contents=target.frameLocator('[data-appearance-live-frame]');root=contents.locator('html');
}
bindPreview(page);
const previewControl=name=>panel.getByLabel(name,{exact:true});
const studio=id=>page.locator('[data-studio-widget="'+id+'"]');
const inspector=page.locator('.ws-inspector');
const style=(kind,value,scope=page)=>scope.locator('[data-style-kind="'+kind+'"][data-style-value="'+value+'"]');
async function poll(fn,message,timeout=30000){
  const deadline=Date.now()+timeout;let last;
  while(Date.now()<deadline){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await page.waitForTimeout(160);}
  throw new Error(message+' (last '+String(last)+')');
}
async function waitProfile(style){
  await poll(async()=>await contents.locator('.m3-profile--'+style).count()>0,'SSR profile did not become '+style);
}
async function waitPath(pattern){
  await poll(async()=>pattern.test(await frame.getAttribute('data-preview-path')||''),'path did not become '+pattern);
  await wait(contents.locator('#main-layout'));
}
async function setPreview(name,value){
  const c=previewControl(name);
  await c.selectOption(value);
  assert.equal(await c.inputValue(),value);
}
async function routePage(tab){
  // React navigation must preserve the draft and open panel, not trigger a reload.
  await page.locator('a[href="/appearance?tab='+tab+'"]').first().click();
  await poll(()=>page.url().includes('tab='+tab),'did not navigate to '+tab);
}
const post=async(pageKey,profile,font,mode='light')=>{
 const appearance=structuredClone(initial);
 delete appearance.extras;delete appearance.sidebar.socialLinks;delete appearance.article;
 appearance.sidebar.profileCardStyle=profile;
 appearance.fonts.baseFontSize=font;
 const r=await fetch(renderer+'/_appearance-preview/',{method:'POST',headers:{'content-type':'application/json','origin':admin},body:JSON.stringify({purpose:'live',page:pageKey,mode,appearance}),credentials:'omit'});
 assert.equal(r.status,200,'preview POST returns 200');
 return r.json();
};
const proofDir=new URL('../../.local/appearance-live-preview/',import.meta.url);
try{
  await mkdir(proofDir,{recursive:true});
  await page.goto(admin+'/appearance?tab=widgets');
  await page.getByRole('button',{name:/^(?:实时预览|实站预览)$/}).click();
  await wait(panel);
  await wait(frame);
  await waitPath(/^\/?$/);
  await waitProfile('reference');
  assert.equal(await frame.getAttribute('sandbox'),'','must be sandboxed with NO allowances');
  assert.equal(await contents.locator('script,object,embed,iframe,frame').count(),0,'executable elements removed from preview');
  assert.equal(await contents.locator('*').evaluateAll(els=>els.some(e=>Array.from(e.attributes).some(a=>a.name.toLowerCase().startsWith('on')))),false,'event attributes stripped');
  const csp=await contents.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content');
  assert.ok(csp.includes("script-src 'none'")&&csp.includes("connect-src 'none'"));
  const baseFont=await root.evaluate(e=>getComputedStyle(e).fontSize);
  assert.equal(baseFont,'19px');
  assert.equal(await contents.locator('.m3-profile--reference').count(),1);
  assert.ok(await contents.locator('[data-layout-mode]').count()>0,'actual article cards rendered');
  const firstArticleCount=await contents.locator('[data-layout-mode]').count();
  assert.ok(firstArticleCount>0);
  await poll(async()=>!!(await root.evaluate(e=>getComputedStyle(e).getPropertyValue('--page-bg').trim())),'real blog CSS never loaded');
  await root.evaluate(async()=>await document.fonts.ready);
  await page.waitForTimeout(1200);
  const cssProof=await root.evaluate(e=>({
    styles:[...document.styleSheets].map(s=>s.href),
    links:[...document.querySelectorAll('link[rel=stylesheet]')].map(s=>[s.href,!!s.sheet]),
    nav:document.querySelector('#navbar')&&getComputedStyle(document.querySelector('#navbar')).display,
    bg:getComputedStyle(document.body).backgroundColor,
    pageBg:getComputedStyle(e).getPropertyValue('--page-bg')
  }));
  console.log('CSS diagnostic',JSON.stringify(cssProof),JSON.stringify(net.slice(-15)));
  await panel.screenshot({path:fileURLToPath(new URL('home-panel.png',proofDir))});
  const sharedProof=new URL('../../.local/widget-studio/',import.meta.url);await mkdir(sharedProof,{recursive:true});await panel.screenshot({path:fileURLToPath(new URL('live-preview.png',sharedProof))});
  assert.ok(cssProof.pageBg.trim(),'computed blog theme token --page-bg missing');
  if(process.env.LIVE_PREVIEW_DEBUG==='1') {await browser.close();process.exit(0);}

  // Detach the floating surface to a real popup so the inspector stays unobstructed.
  const popupReady=page.waitForEvent('popup');
  await panel.getByRole('button',{name:'独立窗口',exact:true}).click();
  const popup=await popupReady;
  bindPreview(popup);
  await wait(panel);
  await waitProfile('reference');
  assert.equal(await popup.evaluate(()=>window.opener===null),true);
  // Actual draft card appearance from admin: change style; inspect new normal SSR DOM.
  await studio('profile').click();
  await style('profile','minimal',inspector).click();
  await waitProfile('minimal');
  assert.equal(writes,0);
  {const g=inspector.getByRole('button',{name:'本页位置',exact:true});if(await g.getAttribute('aria-expanded')!=='true')await g.click();}
  await inspector.getByRole('button',{name:'移到右栏',exact:true}).click();
  await poll(async()=>await contents.locator('#sidebar-secondary .m3-profile--minimal').count()===1,'live sidebar geometry not updated');
  assert.equal(writes,0);
  await inspector.getByRole('button',{name:'移到左栏',exact:true}).click();
  await poll(async()=>await contents.locator('#sidebar-secondary .m3-profile--minimal').count()===0,'cross column rollback not reflected');

  // Same panel navigates real public article and other routes.
  await setPreview('预览页面','post');
  await waitPath(/^\/posts\/.+/);
  await waitProfile('minimal');
  assert.ok(await contents.locator('h1').count()>0,'article headline absent');
  await setPreview('预览页面','friends');
  await waitPath(/^\/friends\/?$/);
  await setPreview('预览页面','home');
  await waitPath(/^\/?$/);

  // Real document responsive viewport, not a resized static image.
  for(const [device,width] of [['tablet',820],['mobile',390],['desktop',1366]]){
    await setPreview('预览设备',device);
    await poll(async()=>Math.abs((await root.evaluate(()=>innerWidth))-width)<=2,'real viewport width '+device);
    const fw=await root.evaluate(e=>getComputedStyle(e).fontSize);
    if(device==='mobile') assert.notEqual(fw,baseFont,'mobile CSS should use mobile font size');
    else assert.equal(fw,baseFont);
  }
  await setPreview('预览明暗','dark');
  await poll(async()=>await root.evaluate(e=>e.classList.contains('dark') || e.getAttribute('data-theme')==='dark' || document.body.classList.contains('dark')),'dark root state absent');
  await setPreview('预览明暗','light');
  await poll(async()=>!(await root.evaluate(e=>e.classList.contains('dark') || e.getAttribute('data-theme')==='dark' || document.body.classList.contains('dark'))),'light root state absent');

  // Browser includes real admin URL; page switch should keep preview open and unsaved edits.
  await routePage('theme');
  await wait(panel);
  await page.locator('.appearance-hue-slider').fill('196');
  await poll(()=>previewPosts.some(p=>p.appearance.theme.hue===196),'hue draft not sent');
  await poll(async()=>await root.evaluate(e=>e.style.getPropertyValue('--hue').trim())==='196','SSR hue did not change');
  const background=page.locator('.appearance-field').filter({hasText:'默认页面背景模式'}).getByRole('combobox');
  await background.selectOption('banner');
  await poll(()=>previewPosts.some(p=>p.appearance.theme.wallpaperMode==='banner'),'background draft not sent');
  await poll(async()=>await root.getAttribute('data-wallpaper-mode')==='banner','SSR background mode did not change');
  await poll(async()=>await contents.locator('.banner-stage__image--front').first().evaluate(el=>el.complete&&el.naturalWidth>0&&/\/assets\/anime\/(?:cmmn|lkls)\.webp/.test(el.currentSrc)),'selected local wallpaper did not actually load');
  await routePage('article');
  await wait(panel);
  await page.locator('.appearance-field').filter({hasText:'全站桌面基准字号'}).getByRole('slider').fill('17');
  await poll(async()=>await root.evaluate(e=>getComputedStyle(e).fontSize)==='17px','real font size failed to change');
  assert.equal(writes,0);
  const save=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));
  await page.getByRole('button',{name:'保存配置',exact:true}).click();
  await save;
  assert.equal(writes,1);
  assert.equal(settings.theme.hue,196);
  assert.equal(settings.theme.wallpaperMode,'banner');
  assert.equal(settings.fonts.baseFontSize,17);
  assert.equal(settings.sidebar.profileCardStyle,'minimal');
  await page.reload();
  bindPreview(page);
  if(!(await panel.isVisible()))await page.getByRole('button',{name:/^(?:实时预览|实站预览)$/}).click();
  await waitPath(/^\/?$/);
  await waitProfile('minimal');
  await poll(async()=>await root.evaluate(e=>getComputedStyle(e).fontSize)==='17px','saved font not restored');
  await page.getByRole('button',{name:'关闭实时预览',exact:true}).click();
  await panel.waitFor({state:'hidden'});

  // The real server must reject origins and credential-bearing calls before rendering.
  for(const headers of [
    {'content-type':'application/json',origin:'https://example.invalid'},
    {'content-type':'application/json',origin:admin,authorization:'Bearer '+fakeToken}
  ]){
    const r=await fetch(renderer+'/_appearance-preview/',{method:'POST',headers,body:JSON.stringify({page:'home',mode:'light',appearance:{}})});
    assert.equal(r.status,403);
  }
  // Concurrent read-only server requests must not leak or mutate per-request drafts.
  const [ref,min]=await Promise.all([post('home','reference',18,'dark'),post('home','minimal',17,'light')]);
  assert.match(visitorSignature(ref.html),/m3-profile--reference/);
  assert.doesNotMatch(visitorSignature(ref.html),/m3-profile--minimal/);
  assert.match(visitorSignature(min.html),/m3-profile--minimal/);
  assert.doesNotMatch(visitorSignature(min.html),/m3-profile--reference/);
  assert.match(ref.html,/font-size:\s*18px\s*!important/);
  assert.match(min.html,/font-size:\s*17px\s*!important/);
  const following=await fetch(renderer+'/').then(r=>r.text());
  assert.equal(visitorSignature(following),visitorSignature(baseline),'ordinary public visitor changed during mock preview requests');
  assert.deepEqual(unexpectedMutations,[]);
  assert.deepEqual(leaked,[]);
  assert.deepEqual(errors,[]);
  assert.ok(previewPosts.length>=7);
  console.log('PASS actual admin + real public SSR live preview: draft widgets/column/font/theme/background, current true routes, desktop/tablet/mobile, light/dark, sandboxed scripts removed, save/reload, concurrent request isolation, ordinary visitor untouched. No real DB writes or credentials.');
}finally{await browser.close();}
