import {useCallback,useEffect,useState,type FormEvent,type ReactNode} from 'react';
import {Check,ChevronLeft,ChevronRight,Flag,MessageCircle,MessagesSquare,Pin,Plus,Radio,RefreshCw,Search,Settings2,ShieldAlert,Trash2,Users,X,Network,Lock,Loader2} from 'lucide-react';
import {useToast} from '../components/useToast';
import {requestError} from '../utils/requestError';
import {launchOwnerChat,ownerChatOrigin} from '../utils/chatOwnerHandoff';
import {chatAdminApi as api,type ChatIdentity,type ChatMessage,type ChatReport,type ChatRestriction,type ChatRoom,type ChatSettings,type ChatStats,type MatrixForm,type MatrixStatus,type Page,type RadioStatus,type RoomForm} from '../services/chatAdminApi';
import './ChatRoomAdmin.css';
import ChatProfileAdmin from '../components/ChatProfileAdmin';
import ChatAssistantAdmin from '../components/ChatAssistantAdmin';

type Tab='settings'|'rooms'|'messages'|'moderation'|'reports'|'integration'|'assistant';
const tabs:{id:Tab;label:string;icon:typeof Settings2}[]=[
 {id:'settings',label:'基础设置',icon:Settings2},{id:'rooms',label:'房间与公告',icon:MessagesSquare},
 {id:'messages',label:'消息记录',icon:MessageCircle},{id:'moderation',label:'访客管理',icon:ShieldAlert},
 {id:'reports',label:'举报审核',icon:Flag},{id:'integration',label:'电台与互联',icon:Network},{id:'assistant',label:'AI 助手',icon:MessageCircle},
];
const emptyRoom:RoomForm={slug:'',title:'',description:'',announcement:'',kind:'text',is_public:true,is_active:true};
const dateText=(value?:string|null)=>{if(!value)return '—';const d=new Date(/[zZ]$|[+-]\d\d:\d\d$/.test(value)?value:value+'Z');return Number.isNaN(+d)?value:d.toLocaleString('zh-CN',{hour12:false})};
const err=(e:unknown)=>requestError(e).message||'操作未完成，请重试';
type Run=(key:string,job:()=>Promise<unknown>,success:string)=>Promise<boolean>;
type WorkProps={busy:boolean;run:Run;revision:number;rooms:ChatRoom[]};
function Switch({label,detail,value,onChange,disabled=false}:{label:string;detail?:string;value:boolean;onChange:(value:boolean)=>void;disabled?:boolean}){
 return <div className="cha-switch-row"><div><strong>{label}</strong>{detail&&<small>{detail}</small>}</div><button type="button" className="cha-switch" role="switch" aria-label={label} aria-checked={value} disabled={disabled} onClick={()=>onChange(!value)}><span/></button></div>
}
function Card({title,sub,icon,children,action}:{title:string;sub?:string;icon?:ReactNode;children:ReactNode;action?:ReactNode}){
 return <section className="wc-card cha-card"><header className="cha-card-head"><div>{icon&&<span className="cha-card-icon">{icon}</span>}<div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div></div>{action}</header><div className="cha-card-body">{children}</div></section>
}
function Empty({text='没有符合条件的记录'}:{text?:string}){return <div className="cha-empty"><MessageCircle size={23}/><span>{text}</span></div>}
function Alert({text}:{text:string}){return text?<div className="cha-error" role="alert"><ShieldAlert size={15}/>{text}</div>:null}
function Loading(){return <div className="cha-empty" role="status"><Loader2 size={18} className="wc-spinner"/>正在读取…</div>}
function Pager<T>({data,page,onPage}:{data:Page<T>|null;page:number;onPage:(value:number)=>void}){
 const count=Math.max(1,Math.ceil((data?.total??0)/(data?.size??20)));
 return <div className="cha-pager"><small>共 {data?.total??0} 条 · 第 {page} / {count} 页</small><button type="button" className="wc-btn wc-btn-secondary" aria-label="上一页" disabled={page<=1} onClick={()=>onPage(page-1)}><ChevronLeft size={16}/></button><button type="button" className="wc-btn wc-btn-secondary" aria-label="下一页" disabled={page>=count} onClick={()=>onPage(page+1)}><ChevronRight size={16}/></button></div>
}
function usePaged<T>(load:(params:Record<string,unknown>,signal?:AbortSignal)=>Promise<Page<T>>,params:Record<string,unknown>,revision:number){
 const [data,setData]=useState<Page<T>|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const key=JSON.stringify(params);
 useEffect(()=>{const c=new AbortController();setLoading(true);setError('');
  void load(JSON.parse(key),c.signal).then(v=>{if(!c.signal.aborted)setData(v)}).catch(e=>{if(!c.signal.aborted)setError(err(e))}).finally(()=>{if(!c.signal.aborted)setLoading(false)});
  return()=>c.abort();
 },[load,key,revision]);return {data,loading,error};
}
function RoomSelect({rooms,value,onChange,all='全部房间',id}:{rooms:ChatRoom[];value:string;onChange:(v:string)=>void;all?:string;id?:string}){
 return <select className="wc-input" id={id} aria-label={id?'房间范围':'房间筛选'} value={value} onChange={e=>onChange(e.target.value)}><option value="">{all}</option>{rooms.map(r=><option value={r.id} key={r.id}>{r.title}{r.is_active?'':'（关闭）'}</option>)}</select>
}
function MessageText({message}:{message:ChatMessage}){return <div className="cha-message-text">{message.retracted_at?<em>消息已撤回</em>:<>{message.text||<em>图片消息</em>}{!!message.attachment&&<small className="cha-attachment">包含图片附件（此页不自动加载访客图片）</small>}</>}</div>}
function SearchForm({value,onChange,onSearch,label,children}:{value:string;onChange:(s:string)=>void;onSearch:()=>void;label:string;children?:ReactNode}){
 return <form className="cha-filters" onSubmit={e=>{e.preventDefault();onSearch()}}>{children}<input className="wc-input" aria-label={label} placeholder={label+'…'} value={value} onChange={e=>onChange(e.target.value)}/><button className="wc-btn wc-btn-secondary" type="submit"><Search size={16}/>搜索</button></form>
}

