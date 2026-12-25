import {useState,type ReactNode,type DragEvent} from 'react';
import {Check,LockKeyhole,Plus,Search,X} from 'lucide-react';
import {PAGE_SCOPE_LIST,WIDGET_CATALOG,getAvailableWidgetsForScope,type CustomWidgetDef,type PageWidgetId,type PageWidgetScope} from '../utils/pageWidgetsCatalog';
import {CustomWidgetCreator} from './WidgetStudioExtras';

type Column='left'|'right';
type Filter='all'|'dedicated'|'global'|'added';
interface Props {
  id:string;onClose:()=>void;scope:PageWidgetScope;column:Column;onColumn:(col:Column)=>void;
  where:(id:PageWidgetId)=>Column|null;icon:(key:string,size?:number)=>ReactNode;
  onChoose:(id:PageWidgetId)=>void;onDragStart:(e:DragEvent,id:PageWidgetId)=>void;onDragEnd:()=>void;
  customWidgets?:CustomWidgetDef[];onCreateCustomWidget?:(def:CustomWidgetDef)=>void;
}
const filters:{id:Filter;name:string}[]=[{id:'all',name:'全部组件'},{id:'dedicated',name:'页面特色'},{id:'global',name:'通用组件'},{id:'added',name:'已添加'}];
const columns={left:'左栏',right:'右栏'};
export default function StudioLibrary({id,onClose,scope,column,onColumn,where,icon,onChoose,onDragStart,onDragEnd,customWidgets=[],onCreateCustomWidget}:Props){
  const [query,setQuery]=useState(''),[filter,setFilter]=useState<Filter>('all'),[more,setMore]=useState(false);
  const available=getAvailableWidgetsForScope(scope,customWidgets),ids=new Set(available.map(w=>w.id));
  const term=query.trim().toLocaleLowerCase();
  const matches=(w:typeof WIDGET_CATALOG[number])=>(w.name+' '+w.id+' '+w.categoryLabel+' '+w.desc).toLocaleLowerCase().includes(term);
  const applicable=available.filter(w=>filter==='all'||(filter==='added'?!!where(w.id):filter==='global'?w.category==='global':w.category!=='global'));
  const priority=(w:typeof WIDGET_CATALOG[number])=>w.category===scope?0:w.category==='global'?1:2;
  const visible=applicable.filter(matches).sort((a,b)=>priority(a)-priority(b));
  const elsewhere=(filter==='all'||filter==='dedicated')?WIDGET_CATALOG.filter(w=>!ids.has(w.id)&&matches(w)):[];
  const counts={all:WIDGET_CATALOG.length+customWidgets.length,dedicated:WIDGET_CATALOG.filter(w=>w.category!=='global').length,global:available.filter(w=>w.category==='global').length,added:available.filter(w=>where(w.id)).length};
  const expanded=!!term||more||elsewhere.length===1;
  return <aside id={id} className="ws-library ws-panel" aria-label="组件库面板"><header className="ws-drawer-title"><h4 tabIndex={-1}>组件库</h4><button type="button" className="ws-dismiss" aria-label="关闭组件库" onClick={onClose}><X size={16}/></button></header>
    <div className="ws-library-filters" role="group" aria-label="组件分类">{filters.map(f=><button type="button" key={f.id} aria-label={f.name} aria-pressed={filter===f.id} onClick={()=>{setFilter(f.id);setMore(false)}}>{f.name}<small>{counts[f.id]}</small></button>)}</div>
    <label className="ws-search"><Search size={13}/><input type="search" className="ws-library-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索组件" aria-label="搜索可用组件"/></label>
    <label className="ws-field">添加到栏位<select aria-label="添加到栏位" value={column} onChange={e=>onColumn(e.target.value as Column)}><option value="left">左栏</option><option value="right">右栏</option></select></label>
    {onCreateCustomWidget && <CustomWidgetCreator onCreate={onCreateCustomWidget} />}
    <div className="ws-shelf"><h5 className="ws-lib-count" aria-live="polite">{term?'搜索结果':filter==='added'?'本页已添加':'本页可用'} <small>{visible.length}</small></h5>
      {visible.map(m=>{const side=where(m.id);return <button type="button" key={m.id} className={'ws-swatch'+(side?' ws-added':'')} draggable={!side}
        onDragStart={e=>onDragStart(e,m.id)} onDragEnd={onDragEnd} data-library-widget={m.id} data-library-status={side?'added':'available'}
        aria-label={(side?'定位：':'添加：')+m.name} title={side?'已在'+columns[side]+'，点击定位':m.desc} onClick={()=>onChoose(m.id)}>
        <span className="ws-swatch-icon">{icon(m.iconKey,14)}</span><span>{m.name}{(m.category!=='global'||side)&&<small className="ws-added-location">{m.category!=='global'?m.categoryLabel:''}{side&&m.category!=='global'?' · ':''}{side?'已在'+columns[side]:''}</small>}</span>{side?<Check size={12}/>:<Plus size={12}/>}</button>})}
      {!visible.length&&<p className="ws-muted">{term?'本页没有匹配的可用组件':filter==='added'?'本页暂未添加组件':filter==='dedicated'?'没有匹配的页面特色组件。':'没有可用组件'}</p>}
      {elsewhere.length>0&&<div className="ws-elsewhere"><button type="button" className="ws-elsewhere-toggle" aria-expanded={expanded} disabled={!!term||elsewhere.length===1} onClick={()=>setMore(v=>!v)}>需要页面上下文 <small>{elsewhere.length}</small><span aria-hidden="true">{expanded?'▴':'▾'}</span></button>
        {expanded&&<ul>{elsewhere.map(m=><li key={m.id} data-unavailable-widget={m.id}><LockKeyhole size={12} aria-hidden="true"/><span>{m.name}<small>{m.categoryLabel} · 需要{m.onlyScopes?.map(s=>PAGE_SCOPE_LIST.find(p=>p.key===s)?.label??s).join('、')||'特定页面'}的当前内容</small></span></li>)}</ul>}</div>}
    </div>
  </aside>;
}
