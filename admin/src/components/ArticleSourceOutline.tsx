import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ChevronDown, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import './ArticleSourceOutline.css';

export interface ArticleSourceHeading {line:number;level:number;text:string}
type Branch=ArticleSourceHeading&{number:string;children:Branch[]};
function outlineTree(headings:ArticleSourceHeading[]):Branch[]{
  const roots:Branch[]=[],stack:Branch[]=[];
  for(const heading of headings){
    while(stack.length&&stack[stack.length-1].level>=heading.level)stack.pop();
    const parent=stack.at(-1),siblings=parent?parent.children:roots;
    const node:Branch={...heading,number:parent?parent.number+'.'+(siblings.length+1):String(siblings.length+1),children:[]};
    siblings.push(node);stack.push(node);
  }
  return roots;
}
const keyOf=(node:Branch)=>node.line+':'+node.text;
function listBranches(nodes:Branch[]):Branch[]{return nodes.flatMap(n=>[...(n.children.length?[n]:[]),...listBranches(n.children)])}
/** The source-only view has no public article frame, so its one directory is
 * rendered here with the same hierarchy, controls, active row and progress. */
export default function ArticleSourceOutline({headings,activeLine,progress,onJump,onClose}:{
  headings:ArticleSourceHeading[];activeLine:number|null;progress:number;
  onJump:(heading:ArticleSourceHeading)=>void;onClose:()=>void;
}){
  const nodes=useMemo(()=>outlineTree(headings),[headings]);
  const [folded,setFolded]=useState<Set<string>>(()=>new Set());
  useEffect(()=>{
    if(activeLine===null)return;
    function ancestors(items:Branch[]):string[]|null{
      for(const item of items){if(item.line===activeLine)return [];const found=ancestors(item.children);if(found)return [keyOf(item),...found]}
      return null;
    }
    const path=ancestors(nodes);
    if(path?.length)setFolded(previous=>{if(!path.some(k=>previous.has(k)))return previous;const next=new Set(previous);path.forEach(k=>next.delete(k));return next});
  },[activeLine,nodes]);
  const active=(node:Branch)=>node.line===activeLine;
  const toggle=(node:Branch)=>setFolded(previous=>{const next=new Set(previous),key=keyOf(node);if(next.has(key))next.delete(key);else next.add(key);return next});
  function render(items:Branch[],depth=0){return <ul className="aw-source-toc-list">{items.map(node=>{
    const closed=folded.has(keyOf(node)),branch=node.children.length>0;
    return <li key={keyOf(node)}><div className={'aw-source-toc-row'+(active(node)?' active':'')} style={{paddingInlineStart:Math.min(42,depth*12)+4}}>
      <button type="button" className="aw-source-toc-link" aria-current={active(node)?'location':undefined} title={node.text} onClick={()=>onJump(node)}><span className="aw-source-toc-number">{node.number}</span><span>{node.text}</span></button>
      {branch&&<button type="button" className="aw-source-toc-branch" aria-label={(closed?'展开 ':'折叠 ')+node.text} aria-expanded={!closed} onClick={()=>toggle(node)}>{closed?<ChevronRight size={15}/>:<ChevronDown size={15}/>}</button>}
    </div>{branch&&!closed&&render(node.children,depth+1)}</li>})}</ul>}
  const clamped=Math.min(100,Math.max(0,Math.round(progress)));
  return <section data-source-toc className="aw-source-toc" aria-label="文章目录" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}}}>
    <header><h2>文章目录</h2><button type="button" aria-label="收起目录" title="收起目录" className="aw-source-toc-close" onClick={onClose}><ChevronRight size={20}/></button></header>
    <div className="aw-source-toc-controls"><div className="aw-source-toc-progress"><span>阅读进度</span><b>{clamped}%</b><div role="progressbar" aria-label="源码阅读进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={clamped}><i style={{width:clamped+'%'}}/></div></div>
      <button type="button" aria-label="全部展开" title="全部展开" onClick={()=>setFolded(new Set())}><ChevronsUpDown size={16}/></button>
      <button type="button" aria-label="全部折叠" title="全部折叠" onClick={()=>setFolded(new Set(listBranches(nodes).map(keyOf)))}><ChevronsDownUp size={16}/></button>
    </div>
    <nav aria-label="源码标题" className="aw-source-toc-scroll">{nodes.length?render(nodes):<p className="aw-source-toc-empty">暂无目录</p>}</nav>
  </section>;
}
