import { StudioInspectorGroups } from './StudioSettingsGroups';
import { WidgetCollapseDefault, WidgetDefaultActions, WidgetSlotDefault, defaultWidgetCount } from './InspectorDefaults';
import type { StudioContext } from './StudioContextControls';
import type { AppearanceSettings } from '../pages/Appearance';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type DragEvent } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowUp, LayoutGrid, Palette, PanelsTopLeft, Pencil, GripVertical, PanelLeftOpen, SlidersHorizontal, X, Maximize2, Minimize2, Monitor, ChevronDown, MousePointer2, Plus, Settings2, Smartphone, Tablet, Trash2, Moon, Sun } from 'lucide-react';
import { getAvailableWidgetsForScope, isCustomWidgetId, resolveWidgetCatalogEntry, type CustomWidgetDef, type CustomWidgetId, type PageWidgetId as Id, type PageWidgetItem as Item, type PageWidgetLayout as Layout, type PageWidgetScope as Scope } from '../utils/pageWidgetsCatalog';
import StudioWidgetLayer from './StudioWidgetLayer';
import StudioLibrary from './StudioLibrary';
import { WidgetPreview, PageContentPreview, StudioPageHeader, StudioWallpaper, useWidgetStudioPublicPreview } from './WidgetStudioContent';
import WidgetCardBgEditor, { cardBgSummary } from './WidgetCardBgEditor';
import CenterCardBackgroundPanel from './CenterCardBackgroundPanel';
import {useStudioPointerDrag} from './useStudioPointerDrag';
import type {StudioDragBand,StudioDragRow} from '../utils/studioCanvasDrag';
import {widgetType,canCopyWidget,newWidgetCopyId,islandCenterCatalog,isIslandCenterPortable,resolveIslandCenterItems,moveIslandCenterItem} from '../utils/islandCenterLayout';
import { IslandArticleCardControls } from './IslandArticleCardControls';
import {CENTER_CARD_CATALOG,centerCardBaseId,isCenterCardSelection,findDuplicateSideBackgrounds,type CenterCardSelectionId,type CenterCardBackgrounds,type CenterCardMinHeights,type CardBgPreset} from '../utils/pageWidgetsCatalog';
import { CenterSectionsEditor, CustomWidgetInlineEditor, WidgetAppearanceTweaks, type DashboardSectionPref } from './WidgetStudioExtras';
import { IslandClockStyleControls } from './IslandClockStyleControls';
import { DEFAULT_ISLAND_SETTINGS, type IslandThemeSettings } from '../pages/Appearance';
import { studioPreviewGeometry } from '../utils/studioPreviewGeometry';
import './WidgetStudio.css';
import './IslandAmbientWorkbench.css';

