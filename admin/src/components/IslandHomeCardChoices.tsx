import type { IslandThemeSettings } from "../pages/Appearance";
import "./IslandHomeCardChoices.css";
type Style=IslandThemeSettings["homeCardStyle"];
const options:ReadonlyArray<{value:Style;label:string}>=[{value:"auto",label:"自动"},{value:"rain-postcard",label:"海岛登船票"},{value:"glass",label:"透明玻璃"},{value:"journal",label:"手账纸卡"},{value:"summer-letter",label:"夏日信笺"}];
export function IslandHomeCardChoices({value,onChange}:{value:Style;onChange:(v:Style)=>void}){
 return <fieldset className="island-home-card-choices"><legend>首页卡片样式</legend>
 <div className="island-home-card-choices__grid">{options.map(option=><button type="button" key={option.value} aria-pressed={option.value===value} onClick={()=>onChange(option.value)}>
 <span className={"ihc-sample ihc-"+option.value} aria-hidden="true"><span className="ihc-paper"><i/><b/><em/><span className="ihc-mini-scene"/><span className="ihc-mini-links"><i/><i/><i/></span></span></span>
 <span>{option.label}</span>
 </button>)}</div><small>全屏壁纸；夏日信笺也支持横幅。</small></fieldset>;
}
