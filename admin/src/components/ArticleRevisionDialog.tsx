import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {History,RotateCcw,X,AlertTriangle,Plus,Minus,Equal} from 'lucide-react';
import {diffArticleRevision,restoreRevisionHunk,type RevisionDiffLine} from '../utils/articleRevisionDiff';
import './ArticleRevisionDialog.css';

export interface ArticleRevisionItem{id:string|number;label?:string;date?:string;title?:string;}
export interface ArticleRevisionDialogProps{
 revisions:ArticleRevisionItem[];selectedId:string|number|null;selectedBody:string|null;currentBody:string;
 loading?:boolean;error?:string;notice?:string;disabled?:boolean;protected?:boolean;
 onSelect:(id:string|number)=>void;onRestoreBody:(body:string)=>void;onRestoreHunk:(body:string)=>void;onClose:()=>void;
}
type DisplayRow={kind:'line';line:RevisionDiffLine;index:number}|{kind:'gap';count:number;index:number};
function contextualRows(lines:RevisionDiffLine[],showAll:boolean):DisplayRow[]{
 if(showAll)return lines.map((line,index)=>({kind:'line',line,index}));
 const visible=new Set<number>();for(let i=0;i<lines.length;i++)if(lines[i].kind!=='equal')for(let j=Math.max(0,i-3);j<=Math.min(lines.length-1,i+3);j++)visible.add(j);
 const out:DisplayRow[]=[];for(let i=0;i<lines.length;){if(visible.has(i)){out.push({kind:'line',line:lines[i],index:i++});continue}const start=i;while(i<lines.length&&!visible.has(i))i++;out.push({kind:'gap',count:i-start,index:start})}return out;
}
function label(item:ArticleRevisionItem){if(item.label)return item.label;if(item.date){const date=new Date(item.date);if(!Number.isNaN(date.getTime()))return date.toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});return item.date}return '版本 '+item.id}
const cleanText=(v:string)=>v.replace(/(?:\r\n|\n|\r)$/,'');
function visibleText(v:string,limited:boolean){const text=cleanText(v);return limited&&text.length>1500?text.slice(0,1500)+'…（此行其余内容省略）':text||' '}
/** No API fetching or persistence here. The owner provides authorized revision
 * bodies and applies local draft changes, preserving its own undo transaction. */
