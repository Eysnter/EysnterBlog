import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.COMMENTS_ADMIN || 'http://127.0.0.1:15173';
const publicConfig = await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r => r.json());
const data = Array.from({length:201}, (_, index) => ({
  id:index+1, page_key:index%2?'guestbook':'post:fixture', page_title:'测试文章',
  parent_id:null,reply_to_nickname:'',nickname:'访客 '+(index+1),email:'',website:'',
  avatar_url:'',content:index===1?'unique needle':'测试留言 '+(index+1),
  mood_tag:'discuss',mood_label:'交流',mood_emoji:'',is_owner:false,is_pinned:false,
  status:index%2?'pending':'approved',likes:0,ua_label:'',created_at:'2026-01-01T00:00:00',
}));
const listRequests = [], mutations = [], errors = [];
const browser = await chromium.launch({channel:'chrome',headless:true});
const context = await browser.newContext({viewport:{width:1440,height:900}});
const fixtureRoute = async route => {
  const req=route.request(), url=new URL(req.url()), path=url.pathname.replace(/\/$/,'')||'/', method=req.method();
  // All network mutations are handled solely by this memory fixture.
  if(url.origin!==base) return route.abort();
  if(!path.startsWith('/api/')) return ['GET','HEAD','OPTIONS'].includes(method)?route.continue():route.abort();
  const safe = async result => {try {await route.fulfill({json:result})} catch {}};
  if(path.endsWith('/site-config/public')) return safe(publicConfig);
  if(path.endsWith('/auth/refresh')) return safe({access_token:'fixture-comment-admin'});
  if(path.endsWith('/users/me')) return safe({id:20,username:'fixture',is_superuser:true,is_active:true,email:'fixture@example.invalid'});
  if(path==='/api/v1/comments' && method==='GET'){
    const p=url.searchParams, q=p.get('q')||'', source=p.get('source')||'all', status=p.get('status')||'all', size=Number(p.get('page_size')||20), requested=Number(p.get('page')||1);
    listRequests.push({q,source,status,size,requested});
    const matches=data.filter(x=>(status==='all'||x.status===status)&&(source==='all'||(source==='guestbook'?x.page_key==='guestbook':x.page_key.startsWith('post:')))&&(!q||x.nickname.includes(q)||x.content.includes(q))).sort((a,b)=>Number(b.is_pinned)-Number(a.is_pinned)||b.id-a.id);
    const totalPages=Math.max(1,Math.ceil(matches.length/size)), page=Math.min(requested,totalPages);
    const counts={total:data.length,approved:data.filter(x=>x.status==='approved').length,pending:data.filter(x=>x.status==='pending').length,hidden:data.filter(x=>x.status==='hidden').length,guestbook:data.filter(x=>x.page_key==='guestbook').length,posts:data.filter(x=>x.page_key.startsWith('post:')).length};
    if(q==='slow request') await new Promise(r=>setTimeout(r,700));
    return safe({items:matches.slice((page-1)*size,page*size),counts,total:matches.length,page,page_size:size,total_pages:totalPages});
  }
  const match=path.match(/^\/api\/v1\/comments\/(\d+)(\/reply)?$/);
  if(match){const i=data.findIndex(item=>item.id===Number(match[1])); mutations.push({method,path});
    if(method==='DELETE') {data.splice(i,1);return safe({ok:true,id:Number(match[1])});}
    if(method==='PATCH'){Object.assign(data[i],req.postDataJSON());return safe(data[i]);}
    if(method==='POST'&&match[2]){const reply={...data[i],id:999,nickname:'测试站主',content:req.postDataJSON().content,is_owner:true,status:'approved'};data.push(reply);data[i].status='approved';return safe(reply);}
  }
  return safe({});
};
try {
  await context.route('**/*',fixtureRoute);
  const page=await context.newPage(); page.on('pageerror',e=>errors.push(e.message)); page.on('dialog',d=>d.accept());
  await page.goto(base+'/comments');
  const pagination=page.getByRole('navigation',{name:'评论分页'});
  const status=pagination.getByRole('status');
  async function expectPage(text){await status.getByText(text,{exact:true}).waitFor({timeout:15000}).catch(async e=>{console.log('page text',await status.textContent());throw e});}
  await expectPage('共 201 条 · 第 1 / 11 页');
  assert.equal(await page.locator('article').count(),20);
  await page.getByRole('button',{name:'下一页',exact:true}).click();
  await expectPage('共 201 条 · 第 2 / 11 页');
  await pagination.getByRole('combobox',{name:'每页条数'}).selectOption('100');
  await expectPage('共 201 条 · 第 1 / 3 页');
  await page.getByRole('button',{name:'末页',exact:true}).click();
  await expectPage('共 201 条 · 第 3 / 3 页');
  assert.equal(await page.locator('article').count(),1);
  await page.getByRole('button',{name:'删除',exact:true}).click();
  await expectPage('共 200 条 · 第 2 / 2 页');
  assert.equal(await page.locator('article').count(),100);
  const search=page.getByRole('textbox',{name:'搜索评论'});
  await search.fill('slow request');await search.press('Enter');
  await page.waitForTimeout(80);
  await search.fill('unique needle');await page.getByRole('button',{name:'搜索',exact:true}).click();
  await expectPage('共 1 条 · 第 1 / 1 页');await page.waitForTimeout(800);
  assert.equal(await page.locator('article').count(),1);
  await page.getByRole('combobox',{name:'评论来源'}).selectOption('posts');
  await expectPage('共 0 条 · 第 1 / 1 页');
  await page.getByRole('button',{name:'重置',exact:true}).click();
  await expectPage('共 200 条 · 第 1 / 2 页');
  await page.getByRole('button',{name:/待审核 \(/}).click();
  await expectPage('共 100 条 · 第 1 / 1 页');
  await page.locator('article').first().getByRole('button',{name:'通过',exact:true}).click();
  await expectPage('共 99 条 · 第 1 / 1 页');
  await page.locator('article').first().getByRole('button',{name:'站主回复',exact:true}).click();
  await page.getByPlaceholder(/以站主身份回复/).fill('测试回复');
  await page.getByRole('button',{name:'发送回复',exact:true}).click();
  await expectPage('共 98 条 · 第 1 / 1 页');
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(200);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert.ok(overflow<=2,'mobile page overflow: '+overflow);
  assert.equal(mutations.length,3); assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:'pass',requests:listRequests.length,mockMutations:mutations,overflow,errors}));
} finally {await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}
