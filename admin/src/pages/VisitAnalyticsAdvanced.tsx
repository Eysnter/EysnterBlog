import {useEffect,useState,useRef} from 'react';
import {Plus,Trash2,ChevronUp,ChevronDown,Settings2} from 'lucide-react';
import {ConfirmModal} from '../components/Modal';
import {createVisitSite,updateVisitSite,readEventKeys,writeEventKeys,readVisitEvents,readVisitFunnels,createVisitFunnel,updateVisitFunnel,deleteVisitFunnel,readFunnelReport,readVisitPerformance,type VisitSite,type VisitFunnel,type FunnelStep,type FunnelReport,type VisitEvent,type VisitVitals} from '../services/visitAnalyticsApi';
import type {VisitAnalyticsDays} from '../utils/visitAnalyticsData';
const format=(n:number)=>Number.isFinite(n)?n.toLocaleString('zh-CN'):'—';
function useResource<T>(read:(signal:AbortSignal)=>Promise<T>,deps:readonly unknown[]){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState(false),[loading,setLoading]=useState(true),[version,setVersion]=useState(0);
 useEffect(()=>{const c=new AbortController();setData(null);setError(false);setLoading(true);read(c.signal).then(v=>{if(!c.signal.aborted)setData(v)}).catch(()=>{if(!c.signal.aborted)setError(true)}).finally(()=>{if(!c.signal.aborted)setLoading(false)});return()=>c.abort()},[...deps,version]);
 return {data,error,loading,reload:()=>setVersion(x=>x+1)};
}
function ResourceState({loading,error,retry,empty}:{loading:boolean;error:boolean;retry:()=>void;empty?:boolean}){
 if(loading)return <p className="vp-advanced-state" role="status">读取中…</p>;
 if(error)return <p className="vp-advanced-state vp-error-text" role="alert">读取失败。<button type="button" className="wc-btn wc-btn-secondary" onClick={retry}>重试</button></p>;
 if(empty)return <p className="vp-advanced-state">当前时段暂无记录。</p>;
 return null;
}
export function AnalyticsSiteManager({sites,current,onRefresh,disabled=false}:{sites:VisitSite[];current:number;onRefresh:()=>void;disabled?:boolean}){
 const selected=sites.find(s=>s.id===current);
 const [name,setName]=useState(''),[origin,setOrigin]=useState(''),[rename,setRename]=useState(selected?.name||'');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState<'create'|'rename'|'toggle'|null>(null);
 const lock=useRef(false);
 useEffect(()=>{setRename(selected?.name||'');setError('');setConfirm(null)},[current,selected?.name]);
 function validOrigin(){try{const u=new URL(origin.trim());return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash}catch{return false}}
 async function apply(){
  if(disabled||lock.current||!confirm)return;lock.current=true;setBusy(true);setError('');const action=confirm;setConfirm(null);
  try{if(action==='create'){await createVisitSite({name:name.trim(),origin:new URL(origin.trim()).origin});setName('');setOrigin('')}
   else if(selected)await updateVisitSite(current,action==='rename'?{name:rename.trim()}:{active:!selected.active});
   onRefresh();
  }catch{setError('操作未完成，请检查名称、站点授权来源或当前权限。')}
  finally{lock.current=false;setBusy(false)}
 }
 return <section className="vp-card vp-management" aria-label="站点管理">
  <header><h2><Settings2 size={17}/> 统计站点</h2><p>每个站点数据独立。仅部署配置明确允许的 HTTPS 来源可以加入，新增站点不会自动采集数据。</p></header>
  <div className="vp-table-scroll"><table><thead><tr><th>站点</th><th>来源</th><th>状态</th></tr></thead><tbody>{sites.map(site=><tr key={site.id}><th scope="row">{site.name}{site.id===current?'（当前）':''}</th><td>{site.origin}</td><td>{!site.active?'停用':site.enabled?'采集启用':'未启用采集'}</td></tr>)}</tbody></table></div>
  {selected&&<div className="vp-form-row"><label>当前站点名称<input value={rename} className="wc-input" maxLength={80} onChange={e=>setRename(e.target.value)} disabled={disabled||busy}/></label><button type="button" className="wc-btn wc-btn-secondary" disabled={disabled||busy||!rename.trim()||rename.trim()===selected.name} onClick={()=>setConfirm('rename')}>修改名称</button><button type="button" className="wc-btn wc-btn-secondary" disabled={disabled||busy||selected.id===1} onClick={()=>setConfirm('toggle')}>{selected.active?'停用站点':'恢复站点'}</button>{selected.id===1&&<small>默认站点来源与激活状态不可修改。</small>}</div>}
  <div className="vp-form-row"><label>新站点名称<input className="wc-input" maxLength={80} value={name} onChange={e=>setName(e.target.value)} disabled={disabled||busy}/></label><label>HTTPS 来源<input className="wc-input" placeholder="https://example.invalid" value={origin} onChange={e=>setOrigin(e.target.value)} disabled={disabled||busy}/></label><button className="wc-btn wc-btn-primary" type="button" disabled={disabled||busy||!name.trim()||!validOrigin()} onClick={()=>setConfirm('create')}><Plus size={15}/> 添加站点</button></div>
  {disabled&&<p className="vp-note">请先保存或取消当前站点尚未生效的统计设置。</p>}
  {error&&<p role="alert" className="vp-error-text">{error}</p>}
  <ConfirmModal isOpen={confirm!==null} title="确认站点设置" message={confirm==='create'?'确认添加站点？默认关闭采集，实际来源必须经服务器授权。':confirm==='rename'?'确认修改当前站点名称？':'确认变更当前站点激活状态？不删除统计数据。'} confirmText="确认保存" onCancel={()=>setConfirm(null)} onConfirm={()=>void apply()}/>
 </section>
}
const eventKeyValid=(key:string)=>/^[a-z][a-z0-9_-]{0,39}$/.test(key);
const parseKeys=(value:string)=>[...new Set(value.split(/[\s,，]+/).map(k=>k.trim()).filter(Boolean))];
const pathValid=(key:string)=>key.length<=180&&/^\/(?:[a-z0-9-]+\/){0,3}$/.test(key);
const emptyFunnel=()=>({name:'',steps:[{kind:'path' as const,key:'/'},{kind:'path' as const,key:''}]});
export function AnalyticsEventsPanel({siteId,days,enabled}:{siteId:number;days:VisitAnalyticsDays;enabled:boolean}){
 const keys=useResource<string[]>(signal=>readEventKeys(siteId,signal),[siteId]);
 const events=useResource<VisitEvent[]>(signal=>readVisitEvents(siteId,days,signal),[siteId,days]);
 const funnels=useResource<VisitFunnel[]>(signal=>readVisitFunnels(siteId,signal),[siteId]);
 const [keyDraft,setKeyDraft]=useState('');
 const [draft,setDraft]=useState<Omit<VisitFunnel,'id'>>(emptyFunnel);
 const [editId,setEditId]=useState<number|null>(null);
 const [reportId,setReportId]=useState<number|null>(null);
 const [deleteId,setDeleteId]=useState<number|null>(null);
 const [confirm,setConfirm]=useState<'keys'|'funnel'|'delete'|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 const report=useResource<FunnelReport|null>(signal=>reportId===null?Promise.resolve(null):readFunnelReport(siteId,reportId,days,signal),[siteId,reportId,days]);
 useEffect(()=>{if(keys.data)setKeyDraft(keys.data.join('\n'))},[keys.data]);
 useEffect(()=>{setDraft(emptyFunnel());setEditId(null);setReportId(null);setDeleteId(null);setError('')},[siteId]);
 const parsed=parseKeys(keyDraft),validKeys=parsed.length<=32&&parsed.every(eventKeyValid);
 const allowed=keys.data||[];
 const validDraft=Boolean(draft.name.trim())&&draft.name.trim().length<=80&&draft.steps.length>=2&&draft.steps.length<=8&&draft.steps.every(step=>step.kind==='event'?allowed.includes(step.key):pathValid(step.key));
 const setStep=(index:number,patch:Partial<FunnelStep>)=>setDraft(d=>({...d,steps:d.steps.map((s,i)=>i===index?{...s,...patch}:s)}));
 const move=(index:number,delta:number)=>setDraft(d=>{const next=[...d.steps],target=index+delta;if(target<0||target>=next.length)return d;[next[index],next[target]]=[next[target],next[index]];return {...d,steps:next}});
 async function apply(){
  if(lock.current||!confirm)return;lock.current=true;setBusy(true);setError('');const action=confirm;setConfirm(null);
  try{
   if(action==='keys'){if(!validKeys)return;await writeEventKeys(siteId,parsed);keys.reload();events.reload()}
   else if(action==='funnel'){if(!validDraft)return;const f=editId===null?await createVisitFunnel(siteId,{name:draft.name.trim(),steps:draft.steps}):await updateVisitFunnel(siteId,editId,{name:draft.name.trim(),steps:draft.steps});setReportId(f.id);setDraft(emptyFunnel());setEditId(null);funnels.reload();report.reload()}
   else if(deleteId!==null){await deleteVisitFunnel(siteId,deleteId);if(reportId===deleteId)setReportId(null);if(editId===deleteId){setEditId(null);setDraft(emptyFunnel())}setDeleteId(null);funnels.reload()}
  }catch{setError('操作失败，请检查事件键、漏斗定义以及服务器权限。配置未自动重试。')}
  finally{setBusy(false);lock.current=false}
 }
 return <div className="vp-advanced-grid">
  {!enabled&&<div className="vp-state-banner">采集当前关闭；可以配置未来使用的事件及漏斗，但不会自动启用统计。</div>}
  <section className="vp-card" aria-label="事件白名单"><header><h2>事件白名单</h2><p>只记录预先允许的事件键，不上传任意点击文字、表单内容或访客标识。每行一个键。</p></header>
   <ResourceState loading={keys.loading} error={keys.error} retry={keys.reload}/>
   {keys.data&&<><label className="vp-control-label">允许的事件键<textarea className="wc-input vp-key-input" value={keyDraft} maxLength={4000} disabled={busy} placeholder="article_read&#10;download_click" onChange={e=>setKeyDraft(e.target.value)}/></label><div className="vp-form-row"><button type="button" className="wc-btn wc-btn-secondary" disabled={busy||parsed.includes('article_open')} onClick={()=>setKeyDraft(v=>[...parseKeys(v),'article_open'].join('\n'))}>文章卡片打开</button><button type="button" className="wc-btn wc-btn-secondary" disabled={busy||parsed.includes('copy_post_link')} onClick={()=>setKeyDraft(v=>[...parseKeys(v),'copy_post_link'].join('\n'))}>复制文章链接</button></div><p className="vp-note">示例事件仅在手动加入并保存白名单后启用。</p><div className="vp-form-row"><span className="vp-note">{parsed.length} 项；最多 32 项，每项 1–40 字符：小写字母开头，仅限小写字母、数字、下划线、短横线</span><button className="wc-btn wc-btn-primary" disabled={busy||!validKeys||parsed.join('\n')===keys.data.join('\n')} onClick={()=>setConfirm('keys')}>保存事件白名单</button></div></>}
  </section>
  <section className="vp-card" aria-label="事件统计"><header><h2>事件统计</h2><p>按允许的事件键汇总触发次数及会话数。</p></header>
   <ResourceState loading={events.loading} error={events.error} retry={events.reload} empty={events.data?.length===0}/>
   {!!events.data?.length&&<div className="vp-table-scroll"><table><thead><tr><th>事件键</th><th>次数</th><th>会话</th></tr></thead><tbody>{events.data.map(e=><tr key={e.key}><th scope="row">{e.key}</th><td>{format(e.count)}</td><td>{format(e.sessions)}</td></tr>)}</tbody></table></div>}
  </section>
  <section className="vp-card vp-funnels" aria-label="漏斗配置"><header><h2>转化漏斗</h2><p>按匿名会话内的有序步骤统计，2–8 个经服务器确认的公开路径（以 / 结尾）或白名单事件。删除配置不删除访问数据。</p></header>
   <ResourceState loading={funnels.loading} error={funnels.error} retry={funnels.reload} empty={funnels.data?.length===0}/>
   {funnels.data?.map(f=><div className="vp-funnel-row" key={f.id}><button type="button" className="wc-btn wc-btn-ghost" aria-pressed={reportId===f.id} onClick={()=>setReportId(f.id)}>{f.name} · {f.steps.length} 步</button><button className="wc-btn wc-btn-secondary" disabled={busy} onClick={()=>{setEditId(f.id);setDraft({name:f.name,steps:f.steps.map(s=>({...s}))})}}>编辑漏斗</button><button className="wc-btn wc-btn-ghost" disabled={busy} aria-label={'删除漏斗 '+f.name} onClick={()=>{setDeleteId(f.id);setConfirm('delete')}}><Trash2 size={16}/></button></div>)}
   <div className="vp-funnel-editor"><h3>{editId===null?'新建漏斗':'编辑漏斗'}</h3><label className="vp-control-label">漏斗名称<input className="wc-input" maxLength={80} value={draft.name} onChange={e=>setDraft(d=>({...d,name:e.target.value}))}/></label>
   {draft.steps.map((step,index)=><div className="vp-funnel-step" key={index}><span>{index+1}</span><select aria-label={'步骤 '+(index+1)+' 类型'} className="wc-input" value={step.kind} onChange={e=>setStep(index,{kind:e.target.value as FunnelStep['kind'],key:''})}><option value="path">页面路径</option><option value="event">事件键</option></select>{step.kind==='path'?<input aria-label={'步骤 '+(index+1)+' 路径'} className="wc-input" maxLength={180} placeholder="/posts/article-1/" value={step.key} onChange={e=>setStep(index,{key:e.target.value})}/>:<select aria-label={'步骤 '+(index+1)+' 事件'} className="wc-input" value={step.key} onChange={e=>setStep(index,{key:e.target.value})}><option value="">选择白名单事件</option>{allowed.map(key=><option key={key}>{key}</option>)}</select>}<div className="vp-step-actions"><button type="button" className="wc-icon-btn" aria-label={'上移步骤 '+(index+1)} disabled={index===0} onClick={()=>move(index,-1)}><ChevronUp size={16}/></button><button type="button" className="wc-icon-btn" aria-label={'下移步骤 '+(index+1)} disabled={index===draft.steps.length-1} onClick={()=>move(index,1)}><ChevronDown size={16}/></button><button type="button" className="wc-icon-btn" aria-label={'删除步骤 '+(index+1)} disabled={draft.steps.length<=2} onClick={()=>setDraft(d=>({...d,steps:d.steps.filter((_,i)=>i!==index)}))}><Trash2 size={15}/></button></div></div>)}
   <div className="vp-form-row"><button type="button" className="wc-btn wc-btn-secondary" disabled={draft.steps.length>=8||busy} onClick={()=>setDraft(d=>({...d,steps:[...d.steps,{kind:'path',key:''}]}))}><Plus size={14}/> 添加步骤</button><button type="button" className="wc-btn wc-btn-primary" disabled={!validDraft||busy} onClick={()=>setConfirm('funnel')}>保存漏斗</button><button type="button" className="wc-btn wc-btn-ghost" disabled={busy} onClick={()=>{setEditId(null);setDraft(emptyFunnel())}}>清空编辑</button></div></div>
  </section>
  <section className="vp-card" aria-label="漏斗报告"><header><h2>漏斗报告</h2><p>选择漏斗，查看近 {days} 天各阶段完成会话数。</p></header>
   {reportId===null?<p className="vp-advanced-state">请选择一个已保存的漏斗。</p>:<ResourceState loading={report.loading} error={report.error} retry={report.reload}/>}
   {report.data&&<><p className="vp-conversion"><strong>{format(report.data.converted)}</strong> 完成会话 · <strong>{format(report.data.rate)}%</strong> 转化率</p>{report.data.steps.map((step,i)=><div className="vp-report-step" key={i}><span>{i+1}. {step.kind==='path'?'页面':'事件'}：{step.key}</span><strong>{format(step.count)}</strong><div className="vp-rank-track"><span style={{width:Math.min(100,Math.max(0,step.count/Math.max(1,report.data?.steps[0]?.count??0)*100))+'%'}}/></div></div>)}</>}
  </section>
  {error&&<p className="vp-error-text" role="alert">{error}</p>}
  <ConfirmModal isOpen={confirm!==null} title={confirm==='delete'?'删除漏斗配置':'确认保存配置'} message={confirm==='delete'?'确认删除该漏斗定义？已有访问数据不会被删除。':confirm==='keys'?'确认保存事件白名单？仅允许这些事件键进行统计。':'确认保存当前漏斗名称与步骤？'} confirmText={confirm==='delete'?'确认删除':'确认保存'} variant={confirm==='delete'?'danger':'warning'} onCancel={()=>setConfirm(null)} onConfirm={()=>void apply()}/>
 </div>
}
export function AnalyticsPerformancePanel({siteId,days,enabled}:{siteId:number;days:VisitAnalyticsDays;enabled:boolean}){
 const metrics=useResource<VisitVitals[]>(signal=>enabled?readVisitPerformance(siteId,days,signal):Promise.resolve([]),[siteId,days,enabled]);
 return <section className="vp-card" aria-label="性能统计"><header><h2>性能指标</h2><p>单独自愿开启的浏览器性能采样。P50 为中位数，P75 是 75% 样本不超过的值。</p></header>
 {!enabled?<p className="vp-advanced-state">性能采样未启用。可在站点管理中明确开启。</p>:<ResourceState loading={metrics.loading} error={metrics.error} retry={metrics.reload} empty={metrics.data?.length===0}/>}
 {enabled&&!!metrics.data?.length&&<div className="vp-table-scroll"><table><thead><tr><th>指标</th><th>样本数</th><th>P50</th><th>P75</th></tr></thead><tbody>{metrics.data.map(m=>{const unit=m.key==='CLS'?'':' ms',value=(v:number|null)=>v===null?'—':format(v)+unit;return <tr key={m.key}><th scope="row">{m.key}</th><td>{format(m.count)}</td><td>{m.count>0?value(m.p50):'—'}</td><td>{m.count>0?value(m.p75):'—'}</td></tr>})}</tbody></table></div>}
 </section>
}