export default function ArticleRevisionDialog({revisions,selectedId,selectedBody,currentBody,loading=false,error,notice,disabled=false,protected:protectedArticle=false,onSelect,onRestoreBody,onRestoreHunk,onClose}:ArticleRevisionDialogProps){
 const dialog=useRef<HTMLDialogElement>(null),[showAll,setShowAll]=useState(false),[confirmAll,setConfirmAll]=useState(false);
 const item=revisions.find(r=>r.id===selectedId),available=!protectedArticle&&!!item&&selectedBody!==null&&!loading&&!error;
 const diff=useMemo(()=>available?diffArticleRevision(selectedBody!,currentBody):null,[available,selectedBody,currentBody]);
 const rows=useMemo(()=>diff?contextualRows(diff.lines,showAll):[],[diff,showAll]);
 useLayoutEffect(()=>{const el=dialog.current;if(!el)return;if(!el.open)el.showModal();return()=>{if(el.open)el.close()}},[]);
 useEffect(()=>{setShowAll(false);setConfirmAll(false)},[selectedId,selectedBody,currentBody]);
 const blocked=disabled||!available||!diff||diff.identical;
 const restoreHunk=(id:number)=>{if(blocked||diff?.limited)return;const h=diff?.hunks.find(x=>x.id===id);if(!h)return;const result=restoreRevisionHunk(currentBody,h);if(result!==null)onRestoreHunk(result)};
 return <dialog className="ard-dialog" ref={dialog} aria-labelledby="ard-title" onCancel={e=>{e.preventDefault();if(confirmAll)setConfirmAll(false);else onClose()}} onClick={e=>{if(e.target===dialog.current&&!confirmAll)onClose()}}>
   <div className="ard-shell">
     <header className="ard-header"><div><h2 id="ard-title"><History size={21}/>文章版本历史</h2><p>对比历史正文与当前草稿，恢复操作仅修改当前草稿，不会发布或保存。</p></div><button className="ard-icon" type="button" onClick={onClose} aria-label="关闭版本历史"><X size={21}/></button></header>
     {protectedArticle?<div className="ard-empty" role="status"><AlertTriangle size={22}/>受保护文章当前无法进行正文版本比较。</div>:<div className="ard-content">
      <aside className="ard-versions" aria-label="历史版本"><h3>历史版本 <span>{revisions.length}</span></h3>{!revisions.length?<p className="ard-muted">暂无可比较的历史版本。</p>:revisions.map(rev=><button className="ard-version" type="button" key={rev.id} aria-pressed={rev.id===selectedId} disabled={disabled} onClick={()=>onSelect(rev.id)}><span>{label(rev)}</span>{rev.title&&<small>{rev.title}</small>}</button>)}</aside>
      <section className="ard-review" aria-label="版本差异">{notice&&<div className="ard-warning" role="status">{notice}</div>}
       <div className="ard-review-header"><div><strong>历史正文 → 当前草稿</strong><small>{item?label(item):'选择一个历史版本'}</small></div>{diff&&!diff.identical&&<div className="ard-counts"><span className="ard-minus"><Minus size={13}/> {diff.limited?'至少 ':''}{diff.removed}</span><span className="ard-plus"><Plus size={13}/> {diff.limited?'至少 ':''}{diff.added}</span></div>}</div>
       {loading?<div className="ard-empty" role="status">正在加载历史版本…</div>:error?<div className="ard-empty ard-error" role="alert">{error}</div>:!diff?<div className="ard-empty" role="status">从左侧选择要比较的版本。</div>:diff.identical?<div className="ard-empty"><Equal size={22}/>当前正文与此历史版本完全相同。</div>:<>
        {diff.limited&&<div className="ard-warning" role="status"><AlertTriangle size={15}/>内容过长，仅展示变化片段的有限预览。为避免误恢复，逐块恢复不可用。</div>}
        <div className="ard-legend"><span className="ard-minus">− 历史中有 / 当前已移除</span><span className="ard-plus">＋ 当前新增</span>{!diff.limited&&<button className="ard-text-button" type="button" onClick={()=>setShowAll(v=>!v)}>{showAll?'仅显示变化上下文':'显示全部未变化行'}</button>}</div>
        <div className="ard-diff-scroll" tabIndex={0} aria-label="逐行差异">
          <div className="ard-diff-column-head"><span>历史</span><span>当前</span><span>正文</span></div>
          {rows.map(row=>{if(row.kind==='gap')return <div className="ard-gap" key={'g'+row.index}>… {row.count} 行未变化 …</div>;const line=row.line,previous=row.index>0?diff.lines[row.index-1]:undefined,startsHunk=line.hunkId&&line.hunkId!==previous?.hunkId;return <div key={row.index}>{startsHunk&&!diff.limited&&<div className="ard-hunk"><span>变化块 {line.hunkId}</span><button type="button" aria-label={'恢复变化块 '+line.hunkId} disabled={blocked} onClick={()=>restoreHunk(line.hunkId!)}><RotateCcw size={13}/>恢复本块</button></div>}<div className={'ard-diff-line ard-'+line.kind} data-diff-kind={line.kind}><span className="ard-line-number">{line.historicalLine??''}</span><span className="ard-line-number">{line.currentLine??''}</span><span className="ard-line-content"><span className="ard-sign" aria-hidden="true">{line.kind==='removed'?'−':line.kind==='added'?'+':' '}</span><code>{visibleText(line.text,diff.limited)}</code></span></div></div>})}
        </div></>}
      </section>
     </div>}
     <footer className="ard-footer">{confirmAll?<div className="ard-confirm" role="alert"><strong>确认用此历史版本替换当前整篇正文？</strong><span>当前正文的所有变更都会被替换，可通过编辑器撤销。</span><div><button type="button" className="ard-btn" onClick={()=>setConfirmAll(false)}>取消</button><button type="button" className="ard-btn ard-danger" disabled={blocked} onClick={()=>{if(!blocked&&selectedBody!==null){setConfirmAll(false);onRestoreBody(selectedBody)}}}>确认恢复整篇正文</button></div></div>:<><span>标题、摘要、分类和发布状态不会被恢复操作修改。</span><div><button className="ard-btn" type="button" onClick={onClose}>关闭</button><button className="ard-btn ard-primary" type="button" disabled={!!blocked} onClick={()=>setConfirmAll(true)}><RotateCcw size={15}/>恢复整篇正文</button></div></>}</footer>
   </div>
 </dialog>;
}