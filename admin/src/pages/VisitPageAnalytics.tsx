import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {Activity,BarChart3,Eye,Globe2,History,MousePointer2,RefreshCw,Settings2,ShieldCheck,Timer,Users} from 'lucide-react';
import {CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {readVisitSettings,readVisitSummary,writeVisitSettings,readVisitSites,readVisitOnline,type VisitSite} from '../services/visitAnalyticsApi';
import {formatVisitDuration,type VisitAnalyticsDays,type VisitBreakdown,type VisitSettings,type VisitSummary} from '../utils/visitAnalyticsData';
import {AnalyticsEventsPanel,AnalyticsPerformancePanel,AnalyticsSiteManager} from './VisitAnalyticsAdvanced';
import {ConfirmModal} from '../components/Modal';
import './VisitPageAnalytics.css';

const periods:VisitAnalyticsDays[]=[7,30,90];
type DashboardTab='overview'|'content'|'paths'|'events'|'geo'|'performance'|'sites';
const tabs:{key:DashboardTab;label:string}[]=[{key:'overview',label:'概览'},{key:'content',label:'内容'},{key:'paths',label:'行为路径'},{key:'events',label:'事件与漏斗'},{key:'geo',label:'地域'},{key:'performance',label:'性能'},{key:'sites',label:'站点管理'}];
const num=(value:number)=>new Intl.NumberFormat('zh-CN').format(value);
const names:Record<string,string>={direct:'直接访问',desktop:'桌面设备',mobile:'手机',tablet:'平板',unknown:'未知',other:'其他'};
const displayName=(name:string)=>names[name.toLowerCase()]||name||'未知';
function RankPanel({title,items,description}:{title:string;items:VisitBreakdown[];description:string}){
 const [expanded,setExpanded]=useState(false);
 const sorted=[...items].sort((a,b)=>b.count-a.count);
 const max=Math.max(1,...sorted.map(x=>x.count));
 return <section className="vp-card vp-rank" aria-label={title}>
   <header><h2>{title}</h2><p>{description}</p></header>
   {!sorted.length?<div className="vp-rank-empty">当前时段暂无记录</div>:<ol className="vp-rank-list">{(expanded?sorted:sorted.slice(0,8)).map((item,i)=><li key={item.name+'-'+i}>
     <div className="vp-rank-label"><span title={displayName(item.name)}>{displayName(item.name)}</span><strong>{num(item.count)}</strong></div>
     <div className="vp-rank-track" aria-hidden="true"><span style={{width:(item.count/max*100)+'%'}}/></div>
   </li>)}</ol>}
   {sorted.length>8&&<button type="button" className="wc-btn wc-btn-ghost vp-rank-more" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}>{expanded?'收起':`查看全部（${sorted.length} 项）`}</button>}
 </section>;
}

