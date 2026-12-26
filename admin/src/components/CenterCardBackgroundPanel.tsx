import {CENTER_CARD_CATALOG,centerCardBaseId,centerBackgroundSource,type CenterCardBackgrounds,type CenterCardMinHeights,type CenterCardSelectionId,type CenterCardId,type CenterCardKey,type CardBgPreset,type PageWidgetScope,type WidgetCardBg} from '../utils/pageWidgetsCatalog';
import WidgetCardBgEditor from './WidgetCardBgEditor';
import ArticleCardInstancePicker from './ArticleCardInstancePicker';
type Props={scope:PageWidgetScope; selected:CenterCardSelectionId|null; dark:boolean; backgrounds:CenterCardBackgrounds; heights:CenterCardMinHeights;onChangeHeight:(id:CenterCardSelectionId,height?:number)=>void;presets:CardBgPreset[]; onSelect:(id:CenterCardSelectionId|null)=>void;onDark:(dark:boolean)=>void;onChange:(id:CenterCardKey,bg?:WidgetCardBg,target?:'page'|'all')=>void;onPresets:(v:CardBgPreset[])=>void;repairCount?:number;onRepair?:()=>void};
export default function CenterCardBackgroundPanel({scope,selected,dark,backgrounds,heights,onChangeHeight,presets,onSelect,onDark,onChange,onPresets,repairCount=0,onRepair}:Props){
 const cards=CENTER_CARD_CATALOG.filter(c=>c.scope===scope);if(!cards.length)return null;
 const selectedBase=centerCardBaseId(selected),chosen=cards.find(c=>c.id===selectedBase),individual=!!chosen&&selected!==chosen.id;
 const key=chosen&&selected?(selected+(dark?':dark':'')) as CenterCardKey:undefined;
 const explicit=key?backgrounds[key]:undefined;
 const source=centerBackgroundSource(backgrounds,selected,dark);
 const bg=source?backgrounds[source]:undefined;
 const origin=source?.replace(/:dark$/,'')===chosen?.id?'同类卡片':'当前条目';
 const theme=source?.endsWith(':dark')?'深色':'浅色';
 return <div className="wbg-section ws-center-bg">
 {repairCount>0&&<div className="wbg-repair-note"><strong>{repairCount} 张侧栏卡片背景与主栏重复</strong><p className="wbg-note">仅恢复重复卡片背景，不影响布局或其他卡片。</p><button type="button" className="wbg-upload-btn" onClick={onRepair}>恢复重复背景</button></div>}
 <label className="wbg-select-field"><span>中央卡片背景</span><select aria-label="选择中央卡片" value={chosen?.id||''} onChange={e=>onSelect((e.target.value||null) as CenterCardId|null)}><option value="">点击预览或选择卡片类型</option>{cards.map(c=><option key={c.id} value={c.id}>{c.label.replace('（统一）','（同类默认）')}</option>)}</select></label>
 {scope==='home'&&(!chosen||chosen.id==='home-post-card')&&<ArticleCardInstancePicker selected={individual?selected:null} onSelect={onSelect}/>}
 {chosen&&key?<>{individual&&<div className="wbg-repair-note"><strong>仅此卡片</strong><p className="wbg-note">不影响同类其他卡片。</p><button type="button" className="wbg-reset-btn" onClick={()=>onSelect(chosen.id)}>编辑同类默认背景</button></div>}
 <div className="wbg-modes" role="group" aria-label="预览背景主题"><button type="button" className={!dark?'is-active':''} onClick={()=>onDark(false)}>浅色</button><button type="button" className={dark?'is-active':''} onClick={()=>onDark(true)}>深色</button></div>
 <p className="wbg-note" aria-live="polite">
   {source ? `当前使用${origin}的${theme}设置` : '当前使用组件原始样式'}
   {bg?.mode==='inherit' && '，底色跟随全局'}
   {bg?.mode==='default' && '，保留组件原始样式'}
   {dark&&!explicit&&'。修改后将单独保存深色设置'}
 </p>
 {selected&&<><label className="wbg-select-field"><span>{individual?'此条目':'此卡片类型'}最小高度（px）</span><input key={selected+":"+(heights[selected]??"auto")} type="number" min={80} max={1200} step={10} defaultValue={heights[selected]??""} placeholder={individual&&heights[chosen.id]?("继承 "+heights[chosen.id]+"px"):"自动 · 原尺寸"} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur()}}} onBlur={e=>{const raw=e.currentTarget.value;const value=raw===""?undefined:Math.max(80,Math.min(1200,Math.round(Number(raw))));if(value!==heights[selected])onChangeHeight(selected,value);else e.currentTarget.value=value===undefined?"":String(value)}}/></label>{heights[selected]!==undefined&&<button type="button" className="wbg-reset-btn" onClick={()=>onChangeHeight(selected,undefined)}>恢复自动高度</button>}</>}
 <WidgetCardBgEditor key={key} value={bg} dark={dark} central presets={presets} onPresets={onPresets} onChange={next=>onChange(key,next??(individual||dark?{mode:'default'}:undefined))}/>
 {(dark||individual)&&explicit&&<button type="button" className="wbg-reset-btn" onClick={()=>onChange(key,undefined)}>{individual?'恢复同类默认':'清除深色覆盖'}</button>}
 {!individual&&<details className="wbg-presets"><summary>批量应用（仅中央主栏）</summary><p className="wbg-note">仅主栏默认，不影响侧栏和单篇文章。</p><button type="button" className="wbg-upload-btn" disabled={!bg||bg.mode==='default'} onClick={()=>onChange(key,bg,'page')}>应用到本页主栏</button><button type="button" className="wbg-upload-btn" disabled={!bg||bg.mode==='default'} onClick={()=>onChange(key,bg,'all')}>应用到全站主栏</button></details>}
 <button type="button" className="wbg-reset-btn" onClick={()=>onSelect(null)}>返回主栏模块</button></>:<p className="wbg-note">选类型编辑默认；点击文章可单独设置。</p>}
 </div>;
}
