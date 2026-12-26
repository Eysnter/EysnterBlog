import { useId } from 'react';
import type { IslandArticleCardSettings } from '../utils/islandArticleCardSettings';
import { InspectorDefault, InspectorSwitchField, useInspectorDefaults, resetInspectorFields, islandArticleCardDefaultPaths } from './InspectorDefaults';
import { StyleChoices } from './StyleChoices';

const META_OPTIONS=[
 {value:'journal',label:'海岛手账'},
 {value:'icons',label:'标题下图标胶囊'},
 {value:'top-text',label:'标题下纯文字'},
 {value:'bottom-text',label:'沉底纯文字'},
] as const;
const DENSITY_OPTIONS=[{value:'auto',label:'宽屏自适配'},{value:'compact',label:'紧凑'},{value:'comfortable',label:'舒展'}] as const;
const FIT_OPTIONS=[{value:'cover',label:'填充裁切'},{value:'contain',label:'完整显示'}] as const;
const RATIO_OPTIONS=[{value:'auto',label:'跟随布局'},{value:'16:9',label:'16:9 横图'},{value:'3:2',label:'3:2 横图'},{value:'4:3',label:'4:3 经典'},{value:'1:1',label:'1:1 方图'}] as const;
function SelectField<T extends string>({path,label,options,value,onChange}:{path:string;label:string;options:readonly {value:T;label:string}[];value:T;onChange:(value:T)=>void}){
 return <><label className="ws-field"><span>{label}</span><select value={value} onChange={e=>onChange(e.currentTarget.value as T)}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label><InspectorDefault path={path} label={label} choices={options}/></>;
}
function RangeField({path,label,min,max,step=1,value,onChange,unit=''}:{path:string;label:string;min:number;max:number;step?:number;value:number;onChange:(n:number)=>void;unit?:string}){
 const id=useId();
 return <div className="ws-ctx-range"><div><label htmlFor={id}>{label}</label><output>{value}{unit}</output></div><input type="range" id={id} min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.currentTarget.value))}/><InspectorDefault path={path} label={label} unit={unit}/></div>;
}
/** Card-specific controls, shared by the feed settings and selected native card. */
export function IslandArticleCardControls({selectedCard=false}:{selectedCard?:boolean}){
 const ctx=useInspectorDefaults();
 if(!ctx)return null;
 const i=ctx.current.island;
 const update=<K extends keyof IslandArticleCardSettings>(key:K,value:IslandArticleCardSettings[K])=>ctx.setSettings(p=>({...p,island:{...p.island,[key]:value}}));
 const toggles=[['postCardShowDate','日期'],['postCardShowCategory','分类'],['postCardShowTags','标签'],['postCardShowStats','字数、时长、浏览量']] as const;
 return <section className="ws-ctx-controls" data-island-article-card-controls>
   <h5>文章卡片样式</h5>
   {selectedCard&&<><small>所有海岛文章卡片共用以下设置。</small>
     <StyleChoices kind="island-post-list" label="文章列表布局" options={[{value:'grid',label:'双栏'},{value:'list',label:'单栏'},{value:'list-right',label:'封面在右'}]} value={i.listMode} onChange={v=>ctx.setSettings(p=>({...p,island:{...p.island,listMode:v}}))}/>
     <InspectorDefault path="island.listMode" label="文章列表布局"/>
   </>}
   <StyleChoices kind="island-post-meta" label="元信息样式" options={META_OPTIONS} value={i.postCardMetaStyle} onChange={v=>update('postCardMetaStyle',v)}/><InspectorDefault path="island.postCardMetaStyle" label="元信息样式" choices={META_OPTIONS}/>
   <SelectField path="island.postCardDensity" label="列表高度" options={DENSITY_OPTIONS} value={i.postCardDensity} onChange={v=>update('postCardDensity',v)}/>
   <SelectField path="island.postCardCoverFit" label="封面裁切" options={FIT_OPTIONS} value={i.postCardCoverFit} onChange={v=>update('postCardCoverFit',v)}/>
   <SelectField path="island.postCardCoverRatio" label="封面宽高比" options={RATIO_OPTIONS} value={i.postCardCoverRatio} onChange={v=>update('postCardCoverRatio',v)}/>
   {i.listMode==='list-right'&&<RangeField path="island.postCardCoverWidth" label="右侧封面宽度" min={25} max={50} value={i.postCardCoverWidth} onChange={v=>update('postCardCoverWidth',v)} unit="%"/>}
   {selectedCard&&<RangeField path="island.fonts.cardTitleSize" label="卡片标题字号" min={14} max={28} step={.5} value={i.fonts.cardTitleSize} onChange={v=>ctx.setSettings(p=>({...p,island:{...p.island,fonts:{...p.island.fonts,cardTitleSize:v}}}))} unit="px"/>}
   <RangeField path="island.postCardExcerptLines" label="摘要最多行数" min={1} max={6} value={i.postCardExcerptLines} onChange={v=>update('postCardExcerptLines',v)} unit="行"/>
   <h5>卡片内容</h5>
   <div className="ws-content-toggle-list" role="group" aria-label="卡片内容">{toggles.map(([key,label])=><InspectorSwitchField key={key} path={'island.'+key} label={label} checked={i[key]} onChange={checked=>update(key,checked)}/>)}</div>
   {i.postCardShowTags&&<RangeField path="island.postCardTagLimit" label="标签数量" min={0} max={12} value={i.postCardTagLimit} onChange={v=>update('postCardTagLimit',v)} unit="个"/>}
   {selectedCard&&<button type="button" className="ws-action ws-component-reset" onClick={async()=>{
     if(!ctx.confirm||!await ctx.confirm({title:'恢复海岛文章卡片默认样式？',message:'仅重置文章卡片样式及内容显示。其它组件、主题和单卡背景不变。',confirmText:'恢复默认'}))return;
     ctx.setSettings(p=>resetInspectorFields(p,ctx.factory,islandArticleCardDefaultPaths));
   }}>恢复文章卡片默认</button>}
 </section>;
}
