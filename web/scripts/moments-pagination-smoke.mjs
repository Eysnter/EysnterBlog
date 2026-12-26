import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const admin=process.env.ADMIN_BASE||'http://127.0.0.1:15173';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
for(const style of ['cozy','paper-island']) {
 const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 let rows=Array.from({length:81},(_,i)=>({id:i+1,user_id:17,title:`Moment ${i+1}`,content:`Fixture moment ${i+1}`,created_at:'2026-01-01T12:00:00Z',updated_at:'2026-01-01T12:00:00Z',pinned:i===0,is_public:i%2===0,tags:[],gallery_images:[],images:[]}));
 const calls=[],mutations=[],unexpected=[],errors=[];
 await context.addInitScript(s=>{localStorage.setItem('eysnter-admin-ui-style-v1',JSON.stringify({layoutMode:s}))},style);
 await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method(),path=u.pathname;
   if(u.origin!==admin)return route.abort();
   if(!path.includes('/api/v1/'))return method==='GET'?route.continue():route.abort();
   if(path.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'fixture-only'}});
   if(path.endsWith('/site-config/public'))return route.fulfill({json:{appearance_settings:{adminUi:{layoutMode:style}}}});
   if(path==='/api/v1/diaries/manage'&&method==='GET'){
     const skip=Number(u.searchParams.get('skip')),limit=Number(u.searchParams.get('limit')),visibility=u.searchParams.get('visibility');calls.push({skip,limit,visibility});
     const counts={all:rows.length,public:rows.filter(x=>x.is_public).length,private:rows.filter(x=>!x.is_public).length};
     const matching=rows.filter(x=>visibility==='all'||x.is_public===(visibility==='public')).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.id-a.id);
     return route.fulfill({json:{diaries:matching.slice(skip,skip+limit),total:matching.length,counts,page:skip/limit+1,per_page:limit}});
   }
   if(path.match(/\/api\/v1\/diaries\/\d+$/)){
     const id=Number(path.split('/').at(-1)),row=rows.find(x=>x.id===id);
     if(method==='GET')return route.fulfill({json:row});
     if(method==='DELETE'){rows=rows.filter(x=>x.id!==id);mutations.push({method,id});return route.fulfill({status:204})}
     if(method==='PUT'){Object.assign(row,req.postDataJSON());mutations.push({method,id});return route.fulfill({json:row})}
   }
   if(path==='/api/v1/diaries/'&&method==='POST'){const row={...rows[0],...req.postDataJSON(),id:Math.max(...rows.map(x=>x.id))+1};rows.push(row);mutations.push({method,id:row.id});return route.fulfill({json:row,status:201});}
   if(method!=='GET'){unexpected.push(method+' '+path);return route.fulfill({status:405,json:{}})}
   // Old endpoint fixture reproduces the original 80-record limit, not a real service.
   if(path==='/api/v1/diaries/')return route.fulfill({json:{diaries:rows.slice(-80),total:rows.length,page:1,per_page:80}});
   return route.fulfill({json:path.endsWith('/users/me')?{id:17,username:'fixture',is_superuser:true,is_active:true}:{}});
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const wait=async(fn,label)=>{for(let i=0;i<100;i++){try{if(await fn())return}catch{}await page.waitForTimeout(100)}throw Error(label)};
 const entries=()=>page.locator('[data-moment-id]');
 const ids=()=>entries().evaluateAll(xs=>xs.map(x=>Number(x.dataset.momentId)));
 const controls=()=>page.locator('[data-moments-pager]').last();
 const next=()=>controls().getByRole('button',{name:'下一页',exact:true});
 await page.goto(admin+'/moments');
 await wait(async()=>await page.locator(style==='paper-island'?'main.paper-main':'main.cozy-main').count()===1,'actual selected shell');
 await wait(async()=>calls.length>0,'management API must be called');
 await wait(async()=>await entries().count()===20,'20 per page');assert.deepEqual(calls[0],{skip:0,limit:20,visibility:'all'});assert.equal((await ids())[0],1);
 await next().click();await wait(async()=>calls.at(-1)?.skip===20&&await entries().count()===20,'second page');assert.ok(!(await ids()).includes(1));
 await wait(async()=>{const l=await page.locator('.moments-list').boundingBox(),m=await page.locator(style==='paper-island'?'main.paper-main':'main.cozy-main').boundingBox();return l.y<=m.y+100},'pagination scrolls to list rather than composer');
 const pinId=(await ids())[0],oldCalls=calls.length;await entries().first().getByRole('button',{name:'置顶',exact:true}).click();await wait(async()=>calls.length>oldCalls&&calls.at(-1).skip===20&&!(await ids()).includes(pinId),'pin updates global order while preserving page');assert.ok(rows.find(x=>x.id===pinId).pinned);
 const editId=(await ids())[0];await entries().first().getByRole('link',{name:'编辑',exact:true}).click();await page.locator('#title').fill('Edited fixture');await page.getByRole('button',{name:'保存',exact:true}).click();await wait(async()=>page.url().includes('/moments?page=2')&&await entries().count()===20,'edit return keeps page');assert.equal(rows.find(x=>x.id===editId).title,'Edited fixture');
 await page.getByRole('button',{name:/^私密日记/}).click();await wait(async()=>calls.at(-1)?.visibility==='private'&&calls.at(-1)?.skip===0&&await entries().count()===20,'filter resets page');assert.ok((await ids()).every(x=>x%2===0));
 const privateId=(await ids())[0];await entries().first().getByRole('button',{name:'公开',exact:true}).click();await wait(async()=>rows.find(x=>x.id===privateId).is_public&&!(await ids()).includes(privateId),'visibility changed filtered page');
 await page.getByRole('button',{name:/^全部/}).click();await wait(async()=>calls.at(-1)?.visibility==='all'&&calls.at(-1)?.skip===0,'reset all');
 await controls().getByRole('button',{name:'末页',exact:true}).click();await wait(async()=>calls.at(-1)?.skip===80&&await entries().count()===1,'fifth page includes hidden record');const finalId=(await ids())[0];
 await entries().first().getByRole('button',{name:'删除',exact:true}).click();await wait(async()=>calls.at(-1)?.skip===60&&await entries().count()===20,'deleting last record shrinks last page');assert.ok(!rows.some(x=>x.id===finalId));
 await page.locator('#moment-content').fill('New test moment');await page.getByRole('button',{name:'发布动态',exact:true}).click();await wait(async()=>calls.at(-1)?.skip===0&&await entries().count()===20,'publish returns first page');assert.ok(await entries().getByText('New test moment',{exact:true}).count());
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.equal(mutations.length,5);
 console.log(style,'PASS server paging, visibility, fifth page, deletion clamp, publishing, mobile, no actual writes');await context.close();
}
}finally{await browser.close()}