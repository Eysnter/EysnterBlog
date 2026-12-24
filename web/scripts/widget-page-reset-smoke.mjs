import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
// This test never writes to the actual API. Capture only isolated browser mock PUTs.
const base='http://127.0.0.1:15173';
const home={left:[{id:'profile',slot:'sticky'},{id:'quote',slot:'top'}],right:[{id:'tags',slot:'top',collapseAfter:19}]};
const post={left:[{id:'music',slot:'sticky'}],right:[{id:'toc',slot:'top'}]};
let config={theme:{hue:216},fonts:{cardTitleSize:23},sidebar:{profileCardStyle:'circle',arrangement:'dual',tagSortMode:'name'},pageWidgets:{home,post}},writes=0;
const b=await chromium.launch({channel:'chrome'});const c=await b.newContext({viewport:{width:1536,height:900}});
try{
await c.route('**/*',async r=>{const u=new URL(r.request().url()),m=r.request().method();
 if(u.protocol==='blob:')return r.continue();
 if(u.origin!==base)return r.abort();
 if(!u.pathname.startsWith('/api/v1/'))return ['GET','HEAD'].includes(m)?r.continue():r.abort();
 let data={};if(u.pathname.endsWith('/auth/refresh'))data={access_token:'local-qa'};else if(u.pathname.endsWith('/users/me'))data={id:1,username:'fixture',is_active:true,is_superuser:true};
 else if(u.pathname.endsWith('/site-config/appearance')){if(m==='PUT'){writes++;config=r.request().postDataJSON().settings};data={settings:config}}
 else if(m!=='GET')return r.abort();return r.fulfill({json:data});
});
const p=await c.newPage();await p.goto(base+'/appearance?tab=widgets');
const studio=p.locator('.ws-studio');await studio.waitFor();const root=p.locator('.appearance-page');
const reset=async()=>{await p.locator('.pwm-layout-menu summary').click();await p.getByRole('button',{name:'恢复本页布局',exact:true}).click();return p.getByRole('dialog',{name:'恢复当前页默认布局？'});};
const col=k=>p.locator('.ws-canvas [data-studio-column="'+k+'"] [data-studio-widget]').evaluateAll(es=>es.map(e=>e.dataset.studioWidget));
const initial=await col('left');assert.deepEqual([...initial].sort(),['profile','quote']);let d=await reset();await d.getByRole('button',{name:'保留现状'}).click();assert.equal(await root.getAttribute('data-undo-depth'),'0');
d=await reset();await d.getByRole('button',{name:'恢复默认',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.appearance-page')?.dataset.undoDepth==='1');assert.ok(!(await col('left')).includes('quote'));
await p.locator('.appearance-history-actions').getByRole('button',{name:'撤销',exact:true}).filter({visible:true}).first().click();assert.deepEqual(await col('left'),initial);
await p.locator('.appearance-history-actions').getByRole('button',{name:'重做',exact:true}).filter({visible:true}).first().click();assert.equal(writes,0);
await p.getByRole('button',{name:'保存配置',exact:true}).filter({visible:true}).first().click();
await p.waitForFunction(()=>document.querySelector('.appearance-page')?.dataset.undoDepth==='0');
assert.equal(writes,1);assert.equal(config.fonts.cardTitleSize,23);assert.equal(config.theme.hue,216);
assert.deepEqual(config.pageWidgets.post,post);const tags=config.pageWidgets.home.left.find(k=>k.id==='tags');assert.equal(tags.collapseAfter,19);assert.equal(tags.slot,'sticky');
console.log('PASS current page reset cancel/confirm, 1 undo, redo, explicit mocked save; retained tag count 19, other page & global title 23/hue216 intact.');
}finally{await c.close();await b.close()}
