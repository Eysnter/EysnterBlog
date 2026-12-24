import { CalendarDays, BookOpen, Type, MousePointer2, Sparkles, ChevronRight, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import {ProfileStyleThumbnail,ProfileAvatarThumbnail,type WidgetStudioPublicPreview} from './WidgetStudioContent';
import './StyleThumbnail.css';

interface Props { kind: string; value: string; preview?:WidgetStudioPublicPreview; }
const EMPTY_PROFILE:WidgetStudioPublicPreview={status:'unavailable'};
function Lines({count=2}:{count?:number}) {return <span className="st-lines">{Array.from({length:count},(_,i)=><i key={i}/>)}</span>}
function MiniCover(){return <span className="st-cover-art"><i/><i/><i/></span>}
function Meta({icons=false}:{icons?:boolean}){return <span className={'st-meta'+(icons?' st-meta-icons':'')}>{icons?<><span><CalendarDays/>05-23</span><span><BookOpen/>随笔</span><span><Type/>430</span></> : <span>05-23 · 随笔 · 430 字</span>}</span>}
function Article({value,kind}:{value:string;kind:string}){
 if(kind==='cover-badge')return <span className="st-pair"><span className="st-article st-small"><span className="st-article-body"><b>文章标题</b><Lines/></span><MiniCover/>{value!=='off'&&<span className="st-category">随笔</span>}</span><span className="st-article st-small st-no-cover"><span className="st-article-body"><b>无封面</b><Lines/></span><span className="st-next"><ChevronRight/></span>{value==='all'&&<span className="st-category">随笔</span>}</span></span>;
 const isCover=kind==='cover'||kind==='cover-hover';
 return <span className={'st-article st-'+kind+'-'+value}>
   <span className="st-article-body"><b>春日随笔</b>{kind==='meta'&&value!=='bottom-text'&&<Meta icons={value==='shirone'}/>}<Lines/>{kind==='meta'&&value==='bottom-text'&&<Meta/>}{kind!=='meta'&&<span className="st-mini-tags"><i>生活</i><i>记录</i></span>}</span>
   {isCover?<MiniCover/>:<span className="st-next"><ChevronRight/></span>}
   {kind==='border-hover'||kind==='text-hover'||kind==='cover-hover'?<MousePointer2 className="st-pointer"/>:null}
 </span>;
}
function Sidebar({kind,value}:{kind:string;value:string}){
 const dual=kind==='sidebar-layout'&&value==='dual',primaryRight=kind==='sidebar-side'&&value==='right';
 const boxes=(primary:boolean)=><span className={'st-page-side'+(primary?' st-side-primary':'')}><i/><i/><i/></span>;
 return <span className="st-page-frame"><span className="st-page-top"><i/><i/><i/></span><span className="st-page-body">{(!primaryRight||dual)&&boxes(!primaryRight)}<span className="st-page-main"><span><b/><Lines/></span><span><b/><Lines/></span></span>{(dual||primaryRight)&&boxes(primaryRight)}</span></span>;
}
function TocArt({kind,value}:{kind:string;value:string}){
 const tree=kind!=='toc'||value==='tree';
 const indicator=kind==='toc-indicator'?value:'single';
 const badge=kind==='toc-badge'?value:'layered';
 const collapsed=kind==='toc-expand'&&value==='collapsed';
 const first=kind==='toc-expand'&&value==='first';
 const rows=collapsed?[0,3]:first?[0,1,3]:[0,1,2,3];
 return <span className={'st-toc '+(tree?'st-toc-tree':'st-toc-flat')+' st-indicator-'+indicator}><span className="st-toc-head"><b>目录</b><span className="st-progress"><i/></span></span><span className="st-toc-rows">{rows.map((i)=><span className={'st-toc-row st-toc-level-'+(i===3?0:i)+(i===1||i===2?' st-toc-visible':'')+(i===1?' st-toc-current':'')} key={i}>{tree&&i!==2&&<ChevronDown className="st-fold"/>}{badge!=='minimal'&&(badge==='dot'?<i className="st-dot"/>:badge==='number'?<i className="st-number">{['1','1.1','1.1.1','2'][i]}</i>:<i className={'st-layer st-layer-'+(i===3?0:i)}>{i===0?'1':i===3?'2':i===2?'○':'•'}</i>)}<span>{['开始探索','学习与实践','小小发现','总结'][i]}</span></span>)}</span></span>;
}
function Brand({value,preview}:{value:string;preview:WidgetStudioPublicPreview}){return <span className="st-brand"><span className="st-brand-bar">{value==='accent'?<i className="st-brand-accent"/>:value==='avatar'?<span className="st-live-brand-avatar"><ProfileAvatarThumbnail preview={preview}/></span>:value==='custom'?<span className="st-custom-logo"><Sparkles/></span>:null}<b>{preview.data?.name||'我的博客'}</b><span className="st-brand-actions"><i/><i/></span></span><Lines count={1}/></span>}
function Tags({kind,value}:{kind:string;value:string}){
 const labels=kind==='tag-sort'&&value==='alpha'?['Astro','CSS','Vue','生活','随笔']:kind==='tag-sort'&&value==='count'?['生活','前端','日常','Astro','学习']:kind==='tag-sort'&&value==='smart-pack'?['前端开发','Vue','CSS','日常','学习']:['前端','生活','Astro','TypeScript','随笔'];
 return <span className={'st-tag-card st-tag-'+(kind==='tag-chip'?value:'shirone')}><b>标签</b><span>{labels.map(x=><i key={x}>{x}</i>)}</span></span>;
}
/** Tiny, inert visual examples of existing style settings. These are static illustrative
 * samples only: never display private content or connect to the backend. */
export function StyleThumbnail({kind,value,preview=EMPTY_PROFILE}:Props){
 let sample:ReactNode;
 switch(kind){
  case 'profile':sample=<ProfileStyleThumbnail value={value} preview={preview}/>;break;
  case 'tag-chip':case 'tag-sort':sample=<Tags kind={kind} value={value}/>;break;
  case 'cover':case 'cover-hover':case 'meta':case 'border-hover':case 'text-hover':case 'cover-badge':sample=<Article kind={kind} value={value}/>;break;
  case 'post-list':case 'card-width':case 'cover-position':sample=<LayoutSample kind={kind} value={value}/>;break;case 'sidebar-layout':case 'sidebar-side':sample=<Sidebar kind={kind} value={value}/>;break;
  case 'toc':case 'toc-badge':case 'toc-indicator':case 'toc-expand':sample=<TocArt kind={kind} value={value}/>;break;
  case 'brand':sample=<Brand value={value} preview={preview}/>;break;
  default:return null;
 }
 return <span className={'style-thumbnail st-kind-'+kind} data-style-preview-kind={kind} data-style-preview-value={value} aria-hidden="true">{sample}</span>;
}
export default StyleThumbnail;

type ArticleSampleProps={cover:string;side:string;meta:string;badge:string;list:string;coverDisplay?:string;cardWidth?:string};
export function ArticleStyleSample({cover,side,meta,badge,list,coverDisplay='follow',cardWidth='regular'}:ArticleSampleProps){
 const grid=list==='grid';
 function mini(withCover:boolean,n:number){ withCover=coverDisplay!=='hide'&&(coverDisplay==='show'||withCover);
   return <span className={'st-composed-card '+(withCover?'st-with-cover':'st-without-cover')+(cover==='full-height'?' st-bleed':' st-inset')} key={n}>
    {withCover&&<span className="st-composed-art"><MiniCover/>{badge!=='off'&&<span className="st-category">技术笔记</span>}</span>}
    <span className="st-composed-body"><b>{['初春的微光','用 Astro 写博客'][n%2]}</b>{meta!=='bottom-text'&&<Meta icons={meta==='shirone'}/>}<span className="st-composed-snippet">记录生活、学习与热爱。</span><span className="st-mini-tags"><i>博客</i><i>日常</i></span>{meta==='bottom-text'&&<Meta/>}</span>
    {!withCover&&badge==='all'&&<span className="st-category">技术笔记</span>}
   </span>
 }
 return <span className={'style-thumbnail st-composed st-list-'+(grid?'grid':'list')+' st-side-'+side+' st-width-'+cardWidth} data-style-composed-cover={cover} data-style-composed-side={side} data-style-composed-meta={meta} data-style-composed-badge={badge} data-style-composed-list={list} data-style-composed-cover-display={coverDisplay} data-style-composed-card-width={cardWidth} aria-hidden="true">{mini(true,0)}{mini(false,1)}{grid&&cardWidth==='compact'&&mini(true,2)}</span>
}
function LayoutSample({kind,value}:{kind:string;value:string}){
 if(kind==='cover-position')return <span className={'st-article st-cover-'+(value==='left'?'left':'right')}><span className="st-article-body"><b>春日随笔</b><Lines/><span className="st-mini-tags"><i>生活</i></span></span><MiniCover/></span>;
 const cols=kind==='post-list'?(value==='grid'?2:1):value==='compact'?3:value==='relaxed'?1:2;
 return <span className={'st-list-mini st-cols-'+cols}>{Array.from({length:cols===1?2:cols},(_,i)=><span key={i} className="st-list-mini-card"><MiniCover/><span><b/><Lines/></span></span>)}</span>
}
