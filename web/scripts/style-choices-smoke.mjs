
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const origin=process.env.STYLE_CHOICES_ORIGIN || 'http://127.0.0.1:15173';
let settings={sidebar:{profileCardStyle:'reference',tagChipStyle:'shirone',arrangement:'dual',side:'left'},article:{tocStyle:'tree'},layout:{coverStyle:'inset',cardMetaStyle:'shirone'},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'}],right:[{id:'tags',slot:'sticky',collapseAfter:6}]}}};
const initial=structuredClone(settings);
const mutations=[];
let writes=0;
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1000}});
const page=await context.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
await context.route('**/*',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
  if(new URL(req.url()).origin==='http://127.0.0.1:13471'&&/^\/_appearance-preview\/?$/.test(path)){
    const headers={'Access-Control-Allow-Origin':'http://127.0.0.1:15173','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(method==='POST')return route.fulfill({status:503,json:{error:'isolated-public-preview-unavailable'},headers});
  }
  if(path.includes('/api/v1/')){
    let data={};
    if(path.endsWith('/auth/refresh'))data={access_token:'isolated-style-choice-test'};
    if(path.endsWith('/users/me'))data={id:1,username:'fixture',is_active:true,is_superuser:true};
    if(path.endsWith('/site-config/appearance')){
      if(method==='PUT'){writes++;settings=req.postDataJSON().settings;}
      data={settings};
    }else if(!['GET','HEAD','OPTIONS'].includes(method)&&!path.endsWith('/auth/refresh'))mutations.push(method+' '+path);
    return route.fulfill({json:data});
  }
  if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.abort();}
  return route.continue();
});
const button=(kind,value,scope=page)=>scope.locator('[data-style-kind="'+kind+'"][data-style-value="'+value+'"]');
const group=(kind,scope=page)=>scope.locator('[data-style-kind="'+kind+'"]');
const inspector=page.locator('.ws-inspector');
async function pickWidget(id){if(await inspector.isVisible())await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();if(await studio(id).isVisible()){await studio(id).click();}else{await page.getByRole('button',{name:'组件库',exact:true}).click();await page.locator('[data-library-widget="'+id+'"]').click();}await inspector.waitFor({state:'visible'});}
const studio=id=>page.locator('[data-studio-widget="'+id+'"]');
const dialog=page.locator('dialog[open]');
const proofDir=new URL('../../.local/style-choices/',import.meta.url);
const wait=async el=>{await el.waitFor({state:'visible'});assert.ok(await el.isVisible());};
const selected=async(kind,value,scope=page)=>{
  const b=button(kind,value,scope); await wait(b);
  assert.equal(await b.getAttribute('aria-pressed'),'true',kind+' selected '+value);
  assert.equal(await scope.locator('[data-style-kind="'+kind+'"][aria-pressed="true"]').count(),1);
};
const choose=async(kind,value,scope=page,{keyboard=false}={})=>{
  const b=button(kind,value,scope);
  await wait(b);
  if(keyboard){await b.focus();await page.keyboard.press('Space');}
  else await b.click();
  await selected(kind,value,scope);
};
const compare=async(kind,values,scope=page)=>{
  await group(kind,scope).first().waitFor({state:'attached',timeout:15000});
  assert.equal(await group(kind,scope).count(),values.length,'wrong number of options '+kind);
  const visual=new Set();
  for(const value of values) {
    const b=button(kind,value,scope); await wait(b);
    assert.equal(await b.evaluate(el=>el.tagName),'BUTTON',kind+' option must support keyboard');
    const box=await b.boundingBox();
    assert.ok(box && box.width>=40 && box.height>=35,kind+' visual option has reasonable hit target');
    const thumb=b.locator('.style-thumbnail');
    await wait(thumb);
    const thumbBox=await thumb.boundingBox();
    assert.ok(thumbBox && thumbBox.width>=24 && thumbBox.height>=20,kind+' thumbnail too small');
    visual.add(await thumb.evaluate(e=>e.innerHTML));
  }
  assert.equal(visual.size,values.length,kind+' thumbnails should visually differ');
  const aria=await group(kind,scope).evaluateAll(els=>els.map(x=>x.getAttribute('aria-pressed')));
  assert.equal(aria.filter(x=>x==='true').length,1);
};
const compareDiscovered=async(scope=page)=>{
  const groups=await scope.locator('[data-style-kind]').evaluateAll(els=>{
    const map={};
    for(const e of els)(map[e.dataset.styleKind]??=[]).push(e.dataset.styleValue);
    return map;
  });
  for(const [kind,values] of Object.entries(groups))await compare(kind,values,scope);
  console.log('Visual groups checked:',Object.keys(groups).join(', '));
};
const save=async()=>{
  const w=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));
  await page.getByRole('button',{name:'保存配置',exact:true}).click();
  await w;
};
try{
  await mkdir(proofDir,{recursive:true});
  await page.goto(origin+'/appearance?tab=layout');
  await compare('sidebar-layout',['single','dual']);
  await choose('sidebar-layout','single',page,{keyboard:true});
  await compare('sidebar-side',['left','right']);
  await choose('sidebar-side','right');
  await compare('cover',['inset','full-height']);
  await wait(page.locator('[data-article-style-sample]'));
  const originalSample=await page.locator('[data-article-style-sample]').evaluate(e=>e.outerHTML);
  await choose('cover','full-height');
  assert.notEqual(await page.locator('[data-article-style-sample]').evaluate(e=>e.outerHTML),originalSample);
  await compare('meta',['shirone','bottom-text','top-text']);
  const metaGroup=group('meta');
  await metaGroup.first().focus();
  await page.keyboard.press('End');
  await selected('meta','top-text');
  await page.keyboard.press('Home');
  await selected('meta','shirone');
  await page.keyboard.press('ArrowRight');
  await selected('meta','bottom-text');
  await choose('meta','top-text');
  assert.equal(writes,0);
  assert.deepEqual(settings,initial);
  await page.locator('[data-style-kind="cover"]').first().locator('..').screenshot({path:fileURLToPath(new URL('cover.png',proofDir))});
  await save();
  assert.equal(writes,1);
  assert.equal(settings.sidebar.arrangement,'single');
  assert.equal(settings.sidebar.side,'right');
  assert.equal(settings.layout.coverStyle,'full-height');
  assert.equal(settings.layout.cardMetaStyle,'top-text');
  await page.reload();
  await selected('sidebar-layout','single');
  await selected('sidebar-side','right');
  await selected('cover','full-height');
  await selected('meta','top-text');
  await choose('sidebar-layout','dual');
  await compareDiscovered();
  await save();
  console.log('PASS visual layout choices, keyboard and schema readback');
  await page.goto(origin+'/appearance?tab=widgets');
  await wait(studio('profile'));
  await pickWidget('profile');
  await compare('profile',['shirone','reference','witchcat','minimal'],inspector);
  await choose('profile','witchcat',inspector);
  assert.equal(await studio('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'witchcat');
  await choose('profile','minimal',inspector,{keyboard:true});
  assert.equal(await studio('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'minimal');
  await inspector.getByRole('button',{name:'设置：个人资料卡',exact:true}).click();
  await compare('profile',['shirone','reference','witchcat','minimal'],dialog);
  await selected('profile','minimal',dialog);
  const screenshotDir=new URL('../../.local/widget-studio/',import.meta.url);
  await mkdir(screenshotDir,{recursive:true});
  await dialog.screenshot({path:fileURLToPath(new URL('styles-dialog.png',screenshotDir))});
  await choose('profile','shirone',dialog);
  await page.keyboard.press('Escape');
  await selected('profile','minimal',inspector);
  assert.equal(await studio('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'minimal');
  await inspector.getByRole('button',{name:'设置：个人资料卡',exact:true}).click();
  await choose('profile','reference',dialog);
  await dialog.getByRole('button',{name:'应用',exact:true}).click();
  await selected('profile','reference',inspector);
  assert.equal(await studio('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'reference');
  await inspector.screenshot({path:fileURLToPath(new URL('profile-inspector.png',proofDir))});
  await pickWidget('tags');
  await compare('tag-chip',['shirone','tinted','outlined'],inspector);
  await choose('tag-chip','outlined',inspector);
  assert.equal(await studio('tags').locator('[data-preview-widget="tags"]').getAttribute('data-preview-style'),'outlined');
  await inspector.getByRole('button',{name:'设置：标签云',exact:true}).click();
  await compare('tag-chip',['shirone','tinted','outlined'],dialog);
  await selected('tag-chip','outlined',dialog);
  await choose('tag-chip','tinted',dialog);
  await dialog.getByRole('button',{name:'应用',exact:true}).click();
  await selected('tag-chip','tinted',inspector);
  assert.equal(await studio('tags').locator('[data-preview-widget="tags"]').getAttribute('data-preview-style'),'tinted');
  await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('post');
  await pickWidget('toc');
  await compare('toc',['tree','shirone'],inspector);
  await choose('toc','shirone',inspector);
  assert.equal(await studio('toc').locator('[data-preview-widget="toc"]').getAttribute('data-preview-style'),'shirone');
  await inspector.getByRole('button',{name:'设置：文章目录 (TOC)',exact:true}).click();
  await compare('toc',['tree','shirone'],dialog);
  await selected('toc','shirone',dialog);
  await page.keyboard.press('Escape');
  assert.equal(writes,2);
  await save();
  assert.equal(writes,3);
  assert.equal(settings.sidebar.profileCardStyle,'reference');
  assert.equal(settings.sidebar.tagChipStyle,'tinted');
  assert.equal(settings.article.tocStyle,'shirone');
  await page.reload();
  await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('post');
  await pickWidget('toc');
  await selected('toc','shirone',inspector);
  await page.goto(origin+'/appearance?tab=article');
  await compare('toc',['tree','shirone']);
  await selected('toc','shirone');
  await compareDiscovered();
  await page.goto(origin+'/appearance?tab=widgets');
  const collapse=page.getByTitle('收起侧边栏',{exact:true});
  if(await collapse.isVisible())await collapse.click();
  await page.setViewportSize({width:390,height:844});
  const canvasTab=page.getByRole('button',{name:'画布',exact:true});
  if(await canvasTab.isVisible())await canvasTab.click();
  await pickWidget('profile');
  const props=page.getByRole('button',{name:'属性',exact:true});
  if(await props.isVisible())await props.click();
  await choose('profile','minimal',inspector);
  await inspector.getByRole('button',{name:'设置：个人资料卡',exact:true}).click();
  await selected('profile','minimal',dialog);

  await dialog.getByRole('button',{name:'取消',exact:true}).click();
  const box=await inspector.boundingBox();
  assert.ok(box && box.x>=0 && box.x+box.width<=391,'mobile inspector overflows');
  assert.equal(writes,3);
  assert.deepEqual(mutations,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS responsive visual style choices: layout + all article/sidebars, profile/tag/TOC inspector live preview, native keyboard, dialog draft cancel/apply, schema save/reload, actual mobile. No real DB writes.');
}finally{await browser.close();}
