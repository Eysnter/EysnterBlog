import {useEffect,useState,type ReactNode,type DragEvent} from 'react';
import {Check,LockKeyhole,Plus,Search,X} from 'lucide-react';
import {PAGE_SCOPE_LIST,WIDGET_CATALOG,getAvailableWidgetsForScope,type CustomWidgetDef,type PageWidgetScope} from '../utils/pageWidgetsCatalog';
import {ISLAND_CENTER_REGISTRY,islandCenterCatalog} from '../utils/islandCenterLayout';
import {CustomWidgetCreator} from './WidgetStudioExtras';
import './StudioLibrary.css';

type Column='left'|'right';
export type LibraryDestination=Column|'center';
type Filter='all'|'dedicated'|'global'|'center'|'added';
type Entry={id:string;name:string;desc:string;category:'global'|PageWidgetScope;categoryLabel:string;iconKey:string;onlyScopes?:readonly PageWidgetScope[];centralOnly?:boolean;central?:boolean;centerHere?:boolean;available:boolean};
interface Props {
  id:string;onClose:()=>void;scope:PageWidgetScope;column:Column;onColumn:(col:Column)=>void;
  where:(id:string)=>LibraryDestination|null;icon:(key:string,size?:number)=>ReactNode;
  isIsland?:boolean;active?:boolean;
  onChoose:(id:string,dest:LibraryDestination)=>void;onDragStart:(e:DragEvent,id:string,dest:LibraryDestination)=>void;onDragEnd:()=>void;
  customWidgets?:CustomWidgetDef[];onCreateCustomWidget?:(def:CustomWidgetDef)=>void;
}
const filters:{id:Filter;name:string}[]=[{id:'all',name:'全部组件'},{id:'dedicated',name:'页面特色'},{id:'global',name:'通用组件'},{id:'center',name:'中央组件'},{id:'added',name:'已添加'}];
const columns={left:'左栏',right:'右栏',center:'中央栏'};
const labels:Record<PageWidgetScope,string>={default:'全站默认',home:'源自主页',post:'源自文章页',friends:'源自友人账',circle:'源自朋友圈',music:'源自音乐馆',skills:'源自技能页',dashboard:'源自仪表盘'};
const icons:Record<PageWidgetScope,string>={default:'layers',home:'compass',post:'book-open',friends:'users',circle:'rss',music:'music',skills:'award',dashboard:'bar-chart'};
export default function StudioLibrary({id,onClose,scope,column,onColumn,where,icon,isIsland=false,active=true,onChoose,onDragStart,onDragEnd,customWidgets=[],onCreateCustomWidget}:Props){
  const [query,setQuery]=useState(''),[filter,setFilter]=useState<Filter>('all'),[more,setMore]=useState(false),[centralTarget,setCentralTarget]=useState(false);
  useEffect(()=>{if(!isIsland||!active){setCentralTarget(false);setFilter(v=>v==='center'?'all':v)}},[isIsland,active]);
  const available=getAvailableWidgetsForScope(scope,customWidgets,isIsland?'island-journal':'shirone'),availableIds=new Set(available.map(w=>w.id));
  const centers=isIsland?ISLAND_CENTER_REGISTRY:[],allowedCenters=new Set(islandCenterCatalog(scope).map(x=>x.id));
  // IDs shared by the compact and full variants represent one component, never two copies.
  const sideRows:Entry[]= [...WIDGET_CATALOG.filter(w=>isIsland||!w.islandOnly),...available.filter(x=>!WIDGET_CATALOG.some(y=>y.id===x.id))].map(w=>({...w,central:centers.some(x=>x.id===w.id),centerHere:isIsland&&allowedCenters.has(w.id),available:availableIds.has(w.id)}));
  const centralRows:Entry[]=centers.filter(c=>!sideRows.some(w=>w.id===c.id)).map(c=>{const origin=c.scopes[0];return {id:c.id,name:c.name,desc:'中央区域模块',category:origin,categoryLabel:labels[origin],iconKey:icons[origin],onlyScopes:c.scopes,centralOnly:true,central:true,centerHere:allowedCenters.has(c.id),available:allowedCenters.has(c.id)}});
  const all=[...sideRows,...centralRows],term=query.trim().toLocaleLowerCase();
  const matches=(w:Entry)=>(w.name+' '+w.id+' '+w.categoryLabel+' '+w.desc+(w.central?' 中央组件':'' )).toLocaleLowerCase().includes(term);
  const matchesFilter=(w:Entry,f:Filter)=>f==='all'||(f==='added'?!!where(w.id):f==='center'?!!w.central:f==='global'?w.category==='global':w.category!=='global');
  const isAvailable=(w:Entry)=>w.available&&((filter==='center'||centralTarget)?!!w.centerHere:true);
  const priority=(w:Entry)=>w.category===scope?0:w.category==='global'?1:2;
  const visible=all.filter(w=>matchesFilter(w,filter)&&isAvailable(w)&&matches(w)).sort((a,b)=>priority(a)-priority(b));
  const elsewhere=all.filter(w=>matchesFilter(w,filter)&&!isAvailable(w)&&matches(w)&&filter!=='added');
  const counts=Object.fromEntries(filters.map(f=>[f.id,all.filter(w=>matchesFilter(w,f.id)).length])) as Record<Filter,number>;
  const expanded=!!term||more||elsewhere.length===1;
  const destination=(w:Entry):LibraryDestination=>w.centralOnly||((filter==='center'||centralTarget)&&w.centerHere)?'center':column;
  const changeFilter=(value:Filter)=>{setFilter(value);setCentralTarget(value==='center');setMore(false)};
  return <aside id={id} className="ws-library ws-panel" aria-label="组件库面板"><header className="ws-drawer-title"><h4 tabIndex={-1}>组件库</h4><button type="button" className="ws-dismiss" aria-label="关闭组件库" onClick={onClose}><X size={16}/></button></header>
    <div className="ws-library-filters" role="group" aria-label="组件分类">{filters.filter(f=>f.id!=='center'||isIsland).map(f=><button type="button" key={f.id} aria-label={f.name} aria-pressed={filter===f.id} onClick={()=>changeFilter(f.id)}>{f.name}<small>{counts[f.id]}</small></button>)}</div>
    <label className="ws-search"><Search size={13}/><input type="search" className="ws-library-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索组件" aria-label="搜索可用组件"/></label>
    <label className="ws-field">添加到栏位<select aria-label="添加到栏位" value={isIsland&&centralTarget?'center':column} onChange={e=>{if(e.target.value==='center'){changeFilter('center')}else{setCentralTarget(false);if(filter==='center')setFilter('all');onColumn(e.target.value as Column)}}}><option value="left">左栏</option>{isIsland&&<option value="center">中央栏</option>}<option value="right">右栏</option></select></label>
    {onCreateCustomWidget&&!centralTarget && <CustomWidgetCreator onCreate={onCreateCustomWidget} />}
    <div className="ws-shelf"><h5 className="ws-lib-count" aria-live="polite">{term?'搜索结果':filter==='added'?'本页已添加':'本页可用'} <small>{visible.length}</small></h5>
      {visible.map(m=>{const side=where(m.id),dest=destination(m);return <button type="button" key={m.id} className={'ws-swatch'+(side?' ws-added':'')} draggable={!side}
        onDragStart={e=>onDragStart(e,m.id,dest)} onDragEnd={onDragEnd} data-library-widget={m.id} data-library-status={side?'added':'available'} data-library-origin={m.category} data-library-central={!!m.central}
        aria-label={(side?'定位：':'添加：')+m.name} title={side?'已在'+columns[side]+'，点击定位':m.centralOnly?'添加到中央栏':m.desc} onClick={()=>onChoose(m.id,dest)}>
        <span className="ws-swatch-icon" data-widget-origin={m.category}>{icon(m.iconKey,14)}</span><span>{m.name}{(m.category!=='global'||side||m.central)&&<small className="ws-added-location">{[m.category!=='global'?m.categoryLabel:'',m.centralOnly?'中央专用':m.centerHere?'可跨栏':'',side?'已在'+columns[side]:''].filter(Boolean).join(' · ')}</small>}</span>{side?<Check size={12}/>:<Plus size={12}/>}</button>})}
      {!visible.length&&<p className="ws-muted">{term?'无匹配组件':filter==='added'?'尚未添加组件':filter==='center'?'本页暂无中央组件':filter==='dedicated'?'无匹配特色组件':'没有可用组件'}</p>}
      {elsewhere.length>0&&<div className="ws-elsewhere"><button type="button" className="ws-elsewhere-toggle" aria-expanded={expanded} disabled={!!term||elsewhere.length===1} onClick={()=>setMore(v=>!v)}>其他页面可用 <small>{elsewhere.length}</small><span aria-hidden="true">{expanded?'▴':'▾'}</span></button>
        {expanded&&<ul>{elsewhere.map(m=><li key={m.id} data-unavailable-widget={m.id}><span className="ws-swatch-icon" data-widget-origin={m.category}>{icon(m.iconKey,14)}</span><span>{m.name}<small>{m.categoryLabel} · {m.central?'中央仅限':'需要'}{(m.central?centers.find(c=>c.id===m.id)?.scopes:m.onlyScopes)?.map(s=>PAGE_SCOPE_LIST.find(p=>p.key===s)?.label??s).join('、')||'特定页面'}</small></span><LockKeyhole size={12} aria-hidden="true"/></li>)}</ul>}</div>}
    </div>
  </aside>;
}