import {useId, useState, useSyncExternalStore, type ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';
import type {StudioContext} from './StudioContextControls';
import type {PageWidgetScope} from '../utils/pageWidgetsCatalog';

const titles={
  palette:'色彩与明暗',wallpaper:'壁纸',texture:'纹理',banner:'顶部横幅与轮播',
  geometry:'容器与侧栏',cardDetails:'卡片与交互',feed:'文章列表与卡片',sides:'侧栏总开关与单双栏',
  entry:'文章入场动画',families:'字体',typeScale:'字号、字重与行高',contents:'文章目录',code:'代码高亮与行号',reading:'阅读增强与文末内容'
};
export type StudioGroup=keyof typeof titles;
export type StudioInspectorSection={key:string;title:string;content:ReactNode;summary?:ReactNode};
const narrowInspector=()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 700px)').matches;
const listenNarrow=(cb:()=>void)=>{const m=window.matchMedia('(max-width: 700px)');m.addEventListener('change',cb);return ()=>m.removeEventListener('change',cb)};
const memory=new Map<string,string|null>();
const cachePrefix='eysnter:studio-inspector:v1:';
const isContext=(key:string)=>/^(?:theme|page|article:(?:home|post)|widget:(?:default|home|post|friends|circle|music|skills|dashboard):[a-z][a-z0-9-]{0,40})$/.test(key);
function readOpen(key:string,sections:readonly StudioInspectorSection[],defaultOpen?:string){
 let value=memory.get(key);
 if(value===undefined&&isContext(key)){
  try{const stored=sessionStorage.getItem(cachePrefix+key);if(stored!==null)value=stored==='closed'?null:stored}catch{}
 }
 return value===null?null:sections.some(s=>s.key===value)?value:sections.some(s=>s.key===defaultOpen)?defaultOpen:null;
}
function saveOpen(key:string,value:string|null){
 memory.set(key,value);
 if(isContext(key)){try{sessionStorage.setItem(cachePrefix+key,value??'closed')}catch{}}
}
/** Only view state is remembered, never an appearance draft or saved preferences. */
export function StudioInspectorGroups({contextKey,sections,defaultOpen}:{contextKey:string;sections:readonly StudioInspectorSection[];defaultOpen?:string}){
 const base=useId();const [,refresh]=useState(0);
 const open=readOpen(contextKey,sections,defaultOpen);
 const topNavigation=useSyncExternalStore(listenNarrow,narrowInspector,()=>false) && sections.length>=3;
 if(!sections.length)return null;
 const trigger=(section:StudioInspectorSection,i:number)=>{
  const expanded=open===section.key,id=base+'-'+i;
  return <button key={"trigger:"+section.key} type="button" className="ws-setting-group-title" id={id+'-trigger'} aria-expanded={expanded} aria-controls={id}
    onClick={()=>{saveOpen(contextKey,expanded?null:section.key);refresh(n=>n+1)}}>
    <span>{section.title}</span>{!expanded&&section.summary&&<span className="ws-setting-group-summary" aria-hidden="true">{section.summary}</span>}<ChevronDown size={14} aria-hidden="true"/>
  </button>
 };
 const panel=(section:StudioInspectorSection,i:number)=>{
  const expanded=open===section.key,id=base+'-'+i;
  return <div key={"panel:"+section.key} id={id} role="region" aria-labelledby={id+'-trigger'} hidden={!expanded} className={expanded?"ws-setting-group-body":undefined} data-studio-settings-group={expanded?section.key:undefined}>{expanded&&section.content}</div>
 };
 return <div className="ws-complete-settings ws-inspector-groups" aria-label="分组设置">
 {topNavigation?<><div role="group" aria-label="选择属性分组" className="ws-setting-compact-nav">{sections.map(trigger)}</div>{sections.map(panel)}</>
 :sections.map((section,i)=><div className="ws-setting-group" key={section.key}>{trigger(section,i)}{panel(section,i)}</div>)}</div>;
}
export function studioLocalAsset(raw:string){try{const u=new URL(raw,location.origin);return u.origin===location.origin && /^\/(?:media\/assets|images|assets|_astro|fonts|api\/v1\/proxy\/oss)\//.test(u.pathname) && !u.search && !u.hash && !u.username && !u.password}catch{return false}}
/** Original export kept for compatibility; composed workbench contexts use StudioInspectorGroups. */
export default function StudioSettingsGroups({context,scope,renderGroup}:{context:StudioContext;scope:PageWidgetScope;renderGroup:(key:StudioGroup)=>ReactNode}){
 const keys:StudioGroup[]=context==='theme'?['palette','wallpaper','texture','families']:context==='page'?['geometry','cardDetails']:context==='article'&&scope==='post'?['contents','code','reading','entry']:context==='article'&&scope==='home'?['feed']:[];
 return <StudioInspectorGroups contextKey={context==='article'?'article:'+scope:context} sections={keys.map(key=>({key,title:titles[key],content:renderGroup(key)}))} defaultOpen={keys[0]}/>;
}