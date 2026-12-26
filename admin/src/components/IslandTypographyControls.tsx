import {useId,type Dispatch,type SetStateAction} from 'react';
import type {AppearanceSettings} from '../pages/Appearance';
import {InspectorDefault} from './InspectorDefaults';

type Option={value:string;label:string};
type Props={settings:AppearanceSettings;setSettings:Dispatch<SetStateAction<AppearanceSettings>>;context:'theme'|'article';scope?:string;options?:{cjk:readonly Option[];latin:readonly Option[]}};
type Fonts=AppearanceSettings['fonts'];
const mono=[{value:'default',label:'海岛原字体'},{value:'jetbrains-mono',label:'JetBrains Mono'},{value:'fira-code',label:'Fira Code'},{value:'system',label:'系统等宽'}];
const defaultFamilies=[{value:'default',label:'海岛原字体'},{value:'noto-sans-sc',label:'思源黑体'},{value:'cjkfonts-allseto',label:'全濑体'},{value:'zen-maru-gothic',label:'Zen Maru Gothic'}];
function FontRange({field,label,value,min,max,step,unit,onChange}:{field:keyof Fonts;label:string;value:number;min:number;max:number;step:number;unit:string;onChange:(v:number)=>void}){
 const id=useId();
 return <div className="ws-ctx-range"><div><label htmlFor={id}>{label}</label><output htmlFor={id}>{value}{unit}</output></div><input type="range" id={id} min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.currentTarget.value))}/><InspectorDefault path={'island.fonts.'+field} label={label} unit={unit}/></div>;
}
export function IslandTypographyControls({settings,setSettings,context,scope,options}:Props){
 const f=settings.island.fonts;
 const update=<K extends keyof Fonts>(key:K,val:Fonts[K])=>setSettings(p=>({...p,island:{...p.island,fonts:{...p.island.fonts,[key]:val}}}));
 const familyOptions=(items:readonly Option[])=>items.map(x=>x.value==='default'?{...x,label:'海岛原字体'}:x);
 const family=(key:'cjkPreset'|'latinPreset'|'monoPreset'|'headingPreset',label:string,items:readonly Option[])=>{
  const choices=familyOptions(items).filter(x=>x.value!=='custom');
  if(!choices.some(x=>x.value===f[key]))choices.push({value:f[key],label:f[key]==='custom'?'原自定义字体':f[key]});
  return <><label className="ws-field">{label}<select value={f[key]} onChange={e=>update(key,e.currentTarget.value)}>{choices.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label><InspectorDefault path={'island.fonts.'+key} label={label} choices={choices}/></>;
 };
 return <div className="ws-ctx-controls" data-island-typography={context==='theme'?'families':scope}>
  <h5>海岛独立排版</h5>
  {context==='theme'&&<>
   {family('cjkPreset','中文字体',options?.cjk??defaultFamilies)}
   {family('latinPreset','西文字体',options?.latin??defaultFamilies)}
   {family('monoPreset','代码字体',mono)}
   {family('headingPreset','标题字体',[{value:'inherit',label:'跟随正文字体'},...(options?.cjk??defaultFamilies)])}
  </>}
  {context==='article'&&scope==='home'&&<FontRange field="cardTitleSize" label="文章卡片标题字号" value={f.cardTitleSize} min={14} max={28} step={.5} unit="px" onChange={v=>update('cardTitleSize',v)}/>}
  {context==='article'&&scope==='post'&&<>
   <FontRange field="baseFontSize" label="正文字号" value={f.baseFontSize} min={12} max={22} step={.5} unit="px" onChange={v=>update('baseFontSize',v)}/>
   <FontRange field="articleLineHeight" label="正文行高" value={f.articleLineHeight} min={1.35} max={2.3} step={.05} unit="" onChange={v=>update('articleLineHeight',v)}/>
   <FontRange field="codeFontSize" label="代码字号" value={f.codeFontSize} min={11} max={20} step={1} unit="px" onChange={v=>update('codeFontSize',v)}/>
  </>}
  {context==='theme'&&<FontRange field="headingWeight" label="标题字重" value={f.headingWeight} min={500} max={900} step={100} unit="" onChange={v=>update('headingWeight',v)}/>}
 </div>;
}