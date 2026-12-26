import {useId,useState,type Dispatch,type ReactNode,type SetStateAction} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight,Check,ChevronDown,LayoutGrid,Palette,Image,BookOpen,Settings2,Sparkles} from 'lucide-react';
import type {AppearanceSettings,IslandThemeSettings} from '../pages/Appearance';
import {StyleChoices} from './StyleChoices';
import {IslandHomeCardChoices} from './IslandHomeCardChoices';
import AppearanceLivePreview from './AppearanceLivePreview';
import './QuickPersonalization.css';

type Theme='shirone'|'island-journal';
type Tab='theme'|'layout';
type Props={settings:AppearanceSettings;setSettings:Dispatch<SetStateAction<AppearanceSettings>>;theme:Theme;tab:Tab;onThemeChange:(theme:Theme)=>void;details:ReactNode;sharedDetails?:ReactNode};
type Choice<V extends string>={value:V;label:string};
const themes=[{id:'shirone',name:'清新风',caption:'动态取色 · 清新通透'},{id:'island-journal',name:'海岛手账',caption:'手账纸纹 · 暖色岛屿'}] as const;
const accents=[{value:'mint',label:'薄荷',color:'#69c6bc'},{value:'peach',label:'蜜桃',color:'#efa5b5'},{value:'amber',label:'琥珀',color:'#f3c66d'},{value:'matcha',label:'抹茶',color:'#a8bb79'},{value:'lavender',label:'薰衣草',color:'#af9bdc'}] as const;

