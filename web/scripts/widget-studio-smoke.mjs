
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const url=process.env.WIDGET_STUDIO_URL || 'http://127.0.0.1:15173/appearance?tab=widgets';
let settings={sidebar:{profileCardStyle:'reference'}, pageWidgets:{home:{
  left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'},{id:'announcement',slot:'top'}],
  right:[{id:'tags',slot:'sticky',collapseAfter:6}]
}}};
let writes=0;
const unexpectedMutations=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1024}});
const page=await context.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
// Intercept before the page loads. No credentials or writes can reach the live API.
await context.route('**/*',async route=>{
  const req=route.request();
  const path=new URL(req.url()).pathname;
  const method=req.method();
  // New studio reads public content through this isolated SSR endpoint. Exercise its
  // explicit offline fallback while retaining the existing interaction checks.
  if(new URL(req.url()).origin==='http://127.0.0.1:13471'&&/^\/_appearance-preview\/?$/.test(path)){
    const headers={'Access-Control-Allow-Origin':'http://127.0.0.1:15173','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(method==='POST')return route.fulfill({status:503,json:{error:'isolated-public-preview-unavailable'},headers});
  }
  if (path.includes('/api/v1/')) {
    let data={};
    if(path.endsWith('/auth/refresh')) data={access_token:'isolated-widget-studio-test'};
    if(path.endsWith('/users/me')) data={id:1,username:'fixture',is_superuser:true,is_active:true};
    if(path.endsWith('/site-config/appearance')){
      if(method==='PUT'){ writes++; settings=req.postDataJSON().settings; }
      data={settings};
    }else if(!['GET','HEAD','OPTIONS'].includes(method) && !path.endsWith('/auth/refresh')){
      unexpectedMutations.push(method+' '+path);
    }
    return route.fulfill({json:data});
  }
  if(!['GET','HEAD','OPTIONS'].includes(method)){
    unexpectedMutations.push(method+' '+path);
    return route.abort();
  }
  return route.continue();
});
const studio=(id)=>page.locator('[data-studio-widget="'+id+'"]');
const lib=(id)=>page.locator('[data-library-widget="'+id+'"]');
const col=(id)=>page.locator('[data-studio-column="'+id+'"]');
const inspector=page.locator('.ws-inspector');
async function pickWidget(id){if(await inspector.isVisible())await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();await studio(id).click();await inspector.waitFor({state:'visible'});}
const action=(name)=>inspector.getByRole('button',{name,exact:true});
const visible=async(el)=>{await el.waitFor({state:'visible'});assert.ok(await el.isVisible());};
const order=async(id)=>col(id).locator('[data-studio-widget]').evaluateAll(els=>els.map(e=>e.getAttribute('data-studio-widget')));
const dialog=page.locator('dialog[open]');
try{
  await page.goto(url);
  await visible(page.locator('.ws-canvas'));
  assert.equal(await page.locator('.ws-library').isVisible(),false);
  assert.equal(await inspector.isVisible(),false);
  await visible(studio('profile'));
  await visible(studio('profile').locator('[data-preview-widget="profile"]'));
  assert.equal(await studio('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'reference');
  await visible(page.locator('.wsp-page-content[data-preview-scope="home"]'));
  assert.deepEqual(await order('left'), ['profile','calendar','announcement']);
  assert.deepEqual(await order('right'), ['tags']);
  const proofDir=new URL('../../.local/widget-studio/',import.meta.url);
  await mkdir(proofDir,{recursive:true});
  await page.locator('.ws-studio').screenshot({path:fileURLToPath(new URL('desktop.png',proofDir))});
  console.log('PASS desktop initial preview-first composition');

  // Library click creates a draft, then drag-and-drop reorders that draft without saving.
  await page.getByRole('button',{name:'组件库',exact:true}).click();
  await lib('quote').click();
  await visible(studio('quote'));
  assert.ok((await order('left')).includes('quote'));
  const from=studio('quote'), target=studio('calendar');
  await from.dragTo(target,{targetPosition:{x:10,y:5}});
  assert.ok((await order('left')).indexOf('quote') < (await order('left')).indexOf('calendar'),'drag reorder was not applied');
  await studio('quote').dragTo(studio('tags'),{targetPosition:{x:10,y:5}});
  assert.ok((await order('right')).includes('quote'),'drag across columns was not applied');

  // Inspector: select, change position and sticky behavior, invoke existing settings dialog.
  await pickWidget('quote');
  await action('移到左栏').click();
  assert.ok((await order('left')).includes('quote'));
  await inspector.getByLabel('停靠方式',{exact:true}).selectOption('sticky');
  await pickWidget('profile');
  await action('设置：个人资料卡').click();
  await visible(dialog);
  await dialog.getByRole('button',{name:/极简横向卡/}).click();
  await page.keyboard.press('Escape');
  await action('设置：个人资料卡').click();
  assert.equal(await dialog.locator('button.active').filter({hasText:'统计大图卡'}).count(),1);
  await dialog.getByRole('button',{name:/极简横向卡/}).click();
  await dialog.getByRole('button',{name:'应用',exact:true}).click();
  assert.equal(await studio('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'minimal');
  assert.equal(writes,0,'draft interactions must not call PUT');

  // A component without independent settings has no settings button.
  await pickWidget('calendar');
  assert.equal(await inspector.getByRole('button',{name:/设置：/}).count(),0);
  await action('移除组件').click();
  await studio('calendar').waitFor({state:'detached'});
  // Test responsive viewport controls independently of actual viewport resizing.
  for(const label of ['平板视图','手机视图','桌面视图']){
    const control=page.getByRole('button',{name:label,exact:true});
    await control.click();
    assert.equal(await control.getAttribute('aria-pressed'),'true');
  }
  await visible(studio('profile'));

  // Persistence uses the existing schema and explicit save only.
  const response=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));
  await page.getByRole('button',{name:'保存配置',exact:true}).click();
  await response;
  assert.equal(writes,1);
  assert.equal(settings.sidebar.profileCardStyle,'minimal');
  assert.equal(settings.pageWidgets.home.left.find(x=>x.id==='quote')?.slot,'sticky');
  assert.ok(!settings.pageWidgets.home.left.some(x=>x.id==='calendar'));
  await page.reload();
  await visible(studio('quote'));
  assert.equal(await studio('calendar').count(),0);
  await pickWidget('profile');
  await action('设置：个人资料卡').click();
  assert.equal(await dialog.locator('button.active').filter({hasText:'极简横向卡'}).count(),1);
  await page.keyboard.press('Escape');
  // Page-specific content follows the editor scope, with existing layouts intact.
  await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('post');
  await visible(page.locator('.wsp-page-content[data-preview-scope="post"]'));
  await visible(studio('toc'));
  await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');
  await visible(page.locator('.wsp-page-content[data-preview-scope="home"]'));
  await visible(studio('quote'));
  // Existing list remains available.
  await page.getByRole('button',{name:'列表编排',exact:true}).click();
  await visible(page.locator('.pwm-board'));
  await page.getByRole('button',{name:'可视画布',exact:true}).click();
  await visible(studio('quote'));
  console.log('PASS desktop interaction, draft, save/reload, scope and list');
  // The editor stays usable on actual mobile widths, not only on a simulated canvas.
  const collapse=page.getByTitle('收起侧边栏',{exact:true});
  if(await collapse.isVisible())await collapse.click();
  await page.setViewportSize({width:390,height:844});
  const canvasTab=page.getByRole('button',{name:'画布',exact:true});
  if(await canvasTab.isVisible())await canvasTab.click();
  await visible(studio('profile'));
  await pickWidget('profile');
  const propsTab=page.getByRole('button',{name:'属性',exact:true});
  if(await propsTab.isVisible())await propsTab.click();
  await visible(inspector);
  await action('设置：个人资料卡').click();
  const box=await dialog.boundingBox();
  assert.ok(box && box.width<=390 && box.x>=0,'dialog overflows mobile screen');
  await page.keyboard.press('Escape');
  assert.deepEqual(unexpectedMutations,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS widget studio: real admin, initial preview-first workspace, click add, drag reorder and cross-column, inspector position/slot, modal cancel/apply, remove, viewport switches, explicit save/reload, legacy list, actual mobile. No live API mutations.');
}finally{await browser.close();}
