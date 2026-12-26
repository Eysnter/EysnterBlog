import {useId,type ReactNode,type Dispatch,type SetStateAction} from 'react';
import type {AppearanceSettings} from '../pages/Appearance';
import type {PageWidgetScope} from '../utils/pageWidgetsCatalog';
import {InspectorDefault,ArticleDefaultActions} from './InspectorDefaults';
import {IslandLayoutControls,IslandFeedControls,IslandArticleWidthControl} from './IslandLayoutControls';
import {StudioIslandInspector} from './StudioIslandPreview';
import {IslandTypographyControls} from './IslandTypographyControls';
import {StudioInspectorGroups,type StudioGroup,type StudioInspectorSection} from './StudioSettingsGroups';

export type StudioContext='widget'|'article'|'page'|'theme';
export type StudioAdvanced='layout'|'theme'|'article';
type Option={value:string;label:string};
type Props={
 context:StudioContext;scope:PageWidgetScope;settings:AppearanceSettings;theme?:'shirone'|'island-journal';
 setSettings:Dispatch<SetStateAction<AppearanceSettings>>;
 options:{cjk:readonly Option[];latin:readonly Option[];style:readonly Option[];texture:readonly Option[]};
 renderGroup:(group:StudioGroup)=>ReactNode;
};
function Range({label,value,min,max,step=1,unit='',onChange,path}:{path:string;label:string;value:number;min:number;max:number;step?:number;unit?:string;onChange:(n:number)=>void}){
 const id=useId();return <div className="ws-ctx-range"><div><label htmlFor={id}>{label}</label><output htmlFor={id}>{value}{unit}</output></div><input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.currentTarget.value))}/><InspectorDefault path={path} label={label} unit={unit}/></div>
}
const wallpaperLabels={none:'纯色',banner:'横幅',fullscreen:'全屏',overlay:'覆盖透明'} as const;
const modes={auto:'跟随系统',light:'浅色',dark:'深色'} as const;
/** Each rendered field uses the canonical appearance draft exactly once. */
export default function StudioContextControls({context,scope,settings:s,setSettings,options:o,renderGroup,theme='shirone'}:Props){
 const update=<G extends 'layout'|'sidebar'|'fonts'|'theme'|'banner',K extends keyof AppearanceSettings[G]>(group:G,key:K,value:AppearanceSettings[G][K])=>setSettings(p=>({...p,[group]:{...p[group],[key]:value}}));
 const bannerFirst=(key:'desktopImages'|'mobileImages',label:string)=>{
  const images=s.banner[key];if(images.length<2)return null;
  return <label className="ws-field ws-ctx-choice"><span>{label}首张壁纸</span><select value="0" aria-label={label+'首张壁纸'} onChange={e=>{
   const index=Number(e.currentTarget.value);if(!Number.isInteger(index)||index<=0||index>=images.length)return;
   update('banner',key,[images[index],...images.filter((_,i)=>i!==index)]);
  }}>{images.map((_,i)=><option value={i} key={i}>{i===0?'当前首张':('将第 '+(i+1)+' 张移至首位')}</option>)}</select></label>;
 };
 if(context==='widget')return null;
 if(theme==='island-journal'){
  const props={settings:s,setSettings};
  if(context==='page')return <IslandLayoutControls {...props}/>;
  if(context==='theme')return <><StudioIslandInspector island={s.island} onChange={island=>setSettings(p=>({...p,island}))}/><IslandTypographyControls {...props} context='theme' options={o}/></>;
  if(scope==='home')return <><IslandFeedControls {...props}/><IslandTypographyControls {...props} context='article' scope='home'/><ArticleDefaultActions target="home" theme="island-journal"/></>;
  if(scope==='post')return <><IslandArticleWidthControl {...props}/><IslandTypographyControls {...props} context='article' scope='post'/><ArticleDefaultActions target="post" theme="island-journal"/></>;
  return null;
 }
 if(context==='page'){
  const sections:StudioInspectorSection[]=[
   {key:'geometry',title:'容器与侧栏',summary:(s.sidebar.arrangement==='dual'?'双侧栏':'单侧栏')+' · '+s.layout.sidebarWidth+'rem',content:<>{renderGroup('sides')}{renderGroup('geometry')}</>},
   {key:'cardDetails',title:'卡片与交互',content:renderGroup('cardDetails')}
  ];
  return <div className="ws-ctx-controls"><p className="ws-ctx-intro">全站通用设置 · 修改作用于所有页面，并非当前组件。窄屏按前台断点排版。</p><StudioInspectorGroups contextKey="page" sections={sections} defaultOpen="geometry"/></div>
 }
 if(context==='theme'){
  const sections:StudioInspectorSection[]=[
   {key:'palette',title:'色彩与明暗',summary:s.theme.hue+'° · '+modes[s.theme.defaultMode],content:renderGroup('palette')},
   {key:'wallpaper',title:'壁纸',summary:wallpaperLabels[s.theme.wallpaperMode],content:<>{renderGroup('wallpaper')}{s.theme.wallpaperMode!=='none'&&<>{bannerFirst('desktopImages','桌面')}{bannerFirst('mobileImages','手机')}{renderGroup('banner')}</>}</>},
   {key:'texture',title:'纹理',summary:s.theme.textureEnable?(o.texture.find(t=>t.value===s.theme.texturePreset)?.label??s.theme.texturePreset)+' · '+Math.round(s.theme.textureOpacity*100)+'%':'关闭',content:renderGroup('texture')},
   {key:'families',title:'字体',summary:s.fonts.baseFontSize+'px',content:<>
    <Range path="fonts.headingWeight" label="全站标题字重" min={500} max={800} step={100} value={s.fonts.headingWeight} onChange={v=>update('fonts','headingWeight',v)}/>
    <Range path="fonts.baseFontSize" label="全站桌面基准字号" min={13} max={20} unit=" px" value={s.fonts.baseFontSize} onChange={v=>update('fonts','baseFontSize',v)}/>
    {renderGroup('families')}<small>外部字体和壁纸不会在设计示例中联网加载。</small>
   </>}
  ];
  return <div className="ws-ctx-controls"><p className="ws-ctx-intro">作用于全站。调整的是草稿，保存后才影响访客。</p><StudioInspectorGroups contextKey="theme" sections={sections} defaultOpen="palette"/></div>
 }
 if(scope!=='home'&&scope!=='post')return null;
 const list=scope==='home';
 const sections:StudioInspectorSection[]=list?[
  {key:'feed',title:'文章列表与卡片',summary:(s.layout.listMode==='grid'?'网格':'列表')+' · '+s.fonts.cardTitleSize+'px',content:<>
    <Range path="fonts.cardTitleSize" label="卡片标题字号" min={18} max={28} unit=" px" value={s.fonts.cardTitleSize} onChange={v=>update('fonts','cardTitleSize',v)}/>
    <small>跨页共享 · 全局封面显示策略同时影响文章列表及正文，分组恢复不重置它。</small>
    {renderGroup('feed')}
  </>}
 ]:[
  {key:'readingLayout',title:'阅读排版',summary:s.layout.articleMaxWidth+'px',content:<>
   <Range path="layout.articleMaxWidth" label="文章正文最大宽度" min={560} max={1400} step={20} unit=" px" value={s.layout.articleMaxWidth} onChange={v=>update('layout','articleMaxWidth',v)}/>
   <h5>跨页共享排版</h5><small>正文行高及代码字号也影响其他 Markdown 内容，可逐项调整，但不纳入正文分组恢复。</small>
   <Range path="fonts.articleLineHeight" label="正文行高" min={1.4} max={2.2} step={.05} value={s.fonts.articleLineHeight} onChange={v=>update('fonts','articleLineHeight',v)}/>
   <Range path="fonts.codeFontSize" label="代码字号" min={11} max={18} unit=" px" value={s.fonts.codeFontSize} onChange={v=>update('fonts','codeFontSize',v)}/>
  </>},
  {key:'contents',title:'文章目录',content:<><small>跨页共享 · 与目录组件共用设置，不纳入正文分组恢复。</small>{renderGroup('contents')}</>},
  {key:'code',title:'代码高亮与行号',content:<><small>跨页共享 · 其他 Markdown 代码块也使用这些样式。</small>{renderGroup('code')}</>},
  {key:'reading',title:'阅读增强与文末内容',content:renderGroup('reading')},
  {key:'entry',title:'文章入场动画',content:renderGroup('entry')}
 ];
 return <div className="ws-ctx-controls"><p className="ws-ctx-intro">{list?'这些选项用于文章列表；仅标题和摘要来自公开文章，封面是设计示例。':'只在此处显示的 Markdown 教学文章，演示实际正文渲染器。'}</p><StudioInspectorGroups contextKey={'article:'+scope} sections={sections} defaultOpen={list?'feed':'readingLayout'}/><ArticleDefaultActions target={list?'home':'post'}/></div>
}