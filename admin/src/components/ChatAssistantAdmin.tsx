import {useEffect,useState} from 'react';
import {Bot,RefreshCw,Check,Send,X} from 'lucide-react';
import axios from 'axios';
import {API_BASE_URL,getAuthToken} from '../config/api';
import type {ChatRoom} from '../services/chatAdminApi';
import {requestError} from '../utils/requestError';

type Settings={enabled:boolean;allow_guests:boolean;name:string;instructions:string;provider:'glm'|'deepseek';model:string;room_ids:number[];daily_limit:number;max_tokens:number;revision:number;provider_available:boolean};
type Task={id:number;status:string;model:string;created_at:string;input_tokens:number|null;output_tokens:number|null;answer?:string};
type Ledger={items:Task[];daily_requests:number;input_tokens:number|null;output_tokens:number|null};
const base=API_BASE_URL+'/api/v1/chat-admin/assistant';
const headers=()=>({Authorization:'Bearer '+(getAuthToken()??'')});
const labels:Record<string,string>={running:'进行中',succeeded:'已完成',failed:'失败',cancelled:'已取消'};
export default function ChatAssistantAdmin({rooms}:{rooms:ChatRoom[]}){
 const [draft,setDraft]=useState<Settings|null>(null),[ledger,setLedger]=useState<Ledger|null>(null),[prompt,setPrompt]=useState(''),[answer,setAnswer]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 const refresh=async()=>{try{const [s,l]=await Promise.all([axios.get<Settings>(base+'/settings',{headers:headers()}),axios.get<Ledger>(base+'/tasks',{headers:headers()})]);setDraft(s.data);setLedger(l.data);setStatus('')}catch(e){setStatus(requestError(e).message||'读取失败')}};
 useEffect(()=>{void refresh()},[]);
 const edit=<K extends keyof Settings>(k:K,v:Settings[K])=>setDraft(old=>old?{...old,[k]:v}:old);
 const save=async()=>{if(!draft)return;const {provider_available:_,...payload}=draft;setBusy(true);try{const r=await axios.patch<Settings>(base+'/settings',payload,{headers:headers()});setDraft(r.data);setStatus('已保存助手设置')}catch(e){setStatus(requestError(e).message||'保存失败')}finally{setBusy(false)}};
 const preview=async()=>{if(!prompt.trim())return;setBusy(true);setAnswer('');try{const r=await axios.post<Task>(base+'/preview',{prompt:prompt.trim(),consent:true},{headers:headers()});setAnswer(r.data.answer||labels[r.data.status]||'没有回复');const usage=await axios.get<Ledger>(base+'/tasks',{headers:headers()});setLedger(usage.data)}catch(e){setStatus(requestError(e).message||'预览失败')}finally{setBusy(false)}};
 const cancel=async(id:number)=>{try{await axios.post(base+'/tasks/'+id+'/cancel',{}, {headers:headers()});await refresh()}catch(e){setStatus(requestError(e).message||'取消失败')}};
 return <section className="wc-card cha-card">
 <header className="cha-card-head"><div><span className="cha-card-icon"><Bot size={19}/></span><div><h2>聊天室 AI 助手</h2><p>可选独立助手，默认关闭；不自动读取或转发聊天历史。</p></div></div><button className="wc-btn wc-btn-secondary" type="button" onClick={()=>void refresh()}><RefreshCw size={15}/>刷新</button></header>
 <div className="cha-card-body">{status&&<p role="status">{status}</p>}{draft&&<form onSubmit={e=>{e.preventDefault();void save()}}>
 <div className="cha-meta"><span className={'cha-badge '+(draft.provider_available?'good':'muted')}>{draft.provider_available?'模型服务已配置':'模型服务未配置'}</span></div>
 <label className="cha-consent"><input type="checkbox" checked={draft.enabled} onChange={e=>edit('enabled',e.target.checked)}/>启用聊天室 AI 助手</label>
 <label className="cha-consent"><input type="checkbox" checked={draft.allow_guests} onChange={e=>edit('allow_guests',e.target.checked)}/>允许访客显式提问</label>
 <div className="cha-form-grid">
 <label className="cha-field">助手名称<input required maxLength={40} className="wc-input" value={draft.name} onChange={e=>edit('name',e.target.value)}/></label>
 <label className="cha-field">模型提供商<select className="wc-input" value={draft.provider} onChange={e=>{edit('provider',e.target.value as Settings['provider']);edit('model','')}}><option value="glm">GLM</option><option value="deepseek">DeepSeek</option></select></label>
 <label className="cha-field">模型标识（留空使用站点默认）<input maxLength={100} className="wc-input" value={draft.model} onChange={e=>edit('model',e.target.value)}/></label>
 <label className="cha-field">每天调用上限<input required type="number" min={1} max={100} className="wc-input" value={draft.daily_limit} onChange={e=>edit('daily_limit',Number(e.target.value))}/></label>
 <label className="cha-field">每次最大输出 Token<input required type="number" min={64} max={1000} className="wc-input" value={draft.max_tokens} onChange={e=>edit('max_tokens',Number(e.target.value))}/></label>
 </div>
 <label className="cha-field">助手人设及回复风格<textarea className="wc-input" rows={3} maxLength={2000} value={draft.instructions} onChange={e=>edit('instructions',e.target.value)}/></label>
 <strong>开放房间</strong>{rooms.filter(r=>r.is_active&&r.is_public).map(r=><label className="cha-consent" key={r.id}><input type="checkbox" checked={draft.room_ids.includes(r.id)} onChange={e=>edit('room_ids',e.target.checked?[...draft.room_ids,r.id]:draft.room_ids.filter(id=>id!==r.id))}/>{r.title}</label>)}
 <button className="wc-btn wc-btn-primary" type="submit" disabled={busy}><Check size={15}/>保存设置</button>
 </form>}
 <hr/><h3>站主试答</h3><p className="cha-desc">试答会实际调用已配置的模型，只有提交的这条问题会发送至所选模型服务商，不附带聊天室数据。答复保留 24 小时用于查看，之后不再显示。</p>
 <textarea aria-label="AI 试答" className="wc-input" rows={3} maxLength={1000} value={prompt} onChange={e=>setPrompt(e.target.value)} />
 <button className="wc-btn wc-btn-secondary" type="button" disabled={busy||!draft?.provider_available||!prompt.trim()} onClick={()=>void preview()}><Send size={15}/>同意并试答</button>
 {answer&&<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{answer}</p>}
 <hr/><h3>今日用量与任务</h3>{ledger&&<><div className="cha-meta"><span>{ledger.daily_requests} 次调用</span><span>输入 {ledger.input_tokens??'未知'} Token</span><span>输出 {ledger.output_tokens??'未知'} Token</span></div>
 <div className="cha-room-grid">{ledger.items.map(t=><article className="cha-room" key={t.id}><strong>#{t.id} · {labels[t.status]||t.status}</strong><p className="cha-desc">{t.model||'站点默认模型'} · {t.created_at}</p>{t.status==='running'&&<button type="button" className="wc-btn wc-btn-secondary" onClick={()=>void cancel(t.id)}><X size={15}/>取消</button>}</article>)}</div></>}
 </div></section>
}

