/** Admin UI smoke: no real admin login or API writes; intercept every request. */
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const origin='http://127.0.0.1:15173',prefix='/api/v1/chat-admin';
const proof=new URL('../../.local/chat-admin-proof/',import.meta.url);await mkdir(proof,{recursive:true});
const user={id:33,username:'fixture',is_active:true,is_superuser:true,email:'fixture@example.invalid'};
let settings={enabled:true,allow_guest_read:true,allow_guest_write:true,allow_uploads:true,max_message_length:1000,radio_enabled:false,radio_name:'岛屿电台',radio_description:''};
let rooms=[{id:1,slug:'general',title:'公共客厅',description:'大家随意交流',announcement:'文明聊天',kind:'text',is_public:true,is_active:true,online:2,message_count:21},{id:2,slug:'radio',title:'电台房间',description:'播客',announcement:'',kind:'radio',is_active:true,is_public:true,online:1,message_count:0}];
const guest={id:7,public_id:'fixture-guest-id',nickname:'模拟访客',role:'guest'};
let messages=Array.from({length:21},(_,i)=>({id:21-i,room_id:1,room_title:'公共客厅',identity_id:7,author:guest,text:i===0?'测试可搜索正文':'历史消息 '+(21-i),created_at:'2026-12-26T13:00:00Z',is_pinned:false,retracted_at:null}));
let restrictions=[],reports=[{id:1,room_id:1,room_title:'公共客厅',reporter:guest,message_id:21,message:messages[0],reason:'模拟举报',status:'pending',created_at:'2026-12-26T14:00:00Z'}];
let matrix={enabled:false,homeserver:'',bot_user_id:'',room_mappings:[],token_present:false,allowed_host:false,state:'disabled',last_sync_at:null,last_error:null,pending:0};
let profile={identity:guest,status:'听歌中',bio:'测试资料',availability:'online',badge:'',badge_color:'mint'};
let assistant={enabled:false,allow_guests:false,name:'小岛助手',instructions:'测试人设',provider:'glm',model:'',room_ids:[],daily_limit:20,max_tokens:400,revision:1,provider_available:true};
let aiTasks=[];
let radio={enabled:true,paused:false,revision:1,current:{request_id:'fixture',track:{id:1,title:'授权音源示例',artist:'测试',duration_ms:120000}},queue:[],position_ms:0};
const writes=[],errors=[],unexpected=[];
function paged(items,u){let page=Number(u.searchParams.get('page')||1),size=Number(u.searchParams.get('size')||20);return {items:items.slice((page-1)*size,page*size),total:items.length,page,size}}
const route=async r=>{
 const req=r.request(),u=new URL(req.url()),path=u.pathname.replace(/\/$/,'')||'/',method=req.method();
 if(u.origin!==origin)return r.abort();
 if(!path.startsWith('/api/'))return ['GET','HEAD','OPTIONS'].includes(method)?r.continue():r.abort();
 if(path.endsWith('/auth/refresh'))return r.fulfill({json:{access_token:'fixture-owner-token'}});
 if(path.endsWith('/users/me'))return r.fulfill({json:user});
 if(path.endsWith('/site-config/public'))return r.fulfill({json:{site_name:'测试博客',appearance_settings:{adminUi:{layoutMode:'paper-island',defaultTheme:'light'}}}});
 if(!path.startsWith(prefix)&&path!=='/api/v1/chat/admin/matrix'&&!path.startsWith('/api/v1/chat/rooms/')){if(method!=='GET'){unexpected.push(path);return r.fulfill({status:403,json:{detail:'blocked write'}})}return r.fulfill({json:{}})}
 const h=await req.allHeaders();assert.equal(h.authorization,'Bearer fixture-owner-token');
 const payload=method==='GET'?{}:req.postDataJSON?.()||{};
 if(method!=='GET')writes.push({path,method,payload});
 let out;
 if(path===prefix+'/settings'){if(method==='PATCH')settings={...settings,...payload};out=settings}
 else if(path===prefix+'/rooms'){if(method==='POST'){const room={...payload,id:3,online:0,message_count:0};rooms.push(room);out=room}else out=rooms}
 else if(path.startsWith(prefix+'/rooms/')){const id=Number(path.split('/').at(-1));const room=rooms.find(x=>x.id===id);if(method==='DELETE'){rooms=rooms.filter(x=>x.id!==id);out={deleted:true}}else{Object.assign(room,payload);out=room}}
 else if(path===prefix+'/stats')out={online_by_room:{1:2,2:1},online_room_seats:3,rooms:rooms.length,active_rooms:rooms.filter(x=>x.is_active).length,messages:messages.length,pending_reports:reports.filter(x=>x.status==='pending').length,active_restrictions:restrictions.filter(x=>x.effective_active).length};
 else if(path===prefix+'/messages'){const q=u.searchParams.get('q')||'',room=u.searchParams.get('room_id');out=paged(messages.filter(x=>(!room||x.room_id===Number(room))&&(!q||x.text?.includes(q)||x.author.nickname.includes(q))),u)}
 else if(path.startsWith(prefix+'/messages/')){const [id,action]=path.split('/').slice(-2);const msg=messages.find(x=>x.id===Number(id));if(action==='pin')msg.is_pinned=payload.pinned;else{msg.retracted_at='2026-12-26T15:00:00Z';msg.text='';msg.is_pinned=false}out=msg}
 else if(path===prefix+'/identities')out=paged([guest],u);
 else if(path===prefix+'/profiles/7'){if(method==='PATCH')profile={...profile,...payload};out=profile}
 else if(path===prefix+'/assistant/settings'){if(method==='PATCH')assistant={...assistant,...payload,provider_available:true,revision:assistant.revision+1};out=assistant}
 else if(path===prefix+'/assistant/tasks')out={items:aiTasks,daily_requests:aiTasks.length,input_tokens:3,output_tokens:4};
 else if(path===prefix+'/assistant/preview'){const task={id:1,status:'succeeded',model:'fixture',created_at:'2026-12-26T14:00:00Z',input_tokens:3,output_tokens:4,answer:'模拟助手答复'};aiTasks.push(task);out=task}
 else if(path===prefix+'/restrictions'){if(method==='POST'){const row={...payload,id:1,identity:guest,room_title:rooms.find(x=>x.id===payload.room_id)?.title,created_at:'2026-12-26T14:00:00Z',expires_at:null,is_active:true,effective_active:true};restrictions.push(row);out=row}else out=paged(restrictions.filter(x=>u.searchParams.get('active_only')==='false'||x.effective_active),u)}
 else if(path.startsWith(prefix+'/restrictions/')){const row=restrictions[0];row.is_active=false;row.effective_active=false;out=row}
 else if(path===prefix+'/reports')out=paged(reports.filter(x=>u.searchParams.get('status')==='all'||x.status===u.searchParams.get('status')),u)
 else if(path.startsWith(prefix+'/reports/')){Object.assign(reports[0],payload);out=reports[0]}
 else if(path==='/api/v1/chat/admin/matrix'){if(method==='PUT')matrix={...matrix,...payload};out=matrix}
 else if(path.startsWith('/api/v1/chat/rooms/')){if(method==='POST'){radio.paused=payload.action==='pause';radio.revision++}out=radio}
 else {unexpected.push(path);return r.fulfill({status:404,json:{detail:'unknown fixture endpoint'}})}
 return r.fulfill({json:out})
};
const browser=await chromium.launch({channel:'chrome',headless:true});
const wait=async(fn,label)=>{const stop=Date.now()+15000;while(Date.now()<stop){try{if(await fn())return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error(label)};
try{
 for(const [width,height,mobile] of [[1440,950,false],[390,844,true]]){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
  await ctx.addInitScript(()=>{if(location.origin==='http://127.0.0.1:15173')try{localStorage.setItem('eysnter-admin-ui-style-v1',JSON.stringify({layoutMode:'paper-island',defaultTheme:'light'}))}catch{}});
  await ctx.route('**/*',route);
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const btn=(name)=>page.getByRole('button',{name,exact:true}),scope=page.locator('.chat-admin-page');
  await page.goto(origin+'/chat-admin');await scope.getByRole('heading',{name:'聊天室管理'}).waitFor({timeout:30000});
  const checkOverflow=()=>scope.evaluate(e=>e.scrollWidth<=e.clientWidth+1);
  await wait(()=>page.getByRole('switch',{name:'允许附件上传'}).isVisible(),'settings controls');
  assert.ok(await checkOverflow(),'settings overflow');await page.waitForTimeout(600);await page.screenshot({path:fileURLToPath(new URL((mobile?'mobile':'desktop')+'-settings.png',proof))});
  if(mobile){await btn('房间与公告').click();await scope.getByText('公共客厅',{exact:true}).waitFor();assert.ok(await checkOverflow());await page.screenshot({path:fileURLToPath(new URL('mobile-rooms.png',proof))});await ctx.close();continue}
  await page.getByRole('switch',{name:'允许附件上传'}).click();await btn('保存设置').click();await wait(()=>settings.allow_uploads===false,'save settings');
  await btn('房间与公告').click();await btn('新增房间').click();await page.getByLabel('房间名称',{exact:true}).fill('测试新房间');await page.getByLabel('房间标识',{exact:true}).fill('new-room');await page.getByLabel('房间公告',{exact:true}).fill('新公告');await btn('保存房间').click();await wait(()=>rooms.some(x=>x.title==='测试新房间'),'create room');await btn('保存房间').waitFor({state:'hidden'});
  const roomCard=scope.locator('.cha-room').filter({hasText:'测试新房间'});await roomCard.waitFor();await roomCard.getByRole('button',{name:'编辑',exact:true}).click();await page.getByLabel('房间公告',{exact:true}).fill('更新公告');await btn('保存房间').click();await wait(()=>rooms.find(x=>x.id===3)?.announcement==='更新公告','edit room');
  await roomCard.getByRole('button',{name:'关闭',exact:true}).click();await wait(()=>rooms.find(x=>x.id===3)?.is_active===false,'close room');await roomCard.getByRole('button',{name:'删除',exact:true}).click();await wait(()=>!rooms.some(x=>x.id===3),'delete empty room');
  await btn('消息记录').click();await scope.getByText('测试可搜索正文',{exact:true}).waitFor();await btn('下一页').click();await scope.getByText('历史消息 1',{exact:true}).waitFor();await btn('上一页').click();await page.getByLabel('搜索消息',{exact:true}).fill('可搜索');await btn('搜索').click();await wait(()=>scope.locator('.cha-list-item').count().then(n=>n===1),'search');
  await scope.getByRole('button',{name:'置顶',exact:true}).click();await wait(()=>messages[0].is_pinned,'pin');
  await scope.getByRole('button',{name:'撤回',exact:true}).click();await wait(()=>!!messages[0].retracted_at,'retract');
  await btn('访客管理').click();await scope.getByRole('button',{name:'限制访客',exact:true}).click();await page.getByLabel('限制类型',{exact:true}).selectOption('ban');await page.getByLabel('限制原因',{exact:true}).fill('测试封禁');await btn('确认限制').click();await wait(()=>restrictions.length===1,'ban');await btn('解除限制').click();await wait(()=>restrictions[0].effective_active===false,'lift');
  await btn('举报审核').click();await btn('处理举报').click();await page.getByLabel('审核备注',{exact:true}).fill('演练处理');await btn('保存审核结果').click();await wait(()=>reports[0].status==='reviewed','report review');
  await btn('电台与互联').click();await page.getByRole('switch',{name:'启用电台'}).click();await btn('保存电台设置').click();await wait(()=>settings.radio_enabled,'radio settings');
  await page.getByLabel('电台房间',{exact:true}).selectOption('2');await scope.getByText('授权音源示例',{exact:true}).waitFor();await btn('暂停').click();await wait(()=>radio.paused,'radio pause');
  await page.getByRole('switch',{name:'启用 Matrix 互联'}).click();assert.equal(await btn('保存互联配置').isEnabled(),false,'bridge consent required');await page.getByRole('switch',{name:'启用 Matrix 互联'}).click();await btn('保存互联配置').click();await wait(()=>writes.some(x=>x.path==='/api/v1/chat/admin/matrix'),'matrix save');
  assert.ok(await checkOverflow());await page.waitForTimeout(300);await page.screenshot({path:fileURLToPath(new URL('desktop-integration.png',proof))});
  await btn('访客管理').click();await btn('资料与徽章').click();await scope.getByText('状态：听歌中',{exact:false}).waitFor();await scope.getByLabel('自定义徽章').fill('测试徽章');await btn('保存徽章与清理操作').click();await wait(()=>profile.badge==='测试徽章','profile badge save');
  await btn('AI 助手').click();await scope.getByRole('heading',{name:'聊天室 AI 助手'}).waitFor();await page.getByLabel('助手名称',{exact:true}).fill('测试助手');await page.getByLabel('启用聊天室 AI 助手',{exact:true}).check();await page.getByLabel('公共客厅',{exact:true}).check();await btn('保存设置').click();await wait(()=>assistant.name==='测试助手'&&assistant.enabled&&assistant.room_ids.includes(1),'assistant settings save');await page.getByLabel('AI 试答',{exact:true}).fill('只发送这一条合成问题');await btn('同意并试答').click();await scope.getByText('模拟助手答复',{exact:true}).waitFor();assert.ok(await checkOverflow());await page.screenshot({path:fileURLToPath(new URL('desktop-assistant.png',proof))});await ctx.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);console.log('PASS chat admin settings, rooms, pagination/search, retract/pin, ban/lift, report review, radio, Matrix consent, 1440/390; fixture writes '+writes.length);
}finally{await browser.close()}