export default function ChatRoomAdmin(){
 const toast=useToast();
 const [tab,setTab]=useState<Tab>('settings'),[settings,setSettings]=useState<ChatSettings|null>(null),[rooms,setRooms]=useState<ChatRoom[]>([]),[stats,setStats]=useState<ChatStats|null>(null);
 const [error,setError]=useState(''),[initial,setInitial]=useState(true),[busy,setBusy]=useState(''),[revision,setRevision]=useState(0);
 const [target,setTarget]=useState<{identity:ChatIdentity;room?:number}|null>(null);
 const [ownerOpening,setOwnerOpening]=useState(false);
 const ownerOrigin=ownerChatOrigin(location.origin,import.meta.env.VITE_PUBLIC_BLOG_ORIGIN,import.meta.env.VITE_CHAT_ADMIN_ORIGIN);
 const enterOwnerChat=()=>{if(!ownerOrigin||ownerOpening)return;setOwnerOpening(true);void launchOwnerChat(ownerOrigin,api.ownerSession).then(()=>toast.success('已在聊天室建立站主身份')).catch(e=>toast.error(err(e))).finally(()=>setOwnerOpening(false))};
 const refresh=useCallback(async(signal?:AbortSignal,includeSettings=false)=>{
  const jobs=await Promise.allSettled([api.rooms(signal),api.stats(signal),includeSettings?api.settings(signal):Promise.resolve(null)]);
  if(signal?.aborted)return;
  if(jobs[0].status==='fulfilled')setRooms(jobs[0].value);if(jobs[1].status==='fulfilled')setStats(jobs[1].value);
  if(jobs[2].status==='fulfilled'&&jobs[2].value)setSettings(jobs[2].value);
  const failed=jobs.find(job=>job.status==='rejected');setError(failed?.status==='rejected'?err(failed.reason):'');setInitial(false);
 },[]);
 useEffect(()=>{const c=new AbortController();void refresh(c.signal,true);return()=>c.abort()},[refresh]);
 useEffect(()=>{const c=new AbortController(),timer=setInterval(()=>void api.stats(c.signal).then(v=>{if(!c.signal.aborted)setStats(v)}).catch(()=>{}),15000);return()=>{clearInterval(timer);c.abort()}},[]);
 const run:Run=async(key,job,success)=>{if(busy)return false;setBusy(key);try{await job();toast.success(success);setRevision(v=>v+1);void refresh();return true}catch(e){toast.error(err(e));return false}finally{setBusy('')}};
 const work={busy:!!busy,run,revision,rooms:rooms.map(r=>({...r,online:stats?.online_by_room[String(r.id)]??r.online}))};
 return <div className="wc-page chat-admin-page">
  <header className="wc-page-header cha-page-head"><div><span className="cha-mark"><MessagesSquare size={25}/></span><div><h1 className="wc-page-title">聊天室管理</h1><p>房间运营、站主权限与消息审核集中管理。</p></div></div><div className="cha-actions"><button className="wc-btn wc-btn-primary" type="button" disabled={!ownerOrigin||ownerOpening||settings?.enabled===false} title={ownerOrigin?"打开可信公开站点，并发送独立短期聊天室身份":"当前部署尚未配置可信管理员与博客域名"} onClick={enterOwnerChat}><MessagesSquare size={16}/>{ownerOpening?"正在建立站主身份…":"以站主身份进入聊天室"}</button><button className="wc-btn wc-btn-secondary" type="button" disabled={initial||!!busy} onClick={()=>{void refresh(undefined,!settings);setRevision(v=>v+1)}}><RefreshCw size={16}/>刷新数据</button></div></header>
  <div className="cha-stat-grid">{[{icon:MessagesSquare,label:'启用房间',value:stats?stats.active_rooms+' / '+stats.rooms:'—',tone:'mint'},{icon:Users,label:'当前在线席位',value:stats?.online_room_seats??'—',tone:'sky'},{icon:Flag,label:'待审举报',value:stats?.pending_reports??'—',tone:'peach'},{icon:ShieldAlert,label:'生效限制',value:stats?.active_restrictions??'—',tone:'lav'}].map(item=><div className="wc-card cha-stat" key={item.label}><span className={'cha-stat-icon '+item.tone}><item.icon size={19}/></span><div><small>{item.label}</small><strong>{item.value}</strong></div></div>)}</div>
  <nav className="cha-tabs" aria-label="聊天室管理分类">{tabs.map(item=><button type="button" key={item.id} aria-current={tab===item.id?'page':undefined} onClick={()=>setTab(item.id)}><item.icon size={17}/>{item.label}</button>)}</nav>
  <Alert text={error}/>{initial?<Loading/>:null}
  {tab==='settings'&&<SettingsPanel settings={settings} setSettings={setSettings} {...work}/>}
  {tab==='rooms'&&<RoomsPanel {...work}/>}
  {tab==='messages'&&<MessagesPanel {...work} onTarget={(identity,room)=>{setTarget({identity,room});setTab('moderation')}}/>}
  {tab==='moderation'&&<ModerationPanel {...work} target={target} setTarget={setTarget}/>}
  {tab==='reports'&&<ReportsPanel {...work}/>}
  {tab==='integration'&&<IntegrationPanel {...work} settings={settings} setSettings={setSettings}/>} {tab==='assistant'&&<ChatAssistantAdmin rooms={rooms}/>}
 </div>
}
type ConfigProps=WorkProps&{settings:ChatSettings|null;setSettings:(s:ChatSettings)=>void};
function SettingsPanel({settings,setSettings,busy,run}:ConfigProps){
 const setting=<K extends keyof ChatSettings>(key:K,value:ChatSettings[K])=>{if(settings)setSettings({...settings,[key]:value})};
 return <Card title="聊天开放与访客权限" icon={<Settings2 size={19}/>} sub="关闭入口、发言或图片权限立即生效；历史消息保留。">
 {!settings?<Empty text="暂未读取到聊天配置"/>:<form onSubmit={e=>{e.preventDefault();void run('settings',async()=>setSettings(await api.saveSettings({enabled:settings.enabled,allow_guest_read:settings.allow_guest_read,allow_guest_write:settings.allow_guest_write,allow_uploads:settings.allow_uploads,max_message_length:settings.max_message_length})),'聊天室设置已保存')}}>
 <Switch label="全站聊天室" detail="关闭后会断开在线房间连接，历史记录不删除。" value={settings.enabled} onChange={v=>setting('enabled',v)} disabled={busy}/>
 <Switch label="允许访客阅读" detail="关闭后，普通访客不能进入房间或读取消息。" value={settings.allow_guest_read} onChange={v=>setting('allow_guest_read',v)} disabled={busy}/>
 <Switch label="允许访客发言" detail="关闭后，访客仍可能阅读，但不能发送新消息。" value={settings.allow_guest_write} onChange={v=>setting('allow_guest_write',v)} disabled={busy}/>
 <Switch label="允许附件上传" detail="仅允许后端验证通过的图片、贴纸及受限音视频/文件类型。" value={settings.allow_uploads} onChange={v=>setting('allow_uploads',v)} disabled={busy}/>
 <label className="cha-field">单条消息最大字符数<input className="wc-input" type="number" min={1} max={2000} required value={settings.max_message_length} onChange={e=>setting('max_message_length',Number(e.target.value))}/></label>
 <div className="cha-actions"><button className="wc-btn wc-btn-primary" disabled={busy} type="submit"><Check size={16}/>保存设置</button></div></form>}
 </Card>
}
function RoomsPanel({rooms,busy,run}:WorkProps){
 const [form,setForm]=useState<RoomForm|null>(null),[edit,setEdit]=useState<number|null>(null);
 const open=(r?:ChatRoom)=>{setEdit(r?.id??null);setForm(r?{slug:r.slug,title:r.title,description:r.description||'',announcement:r.announcement||'',kind:r.kind,is_public:r.is_public,is_active:r.is_active}:{...emptyRoom})};
 const change=<K extends keyof RoomForm>(key:K,value:RoomForm[K])=>setForm(r=>r?{...r,[key]:value}:r);
 async function save(e:FormEvent){e.preventDefault();if(!form)return;const data={...form,title:form.title.trim(),slug:form.slug.trim()};if(await run('room-save',()=>{if(edit===null)return api.createRoom(data);const {slug:_,...patch}=data;return api.editRoom(edit,patch)},edit===null?'房间已创建':'房间配置已保存'))setForm(null)}
 return <><Card title="聊天房间" icon={<MessagesSquare size={19}/>} sub="文本房间与电台房间统一管理；关闭不删除历史。" action={<button className="wc-btn wc-btn-primary" type="button" disabled={busy} onClick={()=>open()}><Plus size={16}/>新增房间</button>}>
 {!rooms.length?<Empty text="还没有房间"/>:<div className="cha-room-grid">{rooms.map(r=><article className="cha-room" key={r.id}><div className="cha-row-head"><span className="cha-room-icon">{r.kind==='radio'?<Radio size={19}/>:<MessageCircle size={19}/>}</span><div><h3>{r.title}</h3><small>/{r.slug} · {r.kind==='radio'?'电台':'文本'}</small></div><span className={'cha-badge '+(r.is_active?'good':'muted')}>{r.is_active?'启用':'已关闭'}</span></div><p className="cha-desc">{r.description||'暂无简介'}</p>{r.announcement&&<div className="cha-notice">{r.announcement}</div>}<div className="cha-meta"><span>{r.is_public?'公开房间':'私密房间'}</span><span>{r.online??0} 在线</span><span>{r.message_count??0} 条消息</span></div><div className="cha-actions"><button className="wc-btn wc-btn-secondary" disabled={busy} type="button" onClick={()=>open(r)}>编辑</button><button className="wc-btn wc-btn-secondary" disabled={busy} type="button" onClick={()=>{if(r.is_active&&!window.confirm('确认关闭 '+r.title+'？在线访客会断开连接。'))return;void run('room-toggle',()=>api.editRoom(r.id,{is_active:!r.is_active}),r.is_active?'房间已关闭':'房间已启用')}}>{r.is_active?'关闭':'启用'}</button><button className="wc-btn wc-btn-secondary cha-danger" type="button" title="仅可删除已关闭且无历史的房间" disabled={busy||r.is_active||!!r.message_count} onClick={()=>{if(window.confirm('永久删除空房间 '+r.title+'？'))void run('room-delete',()=>api.deleteRoom(r.id),'空房间已删除')}}><Trash2 size={15}/>删除</button></div></article>)}</div>}
 </Card>{form&&<Card title={edit===null?'新增房间':'编辑房间'} sub="房间标识创建后固定；公告向该房间成员展示。" icon={<Plus size={19}/>} action={<button className="wc-btn wc-btn-secondary" type="button" onClick={()=>setForm(null)}><X size={16}/>取消</button>}>
 <form onSubmit={save}><div className="cha-form-grid"><label className="cha-field">房间名称<input className="wc-input" value={form.title} required maxLength={80} onChange={e=>change('title',e.target.value)}/></label><label className="cha-field">房间标识<input className="wc-input" placeholder="general" value={form.slug} pattern="[a-z0-9](?:[a-z0-9-]*[a-z0-9])?" required maxLength={40} readOnly={edit!==null} onChange={e=>change('slug',e.target.value)}/></label><label className="cha-field">房间类型<select aria-label="房间类型" className="wc-input" value={form.kind} onChange={e=>change('kind',e.target.value as RoomForm['kind'])}><option value="text">文本聊天</option><option value="radio">电台房间</option></select></label></div><label className="cha-field">房间简介<textarea aria-label="房间简介" className="wc-textarea" rows={3} maxLength={500} value={form.description} onChange={e=>change('description',e.target.value)}/></label><label className="cha-field">房间公告<textarea aria-label="房间公告" className="wc-textarea" rows={3} maxLength={1000} value={form.announcement} onChange={e=>change('announcement',e.target.value)}/></label><Switch label="公开房间" detail="关闭后，仅站主可访问。" value={form.is_public} onChange={v=>change('is_public',v)}/><Switch label="启用房间" value={form.is_active} onChange={v=>change('is_active',v)}/><div className="cha-actions"><button className="wc-btn wc-btn-primary" type="submit" disabled={busy}><Check size={16}/>保存房间</button></div></form></Card>}</>
}

