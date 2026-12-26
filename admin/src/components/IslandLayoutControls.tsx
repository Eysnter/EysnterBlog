import { useId, type Dispatch, type SetStateAction } from 'react';
import type { AppearanceSettings, IslandThemeSettings } from '../pages/Appearance';
import { InspectorDefault } from './InspectorDefaults';
import { StyleChoices } from './StyleChoices';
import { IslandArticleCardControls } from './IslandArticleCardControls';

type Props={settings:AppearanceSettings;setSettings:Dispatch<SetStateAction<AppearanceSettings>>};
function useIsland({settings,setSettings}:Props){
 const island=settings.island;
 const update=<K extends keyof IslandThemeSettings>(key:K,value:IslandThemeSettings[K])=>setSettings(p=>({...p,island:{...p.island,[key]:value}}));
 return {island,update};
}
function Slider({field,label,min,max,value,onChange,step=1,unit='px'}:{field:keyof IslandThemeSettings;label:string;min:number;max:number;value:number;onChange:(n:number)=>void;step?:number;unit?:string}){
 const id=useId();return <div className="ws-ctx-range"><div><label htmlFor={id}>{label}</label><output>{value}{unit}</output></div><input type="range" id={id} min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.currentTarget.value))}/><InspectorDefault path={'island.'+field} label={label} unit={unit}/></div>;
}
export function IslandLayoutControls(props:Props){
 const {island:i,update}=useIsland(props);
 return <div className="ws-ctx-controls">
 <h5>海岛布局</h5>
 <label className="ws-field"><span>启用侧栏</span><input type="checkbox" checked={i.sidebarEnable} onChange={e=>update('sidebarEnable',e.currentTarget.checked)}/></label><InspectorDefault path="island.sidebarEnable" label="启用侧栏"/>
 {i.sidebarEnable&&<><StyleChoices kind="island-sidebar-layout" label="侧栏布局" options={[{value:'dual',label:'双侧栏'},{value:'single',label:'单侧栏'}]} value={i.sidebarArrangement} onChange={v=>update('sidebarArrangement',v)}/><InspectorDefault path="island.sidebarArrangement" label="侧栏布局"/>
 {i.sidebarArrangement==='single'&&<><StyleChoices kind="island-sidebar-side" label="侧栏位置" options={[{value:'left',label:'左侧'},{value:'right',label:'右侧'}]} value={i.sidebarSide} onChange={v=>update('sidebarSide',v)}/><InspectorDefault path="island.sidebarSide" label="侧栏位置"/></>}
 <Slider field="pageWidthDual" label="双侧栏页面宽度" min={1080} max={1920} step={20} value={i.pageWidthDual} onChange={v=>update('pageWidthDual',v)}/>
 <Slider field="pageWidthSingle" label="单侧栏页面宽度" min={840} max={1680} step={20} value={i.pageWidthSingle} onChange={v=>update('pageWidthSingle',v)}/>
 <Slider field="sidebarLeftWidth" label="左栏宽度" min={200} max={360} value={i.sidebarLeftWidth} onChange={v=>update('sidebarLeftWidth',v)}/>
 <Slider field="sidebarRightWidth" label="右栏宽度" min={200} max={360} value={i.sidebarRightWidth} onChange={v=>update('sidebarRightWidth',v)}/>
 </>}
 <Slider field="pageWidthSolo" label="无侧栏页面宽度" min={640} max={1440} step={20} value={i.pageWidthSolo} onChange={v=>update('pageWidthSolo',v)}/>
 <Slider field="columnGap" label="栏间距" min={8} max={40} value={i.columnGap} onChange={v=>update('columnGap',v)}/>
 </div>;
}
export function IslandCoverControl(props:Props){
 const {island:i,update}=useIsland(props);
 return <><h5>封面显示</h5><StyleChoices kind="island-cover-display" label="列表与正文封面" options={[{value:'follow',label:'跟随文章'},{value:'show',label:'显示'},{value:'hide',label:'隐藏'}]} value={i.globalCoverDisplay} onChange={v=>update('globalCoverDisplay',v)}/><InspectorDefault path="island.globalCoverDisplay" label="封面显示"/></>;
}
export function IslandFeedControls(props:Props){
 const {island:i,update}=useIsland(props);
 return <div className="ws-ctx-controls"><h5>文章卡片</h5><StyleChoices kind="island-post-list" label="文章列表布局" options={[{value:'grid',label:'双栏'},{value:'list',label:'单栏'},{value:'list-right',label:'封面在右'}]} value={i.listMode} onChange={v=>update('listMode',v)}/><InspectorDefault path="island.listMode" label="文章列表布局"/>
 <Slider field="pageSize" label="每页文章数" min={1} max={30} value={i.pageSize} unit="篇" onChange={v=>update('pageSize',v)}/>
 <label className="ws-field"><span>分类导航</span><input type="checkbox" checked={i.showCategoryBar} onChange={e=>update('showCategoryBar',e.currentTarget.checked)}/></label><InspectorDefault path="island.showCategoryBar" label="分类导航"/>
 <IslandCoverControl {...props}/>
 <IslandArticleCardControls/>
 </div>;
}
export function IslandArticleWidthControl(props:Props){
 const {island:i,update}=useIsland(props);
 return <div className="ws-ctx-controls"><label className="ws-field"><span>正文跟随主栏宽度</span><input type="checkbox" checked={!i.articleMaxWidth} onChange={e=>update('articleMaxWidth',e.currentTarget.checked?0:820)}/></label><InspectorDefault path="island.articleMaxWidth" label="正文宽度"/>
 {!!i.articleMaxWidth&&<Slider field="articleMaxWidth" label="正文最大宽度" min={400} max={1400} step={20} value={i.articleMaxWidth} onChange={v=>update('articleMaxWidth',v)}/>}
 <IslandCoverControl {...props}/>

 </div>;
}