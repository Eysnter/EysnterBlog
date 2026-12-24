
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const base='http://127.0.0.1:15173';
const front='http://127.0.0.1:13471';
const key='eysnter:admin-ui-font:v1';
const out=new URL('../../.local/admin-typography/',import.meta.url);
const mutations=[],externalFonts=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:1});
const page=await ctx.newPage();
page.on('pageerror',e=>errors.push(e.message));
const appearance={sidebar:{profileCardStyle:'reference'},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'}],right:[{id:'tags',slot:'sticky',collapseAfter:6}]}}};
const previewHtml='<!doctype html><html lang="zh" style="font-family:Arial, Microsoft YaHei, sans-serif"><head><style>html{font-family:Arial,Microsoft YaHei,sans-serif;font-size:18px}#main-layout{padding:12px;color:#333}</style></head><body><main id="main-layout">公开博客独立字体 ABC 123</main></body></html>';
await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
 // An inert synthetic public snapshot checks that the existing iframe boundary
 // isolates the admin-only font. No production public API is contacted.
 if(u.origin===front&&/^\/_appearance-preview\/?$/.test(path)){
   if(method==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
   if(method==='POST')return route.fulfill({json:{html:previewHtml,path:'/'},headers:{'Access-Control-Allow-Origin':base}});
 }
 if(u.origin!==base){if(req.resourceType()==='font')externalFonts.push(req.url());return route.abort();}
 if(!path.includes('/api/v1/')){if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.abort();}return route.continue();}
 let data={};
 if(path.endsWith('/auth/refresh'))data={access_token:'isolated-admin-type-fixture'};
 else if(path.endsWith('/users/me'))data={id:17,username:'fixture',is_superuser:true,is_active:true};
 else if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.fulfill({status:405,json:{detail:'fixture denies writes'}});}
 else if(path.endsWith('/site-config/appearance'))data={settings:appearance};
 else if(path.endsWith('/site-config/active')||path.endsWith('/site-config/public'))data={appearance_settings:{admin:{brandName:'Eysnter'}}};
 return route.fulfill({json:data});
});
const root=page.locator('html');
const wait=async el=>{await el.waitFor({state:'visible',timeout:20000});assert.ok(await el.isVisible());};
const poll=async(fn,msg,ms=10000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await page.waitForTimeout(100);}throw Error(msg+' (last '+last+')');};
const css=async(selector)=>page.locator(selector).first().evaluate(e=>{const s=getComputedStyle(e);return {family:s.fontFamily,size:s.fontSize,weight:s.fontWeight,lineHeight:s.lineHeight,letterSpacing:s.letterSpacing};});
async function fonts(selectors){
 await page.evaluate(()=>document.fonts.ready);
 const cdp=await ctx.newCDPSession(page);await cdp.send('DOM.enable');await cdp.send('CSS.enable');
 const {root}=await cdp.send('DOM.getDocument');
 const result={};
 try{
  for(const selector of selectors){
    const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
    if(!nodeId)continue;
    const used=(await cdp.send('CSS.getPlatformFontsForNode',{nodeId})).fonts;
    result[selector]={css:await css(selector),platform:used};
  }
 }finally{await cdp.detach();}
 return result;
}
async function openPanel(name){const el=page.getByRole('button',{name,exact:true});if(await el.getAttribute('aria-expanded')!=='true')await el.click();}
async function studioFonts(){await openPanel('组件库');const library=await fonts(wsSelectors.filter(s=>s.includes('.ws-library')));await openPanel('组件属性');return {...library,...await fonts(wsSelectors.filter(s=>s.includes('.ws-inspector')))};}
const choices={
 sans:/清晰黑体/,
 system:/系统界面/,
 serif:/阅读宋体/
};
const choose=value=>page.locator('[data-admin-font-option='+value+']');
const radio=value=>page.getByRole('radio',{name:choices[value]});
const wsSelectors=['.ws-library h4','.ws-library [data-library-widget="profile"] span:nth-child(2)','.ws-inspector h4','.ws-inspector .ws-ident strong','.ws-inspector .ws-move button','.ws-inspector .ws-field','.ws-inspector .ws-desc'];
const getAttr=()=>root.getAttribute('data-admin-font');
async function select(value) {
 const btn=choose(value);await wait(btn);
 await btn.click();
 assert.equal(await radio(value).isChecked(),true);
 await poll(async()=>await getAttr()===value,'admin font choice not applied '+value);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),value);
}
async function nav(href){
 const link=page.locator('.sidebar-menu-item[href="'+href+'"]');
 if(!await link.isVisible()){
  const expand=page.getByTitle('展开侧边栏',{exact:true});
  if(await expand.isVisible())await expand.click();
  const group=page.locator('.sidebar-group-toggle').filter({hasText:href.startsWith('/appearance')?'博客个性化':'系统'});
  if(await group.count()&&await group.getAttribute('aria-expanded')==='false')await group.click();
 }
 await wait(link);await link.click();
 await poll(()=>page.url().includes(href),'SPA nav failed '+href);
}
async function openStudio(){
 await page.goto(base+'/appearance?tab=widgets');
 await wait(page.locator('.ws-canvas'));
}
async function readFrameFont(){
 const preview=page.locator('[data-appearance-live-frame]');
 const frame=page.frameLocator('[data-appearance-live-frame]');
 await wait(preview);
 await wait(frame.locator('#main-layout'));
 assert.equal(await preview.getAttribute('sandbox'),'');
 return frame.locator('#main-layout').evaluate(e=>({family:getComputedStyle(e).fontFamily,size:getComputedStyle(e).fontSize}));
}
try{
 await mkdir(out,{recursive:true});
 await openStudio();
 assert.equal(await getAttr(),'sans','new default font should be clear sans');
 const sans=await studioFonts();
 assert.equal(sans['.ws-library [data-library-widget="profile"] span:nth-child(2)'].css.size,'14px');
 assert.equal(sans['.ws-inspector .ws-move button'].css.size,'13px');
 assert.equal(sans['.ws-inspector .ws-field'].css.size,'13px');
 assert.equal(sans['.ws-inspector .ws-desc'].css.size,'12px');
 assert.ok(parseFloat(sans['.ws-inspector .ws-desc'].css.lineHeight)>=19.7);
 const canvasBefore=await css('.wsp-card');
 await page.locator('.ws-studio').screenshot({path:fileURLToPath(new URL('after-default.png',out))});
 await openPanel('组件库');await page.locator('.ws-library').screenshot({path:fileURLToPath(new URL('after-default-library.png',out))});
 await openPanel('组件属性');await page.locator('.ws-inspector').screenshot({path:fileURLToPath(new URL('after-default-inspector.png',out))});
 await page.getByRole('button',{name:/^(?:实时预览|实站预览)$/}).click();
 const frameBefore=await readFrameFont();
 await page.getByRole('button',{name:'关闭实时预览',exact:true}).click();
 await nav('/admin-style');
 for(const value of Object.keys(choices))await wait(choose(value));
 await page.locator('.admin-font-settings').screenshot({path:fileURLToPath(new URL('font-settings.png',out))});
 // Native radio keyboard semantics and cross-tab local preference synchronization.
 const currentFamily=await css('body');
 const second=await ctx.newPage();
 try{
   await second.goto(base+'/admin-style');
   await second.locator('[data-admin-font-option=sans]').waitFor({state:'visible'});
   await radio('sans').focus();
   await page.keyboard.press('ArrowRight');
   await poll(async()=>await getAttr()==='system','radio arrow key did not switch option');
   assert.equal(await radio('system').isChecked(),true);
   await poll(async()=>await second.locator('html').getAttribute('data-admin-font')==='system','cross-tab font choice not synchronized');
   assert.equal(await second.getByRole('radio',{name:/系统界面/}).isChecked(),true);
   await select('sans');
   await poll(async()=>await second.locator('html').getAttribute('data-admin-font')==='sans','cross-tab default restored');
 }finally{await second.close();}
 await select('serif');
 const serifFamily=await css('body');
 assert.notEqual(serifFamily.family,currentFamily.family,'serif not applied immediately');
 assert.match(serifFamily.family,/Song|SimSun|serif|宋体/i);
 // No save button needed. The same SPA reflects the font in real controls and modals.
 await nav('/appearance?tab=widgets');
 await wait(page.locator('.ws-canvas'));
 assert.equal(await getAttr(),'serif');
 const serif=await studioFonts();
 assert.notEqual(serif['.ws-library h4'].css.family,sans['.ws-library h4'].css.family);
 assert.notDeepEqual(serif['.ws-library h4'].platform,sans['.ws-library h4'].platform,'CJK actual platform font must change');
 assert.equal((await css('.ws-search input')).family,serif['.ws-library h4'].css.family);
 assert.equal((await css('.ws-field select')).family,serif['.ws-inspector .ws-field'].css.family);
 assert.equal((await css('.wsp-card')).family,canvasBefore.family,'blog widget sample must stay independent');
 await page.locator('.ws-inspector').getByRole('button',{name:'设置：个人资料卡',exact:true}).click();
 const dialog=page.locator('dialog[open]');
 await wait(dialog);
 const dialogFamily=await dialog.evaluate(e=>getComputedStyle(e).fontFamily);
 assert.match(dialogFamily,/Song|SimSun|serif|宋体/i);
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/^(?:实时预览|实站预览)$/}).click();
 assert.deepEqual(await readFrameFont(),frameBefore,'public iframe font must not inherit admin font');
 await page.getByRole('button',{name:'关闭实时预览',exact:true}).click();
 await page.reload();await wait(page.locator('.ws-canvas'));await openPanel('组件库');
 assert.equal(await getAttr(),'serif');
 assert.equal((await css('.ws-library h4')).family,serif['.ws-library h4'].css.family);
 await page.locator('.ws-studio').screenshot({path:fileURLToPath(new URL('after-serif.png',out))});
 console.log('PASS local serif actual platform font change, WidgetStudio controls/modal and independent public preview');

 // The text editor and fenced code use their own mono font, not serif/sans admin UI.
 await page.goto(base+'/md-files/new');
 await wait(page.locator('#content'));
 await page.locator('#title').fill('本机字体隔离测试');
 await page.locator('#content').fill('```js\nconst a=1;\n```');
 await wait(page.locator('.preview-body pre code'));
 const codeBefore=await css('.preview-body pre code'),editorBefore=await css('#content');
 assert.match(codeBefore.family,/mono|Consolas|Courier|JetBrains/i);
 assert.match(editorBefore.family,/mono|Consolas|Courier|JetBrains/i);
 await page.locator('.sidebar-menu-item[href="/admin-style"]').click();
 const guard=page.getByRole('dialog',{name:/离开文章编辑器/});
 await wait(guard);await guard.getByRole('button',{name:'离开编辑器',exact:true}).click();
 await select('system');
 assert.equal(await getAttr(),'system');
 await page.reload();await wait(choose('system'));
 assert.equal(await getAttr(),'system');
 await page.goto(base+'/md-files/new');
 const restore=page.locator('[data-article-draft-recovery]').getByRole('button',{name:'恢复本机草稿',exact:true});
 await wait(page.locator('#content'));
 if(await restore.isVisible())await restore.click();
 if(!(await page.locator('#content').inputValue()).includes('const a'))await page.locator('#content').fill('```js\nconst a=1;\n```');
 await wait(page.locator('.preview-body pre code'));
 assert.equal((await css('.preview-body pre code')).family,codeBefore.family);
 assert.equal((await css('#content')).family,editorBefore.family);
 // Leave dirty draft without performing server writes.
 page.on('dialog',d=>d.accept());
 await page.goto(base+'/admin-style');
 await wait(choose('sans'));
 await select('sans');
 assert.equal(await getAttr(),'sans');

 // Real 390px viewport, keyboard/tap-safe typography preference.
 await page.setViewportSize({width:390,height:844});
 await wait(choose('serif'));
 await select('serif');
 assert.equal(await getAttr(),'serif');
 const buttonBox=await choose('serif').boundingBox();
 assert.ok(buttonBox && buttonBox.x>=0 && buttonBox.x+buttonBox.width<=391,'mobile choice overflows');
 await page.reload();await wait(choose('serif'));
 assert.equal(await getAttr(),'serif');
 await page.getByRole('button',{name:'恢复默认字体',exact:true}).click();
 assert.equal(await getAttr(),'sans');
 assert.equal(await radio('sans').isChecked(),true);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
 const result={sans,serif,frameBefore,codeBefore,editorBefore};
 await writeFile(new URL('typography-results.json',out),JSON.stringify(result,null,2));
 assert.deepEqual(mutations,[]);
 assert.deepEqual(externalFonts,[]);
 assert.deepEqual(errors,[]);
 console.log('PASS admin typography default, system/sans/serif local live/reload, actual CJK font/platform, inspector and controls, preview/mono independence, mobile. No API writes or external font fetch.');
}finally{await browser.close();}