function MessagesPanel({rooms,revision,busy,run,onTarget}:WorkProps&{onTarget:(identity:ChatIdentity,room?:number)=>void}){
 const [room,setRoom]=useState(''),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(1),[showRetracted,setShowRetracted]=useState(true);
 const state=usePaged(api.messages,{room_id:room?Number(room):undefined,q:query,page,size:20,include_retracted:showRetracted},revision);
 return <Card title="历史消息" icon={<MessageCircle size={19}/>} sub="按房间、作者或正文搜索。撤回会保留记录，但聊天中不再展示原文。">
 <SearchForm label="搜索消息" value={search} onChange={setSearch} onSearch={()=>{setQuery(search.trim());setPage(1)}}><RoomSelect rooms={rooms} value={room} onChange={v=>{setRoom(v);setPage(1)}}/><label className="cha-check"><input type="checkbox" checked={showRetracted} onChange={e=>{setShowRetracted(e.target.checked);setPage(1)}}/>显示撤回记录</label></SearchForm>
 <Alert text={state.error}/>{state.loading?<Loading/>:!state.data?.items.length?<Empty/>:<div className="cha-list">{state.data.items.map(m=>{
 const author=m.author||m.identity||m.sender;
 return <article className="cha-list-item" key={m.id}><div className="cha-row-head"><div><strong>{author?.nickname||'访客 #'+m.identity_id} <small>#{m.id}</small></strong><small>{m.room_title||rooms.find(r=>r.id===m.room_id)?.title||'房间 #'+m.room_id} · {dateText(m.created_at)}</small></div>{m.is_pinned&&<span className="cha-badge good"><Pin size={12}/>置顶</span>}{m.retracted_at&&<span className="cha-badge muted">已撤回</span>}</div><MessageText message={m}/><div className="cha-actions">{!m.retracted_at&&<><button className="wc-btn wc-btn-secondary" type="button" disabled={busy} onClick={()=>void run('pin',()=>api.pin(m.id,!m.is_pinned),m.is_pinned?'已取消置顶':'已置顶')}><Pin size={15}/>{m.is_pinned?'取消置顶':'置顶'}</button><button className="wc-btn wc-btn-secondary cha-danger" type="button" disabled={busy} onClick={()=>{if(window.confirm('撤回此消息？公开聊天中将不再显示原内容。'))void run('retract',()=>api.retract(m.id),'消息已撤回')}}>撤回</button></>}{author?.role==='guest'&&<button className="wc-btn wc-btn-secondary" disabled={busy} type="button" onClick={()=>onTarget(author,m.room_id)}>管理访客</button>}</div></article>
 })}</div>}<Pager data={state.data} page={page} onPage={setPage}/></Card>
}
type Target={identity:ChatIdentity;room?:number};
function ModerationPanel({rooms,revision,busy,run,target,setTarget}:WorkProps&{target:Target|null;setTarget:(target:Target|null)=>void}){
 const [search,setSearch]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState(1),[restrictionPage,setRestrictionPage]=useState(1),[activeOnly,setActiveOnly]=useState(true);
 const identities=usePaged(api.identities,{q:query,page,size:20},revision),restrictions=usePaged(api.restrictions,{active_only:activeOnly,page:restrictionPage,size:20},revision);
 return <><Card title="访客名单" icon={<Users size={19}/>} sub="仅显示聊天身份，不读取 IP、登录令牌或其他私密凭据。">
 <SearchForm label="搜索访客" value={search} onChange={setSearch} onSearch={()=>{setQuery(search.trim());setPage(1)}}/>
 <Alert text={identities.error}/>{identities.loading?<Loading/>:!identities.data?.items.length?<Empty/>:<div className="cha-list">{identities.data.items.map(i=><article className="cha-list-item cha-person" key={i.id}><span className="cha-room-icon"><Users size={18}/></span><div><strong>{i.nickname}</strong><small>{i.public_id} · {i.role==='admin'?'站主':'访客'}</small></div><button className="wc-btn wc-btn-secondary" type="button" disabled={i.role!=='guest'||busy} onClick={()=>setTarget({identity:i})}>限制访客</button><ChatProfileAdmin identityId={i.id}/></article>)}</div>}<Pager data={identities.data} page={page} onPage={setPage}/></Card>
 {target&&<RestrictionForm key={target.identity.id+':'+target.room} target={target} rooms={rooms} busy={busy} run={run} onDone={()=>{setTarget(null);setRestrictionPage(1)}} onCancel={()=>setTarget(null)}/>}
 <Card title="禁言与封禁记录" icon={<ShieldAlert size={19}/>} action={<label className="cha-check"><input type="checkbox" checked={activeOnly} onChange={e=>{setActiveOnly(e.target.checked);setRestrictionPage(1)}}/>仅生效中</label>}>
 <Alert text={restrictions.error}/>{restrictions.loading?<Loading/>:!restrictions.data?.items.length?<Empty/>:<div className="cha-list">{restrictions.data.items.map((r:ChatRestriction)=><article className="cha-list-item" key={r.id}><div className="cha-row-head"><div><strong>{r.identity?.nickname||'访客 #'+r.identity_id}</strong><small>{r.room_title||'全站'} · {r.kind==='ban'?'封禁':'禁言'} · {r.expires_at?'至 '+dateText(r.expires_at):'永久'}</small></div><span className={'cha-badge '+(r.effective_active?'warn':'muted')}>{r.effective_active?'生效中':'已解除或到期'}</span></div><p className="cha-desc">{r.reason}</p>{r.effective_active&&<button className="wc-btn wc-btn-secondary" type="button" disabled={busy} onClick={()=>void run('lift',()=>api.lift(r.id),'限制已解除')}>解除限制</button>}</article>)}</div>}<Pager data={restrictions.data} page={restrictionPage} onPage={setRestrictionPage}/></Card></>
}
function RestrictionForm({target,rooms,busy,run,onDone,onCancel}:{target:Target;rooms:ChatRoom[];busy:boolean;run:Run;onDone:()=>void;onCancel:()=>void}){
 const [kind,setKind]=useState<'mute'|'ban'>('mute'),[room,setRoom]=useState(target.room?String(target.room):''),[duration,setDuration]=useState('60'),[reason,setReason]=useState('');
 async function apply(e:FormEvent){e.preventDefault();if((kind==='ban'||duration==='')&&!window.confirm('确认限制 '+target.identity.nickname+'？'+(duration===''?'此限制将持续到管理员手动解除。':'')))return;
 if(await run('restrict',()=>api.restrict({identity_id:target.identity.id,room_id:room?Number(room):null,kind,reason:reason.trim(),duration_minutes:duration?Number(duration):null}),kind==='ban'?'访客已封禁':'访客已禁言'))onDone()}
 return <Card title={'限制访客：'+target.identity.nickname} icon={<Lock size={19}/>} sub="禁言阻止发言；封禁拒绝访问并断开现有连接。" action={<button type="button" className="wc-btn wc-btn-secondary" onClick={onCancel}><X size={16}/>取消</button>}><form onSubmit={apply}><div className="cha-form-grid"><label className="cha-field">限制类型<select aria-label="限制类型" className="wc-input" value={kind} onChange={e=>setKind(e.target.value as 'mute'|'ban')}><option value="mute">禁言</option><option value="ban">封禁</option></select></label><label className="cha-field" htmlFor="cha-scope">作用范围<RoomSelect id="cha-scope" rooms={rooms} value={room} onChange={setRoom} all="全站聊天室"/></label><label className="cha-field">有效时长<select aria-label="有效时长" className="wc-input" value={duration} onChange={e=>setDuration(e.target.value)}><option value="10">10 分钟</option><option value="60">1 小时</option><option value="1440">1 天</option><option value="10080">7 天</option><option value="">永久（手动解除）</option></select></label></div><label className="cha-field">限制原因<textarea aria-label="限制原因" className="wc-textarea" rows={3} required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><div className="cha-actions"><button type="submit" className="wc-btn wc-btn-primary" disabled={busy||!reason.trim()}>确认限制</button></div></form></Card>
}
function ReportsPanel({revision,busy,run}:WorkProps){
 const [status,setStatus]=useState('pending'),[page,setPage]=useState(1),[review,setReview]=useState<ChatReport|null>(null),[decision,setDecision]=useState<'reviewed'|'dismissed'>('reviewed'),[note,setNote]=useState('');
 const state=usePaged(api.reports,{status,page,size:20},revision);
 return <><Card title="用户举报" icon={<Flag size={19}/>} sub="举报审核不会自动撤回消息或封禁访客，需明确操作。" action={<select className="wc-input" aria-label="举报状态" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="pending">待审核</option><option value="reviewed">已处理</option><option value="dismissed">已驳回</option><option value="all">全部</option></select>}>
 <Alert text={state.error}/>{state.loading?<Loading/>:!state.data?.items.length?<Empty text="当前没有举报"/>:<div className="cha-list">{state.data.items.map(r=><article className="cha-list-item" key={r.id}><div className="cha-row-head"><div><strong>{r.reporter?.nickname||'举报人'} → 消息 #{r.message_id}</strong><small>{r.room_title||'房间 #'+r.room_id} · {dateText(r.created_at)}</small></div><span className={'cha-badge '+(r.status==='pending'?'warn':'muted')}>{r.status==='pending'?'待审核':r.status==='reviewed'?'已处理':'已驳回'}</span></div><p className="cha-desc">举报原因：{r.reason}</p>{r.message&&<MessageText message={r.message}/>}<div className="cha-actions"><button className="wc-btn wc-btn-secondary" type="button" disabled={busy} onClick={()=>{setReview(r);setDecision('reviewed');setNote(r.review_note||'')}}>处理举报</button>{r.message&&!r.message.retracted_at&&<button type="button" disabled={busy} className="wc-btn wc-btn-secondary cha-danger" onClick={()=>{if(window.confirm('同时撤回被举报消息？'))void run('report-retract',()=>api.retract(r.message_id),'消息已撤回')}}>撤回消息</button>}</div></article>)}</div>}<Pager data={state.data} page={page} onPage={setPage}/></Card>
 {review&&<Card title={'审核举报 #'+review.id} icon={<Flag size={19}/>} action={<button className="wc-btn wc-btn-secondary" type="button" onClick={()=>setReview(null)}><X size={16}/>取消</button>}><form onSubmit={async e=>{e.preventDefault();if(await run('review',()=>api.review(review.id,decision,note),'举报审核已保存'))setReview(null)}}><label className="cha-field">审核结论<select aria-label="审核结论" className="wc-input" value={decision} onChange={e=>setDecision(e.target.value as 'reviewed'|'dismissed')}><option value="reviewed">已处理</option><option value="dismissed">驳回举报</option></select></label><label className="cha-field">审核备注<textarea aria-label="审核备注" className="wc-textarea" rows={3} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><div className="cha-actions"><button className="wc-btn wc-btn-primary" type="submit" disabled={busy}>保存审核结果</button></div></form></Card>}</>
}

function IntegrationPanel(props:ConfigProps){return <><RadioPanel {...props}/><MatrixPanel {...props}/></>}
function RadioPanel({settings,setSettings,rooms,busy,run}:ConfigProps){
 const [room,setRoom]=useState(''),[radio,setRadio]=useState<RadioStatus|null>(null),[error,setError]=useState('');
 const setting=<K extends keyof ChatSettings>(key:K,value:ChatSettings[K])=>{if(settings)setSettings({...settings,[key]:value})};
 useEffect(()=>{if(!room){setRadio(null);return}const c=new AbortController();const pull=()=>void api.radio(Number(room),c.signal).then(v=>{if(!c.signal.aborted){setRadio(v);setError('')}}).catch(e=>{if(!c.signal.aborted)setError(err(e))});pull();const timer=setInterval(pull,5000);return()=>{c.abort();clearInterval(timer)}},[room]);
 return <Card title="聊天室电台" icon={<Radio size={19}/>} sub="仅服务端许可的站内音源可以同步播放。无授权音源时不会伪造播放状态。">
 {settings&&<><Switch label="启用电台" value={settings.radio_enabled} onChange={v=>setting('radio_enabled',v)} disabled={busy}/><div className="cha-form-grid"><label className="cha-field">电台名称<input className="wc-input" maxLength={80} value={settings.radio_name||''} onChange={e=>setting('radio_name',e.target.value)}/></label><label className="cha-field">电台简介<input className="wc-input" maxLength={500} value={settings.radio_description||''} onChange={e=>setting('radio_description',e.target.value)}/></label></div><button type="button" className="wc-btn wc-btn-primary" disabled={busy} onClick={()=>void run('radio-settings',async()=>{setSettings(await api.saveSettings({radio_enabled:settings.radio_enabled,radio_name:settings.radio_name,radio_description:settings.radio_description}))},'电台配置已保存')}>保存电台设置</button></>}
 <label className="cha-field">电台房间<select aria-label="电台房间" className="wc-input" value={room} onChange={e=>{setRoom(e.target.value);setRadio(null);setError('')}}><option value="">请选择电台房间</option>{rooms.filter(r=>r.kind==='radio'&&r.is_active).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
 <Alert text={error}/>{room&&radio&&<div className="cha-radio-status"><div><strong>{radio.current?.track?.title||'当前没有可播放曲目'}</strong><small>{radio.enabled?(radio.paused?'已暂停':'电台已启用'):'电台未启用'} · 队列 {radio.queue?.length??0} 首</small></div><div className="cha-actions"><button className="wc-btn wc-btn-secondary" type="button" disabled={busy||!radio.enabled||!radio.current} onClick={()=>void run('radio',async()=>{setRadio(await api.radioControl(Number(room),radio.paused?'resume':'pause'))},radio.paused?'已恢复播放':'已暂停播放')}>{radio.paused?'继续':'暂停'}</button><button className="wc-btn wc-btn-secondary" type="button" disabled={busy||!radio.enabled||!radio.current} onClick={()=>void run('radio-next',async()=>{setRadio(await api.radioControl(Number(room),'skip'))},'已切换下一首')}>下一首</button></div></div>}
 </Card>
}
function MatrixPanel({rooms,busy,run}:WorkProps){
 const [status,setStatus]=useState<MatrixStatus|null>(null),[draft,setDraft]=useState<MatrixForm|null>(null),[error,setError]=useState(''),[consent,setConsent]=useState(false);
 const apply=(value:MatrixStatus)=>{setStatus(value);setDraft({enabled:value.enabled,homeserver:value.homeserver,bot_user_id:value.bot_user_id,room_mappings:value.room_mappings.map(x=>({...x})),allow_invite_rooms:!!value.allow_invite_rooms,trusted_relays:(value.trusted_relays??[]).map(x=>({...x})),site_origin:value.site_origin??""});setConsent(false)};
 const load=useCallback((signal?:AbortSignal)=>api.matrix(signal).then(v=>{if(!signal?.aborted){apply(v);setError('')}}).catch(e=>{if(!signal?.aborted)setError(err(e))}),[]);
 useEffect(()=>{const c=new AbortController();void load(c.signal);return()=>c.abort()},[load]);
 const edit=<K extends keyof MatrixForm>(key:K,value:MatrixForm[K])=>{setDraft(d=>d?{...d,[key]:value}:d);setConsent(false)};
 async function save(e:FormEvent){e.preventDefault();if(!draft||draft.enabled&&!consent)return;await run('matrix',async()=>apply(await api.saveMatrix(draft)),'互联配置已保存')}
 const labels:Record<string,string>={disabled:'关闭',misconfigured:'配置未就绪',connecting:'连接中',connected:'已连接',error:'连接错误',backoff:'等待重试'};
 return <Card title="Matrix 互联" icon={<Network size={19}/>} sub="独立互联桥接配置。访问令牌仅由部署环境提供，不在网页输入或展示。" action={<button className="wc-btn wc-btn-secondary" type="button" onClick={()=>void load()} disabled={busy}><RefreshCw size={15}/>读取状态</button>}>
 <Alert text={error}/>{status&&draft?<form onSubmit={save}><div className="cha-matrix-status"><span className={'cha-badge '+(status.state==='connected'?'good':'muted')}>{labels[status.state]||'未连接'}</span><span>访问令牌：{status.token_present?'已配置':'未配置'}</span><span>允许主机：{status.allowed_host?'匹配':'未就绪'}</span><span>最近同步：{dateText(status.last_sync_at)}</span><span>待发送：{status.pending??0}</span></div>{status.last_error&&<p className="cha-desc">状态提示：{status.last_error}</p>}
 <Switch label="启用 Matrix 互联" detail="仅在部署端配置允许的 HTTPS 主机和访问令牌后启用。" value={draft.enabled} onChange={v=>edit('enabled',v)}/>
 <div className="cha-form-grid"><label className="cha-field">Matrix 服务地址<input className="wc-input" type="url" placeholder="https://matrix.example.org" value={draft.homeserver||''} required={draft.enabled} onChange={e=>edit('homeserver',e.target.value)}/></label><label className="cha-field">机器人用户 ID<input className="wc-input" placeholder="@relay:example.org" value={draft.bot_user_id||''} required={draft.enabled} onChange={e=>edit('bot_user_id',e.target.value)}/></label></div>
 <Switch label="允许已邀请的互联房间" detail="仅当互联管理方明确允许本站公开展示时启用；加密房间仍禁止。" value={!!draft.allow_invite_rooms} onChange={v=>edit('allow_invite_rooms',v)}/>
 <label className="cha-field">本站公开 HTTPS 来源<input className="wc-input" type="url" placeholder="https://blog.example.org" value={draft.site_origin??''} onChange={e=>edit('site_origin',e.target.value)}/></label>
 <div className="cha-meta"><span>独立 Matrix 账号登录：{status.account_login_available?'已配置':'未配置'}</span></div>
 <div className="cha-mapping-head"><strong>可信转发账号</strong><button type="button" className="wc-btn wc-btn-secondary" disabled={(draft.trusted_relays?.length??0)>=32} onClick={()=>edit('trusted_relays',[...(draft.trusted_relays??[]),{sender:'',site:'',site_name:''}])}><Plus size={15}/>添加来源</button></div>
 {(draft.trusted_relays??[]).map((relay,index)=><div className="cha-form-grid" key={index}><label className="cha-field">完整 Matrix ID<input className="wc-input" required value={relay.sender} onChange={e=>edit('trusted_relays',(draft.trusted_relays??[]).map((r,i)=>i===index?{...r,sender:e.target.value}:r))}/></label><label className="cha-field">站点地址<input className="wc-input" type="url" required value={relay.site} onChange={e=>edit('trusted_relays',(draft.trusted_relays??[]).map((r,i)=>i===index?{...r,site:e.target.value}:r))}/></label><label className="cha-field">站点名称<input className="wc-input" required maxLength={80} value={relay.site_name} onChange={e=>edit('trusted_relays',(draft.trusted_relays??[]).map((r,i)=>i===index?{...r,site_name:e.target.value}:r))}/></label><button type="button" className="wc-btn wc-btn-secondary" aria-label={'移除来源 '+(index+1)} onClick={()=>edit('trusted_relays',(draft.trusted_relays??[]).filter((_,i)=>i!==index))}><X size={16}/>移除</button></div>)}
 <div className="cha-mapping-head"><strong>公开房间映射</strong><button type="button" className="wc-btn wc-btn-secondary" disabled={!rooms.some(r=>r.is_active&&r.is_public&&!draft.room_mappings.some(m=>m.room_id===r.id))} onClick={()=>{const r=rooms.find(room=>room.is_active&&room.is_public&&!draft.room_mappings.some(m=>m.room_id===room.id));if(r)edit('room_mappings',[...draft.room_mappings,{room_id:r.id,matrix_room_id:''}])}}><Plus size={15}/>添加映射</button></div>
 {draft.room_mappings.map((mapping,index)=><div className="cha-mapping" key={index}><select className="wc-input" aria-label={'本地房间 '+(index+1)} value={mapping.room_id} onChange={e=>edit('room_mappings',draft.room_mappings.map((m,i)=>i===index?{...m,room_id:Number(e.target.value)}:m))}>{rooms.filter(r=>r.is_public&&r.is_active||r.id===mapping.room_id).map(r=><option key={r.id} value={r.id}>{r.title}{!r.is_active||!r.is_public?'（不可启用）':''}</option>)}</select><input className="wc-input" aria-label={'Matrix 房间 ID '+(index+1)} placeholder="!room:example.org" value={mapping.matrix_room_id} required={draft.enabled} onChange={e=>edit('room_mappings',draft.room_mappings.map((m,i)=>i===index?{...m,matrix_room_id:e.target.value}:m))}/><button className="wc-btn wc-btn-secondary" type="button" aria-label={'移除映射 '+(index+1)} onClick={()=>edit('room_mappings',draft.room_mappings.filter((_,i)=>i!==index))}><X size={16}/></button></div>)}
 {draft.enabled&&<label className="cha-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>我确认已获授权加入非加密 Matrix 房间，并了解允许互联的消息会跨站传输；访客须明确同意后才会转发。</label>}
 <div className="cha-actions"><button type="submit" className="wc-btn wc-btn-primary" disabled={busy||(draft.enabled&&!consent)}><Check size={16}/>保存互联配置</button></div></form>:<Empty text={error?'互联服务暂不可用，未连接外站':'正在读取互联状态…'}/>}
 </Card>
}


