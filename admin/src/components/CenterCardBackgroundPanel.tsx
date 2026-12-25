import {CENTER_CARD_CATALOG,centerCardBaseId,type CenterCardBackgrounds,type CenterCardSelectionId,type CenterCardId,type CenterCardKey,type CardBgPreset,type PageWidgetScope,type WidgetCardBg} from '../utils/pageWidgetsCatalog';
import WidgetCardBgEditor from './WidgetCardBgEditor';
import ArticleCardInstancePicker from './ArticleCardInstancePicker';
type Props={scope:PageWidgetScope; selected:CenterCardSelectionId|null; dark:boolean; backgrounds:CenterCardBackgrounds; presets:CardBgPreset[]; onSelect:(id:CenterCardSelectionId|null)=>void;onDark:(dark:boolean)=>void;onChange:(id:CenterCardKey,bg?:WidgetCardBg,target?:'page'|'all')=>void;onPresets:(v:CardBgPreset[])=>void;repairCount?:number;onRepair?:()=>void};
export default function CenterCardBackgroundPanel({scope,selected,dark,backgrounds,presets,onSelect,onDark,onChange,onPresets,repairCount=0,onRepair}:Props){
 const cards=CENTER_CARD_CATALOG.filter(c=>c.scope===scope);if(!cards.length)return null;
 const selectedBase=centerCardBaseId(selected),chosen=cards.find(c=>c.id===selectedBase),individual=!!chosen&&selected!==chosen.id;
 const key=chosen&&selected?(selected+(dark?':dark':'')) as CenterCardKey:undefined;
 const explicit=key?backgrounds[key]:undefined;
 const bg=key&&chosen?explicit??(individual?backgrounds[selected!]:undefined)??(dark?backgrounds[chosen.id+':dark' as CenterCardKey]:undefined)??backgrounds[chosen.id]:undefined;
 return <div className="wbg-section ws-center-bg">
 {repairCount>0&&<div className="wbg-repair-note"><strong>检测到 {repairCount} 张左右栏卡片背景与主栏重复</strong><p className="wbg-note">如果这是误批量操作，只恢复这些卡片的默认背景，不影响布局或其他卡片。</p><button type="button" className="wbg-upload-btn" onClick={onRepair}>清理这组左右栏重复背景</button></div>}
 <label className="wbg-select-field"><span>中央卡片背景</span><select aria-label="选择中央卡片" value={chosen?.id||''} onChange={e=>onSelect((e.target.value||null) as CenterCardId|null)}><option value="">点击预览或选择卡片类型</option>{cards.map(c=><option key={c.id} value={c.id}>{c.label.replace('（统一）','（同类默认）')}</option>)}</select></label>
 {scope==='home'&&(!chosen||chosen.id==='home-post-card')&&<ArticleCardInstancePicker selected={individual?selected:null} onSelect={onSelect}/>}
 {chosen&&key?<>{individual&&<div className="wbg-repair-note"><strong>仅此卡片</strong><p className="wbg-note">当前选中的是独立条目，不影响同类其他卡片。</p><button type="button" className="wbg-reset-btn" onClick={()=>onSelect(chosen.id)}>编辑同类默认背景</button></div>}
 <div className="wbg-modes" role="group" aria-label="预览背景主题"><button type="button" className={!dark?'is-active':''} onClick={()=>onDark(false)}>浅色</button><button type="button" className={dark?'is-active':''} onClick={()=>onDark(true)}>深色</button></div>
 {!explicit&&(dark||individual)&&<p className="wbg-note">当前使用继承的背景；修改只影响{individual?'此条目':'此类卡片'}{dark?'的深色主题':''}。</p>}
 <WidgetCardBgEditor key={key} value={bg} dark={dark} central presets={presets} onPresets={onPresets} onChange={next=>onChange(key,next??(individual||dark?{mode:'default'}:undefined))}/>
 {(dark||individual)&&explicit&&<button type="button" className="wbg-reset-btn" onClick={()=>onChange(key,undefined)}>{individual?'清除单独设置，跟随同类默认':'清除深色覆盖'}</button>}
 {!individual&&<details className="wbg-presets"><summary>批量应用（仅中央主栏）</summary><p className="wbg-note">仅修改主栏同类默认，左右栏和独立文章设置不会改变。</p><button type="button" className="wbg-upload-btn" disabled={!bg||bg.mode==='default'} onClick={()=>onChange(key,bg,'page')}>应用到本页主栏</button><button type="button" className="wbg-upload-btn" disabled={!bg||bg.mode==='default'} onClick={()=>onChange(key,bg,'all')}>应用到全站主栏</button></details>}
 <button type="button" className="wbg-reset-btn" onClick={()=>onSelect(null)}>返回主栏模块</button></>:<p className="wbg-note">选择类型设置同类默认；在画布直接点击单篇文章可独立设置。</p>}
 </div>;
}