function MiniBlog({theme}: {theme:Theme}){
 return <span className={'qpe-mini qpe-mini--'+theme} aria-hidden="true"><i className="qpe-mini-hero"/><span className="qpe-mini-nav"><i/><i/><i/></span><span className="qpe-mini-content"><b/><span><i/><i/></span><b/></span></span>;
}
function Choices<V extends string>({label,options,value,onChange}:{label:string;options:readonly Choice<V>[];value:V;onChange:(v:V)=>void}){
 return <fieldset className="qpe-field"><legend>{label}</legend><div className="qpe-choices">{options.map(o=><button key={o.value} type="button" aria-pressed={value===o.value} onClick={()=>onChange(o.value)}>{o.label}{value===o.value&&<Check size={13}/>}</button>)}</div></fieldset>;
}
function Slider({label,value,min,max,step=1,unit,onChange}:{label:string;value:number;min:number;max:number;step?:number;unit:string;onChange:(v:number)=>void}){
 const id=useId();return <div className="qpe-field qpe-slider"><label htmlFor={id}>{label}<output>{value}{unit}</output></label><input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.currentTarget.value))}/></div>;
}
function Tile({title,icon,children}:{title:string;icon:ReactNode;children:ReactNode}){
 return <section className="qpe-tile"><h3>{icon}{title}</h3>{children}</section>;
}
function LazyDetail({title,children,shared=false}:{title:string;children:ReactNode;shared?:boolean}){
 const [open,setOpen]=useState(false);
 return <details className={'qpe-details'+(shared?' qpe-shared':'')} onToggle={e=>setOpen(e.currentTarget.open)}><summary><Settings2 size={17}/> {title} <ChevronDown size={17}/></summary>{open&&<div>{children}</div>}</details>;
}
export default function QuickPersonalization({settings:s,setSettings,theme,tab,onThemeChange,details,sharedDetails}:Props){
 const island=theme==='island-journal',i=s.island;
 const islandPatch=<K extends keyof IslandThemeSettings>(key:K,value:IslandThemeSettings[K])=>setSettings(p=>({...p,island:{...p.island,[key]:value}}));
 const themePatch=<K extends keyof AppearanceSettings['theme']>(key:K,value:AppearanceSettings['theme'][K])=>setSettings(p=>({...p,theme:{...p.theme,[key]:value}}));
 const layoutPatch=<K extends keyof AppearanceSettings['layout']>(key:K,value:AppearanceSettings['layout'][K])=>setSettings(p=>({...p,layout:{...p.layout,[key]:value}}));
 const sidePatch=<K extends keyof AppearanceSettings['sidebar']>(key:K,value:AppearanceSettings['sidebar'][K])=>setSettings(p=>({...p,sidebar:{...p.sidebar,[key]:value}}));
 const defaultTheme=s.theme.siteTheme===theme;
 const studioHref='/appearance?tab=widgets&theme='+theme;
 const isDual=island?i.sidebarEnable&&i.sidebarArrangement==='dual':s.sidebar.enable&&s.sidebar.arrangement==='dual';
 return <div className="qpe" data-quick-theme={theme} data-quick-tab={tab}>
  <div className="qpe-theme-selector" role="group" aria-label="选择编辑主题">
   {themes.map(t=><button key={t.id} type="button" aria-pressed={theme===t.id} onClick={()=>onThemeChange(t.id)} className={'qpe-theme-choice'+(theme===t.id?' is-active':'')}><MiniBlog theme={t.id}/><span className="qpe-choice-text"><strong>{t.name}</strong><small>{t.caption}</small>{s.theme.siteTheme===t.id&&<span className="qpe-default-tag">访客默认</span>}</span>{theme===t.id&&<span className="qpe-check"><Check size={17}/></span>}</button>)}
  </div>
  <section className="qpe-board">
   <header className="qpe-board-header"><div><span className="qpe-kicker"><Sparkles size={14}/> {island?'海岛个性化':'原版个性化'}</span><h2>{tab==='theme'?'主题外观':'页面布局'}</h2><p>当前主题单独编辑；共用项另列。</p></div><div className="qpe-actions">
    {!defaultTheme&&<button className="wc-btn wc-btn-secondary" type="button" onClick={()=>themePatch('siteTheme',theme)}>设为访客默认</button>}
    <AppearanceLivePreview settings={s} initialSiteTheme={theme} triggerLabel="真实预览"/>
    <Link className="wc-btn wc-btn-primary" to={studioHref}>进入组件工作台 <ArrowRight size={15}/></Link>
   </div></header>
   {tab==='theme'?(island?<div className="qpe-grid qpe-grid-island">
    <Tile title="海岛配色" icon={<Palette size={18}/>}><div className="qpe-accent-list" role="group" aria-label="海岛配色">{accents.map(a=><button key={a.value} type="button" aria-pressed={i.accent===a.value} onClick={()=>islandPatch('accent',a.value)}><span style={{background:a.color}}>{i.accent===a.value&&<Check size={20}/>}</span>{a.label}</button>)}</div>
      <Choices label="页面变色样式" value={i.colorStyle} onChange={v=>islandPatch('colorStyle',v)} options={[{value:'native',label:'原生暖纸'},{value:'tonalSpot',label:'柔和协调'},{value:'vibrant',label:'鲜艳活力'},{value:'content',label:'内容忠实'},{value:'expressive',label:'表现撞色'},{value:'rainbow',label:'彩虹多彩'},{value:'fruitSalad',label:'果味双拼'},{value:'monochrome',label:'极简黑白'},{value:'neutral',label:'克制中性'},{value:'fidelity',label:'高保真主色'}]}/>
      <Choices label="手账纸纹" value={i.paperPattern} onChange={v=>islandPatch('paperPattern',v)} options={[{value:'dots',label:'点阵'},{value:'grid',label:'方格'},{value:'grain',label:'纸纹'},{value:'lined',label:'横线'},{value:'cross',label:'十字'},{value:'sprinkles',label:'彩屑'},{value:'plain',label:'纯色'},{value:'starlight',label:'星芒'},{value:'cyber-dots',label:'极客点阵'},{value:'topography',label:'等高线'},{value:'geometric',label:'几何'},{value:'sakura',label:'樱花'}]}/>
      {["starlight","cyber-dots","topography","geometric","sakura"].includes(i.paperPattern)&&<Slider label="纹理浓度" value={Math.round(i.textureOpacity*100)} min={0} max={35} unit="%" onChange={v=>islandPatch('textureOpacity',v/100)}/>}
    </Tile>
    <Tile title="壁纸风格" icon={<Image size={18}/>}>
      <Choices label="壁纸形式" value={i.wallpaperStyle} onChange={v=>islandPatch('wallpaperStyle',v)} options={[{value:'aemeath-hero',label:'听雨全屏'},{value:'journal-hero',label:'手账全屏'},{value:'banner-waves',label:'波浪横幅'},{value:'glass-overlay',label:'覆盖微透'},{value:'none',label:'关闭壁纸'}]}/>
      <Choices label="导航位置" value={i.wallpaperNavPosition} onChange={v=>islandPatch('wallpaperNavPosition',v)} options={[{value:'wallpaper',label:'壁纸上方'},{value:'content',label:'内容上方'}]}/>
    </Tile>
    <Tile title="首页卡片" icon={<BookOpen size={18}/>}><IslandHomeCardChoices value={i.homeCardStyle} onChange={v=>islandPatch('homeCardStyle',v)}/></Tile>
   </div>:<div className="qpe-grid qpe-grid-shirone">
    <Tile title="动态配色" icon={<Palette size={18}/>}>
      <div className="qpe-hue-preview" style={{background:'linear-gradient(125deg,hsl('+s.theme.hue+' 78% 48%),hsl('+s.theme.hue+' 80% 88%))'}} aria-hidden="true"><i/><i/><i/><b/></div>
      <Slider label="主题色相" value={s.theme.hue} min={0} max={360} unit="°" onChange={v=>themePatch('hue',v)}/>
    </Tile>
    <Tile title="背景与壁纸" icon={<Image size={18}/>}>
      <Choices label="壁纸形式" value={s.theme.wallpaperMode} onChange={v=>themePatch('wallpaperMode',v)} options={[{value:'none',label:'纯色'},{value:'banner',label:'横幅'},{value:'fullscreen',label:'全屏'},{value:'overlay',label:'覆盖微透'}]}/>
      <label className="qpe-toggle"><span>背景纹理</span><input type="checkbox" checked={s.theme.textureEnable} onChange={e=>themePatch('textureEnable',e.currentTarget.checked)}/></label>
    </Tile>
    <Tile title="卡片风格" icon={<BookOpen size={18}/>}>
      <Choices label="卡片圆角" value={s.layout.cardRadius} onChange={v=>layoutPatch('cardRadius',v)} options={[{value:'sharp',label:'利落'},{value:'standard',label:'标准'},{value:'rounded',label:'圆润'},{value:'pill',label:'胶囊'}]}/>
    </Tile>
   </div>):<div className="qpe-grid qpe-grid-layout">
    <Tile title="页面与侧栏" icon={<LayoutGrid size={18}/>}>
     <label className="qpe-toggle"><span>手机和平板正文优先</span><input type="checkbox" checked={island?i.mobileMainFirst:s.layout.mobileMainFirst} onChange={e=>island?islandPatch('mobileMainFirst',e.currentTarget.checked):layoutPatch('mobileMainFirst',e.currentTarget.checked)}/></label>
     <label className="qpe-toggle"><span>启用侧栏</span><input type="checkbox" checked={island?i.sidebarEnable:s.sidebar.enable} onChange={e=>island?islandPatch('sidebarEnable',e.currentTarget.checked):sidePatch('enable',e.currentTarget.checked)}/></label>
     {(island?i.sidebarEnable:s.sidebar.enable)&&<StyleChoices compact kind={island?'island-sidebar-layout':'sidebar-layout'} label="侧栏布局" options={[{value:'single',label:'单侧栏'},{value:'dual',label:'双侧栏'}]} value={island?i.sidebarArrangement:s.sidebar.arrangement} onChange={v=>island?islandPatch('sidebarArrangement',v):sidePatch('arrangement',v)}/>}
     {island?<Slider label="当前页面最大宽度" min={!i.sidebarEnable?640:isDual?1080:840} max={!i.sidebarEnable?1440:isDual?1920:1680} step={20} unit="px" value={!i.sidebarEnable?i.pageWidthSolo:isDual?i.pageWidthDual:i.pageWidthSingle} onChange={v=>islandPatch(!i.sidebarEnable?'pageWidthSolo':isDual?'pageWidthDual':'pageWidthSingle',v)}/>:<Slider label="当前页面最大宽度" min={isDual?72:60} max={isDual?136:120} step={1} unit="rem" value={isDual?s.layout.pageWidthDual:s.layout.pageWidthSingle} onChange={v=>layoutPatch(isDual?'pageWidthDual':'pageWidthSingle',v)}/>}
    </Tile>
    <Tile title="文章卡片布局" icon={<BookOpen size={18}/>}>
     {island?<StyleChoices kind="island-post-list" label="海岛列表" options={[{value:'grid',label:'双栏'},{value:'list',label:'单栏'},{value:'list-right',label:'封面在右'}]} value={i.listMode} onChange={v=>islandPatch('listMode',v)}/>:<StyleChoices kind="post-list" label="原版列表" options={[{value:'list',label:'经典列表'},{value:'grid',label:'瀑布流'}]} value={s.layout.listMode} onChange={v=>layoutPatch('listMode',v)}/>}
     <Slider label="每页文章数" value={island?i.pageSize:s.layout.pageSize} min={island?1:3} max={30} unit="篇" onChange={v=>island?islandPatch('pageSize',v):layoutPatch('pageSize',v)}/>
    </Tile>
    <Tile title="首页与内页" icon={<Image size={18}/>}>
     {island?<>
      <label className="qpe-toggle"><span>手机精简首屏</span><input type="checkbox" checked={i.mobileCompactHero} onChange={e=>islandPatch('mobileCompactHero',e.currentTarget.checked)}/></label>
      <label className="qpe-toggle"><span>精选文章不重复</span><input type="checkbox" checked={i.excludeFeatured} onChange={e=>islandPatch('excludeFeatured',e.currentTarget.checked)}/></label>
      <Choices label="内页壁纸" value={i.innerWallpaperMode} onChange={v=>islandPatch('innerWallpaperMode',v)} options={[{value:'follow',label:'跟随主题'},{value:'none',label:'无壁纸'},{value:'overlay',label:'全屏微透'}]}/>
     </>:<Choices label="内页壁纸" value={s.banner.innerBannerMode} onChange={v=>setSettings(p=>({...p,banner:{...p.banner,innerBannerMode:v}}))} options={[{value:'auto',label:'自动'},{value:'original',label:'原样'},{value:'compact',label:'精简'},{value:'hidden',label:'隐藏'}]}/>}
    </Tile>
   </div>}
   <nav className="qpe-component-link"><span><Settings2 size={19}/><span><strong>组件专属属性</strong><small>选中卡片即可调整样式、背景、位置与内容。</small></span></span><Link to={studioHref}>打开当前主题工作台 <ArrowRight size={16}/></Link></nav>
  </section>
  <LazyDetail key={tab+theme} title={(island?'海岛':'原版')+'更多全局设置'}>{details}</LazyDetail>
  {sharedDetails&&<LazyDetail shared title="双主题共用设置"><Tile title="默认明暗" icon={<Palette size={18}/>}><Choices label="访客明暗模式" value={s.theme.defaultMode} onChange={v=>themePatch('defaultMode',v)} options={[{value:'auto',label:'跟随系统'},{value:'light',label:'浅色'},{value:'dark',label:'深色'}]}/></Tile>{sharedDetails}</LazyDetail>}
 </div>;
}