export default function VisitPageAnalytics(){
 const [days,setDays]=useState<VisitAnalyticsDays>(7);
 const [tab,setTab]=useState<DashboardTab>('overview');
 const [sites,setSites]=useState<VisitSite[]>([]);
 const [siteError,setSiteError]=useState(false);
 const [siteVersion,setSiteVersion]=useState(0);
 const [siteId,setSiteId]=useState(1);
 const [nextSite,setNextSite]=useState<number|null>(null);
 const [onlineLive,setOnlineLive]=useState<{online:number;asOf:string}|null>(null);
 const [onlineError,setOnlineError]=useState(false);
 const [summary,setSummary]=useState<VisitSummary|null>(null);
 const [summaryLoading,setSummaryLoading]=useState(true);
 const [summaryError,setSummaryError]=useState(false);
 const [reload,setReload]=useState(0);
 const [settingsReload,setSettingsReload]=useState(0);
 const [saved,setSaved]=useState<VisitSettings|null>(null);
 const [draft,setDraft]=useState<VisitSettings|null>(null);
 const [settingsError,setSettingsError]=useState(false);
 const [saving,setSaving]=useState(false);
 const [confirm,setConfirm]=useState(false);
 const saveLock=useRef(false);
 const [savedNotice,setSavedNotice]=useState('');
 const pending=!!saved&&!!draft&&(saved.enabled!==draft.enabled||saved.publicEnabled!==draft.publicEnabled||saved.performanceEnabled!==draft.performanceEnabled||saved.articlePublicEnabled!==draft.articlePublicEnabled||saved.dashboardEnabled!==draft.dashboardEnabled);
 useEffect(()=>{const c=new AbortController();setSiteError(false);readVisitSites(c.signal).then(value=>{if(!c.signal.aborted)setSites(value)}).catch(()=>{if(!c.signal.aborted)setSiteError(true)});return()=>c.abort()},[siteVersion]);
 function switchSite(id:number){setNextSite(null);setSummary(null);setSaved(null);setDraft(null);setSavedNotice('');setSiteId(id)}
 function requestSite(id:number){if(id===siteId)return;if(pending)setNextSite(id);else switchSite(id)}
 useEffect(()=>{
  const controller=new AbortController();
  setSummary(null);setSummaryLoading(true);setSummaryError(false);
  readVisitSummary(days,controller.signal,siteId).then(data=>{if(!controller.signal.aborted)setSummary(data)}).catch(()=>{if(!controller.signal.aborted)setSummaryError(true)}).finally(()=>{if(!controller.signal.aborted)setSummaryLoading(false)});
  return()=>controller.abort();
 },[days,reload,siteId]);
 useEffect(()=>{
  const controller=new AbortController();
  setSettingsError(false);
  readVisitSettings(controller.signal,siteId).then(data=>{if(!controller.signal.aborted){setSaved(data);setDraft(siteId!==1&&data.articlePublicEnabled!==undefined?{...data,articlePublicEnabled:false}:data)}}).catch(()=>{if(!controller.signal.aborted)setSettingsError(true)});
  return()=>controller.abort();
 },[settingsReload,siteId]);
 async function save(){
  if(!draft||!pending||saveLock.current)return;
  saveLock.current=true;setConfirm(false);setSaving(true);setSavedNotice('');setSettingsError(false);
  try{const result=await writeVisitSettings(siteId!==1&&draft.articlePublicEnabled!==undefined?{...draft,articlePublicEnabled:false}:draft,siteId);setSaved(result);setDraft(result);setSavedNotice('设置已保存');setReload(x=>x+1);setSiteVersion(x=>x+1)}
  catch{setSettingsError(true);setSavedNotice('保存失败，草稿设置未清除。')}
  finally{saveLock.current=false;setSaving(false)}
 }
 const hasActivity=!!summary&&(summary.pageviews>0||summary.visitors>0||summary.sessions>0);
 const chartData=summary?.trend??[];
 const showMetrics=!!summary&&(summary.enabled||hasActivity);
 const effectiveEnabled=!!saved?.enabled;
 useEffect(()=>{
  setOnlineLive(null);setOnlineError(false);
  if(tab!=='overview'||!effectiveEnabled)return;
  let timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined,closed=false;
  const stop=()=>{clearTimeout(timer);controller?.abort()};
  const check=async()=>{
   if(closed||document.visibilityState!=='visible')return;
   controller?.abort();const c=new AbortController();controller=c;
   try{const value=await readVisitOnline(siteId,c.signal);if(!c.signal.aborted&&!closed){setOnlineLive(value);setOnlineError(false)}}
   catch{if(!c.signal.aborted&&!closed)setOnlineError(true)}
   finally{if(!closed&&!c.signal.aborted&&document.visibilityState==='visible')timer=setTimeout(()=>void check(),30000)}
  };
  const visibility=()=>{stop();if(document.visibilityState==='visible')void check()};
  document.addEventListener('visibilitychange',visibility);void check();
  return()=>{closed=true;stop();document.removeEventListener('visibilitychange',visibility)};
 },[siteId,tab,effectiveEnabled]);
 const metrics=[
  {name:'浏览量 PV',icon:Eye,value:showMetrics&&summary?num(summary.pageviews):'—',note:'页面被浏览的次数'},
  {name:'访客 UV',icon:Users,value:showMetrics&&summary?num(summary.visitors):'—',note:'每日去重访客数之和（估算）'},
  {name:'会话数',icon:MousePointer2,value:showMetrics&&summary?num(summary.sessions):'—',note:'以 30 分钟无活动间隔划分'},
  {name:'平均停留时长',icon:Timer,value:showMetrics&&summary?formatVisitDuration(summary.averageDuration):'—',note:'按记录的会话时长统计'},
  {name:'实时在线',icon:Activity,value:effectiveEnabled&&onlineLive?num(onlineLive.online):showMetrics&&summary?.online!==undefined?num(summary.online):'—',note:effectiveEnabled&&onlineLive?'近 120 秒 · '+new Date(onlineLive.asOf).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})+(onlineError?'（更新失败）':'更新'):'近 120 秒活跃访客（刷新时快照）'},
  {name:'跳出率',icon:BarChart3,value:showMetrics&&typeof summary?.bounceRate==='number'?summary.bounceRate.toFixed(1)+'%':'—',note:'仅已完成会话，不含进行中会话'}, 
 ];
 return <div className="wc-page vp-page">
  <header className="wc-page-header vp-header">
   <div className="wc-page-heading"><span className="wc-accent-bar"/><div><h1 className="wc-page-title">访客分析</h1><p className="wc-page-subtitle">真实页面访问统计 · Asia/Shanghai（北京时间）</p></div></div>
   <div className="vp-header-actions"><Link to="/visitors/requests" className="wc-btn wc-btn-secondary"><History size={15}/> 请求日志 / 运维</Link><button className="wc-btn wc-btn-secondary" type="button" disabled={summaryLoading} onClick={()=>setReload(x=>x+1)}><RefreshCw size={15}/> 刷新</button></div>
  </header>
  <div className="vp-scope-controls">
   <label className="vp-site-select">统计站点<select className="wc-input" aria-label="统计站点" value={siteId} disabled={saving||!sites.length} onChange={e=>requestSite(Number(e.target.value))}>{!sites.length?<option value={siteId}>默认站点</option>:sites.map(site=><option key={site.id} value={site.id}>{site.name}{!site.active?'（停用）':''}</option>)}</select></label>
   <div className="vp-period" role="group" aria-label="统计时段">{periods.map(period=><button className={period===days?'active':''} key={period} type="button" aria-pressed={period===days} onClick={()=>setDays(period)}>近{period}天</button>)}</div>
   <span className="vp-note">北京时间 · 自然日统计</span>
   <span className={`vp-state ${saved?.enabled?'enabled':''}`}>{saved?(saved.enabled?'采集启用':'未启用采集'):'设置待加载'}</span>
   {siteError&&<button type="button" className="wc-btn wc-btn-secondary" onClick={()=>setSiteVersion(x=>x+1)}>重试站点列表</button>}
  </div>
  <nav className="vp-tabs" aria-label="访客分析功能">{tabs.map(t=><button key={t.key} type="button" aria-current={tab===t.key?'page':undefined} className={tab===t.key?'active':''} onClick={()=>setTab(t.key)}>{t.label}</button>)}</nav>
  {tab==='sites'&&<>
  <section className="vp-card vp-settings" aria-label="页面访问统计设置">
   <div className="vp-settings-heading"><div><h2><Settings2 size={17}/> 统计设置</h2><p>默认关闭，仅在明确保存启用后开始记录。</p></div><span className={`vp-state ${saved?.enabled?'enabled':''}`} role="status">{saved?(saved.enabled?'已启用采集':'未启用采集'):'设置待加载'}</span></div>
   <div className="vp-settings-switches">
    <label className="vp-switch"><input type="checkbox" role="switch" checked={draft?.enabled??false} disabled={!draft||saving} onChange={e=>{const enabled=e.target.checked;setDraft(v=>v?{...v,enabled,publicEnabled:enabled&&v.publicEnabled,...(v.performanceEnabled!==undefined?{performanceEnabled:enabled&&v.performanceEnabled}:{}),...(v.articlePublicEnabled!==undefined?{articlePublicEnabled:enabled&&v.articlePublicEnabled}:{}),...(v.dashboardEnabled!==undefined?{dashboardEnabled:enabled&&v.dashboardEnabled}:{})}:v)}}/><span><strong>启用页面访问统计</strong><small>匿名聚合页面访问数据；关闭采集同时关闭公开展示，不删除历史记录。</small></span></label>
    <label className="vp-switch"><input type="checkbox" role="switch" checked={draft?.publicEnabled??false} disabled={!draft?.enabled||saving} onChange={e=>{const publicEnabled=e.target.checked;setDraft(v=>v?{...v,publicEnabled,...(v.articlePublicEnabled!==undefined?{articlePublicEnabled:publicEnabled&&v.articlePublicEnabled}:{}),...(v.dashboardEnabled!==undefined?{dashboardEnabled:publicEnabled&&v.dashboardEnabled}:{})}:v)}}/><span><strong>公开站点统计</strong><small>需先启用采集，允许聚合总量在公开网站展示。</small></span></label>
    <label className="vp-switch"><input type="checkbox" role="switch" checked={draft?.performanceEnabled??false} disabled={!draft?.enabled||draft.performanceEnabled===undefined||saving} onChange={e=>{const performanceEnabled=e.target.checked;setDraft(v=>v?{...v,performanceEnabled}:v)}}/><span><strong>启用性能采样</strong><small>单独选择采集 LCP、CLS、INP 等指标，默认关闭。</small></span></label>
    {siteId===1&&draft?.dashboardEnabled!==undefined&&<label className="vp-switch"><input type="checkbox" role="switch" checked={draft.dashboardEnabled} disabled={!draft.enabled||!draft.publicEnabled||saving} onChange={e=>setDraft(v=>v?{...v,dashboardEnabled:e.target.checked}:v)}/><span><strong>公开详细统计仪表盘</strong><small>允许展示聚合趋势及匿名分布；低样本维度不公开。默认关闭。</small></span></label>}
    {siteId===1&&draft?.articlePublicEnabled!==undefined&&<label className="vp-switch"><input type="checkbox" role="switch" checked={draft.articlePublicEnabled} disabled={!draft.enabled||!draft.publicEnabled||saving} onChange={e=>{const articlePublicEnabled=e.target.checked;setDraft(v=>v?{...v,articlePublicEnabled}:v)}}/><span><strong>公开文章阅读统计</strong><small>需开启公开站点统计；仅展示公开文章的聚合阅读量。</small></span></label>}
   </div>
   {siteId!==1&&<p className="vp-note">仅主博客的文章目录可以验证文章身份及公开状态；其他站点暂仅统计固定公开路径，不提供公开文章阅读量设置。</p>}
   <div className="vp-settings-footer">
    <span className="vp-settings-note" role="status">{pending?'尚未保存设置':savedNotice||'未保存的修改不会生效。'}</span>
    {settingsError&&!saved&&<button type="button" className="wc-btn wc-btn-secondary" onClick={()=>setSettingsReload(x=>x+1)}>重试设置</button>}
    {settingsError&&<span className="vp-error-text" role="alert">{saved?'设置保存失败，请重试。':'无法读取统计设置。'}</span>}
    <button type="button" className="wc-btn wc-btn-ghost" disabled={!pending||saving} onClick={()=>{setDraft(saved);setSavedNotice('');setSettingsError(false)}}>取消修改</button>
    <button type="button" className="wc-btn wc-btn-primary" disabled={!pending||saving} onClick={()=>setConfirm(true)}>{saving?'保存中…':'保存设置'}</button>
   </div>
  </section>
   <AnalyticsSiteManager key={siteId} sites={sites} current={siteId} disabled={pending||saving} onRefresh={()=>{setSiteVersion(x=>x+1);setSettingsReload(x=>x+1);setReload(x=>x+1)}}/>
  </>}
  {tab!=='sites'&&<>
  {summaryLoading&&<div className="vp-state-banner" role="status">正在读取近 {days} 天的数据…</div>}
  {summaryError&&<div className="vp-state-banner vp-error-text" role="alert">无法读取访问统计，不显示估算数据。 <button type="button" className="wc-btn wc-btn-secondary" onClick={()=>setReload(x=>x+1)}>重试</button></div>}
  {summary&&!summary.enabled&&<div className="vp-state-banner"><ShieldCheck size={19}/><div><strong>页面统计未启用</strong><p>当前不会采集新增页面访问。{hasActivity?'下方显示已有历史记录。':'关闭状态下不展示统计；历史记录不会因此被删除。'}</p></div></div>}
  {summary&&summary.enabled&&!hasActivity&&<div className="vp-state-banner"><BarChart3 size={19}/><div><strong>暂无页面访问记录</strong><p>采集已启用；开始收到真实访问后，统计将在所选时段中呈现。</p></div></div>}
  {tab==='overview'&&<><div className="vp-metrics" aria-label="访问指标">{metrics.map(({name,icon:Icon,value,note})=><section key={name} className="vp-card vp-metric"><div><span>{name}</span><Icon size={18}/></div><strong>{value}</strong><small>{note}</small></section>)}</div>
  {summary&&showMetrics&&<>
   <section className="vp-card vp-trend" aria-label="访问趋势"><header><div><h2><Activity size={17}/> 访问趋势</h2><p>最近 {days} 天，按北京时间自然日汇总</p></div><span>PV / UV / 会话数</span></header>
   {chartData.some(x=>x.pageviews||x.visitors||x.sessions)?<>
    <div className="vp-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{top:8,right:12,bottom:4,left:-10}}><CartesianGrid strokeDasharray="4 4" stroke="var(--hairline)"/><XAxis dataKey="date" minTickGap={26} tickFormatter={v=>String(v).slice(5).replace('-','/')} tick={{fontSize:11,fill:'var(--text-secondary)'}}/><YAxis allowDecimals={false} tick={{fontSize:11,fill:'var(--text-secondary)'}}/><Tooltip contentStyle={{borderRadius:12,background:'var(--bg-card)',border:'1px solid var(--border)',color:'var(--text-primary)'}}/><Line type="monotone" dataKey="pageviews" name="浏览量 PV" stroke="#688bdb" strokeWidth={2.5} dot={false} isAnimationActive={false}/><Line type="monotone" dataKey="visitors" name="访客 UV" stroke="#359d88" strokeWidth={2.5} dot={false} isAnimationActive={false}/><Line type="monotone" dataKey="sessions" name="会话数" stroke="#cc8b49" strokeWidth={2} dot={false} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>
    <div className="vp-chart-legend"><span><i style={{background:'#688bdb'}}/>浏览量 PV</span><span><i style={{background:'#359d88'}}/>访客 UV</span><span><i style={{background:'#cc8b49'}}/>会话数</span></div>
   </>:<div className="vp-empty-chart">当前时段没有可绘制的访问趋势。</div>}
   {chartData.length>0&&<details className="vp-data-details"><summary>查看每日统计数据</summary><div className="vp-table-scroll"><table><thead><tr><th>日期</th><th>PV</th><th>UV</th><th>会话数</th></tr></thead><tbody>{chartData.map(row=><tr key={row.date}><th scope="row">{row.date}</th><td>{num(row.pageviews)}</td><td>{num(row.visitors)}</td><td>{num(row.sessions)}</td></tr>)}</tbody></table></div></details>}
   </section>
   <div className="vp-rank-grid"><RankPanel key={'sources'+siteId+days} title="访问来源" items={summary.sources} description="直接访问或来源域名"/><RankPanel key={'devices'+siteId+days} title="设备分布" items={summary.devices} description="访问设备类型的记录次数"/><RankPanel key={'browsers'+siteId+days} title="浏览器分布" items={summary.browsers} description="浏览器类别的记录次数"/></div>
   <p className="vp-footnote"><Globe2 size={15}/> 访客指标为每天去重后的估算汇总，不代表跨日期去重人数。请求日志包含资源请求、爬虫等不同统计口径，请在运维视图单独查询。</p>
  </>}
  </>}
  {tab==='content'&&summary&&showMetrics&&<div className="vp-advanced-grid"><section className="vp-card" aria-label="文章阅读排行"><header><h2>文章阅读排行</h2><p>按页面访问量排序；独立阅读人数为每天去重访客合计，并非跨日期去重。</p></header>{siteId!==1?<p className="vp-advanced-state">仅主博客的原生文章目录可验证公开文章。此站点暂只统计固定公开路径，请查看热门页面。</p>:summary.articles===undefined?<p className="vp-advanced-state">当前接口未提供文章维度统计。</p>:summary.articles.length===0?<p className="vp-advanced-state">当前时段暂无文章阅读记录。</p>:<div className="vp-table-scroll"><table><thead><tr><th>文章</th><th>阅读量</th><th>独立阅读（估算）</th></tr></thead><tbody>{[...summary.articles].sort((a,b)=>b.pageviews-a.pageviews).map(a=><tr key={a.id}><th scope="row"><span title={a.path}>{a.title||a.path}</span></th><td>{num(a.pageviews)}</td><td>{num(a.visitors)}</td></tr>)}</tbody></table></div>}</section><RankPanel title="热门页面" items={summary.pages} description="按页面浏览次数排序"/></div>}
  {tab==='paths'&&summary&&showMetrics&&<><div className="vp-rank-grid">{summary.entries!==undefined?<RankPanel title="进入页面" items={summary.entries} description="会话进入页面次数"/>:<section className="vp-card">当前接口未提供进入页面数据。</section>}{summary.exits!==undefined?<RankPanel title="退出页面" items={summary.exits} description="会话退出页面次数"/>:<section className="vp-card">当前接口未提供退出页面数据。</section>}</div><section className="vp-card"><header><h2>页面路径转换</h2><p>只显示相邻页面的汇总转换次数，不包含访客轨迹、身份或明细记录。</p></header>{summary.pathTransitions===undefined?<p className="vp-advanced-state">当前接口未提供路径数据。</p>:summary.pathTransitions.length===0?<p className="vp-advanced-state">暂无转换记录。</p>:<div className="vp-table-scroll"><table><thead><tr><th>来源页面</th><th>下一页面</th><th>转换次数</th></tr></thead><tbody>{summary.pathTransitions.map((p,i)=><tr key={i}><th scope="row">{p.from}</th><td>{p.to}</td><td>{num(p.count)}</td></tr>)}</tbody></table></div>}</section></>}
  {tab==='events'&&<AnalyticsEventsPanel key={siteId} siteId={siteId} days={days} enabled={effectiveEnabled}/>}
  {tab==='geo'&&summary&&showMetrics&&<>{summary.geoAvailable===false?<div className="vp-state-banner">当前服务器没有可用的地理位置库，无法提供粗粒度地域统计；不会推测地域。</div>:<p className="vp-note">仅显示国家或省级汇总；未识别的数据保留为未知，不展示 IP、坐标或个人位置。{summary.geoAvailable===undefined?'当前接口未提供地理库状态。':''}</p>}<div className="vp-rank-grid">{summary.countries!==undefined&&<RankPanel title="国家或地区" items={summary.countries} description="粗粒度访问记录数"/>}{summary.provinces!==undefined&&<RankPanel title="省级地区" items={summary.provinces} description="粗粒度访问记录数"/>}{summary.countries===undefined&&summary.provinces===undefined&&<section className="vp-card">当前接口未提供地域统计。</section>}</div></>}
  {tab==='performance'&&<AnalyticsPerformancePanel key={siteId} siteId={siteId} days={days} enabled={!!saved?.performanceEnabled&&effectiveEnabled}/>}
  </>}
  <ConfirmModal isOpen={nextSite!==null} title="切换统计站点" message="当前站点有尚未保存的统计设置。确认丢弃这些修改，切换到其他站点？" confirmText="确认切换" onCancel={()=>setNextSite(null)} onConfirm={()=>nextSite!==null&&switchSite(nextSite)}/>
  <ConfirmModal isOpen={confirm} title="确认保存统计设置" message={`确认保存：页面采集 ${draft?.enabled?'启用':'关闭'}，公开统计 ${draft?.publicEnabled?'启用':'关闭'}，性能采样 ${draft?.performanceEnabled?'启用':'关闭'}。只有保存后设置才会生效。`} confirmText="确认保存" variant="warning" onConfirm={()=>void save()} onCancel={()=>setConfirm(false)}/>
 </div>
}
