import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import {
  Undo2, Redo2, Bold, Italic, Strikethrough, Underline, Highlighter, Heading,
  Eraser, Pilcrow, Palette, PaintBucket, List, ListOrdered, ListChecks, Quote,
  IndentIncrease, IndentDecrease, Link2, Image, Table2, Minus, Code2, FolderTree,
  FileCode2, ChevronsUpDown, PanelsTopLeft, ListStart, LayoutGrid, MessageSquareQuote,
  Ellipsis, ChevronDown, ChevronLeft, ChevronRight, Waves, Check, AlignLeft, SlidersHorizontal, type LucideIcon,
} from 'lucide-react';
import './ArticleEditorToolbar.css';

export interface ArticleEditorAssists {smartInput:boolean;folding:boolean;highlight:boolean}
export interface ArticleEditorToolbarProps {
  onCommand:(command:string,option?:string)=>void;
  canUndo:boolean;
  canRedo:boolean;
  disabled?:boolean;
  assists?:ArticleEditorAssists;
  onAssistChange?:(key:keyof ArticleEditorAssists,enabled:boolean)=>void;
}
type MenuKey='heading'|'list'|'color'|'background'|'insert'|'advanced'|'code'|'more'|'file-tree-options'|'collapse-options'|'admonition-options'|'assist'|'rich-inline'|'diagram-options'|'grid-options'|'media-options';
type Item={command:string;label:string;icon:LucideIcon;option?:string;hint?:string};
const headings:Item[]=[
  {command:'heading',option:'0',label:'正文',icon:Pilcrow},
  ...Array.from({length:6},(_,i)=>({command:'heading',option:String(i+1),label:'标题 '+(i+1),icon:Heading,hint:'H'+(i+1)})),
];
const lists:Item[]=[
  {command:'quote',label:'引用',icon:Quote},{command:'unordered',label:'无序列表',icon:List},
  {command:'ordered',label:'有序列表',icon:ListOrdered},{command:'task',label:'任务列表',icon:ListChecks},
  {command:'indent',label:'增加缩进',icon:IndentIncrease},{command:'outdent',label:'减少缩进',icon:IndentDecrease},
];
const inserts:Item[]=[
  {command:'link',label:'链接',icon:Link2},{command:'image',label:'图片',icon:Image},
  {command:'table',label:'表格',icon:Table2},{command:'hr',label:'分隔线',icon:Minus},
  {command:'clear',label:'清除格式',icon:Eraser},{command:'format-markdown',label:'格式化 Markdown',icon:AlignLeft},
];
type AdvancedEntry=Item&{submenu?:MenuKey};
const advanced:AdvancedEntry[]=[
  {command:'file-tree',label:'文件树',icon:FolderTree,submenu:'file-tree-options'},
  {command:'code-tree',label:'代码文件树',icon:FileCode2},
  {command:'collapse',label:'折叠内容',icon:ChevronsUpDown,submenu:'collapse-options'},
  {command:'tabs',label:'标签页',icon:PanelsTopLeft},
  {command:'steps',label:'步骤列表',icon:ListStart},
  {command:'fields',label:'字段说明',icon:ListChecks},
  {command:'admonition',label:'提示框',icon:MessageSquareQuote,submenu:'admonition-options'},
  {command:'rich-inline',label:'文字标记与注释',icon:Highlighter,submenu:'rich-inline'},
  {command:'math-inline',label:'行内数学公式',icon:Code2},
  {command:'math-block',label:'独立数学公式',icon:Code2},
  {command:'mermaid',label:'Mermaid 图表',icon:FolderTree,submenu:'diagram-options'},
  {command:'grid',label:'图片网格',icon:Image,submenu:'grid-options'},
  {command:'media',label:'仓库卡片与媒体',icon:Link2,submenu:'media-options'},
];
const treeOptions:Item[]=[
  {command:'file-tree',label:'列表格式',icon:List,hint:'Markdown'},
  {command:'file-tree',option:'fence',label:'字符树格式',icon:Code2,hint:'Unicode'},
];
const admonitionOptions:Item[]=[
  ...(['note','tip','info','warning','caution','important','details'] as const).map((option,i)=>({command:'admonition',option,label:['备注','技巧','信息','警告','注意','重要','详情'][i],icon:MessageSquareQuote})),
];
const advancedSubmenu=(key:MenuKey|null)=>key==='file-tree-options'||key==='collapse-options'||key==='admonition-options'||key==='rich-inline'||key==='diagram-options'||key==='grid-options'||key==='media-options';
const colors=[
  {value:'#ef4444',name:'朱红'},{value:'#f97316',name:'橙色'},{value:'#eab308',name:'黄色'},
  {value:'#16a34a',name:'绿色'},{value:'#0891b2',name:'青色'},{value:'#2563eb',name:'蓝色'},
  {value:'#7c3aed',name:'紫色'},{value:'#db2777',name:'玫红'},{value:'#64748b',name:'灰色'},
  {value:'#111827',name:'近黑'},{value:'#ffffff',name:'白色'},
];
const backgrounds=[
  {value:'#fee2e2',name:'淡红'},{value:'#ffedd5',name:'淡橙'},{value:'#fef9c3',name:'淡黄'},
  {value:'#dcfce7',name:'淡绿'},{value:'#cffafe',name:'淡青'},{value:'#dbeafe',name:'淡蓝'},
  {value:'#ede9fe',name:'淡紫'},{value:'#fce7f3',name:'淡粉'},{value:'#e2e8f0',name:'淡灰'},
];
const languages=['text','javascript','typescript','tsx','jsx','python','java','html','css','json','bash','shell','sql','yaml','markdown','c','cpp','go','rust','powershell','diff'];
const keepSelection=(e:PointerEvent<HTMLButtonElement>)=>{if(e.button===0)e.preventDefault()};
function ToolButton({icon:Icon,label,onClick,disabled=false,expanded,menu=false,children,mobileHidden=false,shortcut}:{icon:LucideIcon;label:string;onClick:()=>void;disabled?:boolean;expanded?:boolean;menu?:boolean;children?:ReactNode;mobileHidden?:boolean;shortcut?:string}){
  return <button className={'aet-tool'+(menu?' aet-menu-trigger':'')+(mobileHidden?' aet-mobile-hidden':'')} type="button" aria-label={label} title={shortcut?label+" ("+shortcut.replaceAll("Control","Ctrl")+")":label} aria-keyshortcuts={shortcut} disabled={disabled} aria-haspopup={menu?'dialog':undefined} aria-expanded={menu?expanded:undefined} onPointerDown={keepSelection} onClick={onClick}><Icon size={16} strokeWidth={1.9}/>{children}{menu&&<ChevronDown className="aet-chevron" size={11}/>}</button>;
}
export default function ArticleEditorToolbar({onCommand,canUndo,canRedo,disabled=false,assists,onAssistChange}:ArticleEditorToolbarProps){
  const [menu,setMenu]=useState<MenuKey|null>(null),[custom,setCustom]=useState('#7c3aed');
  const [gridColumns,setGridColumns]=useState(2),[gridAspect,setGridAspect]=useState('16/9'),[gridFit,setGridFit]=useState('cover');
  const [accordion,setAccordion]=useState(false),[collapseExpanded,setCollapseExpanded]=useState(false);
  const [language,setLanguage]=useState('typescript'),[codeTitle,setCodeTitle]=useState(''),[markers,setMarkers]=useState(''),[lineNumbers,setLineNumbers]=useState(false),[pasteCode,setPasteCode]=useState('');
  const root=useRef<HTMLDivElement>(null),popover=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement|null>(null);
 const [menuHeight,setMenuHeight]=useState(420);
  const close=(returnFocus=false)=>{setMenu(null);if(returnFocus)trigger.current?.focus({preventScroll:true})};
  useEffect(()=>{if(!menu)return;const handle=(e:globalThis.PointerEvent)=>{if(!root.current?.contains(e.target as Node))setMenu(null)};document.addEventListener('pointerdown',handle,true);return()=>document.removeEventListener('pointerdown',handle,true)},[menu]);
  useEffect(()=>{if(!menu)return;const id=requestAnimationFrame(()=>[...(popover.current?.querySelectorAll<HTMLElement>('button:not([disabled]):not(.aet-mobile-back):not(.aet-submenu-back),select:not([disabled]),input:not([disabled])')??[])].find(el=>el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden')?.focus({preventScroll:true}));return()=>cancelAnimationFrame(id)},[menu]);
  useEffect(()=>{if(disabled)setMenu(null)},[disabled]);
  useEffect(()=>{if(menu!=='code')setPasteCode('')},[menu]);
  useEffect(()=>{if(!menu||!root.current)return;const r=root.current,pane=r.closest(".aw-editor")??r.parentElement;if(!pane)return;const measure=()=>{const viewport=window.visualViewport;const bottom=Math.min(pane.getBoundingClientRect().bottom,viewport?viewport.offsetTop+viewport.height:innerHeight);setMenuHeight(Math.max(100,Math.min(420,Math.floor(bottom-r.getBoundingClientRect().bottom-8))))};measure();const observer=new ResizeObserver(measure);observer.observe(pane);observer.observe(r);window.addEventListener("resize",measure);window.visualViewport?.addEventListener("resize",measure);return()=>{observer.disconnect();window.removeEventListener("resize",measure);window.visualViewport?.removeEventListener("resize",measure)}},[menu]);
  const choose=(command:string,option?:string)=>{if(disabled)return;setMenu(null);onCommand(command,option)};
  const open=(key:MenuKey)=>()=>{const candidate=root.current?.querySelector<HTMLButtonElement>('[data-aet-key="'+key+'"] button')??null;trigger.current=candidate?.getClientRects().length?candidate:root.current?.querySelector<HTMLButtonElement>('[data-aet-key="more"] button')??null;setMenu(v=>v===key?null:key)};
  const back=()=>{if(advancedSubmenu(menu)){setMenu('advanced');return}setMenu('more')};
  const escape=()=>{if(advancedSubmenu(menu)){back();return}close(true)};
  const menuKey=(e:KeyboardEvent<HTMLDivElement>)=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();escape();return}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||!(e.target instanceof HTMLButtonElement))return;
    const buttons=[...(popover.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])')??[])].filter(el=>el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden');if(!buttons.length)return;
    const i=buttons.indexOf(e.target);if(i<0)return;e.preventDefault();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();
  };
  const shortcuts:Record<string,string>={undo:"Control+Z Meta+Z",redo:"Control+Y Control+Shift+Z Meta+Shift+Z",bold:"Control+B Meta+B",italic:"Control+I Meta+I",underline:"Control+U Meta+U",link:"Control+K Meta+K"};
 const tool=(command:string,label:string,icon:LucideIcon,available=true,mobileHidden=false)=><ToolButton mobileHidden={mobileHidden} shortcut={shortcuts[command]} key={command} icon={icon} label={label} disabled={disabled||!available} onClick={()=>choose(command)}/>;
  const triggerButton=(key:MenuKey, label:string,icon:LucideIcon,mobileHidden=false)=><span className={"aet-trigger-wrap"+(mobileHidden?" aet-mobile-hidden":"")+(key==="more"?" aet-mobile-more":"")} data-aet-key={key}><ToolButton icon={icon} label={label} menu expanded={menu===key||(key==='advanced'&&advancedSubmenu(menu))} disabled={disabled} onClick={open(key)}/></span>;
  const item=(entry:Item)=><button className="aet-menu-item" type="button" key={entry.command+':'+(entry.option||'')} onPointerDown={keepSelection} onClick={()=>choose(entry.command,entry.option)}><entry.icon size={16}/><span>{entry.label}</span>{entry.hint&&<kbd>{entry.hint}</kbd>}</button>;
  const menuTitles:Record<MenuKey,string>={heading:'段落样式',list:'列表与引用',color:'文字颜色',background:'文字底色',insert:'插入内容',advanced:'高级组件',code:'代码块',more:'更多工具','file-tree-options':'文件树 · 格式','collapse-options':'折叠内容 · 选项','admonition-options':'提示框 · 类型',assist:'编辑辅助','rich-inline':'文字标记与注释','diagram-options':'Mermaid 图表','grid-options':'图片网格配置','media-options':'仓库卡片与媒体'};
  const isColor=menu==='color'||menu==='background';
  return <div ref={root} className="article-editor-toolbar" role="toolbar" aria-label="Markdown 编辑工具栏" onKeyDown={e=>{if(e.key==='Escape'&&menu){e.preventDefault();e.stopPropagation();escape()}}}>
    <div className="aet-group aet-history">{tool('undo','撤销',Undo2,canUndo)}{tool('redo','重做',Redo2,canRedo)}</div>
    <div className="aet-group">{triggerButton('heading','段落样式',Heading)}{tool('bold','加粗',Bold)}{tool('italic','斜体',Italic)}{tool('strike','删除线',Strikethrough,true,true)}{tool('underline','下划线',Underline,true,true)}{tool('wavy','波浪下划线',Waves,true,true)}{tool('highlight','高亮',Highlighter,true,true)}{triggerButton('color','文字颜色',Palette,true)}{triggerButton('background','文字底色',PaintBucket,true)}</div>
    <div className="aet-group aet-mobile-hidden">{triggerButton('list','列表与引用',List)}{tool('link','插入链接',Link2)}{tool('image','插入图片',Image)}{triggerButton('insert','更多插入',Ellipsis)}{triggerButton('code','插入代码块',Code2)}{triggerButton('advanced','高级组件',LayoutGrid)}{assists&&triggerButton('assist','编辑辅助',SlidersHorizontal)}</div>{triggerButton('more','更多工具',Ellipsis)}
    {menu&&<div ref={popover} className="aet-popover" data-aet-menu={menu} role="dialog" aria-label={menuTitles[menu]} onKeyDown={menuKey} style={{maxHeight:menuHeight}}>
      <div className="aet-popover-title">{menu!=="more"&&<button className={advancedSubmenu(menu)?"aet-submenu-back":"aet-mobile-back"} type="button" aria-label={advancedSubmenu(menu)?"返回高级组件":"返回更多工具"} onPointerDown={keepSelection} onClick={back}><ChevronLeft size={15}/></button>}{menuTitles[menu]}</div>
      {menu==="more"&&<div className="aet-menu-grid">{[{command:"highlight",label:"高亮",icon:Highlighter},{command:"strike",label:"删除线",icon:Strikethrough},{command:"underline",label:"下划线",icon:Underline},{command:"wavy",label:"波浪下划线",icon:Waves},{command:"link",label:"插入链接",icon:Link2},{command:"image",label:"插入图片",icon:Image}].map(item)}{([{key:"color",label:"文字颜色",icon:Palette},{key:"background",label:"文字底色",icon:PaintBucket},{key:"list",label:"列表与引用",icon:List},{key:"insert",label:"更多插入",icon:Ellipsis},{key:"code",label:"插入代码块",icon:Code2},{key:"advanced",label:"高级组件",icon:LayoutGrid},...(assists?[{key:"assist",label:"编辑辅助",icon:SlidersHorizontal}]:[])] as {key:MenuKey;label:string;icon:LucideIcon}[]).map(entry=><button key={entry.key} className="aet-menu-item" type="button" aria-haspopup="dialog" onPointerDown={keepSelection} onClick={()=>setMenu(entry.key)}><entry.icon size={16}/><span>{entry.label}</span><ChevronDown size={12}/></button>)}</div>}
      {menu==='assist'&&assists&&<div className="aet-assists"><label className="aet-assist-row"><span><strong>智能输入</strong><small>成对符号、列表和任务续写；代码/输入法不干扰</small></span><input type="checkbox" aria-label="智能输入" checked={assists.smartInput} onChange={e=>onAssistChange?.('smartInput',e.target.checked)}/></label><label className="aet-assist-row"><span><strong>源码折叠</strong><small>在行号旁收起标题或代码，原文不变</small></span><input type="checkbox" aria-label="源码折叠" checked={assists.folding} onChange={e=>onAssistChange?.('folding',e.target.checked)}/></label><label className="aet-assist-row"><span><strong>选词高亮</strong><small>选中词语时标出可见的相同文字</small></span><input type="checkbox" aria-label="选词高亮" checked={assists.highlight} onChange={e=>onAssistChange?.('highlight',e.target.checked)}/></label><p>仅当前写作会话生效，不修改文章或网站设置。</p></div>}
      {menu==='heading'&&<div className="aet-menu-grid">{headings.map(item)}</div>}
      {menu==='list'&&<div className="aet-menu-grid">{lists.map(item)}</div>}
      {menu==='insert'&&<div className="aet-menu-grid">{inserts.filter(x=>!['link','image'].includes(x.command)).map(item)}</div>}
      {menu==='advanced'&&<div className="aet-advanced-list">{advanced.map(entry=>entry.submenu?<button key={entry.command} className="aet-menu-item" type="button" aria-haspopup="dialog" onPointerDown={keepSelection} onClick={()=>{if(entry.submenu==='collapse-options'){setAccordion(false);setCollapseExpanded(false)}setMenu(entry.submenu!)}}><entry.icon size={16}/><span>{entry.label}</span><ChevronRight className="aet-submenu-chevron" size={15}/></button>:item(entry))}</div>}
      {menu==='rich-inline'&&<div className="aet-menu-grid">{['primary','secondary','tertiary','error','tip'].map((option,i)=>item({command:'semantic-marker',option,label:['主色高亮','次色高亮','第三色高亮','错误高亮','提示高亮'][i],icon:Highlighter}))}{item({command:'spoiler',label:'剧透隐藏',icon:Highlighter})}{item({command:'abbreviation',label:'术语缩写',icon:MessageSquareQuote})}{item({command:'annotation',label:'内容注释',icon:MessageSquareQuote})}{item({command:'annotation',option:'rich',label:'富文本注释',icon:MessageSquareQuote})}</div>}
      {menu==='diagram-options'&&<div className="aet-menu-grid">{['flowchart','sequence','class','state','er','pie','gantt','mindmap'].map((option,i)=>item({command:'mermaid',option,label:['流程图','时序图','类图','状态图','实体关系图','饼图','甘特图','思维导图'][i],icon:FolderTree}))}</div>}
      {menu==='grid-options'&&<div className="aet-code-fields"><label>列数<select value={gridColumns} onChange={e=>setGridColumns(Number(e.target.value))}>{[1,2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label><label>宽高比<select value={gridAspect} onChange={e=>setGridAspect(e.target.value)}>{['auto','1/1','4/3','3/4','16/9','9/16'].map(v=><option key={v}>{v}</option>)}</select></label><label>适配<select value={gridFit} onChange={e=>setGridFit(e.target.value)}><option value="cover">裁切铺满</option><option value="contain">完整包含</option></select></label><button type="button" className="aet-confirm" onPointerDown={keepSelection} onClick={()=>choose('grid',JSON.stringify({columns:gridColumns,aspect:gridAspect,fit:gridFit}))}><Check size={15}/>插入图片网格</button></div>}
      {menu==='media-options'&&<div className="aet-advanced-list"><p className="aet-help">仅插入待填写的 Markdown 参数，不自动联网或播放。</p>{['github','youtube','bilibili','acfun','artplayer','audio-reader'].map((command,i)=>item({command,label:['GitHub 仓库卡片','YouTube 视频','哔哩哔哩视频','AcFun 视频','视频播放器','音频播放器'][i],icon:Link2}))}</div>}
      {menu==='file-tree-options'&&<div className="aet-advanced-list">{treeOptions.map(item)}</div>}
      {menu==='admonition-options'&&<div className="aet-menu-grid">{admonitionOptions.map(item)}</div>}
      {menu==='collapse-options'&&<div className="aet-collapse-options"><label className="aet-check"><input type="checkbox" checked={accordion} onChange={e=>setAccordion(e.target.checked)}/>手风琴（一次展开一项）</label><label className="aet-check"><input type="checkbox" checked={collapseExpanded} onChange={e=>setCollapseExpanded(e.target.checked)}/>默认展开</label><button className="aet-confirm" type="button" onPointerDown={keepSelection} onClick={()=>choose('collapse',[accordion?'accordion':'',collapseExpanded?'expand':''].filter(Boolean).join(' ')||undefined)}><Check size={15}/>插入折叠内容</button></div>}
      {isColor&&<><div className="aet-swatches">{(menu==='color'?colors:backgrounds).map(c=><button type="button" key={c.value} className="aet-swatch" style={{'--aet-swatch':c.value} as React.CSSProperties} aria-label={c.name+' '+c.value} title={c.name+' '+c.value} onPointerDown={keepSelection} onClick={()=>choose(menu,c.value)}/>)}</div><div className="aet-custom-color"><label>自定义颜色<input aria-label="自定义颜色" type="color" value={/^#[0-9a-f]{6}$/i.test(custom)?custom:'#7c3aed'} onChange={e=>setCustom(e.target.value)}/></label><input aria-label="十六进制颜色" value={custom} maxLength={7} placeholder="#7c3aed" onChange={e=>setCustom(e.target.value)}/><button type="button" className="aet-confirm" disabled={!/^#[0-9a-f]{6}$/i.test(custom)} onPointerDown={keepSelection} onClick={()=>choose(menu,custom)}><Check size={15}/>应用</button></div></>}
      {menu==='code'&&<div className="aet-code-fields"><label>语言<select aria-label="代码语言" value={language} onChange={e=>setLanguage(e.target.value)}>{languages.map(l=><option key={l} value={l}>{l}</option>)}</select></label><label>文件名 / 标题<input aria-label="代码块标题" value={codeTitle} maxLength={100} placeholder="例如 src/main.ts" onChange={e=>setCodeTitle(e.target.value)}/></label><label>高亮行<input aria-label="代码高亮行" value={markers} placeholder="例如 2,5-7" maxLength={100} onChange={e=>setMarkers(e.target.value)}/></label><label className="aet-check"><input type="checkbox" checked={lineNumbers} onChange={e=>setLineNumbers(e.target.checked)}/>显示行号</label><label>粘贴代码（可选）<textarea aria-label="粘贴代码（可选）" value={pasteCode} maxLength={120000} placeholder="在此粘贴本地代码；留空使用当前选区或示例" onChange={e=>setPasteCode(e.target.value)}/></label><button className="aet-confirm" type="button" disabled={!!markers&&!/^\s*\d+(?:\s*-\s*\d+)?(?:\s*,\s*\d+(?:\s*-\s*\d+)?)*\s*$/.test(markers)} onPointerDown={keepSelection} onClick={()=>choose(pasteCode?'paste-code':'code',JSON.stringify({language,title:codeTitle.trim(),highlight:markers.replace(/\s+/g,""),lineNumbers,...(pasteCode?{paste:pasteCode}:{})}))}><Check size={15}/>插入代码块</button></div>}
    </div>}
  </div>;
}
