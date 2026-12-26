import { createContext, useContext, type Dispatch, type SetStateAction, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import type { AppearanceSettings } from '../pages/Appearance';
import { resolveWidgetCatalogEntry, DEFAULT_PAGE_WIDGETS, DEFAULT_ISLAND_PAGE_WIDGETS, type PageWidgetScope, type PageWidgetId } from '../utils/pageWidgetsCatalog';
import { equalAppearanceValue as equal } from '../utils/useAppearanceHistory';
import './InspectorDefaults.css';
import './InspectorFields.css';
import SwitchRow from '../pages/appearance/SwitchRow';

type Confirm=(options:{title:string;message:string;confirmText:string;cancelText?:string})=>Promise<boolean>;
type State={factory:AppearanceSettings;current:AppearanceSettings;saved:AppearanceSettings;setSettings:Dispatch<SetStateAction<AppearanceSettings>>;confirm?:Confirm};
const Context=createContext<State|null>(null);
export function InspectorDefaultsProvider({children,...state}:State&{children:ReactNode}){return <Context.Provider value={state}>{children}</Context.Provider>}
export const useInspectorDefaults=()=>useContext(Context);
const own=(value:unknown,key:string):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&Object.hasOwn(value,key);
const parts=(path:string)=>{const p=path.split('.');return p.length>=2&&['theme','banner','layout','sidebar','article','fonts','extras','island'].includes(p[0])&&p.every(x=>/^[a-zA-Z][a-zA-Z0-9]*$/.test(x)&&!['constructor','prototype','__proto__'].includes(x))?p:[]};
export function readInspectorField(value:unknown,path:string):unknown{const keys=parts(path);if(!keys.length)return undefined;return keys.reduce<unknown>((v,k)=>own(v,k)?v[k]:undefined,value)}
function writeField<T>(value:T,keys:string[],next:unknown):T {const [key,...rest]=keys;if(!key||!own(value,key))return value;const before=value[key];const changed=rest.length?writeField(before,rest,next):next;if(equal(before,changed))return value;return {...value,[key]:changed};}
/** Only explicit canonical defaults; never create arbitrary paths or mutate arrays. */
export function resetInspectorFields(settings:AppearanceSettings,factory:AppearanceSettings,paths:readonly string[]):AppearanceSettings{
 const scoped=paths.includes('layout.coverCategoryBadgeMode')?[...paths,'layout.showCoverCategoryBadge']:paths;
 return scoped.reduce((s,path)=>{const value=readInspectorField(factory,path);return value===undefined?s:writeField(s,parts(path),structuredClone(value));},settings);
}
export const widgetDefaultPaths:Partial<Record<PageWidgetId,readonly string[]>>={profile:['sidebar.profileCardStyle','sidebar.socialLinks'],tags:['sidebar.tagChipStyle','sidebar.tagSortMode'],announcement:['sidebar.announcementClosable'],toc:['article.tocStyle','article.tocDepth','article.tocBadgeStyle','article.tocDefaultExpand','article.tocIndicatorMode','article.tocAutoExpand','article.tocShowToolbar']};
type WidgetTheme='shirone'|'island-journal';
const widgetConfigKey=(theme:WidgetTheme)=>theme==='island-journal'?'islandPageWidgets':'pageWidgets';
const widgetFactory=(theme:WidgetTheme)=>theme==='island-journal'?DEFAULT_ISLAND_PAGE_WIDGETS:DEFAULT_PAGE_WIDGETS;
const findWidget=(s:AppearanceSettings,scope:PageWidgetScope,id:PageWidgetId,theme:WidgetTheme='shirone')=>{
 const data=s[widgetConfigKey(theme)]?.[scope];return [...(data?.left??[]),...(data?.right??[])].find(w=>w.id===id);
};
const findFactoryWidget=(scope:PageWidgetScope,id:PageWidgetId,theme:WidgetTheme)=>{
 const data=widgetFactory(theme)[scope];return [...data.left,...data.right].find(w=>w.id===id);
};
export function defaultWidgetCount(scope:PageWidgetScope,id:PageWidgetId,theme:WidgetTheme='shirone'){
 return findFactoryWidget(scope,id,theme)?.collapseAfter??resolveWidgetCatalogEntry(id).defaultCollapseAfter;
}
export function resetWidgetCount(s:AppearanceSettings,scope:PageWidgetScope,id:PageWidgetId,theme:WidgetTheme='shirone'):AppearanceSettings{
 const count=defaultWidgetCount(scope,id,theme),key=widgetConfigKey(theme),config=s[key],page=config?.[scope];if(count===undefined||!page||!resolveWidgetCatalogEntry(id).collapsible)return s;
 const col=page.left.some(w=>w.id===id)?'left':page.right.some(w=>w.id===id)?'right':null;
 if(!col)return s;const item=page[col].find(w=>w.id===id);if(!item||item.collapseAfter===count)return s;
 return {...s,[key]:{...config,[scope]:{...page,[col]:page[col].map(w=>w.id===id?{...w,collapseAfter:count}:w)}}};
}
export function defaultWidgetSlot(scope:PageWidgetScope,id:PageWidgetId,theme:WidgetTheme='shirone'){
 return findFactoryWidget(scope,id,theme)?.slot??(id==='toc'?'sticky':'top');
}
export function resetWidgetSlot(s:AppearanceSettings,scope:PageWidgetScope,id:PageWidgetId,theme:WidgetTheme='shirone'):AppearanceSettings{
 const factory=defaultWidgetSlot(scope,id,theme),key=widgetConfigKey(theme),config=s[key],page=config?.[scope];if(!page)return s;
 const col=page.left.some(w=>w.id===id)?'left':page.right.some(w=>w.id===id)?'right':null;if(!col||page[col].find(w=>w.id===id)?.slot===factory)return s;
 return {...s,[key]:{...config,[scope]:{...page,[col]:page[col].map(w=>w.id===id?{...w,slot:factory}:w)}}};
}
const themeWidgetDefaultPaths=(id:PageWidgetId,theme:WidgetTheme)=>theme==='island-journal'?(id==='profile'?['island.profileCardStyle']:[]):widgetDefaultPaths[id]??[];
export function resetWidgetDefaults(s:AppearanceSettings,factory:AppearanceSettings,scope:PageWidgetScope,id:PageWidgetId,theme:WidgetTheme='shirone'){
 if(!findWidget(s,scope,id,theme))return s;
 return resetWidgetCount(resetInspectorFields(s,factory,themeWidgetDefaultPaths(id,theme)),scope,id,theme);
}
type Choices=readonly {value:string;label:string}[];
function display(v:unknown,unit:string,choices?:Choices,scale=1):string{if(typeof v==='boolean')return v?'开启':'关闭';if(typeof v==='number')return `${Number((v*scale).toFixed(3))}${unit}`;if(typeof v==='string')return choices?.find(c=>c.value===v)?.label??(v||'未设置');if(Array.isArray(v)){if(!v.length)return '空列表';const names=v.slice(0,3).map(x=>typeof x==='object'&&x!==null&&'name' in x?String(x.name).slice(0,18):'').filter(Boolean);return names.length?`${v.length} 项 · ${names.join('、')}${v.length>3?'…':''}`:`${v.length} 项`;}if(v===undefined||v===null)return '未设置';return '已配置';}
function DefaultRow({label,factory,current,saved,unit='',choices,scale=1,onReset}: {label:string;factory:unknown;current:unknown;saved:unknown;unit?:string;choices?:Choices;scale?:number;onReset:()=>void}){
 const atDefault=equal(current,factory),dirty=!equal(current,saved);
 const countsMatch=Array.isArray(current)&&Array.isArray(saved)&&display(current,unit,choices,scale)===display(saved,unit,choices,scale);
 return <div className="ws-default-row" data-default-field={label} data-at-default={atDefault} data-saved-dirty={dirty}>
   <span className="ws-default-value">默认：<b>{display(factory,unit,choices,scale)}</b></span>
   {!dirty&&!atDefault&&<span className="ws-default-saved" title="当前与已保存相同">已保存：{display(saved,unit,choices,scale)}</span>}
   {dirty&&<span className="ws-default-comparison"><span className="ws-default-saved">已保存：{equal(saved,factory)?'同默认':display(saved,unit,choices,scale)}</span><span className="ws-default-draft">草稿：{atDefault?'同默认':display(current,unit,choices,scale)}{countsMatch?'（内容已改）':''}</span></span>}
   {!atDefault&&<button type="button" className="ws-field-reset" title={`恢复${label}默认值`} aria-label={`恢复${label}默认值`} onClick={onReset}><RotateCcw size={14} aria-hidden="true"/></button>}
 </div>;
}
export function InspectorDefault({path,label=path.split('.').at(-1)??path,unit='',choices,scale=1}:{path:string;label?:string;unit?:string;choices?:Choices;scale?:number}){
 const ctx=useInspectorDefaults();if(!ctx)return null;const factory=readInspectorField(ctx.factory,path);if(factory===undefined)return null;
 return <DefaultRow label={label} factory={factory} current={readInspectorField(ctx.current,path)} saved={readInspectorField(ctx.saved,path)} unit={unit} choices={choices} scale={scale} onReset={()=>ctx.setSettings(s=>resetInspectorFields(s,ctx.factory,[path]))}/>;
}
export function WidgetCollapseDefault({scope,id,theme='shirone',current,onReset}:{scope:PageWidgetScope;id:PageWidgetId;theme?:WidgetTheme;current?:number;onReset?:()=>void}){
 const ctx=useInspectorDefaults();if(!ctx)return null;const factory=defaultWidgetCount(scope,id,theme);if(factory===undefined)return null;
 return <DefaultRow label="本页默认展示项数" factory={factory} current={current??findWidget(ctx.current,scope,id,theme)?.collapseAfter??factory} saved={findWidget(ctx.saved,scope,id,theme)?.collapseAfter??factory} unit=" 项" onReset={onReset??(()=>ctx.setSettings(s=>resetWidgetCount(s,scope,id,theme)))}/>;
}
export function WidgetDefaultActions({scope,id,theme='shirone'}:{scope:PageWidgetScope;id:PageWidgetId;theme?:WidgetTheme}){
 const ctx=useInspectorDefaults();if(!ctx||(!themeWidgetDefaultPaths(id,theme).length&&!resolveWidgetCatalogEntry(id).collapsible))return null;
 const next=resetWidgetDefaults(ctx.current,ctx.factory,scope,id,theme);const name=resolveWidgetCatalogEntry(id).name;
 const message=theme==='island-journal'?'仅恢复此海岛组件的样式及本页展示数量，不改 清新风、其它组件或位置。':'仅恢复此组件自身的配置；跨页共享样式将同步恢复，本页数量仅影响当前组件。'+(id==='tags'?'标签外观同时作用于文章卡片。':'')+'其它组件和位置不变。';
 return <button className="ws-action ws-component-reset" type="button" disabled={equal(next,ctx.current)} onClick={async()=>{const ok=ctx.confirm?await ctx.confirm({title:"恢复"+name+"默认值",message:message+'保存后生效。',confirmText:'恢复默认',cancelText:'取消'}):false;if(ok)ctx.setSettings(s=>resetWidgetDefaults(s,ctx.factory,scope,id,theme))}}><RotateCcw size={14}/>恢复此组件默认</button>
}
export function WidgetSlotDefault({scope,id,theme='shirone'}:{scope:PageWidgetScope;id:PageWidgetId;theme?:WidgetTheme}){
 const ctx=useInspectorDefaults();if(!ctx)return null;
 const factory=defaultWidgetSlot(scope,id,theme),current=findWidget(ctx.current,scope,id,theme)?.slot,saved=findWidget(ctx.saved,scope,id,theme)?.slot;
 return <DefaultRow label="停靠方式" factory={factory} current={current} saved={saved} choices={[{value:'top',label:'随页面滚动'},{value:'sticky',label:'粘性停靠'}]} onReset={()=>ctx.setSettings(s=>resetWidgetSlot(s,scope,id,theme))}/>;
}
/** Source-backed article design scopes. Shared Markdown typography, code rendering,
 * TOC widgets, legal text/links, global cover policy and generic card styles are
 * intentionally excluded even when a convenient individual control is visible. */
export const articleDefaultPaths={
 home:['layout.pageSize','layout.listMode','layout.coverPosition','layout.cardWidth','layout.coverStyle','layout.coverHoverTrigger','layout.coverCategoryBadgeMode','layout.cardMetaStyle','fonts.cardTitleSize'],
 post:['layout.articleMaxWidth','article.entranceMotion','article.lastUpdatedEnable','article.lastUpdatedMinDays','article.discoveryEnable','article.relatedCount','article.randomCount','article.shareEnable','article.licenseEnable'],
} as const;
export const islandArticleCardDefaultPaths=['island.fonts.cardTitleSize','island.postCardMetaStyle','island.postCardDensity','island.postCardCoverFit','island.postCardCoverRatio','island.postCardCoverWidth','island.postCardExcerptLines','island.postCardTagLimit','island.postCardShowTags','island.postCardShowDate','island.postCardShowCategory','island.postCardShowStats'] as const;
export const islandArticleDefaultPaths={home:['island.pageSize','island.listMode','island.showCategoryBar',...islandArticleCardDefaultPaths],post:['island.articleMaxWidth']} as const;
export function resetArticleDefaults(settings:AppearanceSettings,factory:AppearanceSettings,target:'home'|'post',theme:WidgetTheme='shirone'){
 return resetInspectorFields(settings,factory,theme==='island-journal'?islandArticleDefaultPaths[target]:articleDefaultPaths[target]);
}
export function ArticleDefaultActions({target,theme='shirone'}:{target:'home'|'post';theme?:WidgetTheme}){
 const ctx=useInspectorDefaults();if(!ctx)return null;
 const title=(theme==='island-journal'?'海岛':'')+(target==='home'?'文章列表专属设置':'文章正文专属设置');
 const next=resetArticleDefaults(ctx.current,ctx.factory,target,theme);
 const scope=theme==='island-journal'?(target==='home'?'仅恢复海岛首页分页、列表布局、文章卡片样式和分类栏。其它主题与全站封面策略不变。':'仅恢复海岛文章正文最大宽度。其它主题与全局设置不变。'):target==='home'?'仅恢复文章列表的分页、列表/网格排列、封面位置及形状、分类徽标、卡片标题字号和元信息样式。全站封面显示策略、全局卡片样式、主题与其它页面保持不变。':'仅恢复文章正文宽度、入场动画及阅读增强的显示开关和数量。共享正文/代码字体与渲染、目录组件、版权名称和链接、其它页面保持不变。';
 return <button className="ws-action ws-component-reset ws-article-reset" type="button" disabled={equal(next,ctx.current)} onClick={async()=>{const ok=ctx.confirm?await ctx.confirm({title:'恢复'+title,message:scope+' 本次只改草稿，保存后生效。',confirmText:'恢复默认',cancelText:'取消'}):false;if(ok)ctx.setSettings(s=>resetArticleDefaults(s,ctx.factory,target,theme))}}><RotateCcw size={14}/>恢复{title}</button>
}

/** One consistent inspector switch, with the canonical default/readout beside its label. */
export function InspectorSwitchField({path,label,checked,onChange}:{path:string;label:string;checked:boolean;onChange:(checked:boolean)=>void}){
 return <div className="ws-inspector-switch-field"><SwitchRow title={label} checked={checked} onChange={onChange} detail={<InspectorDefault path={path} label={label}/>}/></div>;
}