type Col='left'|'right';
type Device='desktop'|'tablet'|'mobile';
type Panel='library'|'canvas'|'inspector';
export type StudioProps={
  fullscreenActions?:ReactNode; navigation?:ReactNode; scope:Scope; layout:Layout; onLayout:(next:Layout)=>void; onConfigure:(id:Id,scope:Scope,col:Col,theme?:'shirone'|'island-journal')=>void;
  customWidgets?:CustomWidgetDef[]; onCustomWidgetsChange?:(next:CustomWidgetDef[])=>void;
  onSyncStyleToAllPages?:(id:Id,item:Item)=>void; onApplyBgToScope?:(cardBg:Item['cardBg'])=>void;
  centerConfig?:{showCategoryBar:boolean;dashboardSections:DashboardSectionPref[];onChangeCategoryBar:(v:boolean)=>void;onChangeDashboardSections:(v:DashboardSectionPref[])=>void;backgrounds:CenterCardBackgrounds;heights:CenterCardMinHeights;onChangeHeight:(id:CenterCardSelectionId,height?:number)=>void;presets:CardBgPreset[];onChangeCenterBg:(key:keyof CenterCardBackgrounds,bg?:Item["cardBg"],target?:"page"|"all")=>void;onPresets:(v:CardBgPreset[])=>void;onRepairSideBg:(scope:Scope)=>void};
  appearance:{sidebar:{side:Col;enable:boolean;arrangement:string;profileCardStyle:string;tagChipStyle:string;[key:string]:unknown};article:Record<string,unknown>;island?:IslandThemeSettings} & Pick<AppearanceSettings,'layout'|'theme'|'banner'|'fonts'>;
  canvasTheme?:'shirone'|'island-journal';
  onCanvasThemeChange?:(next:'shirone'|'island-journal')=>void;
  island?:IslandThemeSettings;
  onChangeIsland?:(next:IslandThemeSettings)=>void;
  renderContext:(context:StudioContext,scope:Scope,palettePreview?:{primary?:string;ink?:string;muted?:string;soft?:string;surface?:string;page?:string},theme?:'shirone'|'island-journal')=>ReactNode;
  renderQuick:(id:Id,theme:'shirone'|'island-journal')=>ReactNode; icon:(key:string,size?:number)=>ReactNode;
};
const names={left:'左栏',right:'右栏'};
// A device is a logical blog viewport, not the space left over by an editor drawer.
const deviceSizes:Record<Device,ReadonlyArray<readonly [number,number]>>={
 desktop:[[1366,768],[1440,900],[1920,1080],[2048,1152],[2560,1440]],
 tablet:[[768,1024],[820,1180],[960,1280]],mobile:[[360,800],[390,844],[430,932]]
};
const opposite=(col:Col):Col=>col==='left'?'right':'left';
const automaticDevice=():Device=>window.innerWidth<=600?'mobile':window.matchMedia('(pointer:coarse)').matches&&window.innerWidth<=1024?'tablet':'desktop';
export default function WidgetStudio({fullscreenActions,navigation,scope,layout,onLayout,onConfigure,customWidgets=[],onCustomWidgetsChange,onSyncStyleToAllPages,onApplyBgToScope,centerConfig,appearance,canvasTheme:controlledTheme,onCanvasThemeChange,island,renderQuick,renderContext,icon}:StudioProps) {
  const metaOf=(id:Id)=>resolveWidgetCatalogEntry(id,customWidgets);
  const [internalTheme,setInternalTheme]=useState<'shirone'|'island-journal'>(()=>appearance.theme.siteTheme==='island-journal'?'island-journal':'shirone');
  const canvasTheme=controlledTheme??internalTheme;
  const setCanvasTheme=(next:'shirone'|'island-journal')=>{if(onCanvasThemeChange)onCanvasThemeChange(next);else setInternalTheme(next)};
  const [islandDarkOverride,setIslandDarkOverride]=useState<boolean|null>(null);
  const effectiveIsland=island??appearance.island??DEFAULT_ISLAND_SETTINGS;
  const isIslandCanvas=canvasTheme==='island-journal';
  const [selected,setSelected]=useState<Id|null>(null);
  const [context,setContext]=useState<StudioContext|'center'>('widget');
  const [centerSelected,setCenterSelected]=useState<CenterCardSelectionId|null>(null);
  const [centerModule,setCenterModule]=useState<string|null>(null),[centerDrag,setCenterDrag]=useState<string|null>(null);
  const centerTypes=isIslandCanvas?islandCenterCatalog(scope):[];
  const centerOrder=resolveIslandCenterItems(layout,scope,centerConfig?.dashboardSections);
  const placed=[...layout.left,...layout.right,...(isIslandCanvas?centerOrder:[])];
  const centerCatalog=[...centerTypes,...placed.flatMap(({id})=>{
    const base=widgetType(id),entry=base!==id&&centerTypes.find(x=>x.id===base);
    return entry?[{...entry,id,name:entry.name+' · 副本'}]:[];
  })];
  function libraryTarget(id:string){
    if(!isIslandCanvas||!canCopyWidget(id)||placed.some(x=>x.id===id))return id;
    return placed.find(x=>widgetType(x.id)===id)?.id??id;
  }
  const portableCenter=centerModule&&isIslandCenterPortable(centerModule)?centerOrder.find(x=>x.id===centerModule):null;
  const changeCenterItem=(patch:Partial<Item>)=>{if(portableCenter)onLayout({...layout,center:centerOrder.map(x=>x.id===portableCenter.id?{...x,...patch,id:x.id}:x)})};
  const [centerDark,setCenterDark]=useState<boolean|null>(null);
  const [osDark,setOsDark]=useState(()=>window.matchMedia('(prefers-color-scheme:dark)').matches);
  useEffect(()=>{const m=window.matchMedia('(prefers-color-scheme:dark)');const sync=()=>setOsDark(m.matches);m.addEventListener('change',sync);return()=>m.removeEventListener('change',sync)},[]);
  const defaultDark=appearance.theme.defaultMode==='dark'||(appearance.theme.defaultMode==='auto'&&osDark);
  const dark=context==='center'&&centerSelected&&centerDark!==null?centerDark:(isIslandCanvas?islandDarkOverride??defaultDark:defaultDark);
  const hasCenterCards=!!centerConfig&&CENTER_CARD_CATALOG.some(c=>c.scope===scope);
  const [column,setColumn]=useState<Col>('left'),[device,setDevice]=useState<Device>(automaticDevice),[panel,setPanel]=useState<Panel>('canvas');
  // Theme selection only changes the native design snapshot, not editor state or saved theme.
  const canvasAppearance={...appearance,theme:{...appearance.theme,siteTheme:canvasTheme},island:effectiveIsland};
  const preview=useWidgetStudioPublicPreview(scope,{...canvasAppearance,customWidgets,pageWidgets:{[scope]:layout},islandPageWidgets:{[scope]:layout}},device,true,dark?'dark':'light');
  const [drag,setDrag]=useState<Id|null>(null),[drop,setDrop]=useState<{col:Col,index:number}|null>(null);
  const [zoom,setZoom]=useState('readable');
  const [browserSize,setBrowserSize]=useState(()=>({w:window.innerWidth,h:window.innerHeight}));
  const [preset,setPreset]=useState<Record<Device,string>>({desktop:'auto',tablet:'auto',mobile:'auto'});
  useEffect(()=>{const read=()=>setBrowserSize(prev=>prev.w===window.innerWidth&&prev.h===window.innerHeight?prev:{w:window.innerWidth,h:window.innerHeight});window.addEventListener('resize',read);return()=>window.removeEventListener('resize',read)},[]);
  const [message,setMessage]=useState(''),[width,setWidth]=useState(560),[viewHeight,setViewHeight]=useState(600);
  const studio=useRef<HTMLDivElement>(null),frame=useRef<HTMLDivElement>(null),gridRef=useRef<HTMLDivElement>(null);
  const [full,setFull]=useState(false);
  const base=useId(),libraryButton=useRef<HTMLButtonElement>(null),inspectorButton=useRef<HTMLButtonElement>(null),previewMenu=useRef<HTMLDetailsElement>(null);
  const lastTrigger=useRef<HTMLElement|null>(null),decision=useRef(false);
  const [narrow,setNarrow]=useState(()=>window.innerWidth<=680);
  const [touchLandscape,setTouchLandscape]=useState(()=>window.matchMedia('(pointer:coarse) and (max-width:1024px) and (max-height:600px)').matches);
  const compactDrawers=narrow||touchLandscape;
  useEffect(()=>{const m=window.matchMedia('(pointer:coarse) and (max-width:1024px) and (max-height:600px)'),sync=()=>setTouchLandscape(m.matches);m.addEventListener('change',sync);return()=>m.removeEventListener('change',sync)},[]);
  useEffect(()=>{
    const close=(e:PointerEvent)=>{const menu=previewMenu.current;if(menu?.open&&e.target instanceof Node&&!menu.contains(e.target))menu.open=false;};
    const key=(e:KeyboardEvent)=>{const menu=previewMenu.current;if(e.key==='Escape'&&menu?.open&&!e.defaultPrevented){e.preventDefault();menu.open=false;menu.querySelector('summary')?.focus();}};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key)};
  },[]);
  useEffect(()=>{
    const mq=window.matchMedia('(pointer:coarse)');const sync=()=>{if(!decision.current)setDevice(automaticDevice())};
    window.addEventListener('resize',sync);mq.addEventListener('change',sync);return()=>{window.removeEventListener('resize',sync);mq.removeEventListener('change',sync)}
  },[]);
  useEffect(()=>{const el=studio.current;if(!el)return;const ro=new ResizeObserver(()=>setNarrow(el.clientWidth<=680));ro.observe(el);return()=>ro.disconnect()},[]);
  // Restore focus as the DOM changes, never a later animation frame that can
  // steal it back from the next toolbar button during rapid keyboard navigation.
  const focusPlan=useRef<{panel:Panel;target:HTMLElement|null}|null>(null);
  function closePanel(focus=true){
    const fallback=panel==='library'?libraryButton.current:inspectorButton.current;
    focusPlan.current=focus?{panel:'canvas',target:lastTrigger.current||fallback}:null;
    setPanel('canvas');
  }
  function showPanel(next:'library'|'inspector',trigger?:HTMLElement|null){
    lastTrigger.current=trigger??(next==='library'?libraryButton.current:inspectorButton.current);
    focusPlan.current={panel:next,target:null};
    setPanel(next);
  }
  useLayoutEffect(()=>{
    const plan=focusPlan.current;if(!plan||plan.panel!==panel)return;
    focusPlan.current=null;
    const el=panel==='canvas'?plan.target:studio.current?.querySelector<HTMLElement>(panel==='library'?(compactDrawers&&window.matchMedia('(pointer:coarse)').matches?'.ws-library h4':'.ws-library-search'):'.ws-inspector h4');
    if(el?.isConnected&&el.getClientRects().length)el.focus({preventScroll:true});
  },[panel,context,selected,compactDrawers]);
  useEffect(()=>{
    if(panel==='canvas')return;
    function key(e:KeyboardEvent){
      if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('[aria-modal="true"],dialog[open]')||studio.current?.querySelector('.pwm-layout-menu[open],.ws-preview-menu[open]'))return;
      e.preventDefault();closePanel()
    }
    document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)
  },[panel]);
  const pan=useRef({frame:0,x:0,y:0});
  function stopPan(){cancelAnimationFrame(pan.current.frame);pan.current={frame:0,x:0,y:0}}
  useEffect(()=>()=>{cancelAnimationFrame(pan.current.frame)},[]);
  // Never replace the fullscreen DOM node: reset only page-specific selection and scroll.
  const previousScope=useRef(scope);
  useLayoutEffect(()=>{
    if(previousScope.current===scope)return;
    previousScope.current=scope;focusPlan.current=null;stopPan();setCenterModule(null);setCenterDrag(null);setSelected(null);setCenterSelected(null);setCenterDark(null);setDrag(null);setDrop(null);
    setColumn('left');setContext('widget');setPanel('canvas');setMessage('');
    frame.current?.scrollTo({top:0,left:0,behavior:'instant'});
  },[scope]);
  function edgePan(e:DragEvent){
    const view=frame.current;if(!drag||!view)return;
    const box=view.getBoundingClientRect();
    const speed=(p:number,lo:number,hi:number)=>{const margin=38;return p<lo+margin?-Math.ceil(10*(lo+margin-p)/margin):p>hi-margin?Math.ceil(10*(p-hi+margin)/margin):0};
    const x=speed(e.clientX,box.left,box.right),y=speed(e.clientY,box.top,box.bottom);
    if(!x&&!y){stopPan();return}pan.current.x=x;pan.current.y=y;
    if(pan.current.frame)return;
    const tick=()=>{const el=frame.current;if(!el){stopPan();return}const dx=pan.current.x,dy=pan.current.y;
      const left=el.scrollLeft,top=el.scrollTop;el.scrollBy({left:dx,top:dy,behavior:'instant'});
      if(el.scrollLeft===left&&el.scrollTop===top){stopPan();return}pan.current.frame=requestAnimationFrame(tick)};
    pan.current.frame=requestAnimationFrame(tick);
  }
  useEffect(()=>{const sync=()=>setFull(!!studio.current&&document.fullscreenElement===studio.current);document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[]);
  useEffect(()=>{
    function escape(e:KeyboardEvent){
      const root=studio.current;
      if(e.key!=='Escape'||e.defaultPrevented||!root||document.fullscreenElement!==root||
        root.dataset.panel!=='canvas'||root.querySelector('[aria-modal="true"],dialog[open],.pwm-layout-menu[open],.ws-preview-menu[open]'))return;
      e.preventDefault();void document.exitFullscreen().catch(()=>{});
    }
    document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);
  },[]);
  async function toggleFocus(){
    try{if(document.fullscreenElement===studio.current)await document.exitFullscreen();else await studio.current?.requestFullscreen()}
    catch{setMessage('此浏览器暂不支持全屏，可切换到清晰排版。')}
  }
  // Zero-width occurs while the compact editor is showing a different pane.
  // Each theme mounts a different viewport node. Rebind on theme switches.
  useLayoutEffect(()=>{const el=frame.current;if(!el)return;const measure=()=>{if(el.clientWidth>2)setWidth(el.clientWidth);if(el.clientHeight>2)setViewHeight(el.clientHeight)};measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[canvasTheme]);
  // The drawer and viewport fit the *actual* visible admin area. The previous
  // 100dvh-215 cap ignored wrapping header, footer and safe-area clearance.
  useLayoutEffect(()=>{
    const root=studio.current,view=frame.current;if(!root||!view)return;
    const media=window.matchMedia('(max-width:900px), (pointer:coarse) and (max-width:1024px)');
    const content=root.closest<HTMLElement>('.content-wrapper');
    const measure=()=>{
      const viewport=(window.visualViewport?.height??window.innerHeight)+(window.visualViewport?.offsetTop??0);
      const bottom=document.fullscreenElement===root?viewport:Math.min(viewport,content?.getBoundingClientRect().bottom??viewport);
      const top=view.getBoundingClientRect().top+(document.fullscreenElement===root?0:content?.scrollTop??0);
      const foot=[...root.querySelectorAll<HTMLElement>('.ws-proof,.ws-breakpoint')].reduce((sum,el)=>sum+el.getBoundingClientRect().height,0);
      root.style.setProperty('--ws-touch-viewport-height',Math.max(media.matches?100:365,Math.floor(bottom-top-foot-(media.matches?4:12)))+'px');
    };
    measure();const ro=new ResizeObserver(measure);
    root.querySelectorAll('.ws-command,.ws-proof,.ws-breakpoint,.ws-full-history,.ws-island-bar').forEach(el=>ro.observe(el));if(content)ro.observe(content);
    window.addEventListener('resize',measure);window.visualViewport?.addEventListener('resize',measure);window.visualViewport?.addEventListener('scroll',measure);media.addEventListener('change',measure);
    return()=>{ro.disconnect();window.removeEventListener('resize',measure);window.visualViewport?.removeEventListener('resize',measure);window.visualViewport?.removeEventListener('scroll',measure);media.removeEventListener('change',measure)};
  },[full,scope,device,narrow,canvasTheme]);
  const where=(id:Id):Col|null=>layout.left.some(w=>w.id===id)?'left':layout.right.some(w=>w.id===id)?'right':null;
  const col=selected?where(selected):null;
  const chosen=col?layout[col].find(w=>w.id===selected):null;
  function inspect(kind:StudioContext|'center',trigger:HTMLElement){setContext(kind);if(kind!=='widget')setSelected(null);if(kind!=='center'){setCenterSelected(null);setCenterDark(null)}showPanel('inspector',trigger)}
  function selectCenter(id:string,module?:string){const moduleId=module&&centerCatalog.some(x=>x.id===module)?module:centerCatalog.find(x=>x.id===id)?.id;setCenterModule(moduleId??null);const valid=isCenterCardSelection(id)&&CENTER_CARD_CATALOG.some(c=>c.id===centerCardBaseId(id)&&c.scope===scope);if(!valid&&!moduleId)return;setContext('center');setSelected(null);setCenterSelected(valid&&!(moduleId&&canCopyWidget(moduleId))?id as CenterCardSelectionId:null);showPanel('inspector',inspectorButton.current)}
  const select=(id:Id,trigger:HTMLElement)=>{setSelected(id);inspect('widget',trigger)};
  const editableArticle=scope==='home'||scope==='post';
  const bodyLabel=scope==='home'?'文章列表卡片':'文章排版';
  function locate(id:Id){
    setContext('widget');setCenterSelected(null);setCenterDark(null);setSelected(id);setPanel('canvas');
    requestAnimationFrame(()=>{const view=frame.current,el=view?.querySelector<HTMLElement>('[data-studio-widget="'+id+'"]');
      if(!el||!view||!el.getClientRects().length){showPanel('inspector',inspectorButton.current);return}
      el.focus({preventScroll:true});
      const r=el.getBoundingClientRect(),box=view.getBoundingClientRect();
      if(r.top<box.top||r.bottom>box.bottom)view.scrollTop+=r.top-box.top-12;
      if(r.left<box.left||r.right>box.right)view.scrollLeft+=r.left-box.left-12;
    });
  }
  
  const special=!['default','home','post'].includes(scope),mainSide=isIslandCanvas?effectiveIsland.sidebarSide:appearance.sidebar.side||'left';
  // The standard blog renderer places the sticky group after normal-flow widgets.
  const visibleOrder=(items:Item[])=>special&&!isIslandCanvas?items:[...items.filter(w=>w.slot==='top'),...items.filter(w=>w.slot==='sticky')];
  const ordered={left:visibleOrder(layout.left),right:visibleOrder(layout.right)};
  const copy=():Layout=>({...layout,left:ordered.left.map(w=>({...w,...(w.cardBg?{cardBg:{...w.cardBg}}:{}),...(w.visibility?{visibility:{...w.visibility}}:{})})),right:ordered.right.map(w=>({...w,...(w.cardBg?{cardBg:{...w.cardBg}}:{}),...(w.visibility?{visibility:{...w.visibility}}:{})}))});
  const pos=chosen&&col?ordered[col].findIndex(w=>w.id===chosen.id):-1;
  function place(id:Id,dest:Col,index:number,alignGroup=false){
    if(isIslandCanvas&&centerOrder.some(x=>x.id===id)&&isIslandCenterPortable(id)){onLayout(moveIslandCenterItem(layout,scope,id,dest,index,centerConfig?.dashboardSections));setContext('widget');setCenterSelected(null);setCenterModule(null);setSelected(id);setColumn(dest);setDrag(null);setCenterDrag(null);setDrop(null);return;}
    const from=where(id),next=copy(),meta=metaOf(id);if(!isCustomWidgetId(id)&&!getAvailableWidgetsForScope(scope,customWidgets,canvasTheme).some(item=>item.id===widgetType(id)))return;
    let value:Item={id,slot:id==='toc'?'sticky':'top',...(id==='island-clock'?{clockStyle:'digital' as const}:{}),...(meta.defaultCollapseAfter?{collapseAfter:meta.defaultCollapseAfter}:{})};
    if(from){const at=next[from].findIndex(w=>w.id===id);[value]=next[from].splice(at,1);if(from===dest&&at<index)index--}
    if((!special||isIslandCanvas)&&alignGroup){const neighbor=next[dest][Math.min(index,next[dest].length-1)];if(neighbor)value={...value,slot:neighbor.slot}}
    next[dest].splice(Math.max(0,Math.min(index,next[dest].length)),0,value);
    onLayout(next);setContext('widget');setCenterSelected(null);setCenterDark(null);setSelected(id);setColumn(dest);setMessage(meta.name+' · '+names[dest]);setDrag(null);setDrop(null);
  }
  function endDrag(){stopPan();setDrag(null);setCenterDrag(null);setDrop(null)}
  const dragStart=(e:DragEvent,id:Id,fromLibrary=false)=>{e.dataTransfer.setData('application/x-blog-widget',id);e.dataTransfer.effectAllowed=fromLibrary?'copy':'move';setDrag(id)};
  function dropAt(e:DragEvent,dest:Col,index:number){e.preventDefault();e.stopPropagation();const centerId=centerDrag||e.dataTransfer.getData('application/x-blog-center-module');if(centerId&&centerCatalog.some(x=>x.id===centerId&&x.portable)){onLayout(moveIslandCenterItem(layout,scope,centerId,dest,index,centerConfig?.dashboardSections));setCenterModule(null);setCenterSelected(null);setContext('widget');setSelected(centerId as Id);setColumn(dest);}else if(drag){place(drag,dest,index,true);if(!where(drag))closePanel(false)}endDrag()}
  function dropToCenter(e:DragEvent){e.preventDefault();e.stopPropagation();const id=drag||centerDrag||e.dataTransfer.getData('application/x-blog-center-module')||e.dataTransfer.getData('application/x-blog-widget');if(id&&centerCatalog.some(x=>x.id===id)){onLayout(moveIslandCenterItem(layout,scope,id,'center',centerOrder.length,centerConfig?.dashboardSections));setContext('center');setCenterModule(id);setCenterSelected(null);setSelected(null);showPanel('inspector',inspectorButton.current)}endDrag()}
  const insertion=(e:DragEvent,idx:number)=>{const r=e.currentTarget.getBoundingClientRect();return idx+(e.clientY>r.top+r.height/2?1:0)};
  function changeItem(patch:Partial<Item>){if(!chosen||!col)return;const next=copy();const updated:Item={...chosen,...patch};if(!updated.cardBg)delete updated.cardBg;if(!updated.visibility)delete updated.visibility;if(!updated.customTitle)delete updated.customTitle;if(!updated.defaultCollapsed)delete updated.defaultCollapsed;if(!updated.surfaceStyle||updated.surfaceStyle==='default')delete updated.surfaceStyle;if(!updated.chartTooltipMode)delete updated.chartTooltipMode;next[col][pos]=updated;onLayout(next)}
  function remove(){if(!chosen||!col)return;const next=copy();next[col].splice(pos,1);if(isIslandCanvas&&scope==='dashboard'&&chosen.id==='dash-rhythm'&&!layout.center)next.center=centerOrder;onLayout(next);setSelected(next[col][Math.min(pos,next[col].length-1)]?.id??next[opposite(col)][0]?.id??null);setMessage('已从本页移除'+metaOf(chosen.id).name)}
  function instanceActions(item:Item,location:Col|'center'){
    if(!isIslandCanvas||!canCopyWidget(item.id))return null;
    const wide=location==='center';
    const list=wide?centerOrder:layout[location];
    const index=list.findIndex(x=>x.id===item.id);
    const rhythm=widgetType(item.id)==='dash-rhythm';
    const limit=rhythm?(wide?44:14):50;
    const count=Math.min(limit,item.collapseAfter??(rhythm?limit:12));
    const patch=wide?changeCenterItem:changeItem;
    function addCopy(){
      const id=newWidgetCopyId(item.id) as Id;
      const next=[...list];
      next.splice(index+1,0,{...structuredClone(item),id});
      onLayout({...layout,[location]:next});
      if(wide) {setCenterModule(id);setCenterSelected(null)}
      else setSelected(id);
      setMessage('已添加副本，可单独设置和移动');
    }
    function resetInstance(){
      const collapseAfter=!wide&&!rhythm?defaultWidgetCount(scope,'tags',canvasTheme):undefined;
      const next=list.map(x=>x.id===item.id?{id:x.id,slot:x.slot,...(collapseAfter?{collapseAfter}:{})}:x);
      onLayout({...layout,[location]:next});
      setMessage('已恢复此组件的默认设置，保留当前位置和停靠方式');
    }
    return <div className="ws-widget-group">
      <div className="ws-widget-moves">
        <button type="button" disabled={wide?list.length>=40:layout.left.length+layout.right.length>=35} onClick={addCopy}><Plus size={14}/>添加副本</button>
        <button type="button" onClick={resetInstance}>恢复此组件默认</button>
      </div>
      {(wide||rhythm)&&<label className="ws-field">{rhythm?'展示周数':'本页默认展示项数'}
        <input type="number" min={1} max={limit} key={item.id+'-'+item.collapseAfter} defaultValue={count}
          onBlur={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=limit){if(n!==count)patch({collapseAfter:n})}else e.target.value=String(count)}}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
      </label>}
      {wide&&<button type="button" className="ws-remove" aria-label="移除组件" onClick={()=>{
        onLayout({...layout,center:centerOrder.filter(x=>x.id!==item.id)});
        setCenterModule(null);setCenterSelected(null);setContext('widget');setSelected(null);
      }}><Trash2 size={13}/>从本页移除</button>}
    </div>;
  }
  const pointer=useStudioPointerDrag({frame,bands(source){const grid=gridRef.current;if(!grid)return [];const bands:StudioDragBand[]=[];const portable=isIslandCanvas&&centerCatalog.some(x=>x.id===source.id&&x.portable);
    const rowOf=(el:HTMLElement,id:string):StudioDragRow=>{const r=el.getBoundingClientRect();return {id,top:r.top,bottom:r.bottom}};
    for(const dest of ['left','center','right'] as const){if((source.from==='center'&&!portable&&dest!=='center')||(source.from!=='center'&&!portable&&dest==='center'))continue;
      const el=grid.querySelector<HTMLElement>(dest==='center'?'.ws-body-sample':'[data-studio-column="'+dest+'"]');if(!el||!el.getClientRects().length)continue;const rect=el.getBoundingClientRect();if(rect.width<1)continue;
      const rows=Array.from(el.querySelectorAll<HTMLElement>(dest==='center'?'[data-studio-center-box]':'[data-studio-widget]')).filter(node=>node.getClientRects().length&&node.getBoundingClientRect().height>0).map(node=>rowOf(node,dest==='center'?node.dataset.studioCenterBox!:node.dataset.studioWidget!));bands.push({id:dest,left:rect.left,right:rect.right,rows});}
    return bands;
  },onDrop(source,target){const id=source.id,dest=target.col;if(dest==='center'){if(!isIslandCanvas||!centerCatalog.some(x=>x.id===id))return;const at=target.id?centerOrder.findIndex(x=>x.id===target.id):-1;onLayout(moveIslandCenterItem(layout,scope,id,'center',at<0?centerOrder.length:at+(target.before?0:1),centerConfig?.dashboardSections));setContext('center');setCenterModule(id);setCenterSelected(null);setSelected(null);setMessage('已移至中央区域');}
    else if(source.from==='center'){if(!isIslandCenterPortable(id))return;const at=target.id?ordered[dest].findIndex(x=>x.id===target.id):-1;onLayout(moveIslandCenterItem({...layout,left:ordered.left,right:ordered.right},scope,id,dest,at<0?ordered[dest].length:at+(target.before?0:1),centerConfig?.dashboardSections));setContext('widget');setSelected(id as Id);setCenterModule(null);setCenterSelected(null);setColumn(dest);setMessage('已移至'+names[dest]);}
    else{const at=target.id?ordered[dest].findIndex(x=>x.id===target.id):-1;place(id as Id,dest,at<0?ordered[dest].length:at+(target.before?0:1),true)}
  }});
  const pointerTarget=pointer.target;const pointerDrop=pointerTarget&&pointerTarget.col!=='center'?{col:pointerTarget.col,index:pointerTarget.id?ordered[pointerTarget.col].findIndex(x=>x.id===pointerTarget.id)+(pointerTarget.before?0:1):ordered[pointerTarget.col].length}:null;
  const visibleDrop=pointerDrop??drop;
  function columnView(c:Col){
    const items=ordered[c];return <div key={c} className={'ws-column'+(visibleDrop?.col===c?' ws-over':'')} data-studio-column={c} data-secondary={c!==mainSide} data-empty={!items.length}
      onDragOver={e=>{if(!drag&&!(centerDrag&&isIslandCenterPortable(centerDrag)))return;e.preventDefault();setDrop({col:c,index:items.length})}} onDrop={e=>dropAt(e,c,items.length)}>
      <div className="ws-column-label"><span>{names[c]}</span><span>{items.length}</span></div>
      {items.map((it,i)=>isIslandCanvas&&it.visibility?.[device]===false?null:<article role="button" tabIndex={0} key={it.id} draggable={false} data-studio-widget={it.id} aria-label={'选择：'+metaOf(it.id).name} aria-pressed={selected===it.id}
        className={'ws-widget'+(selected===it.id?' ws-picked':'')+(visibleDrop?.col===c&&visibleDrop.index===i?' ws-before':'')+(drag===it.id||pointer.source?.id===it.id?' ws-dragging':'')}
        onPointerDown={e=>{if(e.pointerType==='touch'&&!(e.target as Element).closest('.ws-card-grip'))return;const trigger=e.currentTarget;pointer.begin(e,{id:it.id,from:c},()=>select(it.id,trigger))}} onClick={e=>select(it.id,e.currentTarget)} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select(it.id,e.currentTarget)}}}
        onDragOver={e=>{if(!drag&&!(centerDrag&&isIslandCenterPortable(centerDrag)))return;e.preventDefault();e.stopPropagation();setDrop({col:c,index:insertion(e,i)})}} onDrop={e=>dropAt(e,c,insertion(e,i))}>
        <div className="ws-card-grip" aria-hidden="true"><GripVertical size={14}/>{it.customTitle||metaOf(it.id).name}</div>
        <div className="ws-card-visual" aria-hidden="true"><WidgetPreview scope={scope} item={it} appearance={canvasAppearance} customWidgets={customWidgets} preview={preview}/></div>
      </article>)}
      <button type="button" className={'ws-dropzone'+(visibleDrop?.col===c&&visibleDrop.index===items.length?' ws-active':'')} onClick={e=>{setColumn(c);showPanel('library',e.currentTarget)}} aria-label={'为'+names[c]+'挑选组件'}><Plus size={16}/> 添加到{names[c]}</button>
    </div>
  }
  const islandSideEnabled=(side:Col)=>(effectiveIsland.sidebarEnable&&(effectiveIsland.sidebarArrangement!=='single'||mainSide===side)) && (!effectiveIsland.collapseEmptySidebars||!!drag||!!centerDrag||!!pointer.source||ordered[side].some(item=>item.visibility?.[device]!==false));
  const islandSides=islandSideEnabled('left')?(islandSideEnabled('right')?'both':'left'):(islandSideEnabled('right')?'right':'none');
  const nativeLimit=Math.max(effectiveIsland.pageWidthDual,islandSides==='both'?effectiveIsland.pageWidthDual:islandSides==='none'?effectiveIsland.pageWidthSolo:effectiveIsland.pageWidthSingle);
  const limit=appearance.sidebar.enable&&appearance.sidebar.arrangement==='dual'?appearance.layout.pageWidthDual:appearance.layout.pageWidthSingle;
  const fixed=deviceSizes[device].find(([w,h])=>preset[device]===w+'x'+h);
  const baseRem=appearance.fonts.baseFontSize||16;
  // Match the real blog root font size on phone (14px at the default 16px).
  const unit=device==='mobile'?Math.max(13,baseRem-2):baseRem;
  const actualDevice=device===automaticDevice()&&window.matchMedia('(pointer:coarse)').matches&&browserSize.w<=1024;
  const paperWidth=fixed?.[0]??(device==='desktop'?Math.max(1366,browserSize.w,Math.ceil(isIslandCanvas?nativeLimit+32:limit*unit)):actualDevice?browserSize.w:device==='tablet'?820:390);
  const paperHeight=fixed?.[1]??(device==='desktop'||actualDevice?browserSize.h:device==='tablet'?1180:844);
  // Share the original crop and scale semantics. Island's native page/header
  // max-width is 1360px, plus 32px breathing room. The shared canvas retains
  // the chosen logical viewport regardless of editor drawers or fullscreen.
  const {readable,focused,scale,shownWidth}=studioPreviewGeometry({
    logicalWidth:paperWidth,logicalHeight:paperHeight,
    contentWidth:isIslandCanvas?nativeLimit+32:Math.ceil(limit*unit+unit*2),
    viewportWidth:width,viewportHeight:viewHeight,
    device,zoom,
  });
  const geometry={
    '--ws-page-limit':(isIslandCanvas?effectiveIsland.pageWidthDual:limit*unit)+'px','--ws-sidebar-size':appearance.layout.sidebarWidth*unit+'px',
    '--ws-island-page-single':effectiveIsland.pageWidthSingle+'px','--ws-island-page-solo':effectiveIsland.pageWidthSolo+'px','--ws-island-sidebar-left':effectiveIsland.sidebarLeftWidth+'px','--ws-island-sidebar-right':effectiveIsland.sidebarRightWidth+'px','--ws-island-gap':effectiveIsland.columnGap+'px','--ws-native-rem':unit+'px','--ws-logical-height':paperHeight+'px',
    '--ws-card-radius':({sharp:8,standard:16,rounded:22,pill:28}[appearance.layout.cardRadius]??16)+'px',
    '--ws-hue':appearance.theme.hue,
    '--wsp-wallpaper-card-alpha':Math.round((appearance.theme.overlayCardOpacity??.6)*100)+'%',
    '--ws-design-surface':preview.data?.theme?.surface||(isIslandCanvas?(dark?'#24211b':'#fcfaf2'):(dark?'#242329':'#fff')),
    '--ws-ambient-primary':preview.data?.theme?.primary||'#19c8b9','--ws-ambient-secondary':preview.data?.theme?.soft||'#e59266','--ws-ambient-tertiary':preview.data?.theme?.muted||'#889df0','--ws-ambient-opacity':effectiveIsland.textureOpacity??.12,
    '--ws-design-paper':preview.data?.theme?.page||(isIslandCanvas?(dark?'#1a1814':'#f6f3e7'):(dark?'#19181d':'#f5f5f8')),
    '--ws-design-ink':preview.data?.theme?.ink||(isIslandCanvas?(dark?'#f0e5d1':'#794f27'):(dark?'#ede9f3':'#302d37')),
  } as CSSProperties;
  const chosenMeta=chosen?metaOf(chosen.id):null;
  const chosenCustomDef=chosen&&isCustomWidgetId(chosen.id)?customWidgets.find(w=>w.id===chosen.id):undefined;
  const hasOwnSettings=Boolean(chosen&&(chosenCustomDef||chosenMeta?.collapsible||(isIslandCanvas?chosen.id==='profile'||chosen.id==='island-clock':['profile','tags','announcement','toc'].includes(chosen.id))));
  const titles={widget:'组件属性',article:bodyLabel,page:'页面布局',theme:'全局主题',center:'主栏模块'};
  const previewControls=<>
    <div className="ws-devices" role="group" aria-label="画布设备">{([['desktop','桌面',Monitor],['tablet','平板',Tablet],['mobile','手机',Smartphone]] as const).map(([key,n,I])=><button key={key} type="button" aria-label={n+'视图'} title={n+'视图'} aria-pressed={device===key} onClick={()=>{decision.current=true;setDevice(key)}}><I size={16}/><span className="ws-device-name">{n}</span></button>)}</div>
    <select className="ws-zoom" aria-label="画布缩放" value={zoom} onChange={e=>setZoom(e.target.value)}><option value="readable">自动适配</option><option value="device">跟随分辨率</option><option value="fit">视口全览</option><option value="0.65">65%</option><option value="1">原寸 100%</option></select>
    {isIslandCanvas&&<button type="button" className="ws-fullscreen" aria-label={dark?'日间预览':'暗夜预览'} title={dark?'日间预览':'暗夜预览'} onClick={()=>context==='center'&&centerSelected?setCenterDark(!dark):setIslandDarkOverride(!dark)}>{dark?<Sun size={16}/>:<Moon size={16}/>}</button>}
    {document.fullscreenEnabled&&<button type="button" className="ws-fullscreen" aria-label={full?'退出全屏编辑':'全屏编辑'} title={full?'退出全屏编辑':'全屏编辑'} aria-pressed={full} onClick={()=>{if(previewMenu.current)previewMenu.current.open=false;void toggleFocus()}}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span className="ws-device-name">{full?'退出全屏':'全屏'}</span></button>}
  </>;

  return <div className="ws-studio" ref={studio} data-preview-dataset="design" data-studio-context={context} data-panel={panel} data-compact-drawers={compactDrawers} data-public-preview-status={preview.status}>
    {full&&<div className="ws-full-history" aria-label="全屏草稿操作">{fullscreenActions}</div>}
    <header className="ws-command" aria-label="画布工具">
      <div className="ws-command-start">{navigation}<span className="ws-tool-rule" aria-hidden="true"/>
        <div className="ws-modes ws-theme-switch" role="group" aria-label="画布风格切换">
          <button type="button" aria-pressed={!isIslandCanvas} onClick={()=>setCanvasTheme('shirone')}>清新风</button>
          <button type="button" aria-pressed={isIslandCanvas} onClick={()=>setCanvasTheme('island-journal')}>海岛手账</button>
        </div>
        <button ref={libraryButton} type="button" className="ws-toggle ws-library-toggle" aria-label="组件库" aria-controls={base+'-library'} aria-expanded={panel==='library'} onClick={e=>panel==='library'?closePanel():showPanel('library',e.currentTarget)}><PanelLeftOpen size={16}/><span>组件库</span></button>
        <button ref={inspectorButton} type="button" className="ws-toggle ws-inspector-toggle" aria-label="组件属性" aria-controls={base+'-inspector'} aria-expanded={panel==='inspector'&&context==='widget'} onClick={e=>{if(panel==='inspector'&&context==='widget'){closePanel();return}setContext('widget');setCenterSelected(null);setCenterDark(null);if(!chosen)setSelected(ordered.left[0]?.id??ordered.right[0]?.id??null);showPanel('inspector',e.currentTarget)}}><SlidersHorizontal size={16}/><span>属性</span></button>
        <div className="ws-context-tools">{(hasCenterCards||scope==='home'||scope==='dashboard')&&centerConfig&&<button type="button" aria-label="主栏模块" title="调整中央主栏模块顺序与显隐" className="ws-toggle ws-context-toggle" aria-expanded={panel==='inspector'&&context==='center'} onClick={e=>{if(panel==='inspector'&&context==='center'){if(centerSelected||centerModule){setCenterSelected(null);setCenterModule(null)}else closePanel()}else{setCenterSelected(null);setCenterModule(null);inspect('center',e.currentTarget)}}}><LayoutGrid size={15}/><span>主栏</span></button>}{([['page','页面布局',PanelsTopLeft],['theme','全局主题',Palette]] as const).map(([kind,label,Icon])=><button type="button" key={kind} aria-label={label} title={label} className="ws-toggle ws-context-toggle" aria-expanded={panel==='inspector'&&context===kind} onClick={e=>{if(panel==='inspector'&&context===kind)closePanel();else inspect(kind,e.currentTarget)}}><Icon size={15}/><span>{kind==='theme'?'主题':'页面'}</span></button>)}</div>
        {narrow&&<details className="ws-preview-menu" ref={previewMenu}>
          <summary aria-label="预览设备与缩放" title="预览设备与缩放"><span>预览</span><ChevronDown size={14}/></summary>
          <div className="ws-preview-popup ws-preview-tools" aria-label="预览设置">{previewControls}</div>
        </details>}
      </div>
      {!narrow&&<div className="ws-preview-tools">{previewControls}</div>}
    </header>
    <div className="ws-desk">
      <StudioLibrary id={base+'-library'} onClose={()=>closePanel()} scope={scope} column={column} onColumn={setColumn} isIsland={isIslandCanvas} active={panel==='library'}
        where={key=>{const id=libraryTarget(key);return isIslandCanvas&&centerOrder.some(x=>x.id===id)?'center':where(id as Id)}} icon={icon} onDragEnd={endDrag}
        onDragStart={(e,key,dest)=>{const id=libraryTarget(key);if(dest==='center'){e.dataTransfer.setData('application/x-blog-center-module',id);e.dataTransfer.effectAllowed='copy';setCenterDrag(id)}else dragStart(e,id as Id,true)}}
        customWidgets={customWidgets}
        onCreateCustomWidget={onCustomWidgetsChange?(def)=>{onCustomWidgetsChange([...customWidgets,def]);place(def.id,column,layout[column].length)}:undefined}
        onChoose={(key,dest)=>{const id=libraryTarget(key);
          if(isIslandCanvas&&centerOrder.some(x=>x.id===id)){selectCenter(id,id);requestAnimationFrame(()=>frame.current?.querySelector<HTMLElement>('[data-studio-center-box="'+id+'"]')?.scrollIntoView({block:'nearest'}));return}
          if(where(id as Id)){locate(id as Id);return}
          if(dest==='center'&&isIslandCanvas&&centerCatalog.some(x=>x.id===id)){
            onLayout(moveIslandCenterItem(layout,scope,id,'center',centerOrder.length,centerConfig?.dashboardSections));selectCenter(id,id);return;
          }
          if(dest!=='center'){place(id as Id,dest,layout[dest].length);locate(id as Id)}
        }}/>
      <section className="ws-canvas" aria-label="页面画布" inert={compactDrawers&&panel!=='canvas'}>
        <div className="ws-viewport" ref={frame} data-pointer-dragging={Boolean(pointer.source)} onPointerMove={pointer.move} onPointerUp={pointer.finish} onPointerCancel={pointer.cancel} onLostPointerCapture={pointer.cancel} onDragOverCapture={edgePan} onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))stopPan()}} data-device={device} data-readable={readable} data-zoom-mode={zoom}><div className="ws-paper-window" data-content-focused={focused} style={{width:shownWidth}}><div className="ws-paper" data-logical-width={paperWidth} data-logical-height={paperHeight} data-special={special} data-main-side={mainSide} data-single={appearance.sidebar.arrangement==='single'&&!special} data-disabled={!appearance.sidebar.enable&&!special} data-design-theme={dark?'dark':'light'} data-site-theme={canvasTheme} data-island-paper={isIslandCanvas?effectiveIsland.paperPattern:undefined} data-island-breakpoint={isIslandCanvas?(paperWidth>=1280?'wide':paperWidth>=1024?'medium':'narrow'):undefined} data-island-sides={isIslandCanvas?islandSides:undefined} style={{...geometry,width:paperWidth,zoom:scale}}
          onClick={e=>{const target=e.target as Element;if(target.closest('button,article,iframe,.ws-body-sample'))return;inspect('page',studio.current?.querySelector<HTMLElement>('[aria-label="页面布局"]')??e.currentTarget)}}>
          {isIslandCanvas&&["starlight","cyber-dots","topography","geometric","sakura"].includes(effectiveIsland.paperPattern)&&<div className="ws-island-ambient" aria-hidden="true"/>}
          {!isIslandCanvas&&<StudioWallpaper appearance={canvasAppearance} preview={preview} device={device} scope={scope}/>}<div className="ws-site-inner"><div inert><StudioPageHeader scope={scope} device={device} preview={preview} appearance={canvasAppearance}/></div>
          <div className="ws-page-grid" ref={gridRef}>{columnView('left')}<div className="ws-body-sample" data-editable={editableArticle} data-body-selected={context==='article'}>
            {editableArticle&&<button type="button" className="ws-body-label" aria-label={'编辑'+bodyLabel} onClick={e=>inspect('article',e.currentTarget)}><Pencil size={12}/> {bodyLabel}</button>}
            <div className="ws-body-content">
              {isIslandCanvas&&(drag||centerDrag)&&centerCatalog.some(x=>x.id===(centerDrag||drag))&&<div className="ws-center-drag-target" onDragOver={e=>e.preventDefault()} onDrop={dropToCenter}>拖到中央区域 · 添加或移入</div>}
              {editableArticle&&!hasCenterCards&&context!=='article'&&<button className="ws-select-body" type="button" aria-label={'选择：'+bodyLabel} onClick={e=>inspect('article',e.currentTarget.closest('.ws-body-sample')?.querySelector<HTMLElement>('.ws-body-label')??e.currentTarget)}/>}
              <PageContentPreview centerFrameDrag={isIslandCanvas&&centerCatalog.length?{source:pointer.source?.from==='center'?pointer.source.id:null,selectedModule:context==='center'?centerModule:null,target:pointer.target?.col==='center'&&pointer.target.id?{id:pointer.target.id,before:pointer.target.before}:null,labels:Object.fromEntries(centerCatalog.map(x=>[x.id,centerOrder.find(item=>item.id===x.id)?.customTitle||x.name])),onPointerDown:(e,id,tap)=>pointer.begin(e,{id,from:'center'},tap)}:undefined} scope={scope} device={device} appearance={canvasAppearance} preview={preview} centerSelected={context==='center'?(centerSelected??centerModule):null} onCenterSelect={hasCenterCards||centerCatalog.length?selectCenter:undefined} onCenterDrag={isIslandCanvas?(id=>{if(centerCatalog.some(x=>x.id===id))setCenterDrag(id||null);else setCenterDrag(null)}):undefined} onCenterDrop={isIslandCanvas?((id,target,after)=>{const index=centerOrder.findIndex(x=>x.id===target);if(index<0||id===target||!centerCatalog.some(x=>x.id===id))return;onLayout(moveIslandCenterItem(layout,scope,id,'center',index+(after?1:0),centerConfig?.dashboardSections));setCenterModule(id);setCenterSelected(null);setContext('center');setSelected(null);endDrag()}):undefined}/>
            </div></div>{columnView('right')}<StudioWidgetLayer gridRef={gridRef} data={preview.data} enabled/></div></div></div></div></div>
        {(!special&&(!appearance.sidebar.enable||appearance.sidebar.arrangement==='single'||device!=='desktop'))&&<div className="ws-breakpoint">{!appearance.sidebar.enable?'全站侧栏已关闭。':appearance.sidebar.arrangement==='single'?'当前为单栏布局，副栏不会展示。':isIslandCanvas?'海岛窄屏先显示正文，然后排列侧栏。':'此宽度下正文优先显示，副栏按博客规则隐藏。'} {narrow?'可在组件库配置隐藏卡。':'隐藏的组件仍可通过组件库定位。'}</div>}<footer className="ws-proof"><span className="ws-preview-size"><select aria-label="预览视口尺寸" title="仅改变预览设备，不会保存到博客" value={preset[device]} onChange={e=>setPreset(p=>({...p,[device]:e.target.value}))}>
          <option value="auto">自动 · {device==='desktop'?'桌面':device==='tablet'?'平板':'手机'}视口</option>
          {deviceSizes[device].map(([w,h])=><option key={w} value={w+'x'+h}>{w} × {h}</option>)}
        </select><span data-studio-dimensions="" title={focused?"自动适配：将页面有效内容铺满画布，逻辑分辨率不变。":"跟随分辨率：保留所选设备比例和博客自身边距，只缩放显示；原寸模式可以横向滚动。"}>{paperWidth} × {paperHeight}px · {Math.round(scale*100)}%{!narrow&&(zoom==='readable'?' · 自动适配':zoom==='device'?' · 跟随分辨率':'')}</span>{narrow&&device==='desktop'&&scale<.5&&<button type="button" className="ws-size-original" onClick={()=>setZoom('1')} title="桌面缩略预览，原寸可横向滚动">原寸</button>}</span><span role="status" title="设计草稿保存后才影响博客">{preview.status==='ready'?(narrow?'设计示例':'设计示例 · 未保存不影响博客'):preview.status==='loading'?'生成中…':narrow?'示例暂不可用':'设计示例暂不可用 · 可以继续调整布局'}</span></footer>
      </section>
      {compactDrawers&&panel!=='canvas'&&<button type="button" tabIndex={-1} className="ws-panel-scrim" aria-label="返回画布" onClick={()=>closePanel()}/>}
      <aside id={base+'-inspector'} aria-label="组件属性面板" className="ws-inspector ws-panel"><header className="ws-drawer-title"><h4 tabIndex={-1}>{titles[context]}</h4><button type="button" className="ws-dismiss" aria-label="关闭属性" onClick={()=>closePanel()}><X size={16}/></button></header>
        {context==='center'&&centerConfig?<>{isIslandCanvas&&portableCenter&&<div className="ws-widget-group">{instanceActions(portableCenter as Item,'center')}<label className="ws-field">组件标题<input maxLength={40} value={portableCenter.customTitle??''} placeholder="默认标题" onChange={e=>changeCenterItem({customTitle:e.target.value})}/></label><WidgetCardBgEditor key={portableCenter.id} value={portableCenter.cardBg} dark={dark} presets={centerConfig.presets} onPresets={centerConfig.onPresets} onChange={cardBg=>changeCenterItem({cardBg})}/><WidgetAppearanceTweaks key={"appearance:"+portableCenter.id} item={portableCenter as Item} onPatch={changeCenterItem} hideTitle/><div className="ws-widget-moves"><button type="button" onClick={()=>{onLayout(moveIslandCenterItem(layout,scope,portableCenter.id,'left',layout.left.length,centerConfig.dashboardSections));setContext('widget');setSelected(portableCenter.id as Id);setCenterModule(null);setCenterSelected(null)}}>移到左栏</button><button type="button" onClick={()=>{onLayout(moveIslandCenterItem(layout,scope,portableCenter.id,'right',layout.right.length,centerConfig.dashboardSections));setContext('widget');setSelected(portableCenter.id as Id);setCenterModule(null);setCenterSelected(null)}}>移到右栏</button></div></div>}{isIslandCanvas&&centerSelected&&centerCardBaseId(centerSelected)==='home-post-card'&&<IslandArticleCardControls selectedCard/>}{!portableCenter&&<CenterCardBackgroundPanel scope={scope} selected={centerSelected} dark={dark} backgrounds={centerConfig.backgrounds} heights={centerConfig.heights} onChangeHeight={centerConfig.onChangeHeight} presets={centerConfig.presets} onSelect={setCenterSelected} onDark={setCenterDark} onChange={centerConfig.onChangeCenterBg} onPresets={centerConfig.onPresets} repairCount={findDuplicateSideBackgrounds(layout,centerConfig.backgrounds,scope).length} onRepair={()=>centerConfig.onRepairSideBg(scope)}/>} {!portableCenter&&!centerSelected&&(!isIslandCanvas&&scope==='dashboard'||scope==='home')&&<CenterSectionsEditor scope={scope} showCategoryBar={centerConfig.showCategoryBar} dashboardSections={centerConfig.dashboardSections} onChangeCategoryBar={centerConfig.onChangeCategoryBar} onChangeDashboardSections={centerConfig.onChangeDashboardSections}/>}</>:context!=='widget'?renderContext(context as StudioContext,scope,preview.status==='ready'?preview.data?.theme:undefined,canvasTheme):chosen&&col&&chosenMeta?<><div className="ws-ident"><span>{icon(chosenMeta.iconKey,18)}</span><div><strong>{chosen.customTitle||chosenMeta.name}</strong><small>{chosenMeta.categoryLabel}</small></div></div>
        {instanceActions(chosen,col)}
        {isIslandCanvas&&centerCatalog.some(x=>x.id===chosen.id&&x.portable)&&<button type="button" className="ws-action" onClick={()=>{onLayout(moveIslandCenterItem(layout,scope,chosen.id,'center',centerOrder.length,centerConfig?.dashboardSections));setContext('center');setSelected(null);setCenterModule(chosen.id);setCenterSelected(null);}}>移至中央 · 展开完整版</button>}
        <StudioInspectorGroups contextKey={'widget:'+scope+':'+chosen.id+':'+canvasTheme} defaultOpen={hasOwnSettings?'settings':'cardBg'} sections={[
          ...(hasOwnSettings?[{key:'settings',title:chosenCustomDef?'自由卡片内容':'组件设置',content:<div className="ws-widget-group">
            {chosenCustomDef&&onCustomWidgetsChange?<CustomWidgetInlineEditor def={chosenCustomDef} onUpdate={nextDef=>onCustomWidgetsChange(customWidgets.map(w=>w.id===nextDef.id?nextDef:w))} onDelete={(delId:CustomWidgetId)=>{onCustomWidgetsChange(customWidgets.filter(w=>w.id!==delId));remove()}}/>:<>
            {isIslandCanvas&&chosen.id==='island-clock'?<IslandClockStyleControls value={chosen.clockStyle??'digital'} onChange={clockStyle=>changeItem({clockStyle})}/>:renderQuick(chosen.id,canvasTheme)}
            {chosenMeta.collapsible&&<label className="ws-field">本页默认展示项数<input type="number" min="1" max="50" key={scope+'-'+chosen.id+'-'+chosen.collapseAfter} defaultValue={chosen.collapseAfter??defaultWidgetCount(scope,widgetType(chosen.id) as Id,canvasTheme)??chosenMeta.defaultCollapseAfter} onBlur={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=50)changeItem({collapseAfter:n});else e.target.value=String(chosen.collapseAfter??defaultWidgetCount(scope,widgetType(chosen.id) as Id,canvasTheme)??chosenMeta.defaultCollapseAfter)}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label>}{chosenMeta.collapsible&&<WidgetCollapseDefault scope={scope} id={chosen.id} theme={canvasTheme}/>}
            {(chosen.id==='profile'||(!isIslandCanvas&&chosen.id==='toc'))&&<button type="button" className="ws-action ws-widget-more" aria-label={'设置：'+chosenMeta.name} onClick={()=>onConfigure(chosen.id,scope,col,canvasTheme)}><Settings2 size={14}/>{chosen.id==='profile'?'社交链接与详细设置':'目录显示细节'}</button>}
            {!(isIslandCanvas&&canCopyWidget(chosen.id))&&<WidgetDefaultActions scope={scope} id={chosen.id} theme={canvasTheme}/>}
            </>}
          </div>}]:[]),
          {key:'cardBg',title:'卡片背景',summary:cardBgSummary(chosen.cardBg),content:<WidgetCardBgEditor key={chosen.id} value={chosen.cardBg} dark={dark} presets={centerConfig?.presets} onPresets={centerConfig?.onPresets} onChange={cardBg=>changeItem({cardBg})}/>},
          {key:'display',title:'外观与显隐',summary:chosen.visibility?'已限设备':chosen.surfaceStyle?'自定义质感':'默认',content:<WidgetAppearanceTweaks item={chosen} onPatch={changeItem} onSyncStyleToAllPages={onSyncStyleToAllPages?()=>onSyncStyleToAllPages(chosen.id,chosen):undefined} onApplyBgToScope={onApplyBgToScope?()=>onApplyBgToScope(chosen.cardBg):undefined}/>},
          {key:'location',title:'本页位置',summary:names[col]+' · 第 '+(pos+1)+' 项',content:<div className="ws-widget-group">
            <div className="ws-widget-moves"><button type="button" aria-label="上移" disabled={pos<1} onClick={()=>place(chosen.id,col,pos-1,true)}><ArrowUp size={14}/>上移</button><button type="button" aria-label="下移" disabled={pos>=layout[col].length-1} onClick={()=>place(chosen.id,col,pos+2,true)}><ArrowDown size={14}/>下移</button><button type="button" aria-label={'移到'+names[opposite(col)]} onClick={()=>place(chosen.id,opposite(col),layout[opposite(col)].length)}><ArrowLeftRight size={14}/>移到{names[opposite(col)]}</button></div>
            <label className="ws-field">停靠方式<select aria-label="停靠方式" value={chosen.slot} onChange={e=>changeItem({slot:e.target.value as Item['slot']})}><option value="top">随页面滚动</option><option value="sticky">粘性停靠</option></select></label><WidgetSlotDefault scope={scope} id={chosen.id} theme={canvasTheme}/>
            <small className="ws-widget-help">{chosenMeta.desc}</small>
          </div>}
        ]}/>
        <button type="button" className="ws-remove" aria-label="移除组件" onClick={remove}><Trash2 size={13}/>从本页移除</button></>:<p className="ws-empty"><MousePointer2 size={20}/>从画布中选择组件，或从组件库添加。</p>}
      </aside>
    </div>{pointer.cursor&&pointer.source&&studio.current&&(()=>{const rect=studio.current!.getBoundingClientRect(),left=Math.min(Math.max(8,pointer.cursor!.x-rect.left+12),Math.max(8,rect.width-230)),top=Math.min(Math.max(8,pointer.cursor!.y-rect.top+12),Math.max(8,rect.height-42));const id=pointer.source!.id;const label=centerOrder.find(x=>x.id===id)?.customTitle||[...layout.left,...layout.right].find(x=>x.id===id)?.customTitle||centerCatalog.find(x=>x.id===id)?.name||metaOf(id as Id).name;return <div className="ws-pointer-ghost" data-pointer-drag-label={id} style={{left:left+studio.current!.scrollLeft,top:top+studio.current!.scrollTop}}><GripVertical size={15}/><span>{label}</span></div>})()}<span className="ws-sr" role="status">{message}</span>
  </div>
}
