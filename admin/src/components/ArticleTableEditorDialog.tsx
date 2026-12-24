import {useEffect,useId,useRef,useState} from 'react';
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,ClipboardPaste,Columns3,Plus,Rows3,Trash2,X} from 'lucide-react';
import {parseClipboardTable,ARTICLE_TABLE_MAX_COLUMNS,ARTICLE_TABLE_MAX_ROWS,ARTICLE_TABLE_MAX_CELL_LENGTH,type ArticleTable} from '../utils/articleTableEditor';
import './ArticleTableEditorDialog.css';

export type ArticleTableSession={table:ArticleTable};
export interface ArticleTableEditorDialogProps{
 session:ArticleTableSession;
 onApply:(model:ArticleTable)=>string|void;
 onCancel:()=>void;
}
const clone=(table:ArticleTable):ArticleTable=>({headers:[...table.headers],rows:table.rows.map(row=>[...row]),align:[...table.align]});
const move=<T,>(items:T[],index:number,direction:number):T[]=>{const next=[...items];[next[index],next[index+direction]]=[next[index+direction],next[index]];return next};
const MAX_ROWS=ARTICLE_TABLE_MAX_ROWS,MAX_COLUMNS=ARTICLE_TABLE_MAX_COLUMNS;

export default function ArticleTableEditorDialog({session,onApply,onCancel}:ArticleTableEditorDialogProps){
 const id=useId(),dialog=useRef<HTMLDialogElement>(null);
 const [table,setTable]=useState(()=>clone(session.table));
 const [column,setColumn]=useState(0),[row,setRow]=useState(0);
 const [showPaste,setShowPaste]=useState(false),[paste,setPaste]=useState(''),[delimiter,setDelimiter]=useState<'auto'|'tsv'|'csv'>('auto');
 const [imported,setImported]=useState<ArticleTable|null>(null),[pasteError,setPasteError]=useState('');
 const [pending,setPending]=useState<{label:string;run:()=>void}|null>(null);
 const [message,setMessage]=useState('');
 useEffect(()=>{const el=dialog.current,previous=document.activeElement instanceof HTMLElement?document.activeElement:null;el?.showModal();return()=>{if(el?.open)el.close();previous?.focus({preventScroll:true})}},[]);
 const edit=(index:number,j:number,value:string)=>{setPending(null);setTable(t=>index<0?{...t,headers:t.headers.map((v,i)=>i===j?value:v)}:{...t,rows:t.rows.map((cells,i)=>i===index?cells.map((v,k)=>k===j?value:v):cells)})};
 const select=(index:number,j:number)=>{setRow(Math.max(0,index));setColumn(j)};
 const addRow=()=>{if(table.rows.length>=MAX_ROWS)return;const index=Math.min(row+1,table.rows.length);setTable(t=>({...t,rows:[...t.rows.slice(0,index),t.headers.map(()=>''),...t.rows.slice(index)]}));setRow(index);setMessage('已添加一行')};
 const addColumn=()=>{if(table.headers.length>=MAX_COLUMNS)return;const index=column+1;const insert=<T,>(list:T[],value:T)=>[...list.slice(0,index),value,...list.slice(index)];setTable(t=>({headers:insert(t.headers,''),align:insert(t.align,null),rows:t.rows.map(cells=>insert(cells,''))}));setColumn(index);setMessage('已添加一列')};
 const removeRow=()=>{if(!table.rows[row])return;const remove=()=>{setTable(t=>({...t,rows:t.rows.filter((_,i)=>i!==row)}));setRow(Math.max(0,Math.min(row,table.rows.length-2)));setMessage('已删除一行')};if(table.rows[row].some(v=>v.trim()))setPending({label:'此行含有内容，确定删除第 '+(row+1)+' 行？',run:remove});else remove()};
 const removeColumn=()=>{if(table.headers.length<=1)return;const remove=()=>{setTable(t=>({headers:t.headers.filter((_,i)=>i!==column),align:t.align.filter((_,i)=>i!==column),rows:t.rows.map(cells=>cells.filter((_,i)=>i!==column))}));setColumn(Math.max(0,Math.min(column,table.headers.length-2)));setMessage('已删除一列')};if(table.headers[column]?.trim()||table.rows.some(cells=>cells[column]?.trim()))setPending({label:'此列含有内容，确定删除第 '+(column+1)+' 列？',run:remove});else remove()};
 const moveRow=(d:number)=>{if(row+d<0||row+d>=table.rows.length)return;setTable(t=>({...t,rows:move(t.rows,row,d)}));setRow(row+d);setMessage('已移动选中行')};
 const moveColumn=(d:number)=>{if(column+d<0||column+d>=table.headers.length)return;setTable(t=>({headers:move(t.headers,column,d),align:move(t.align,column,d),rows:t.rows.map(cells=>move(cells,column,d))}));setColumn(column+d);setMessage('已移动选中列')};
 const parsePaste=()=>{try{const result=parseClipboardTable(paste,delimiter);if(!result){setImported(null);setPasteError('未识别有效表格，请检查分隔符和数据大小。');return}setImported(result);setPasteError('')}catch{setImported(null);setPasteError('数据过大或格式无效，请检查后重试。')}};
 const replace=()=>{if(!imported)return;setPending({label:'导入会替换当前表格草稿，是否继续？',run:()=>{setTable(clone(imported));setRow(0);setColumn(0);setShowPaste(false);setImported(null);setPaste('');setMessage('已导入表格草稿')}})};
 return <dialog ref={dialog} className="ate-dialog" aria-labelledby={id+'-title'} onCancel={e=>{e.preventDefault();onCancel()}}>
  <header className="ate-header"><div><h2 id={id+'-title'}>编辑 Markdown 表格</h2><p>在网格内编辑，应用后才会修改正文。</p></div><button type="button" className="ate-icon" aria-label="关闭表格编辑器" onClick={onCancel}><X size={19}/></button></header>
  <div className="ate-body">
   <div className="ate-toolbar">
    <div className="ate-control"><span><Rows3 size={16}/> 行</span><select aria-label="选择数据行" disabled={!table.rows.length} value={row} onChange={e=>{setPending(null);setRow(Number(e.target.value))}}>{table.rows.length?table.rows.map((_,i)=><option key={i} value={i}>第 {i+1} 行</option>):<option value={0}>无数据行</option>}</select><button type="button" aria-label="添加行" title="在所选行后添加" disabled={table.rows.length>=MAX_ROWS} onClick={()=>{setPending(null);addRow()}}><Plus size={16}/></button><button type="button" aria-label="行上移" title="行上移" disabled={row<=0||!table.rows.length} onClick={()=>{setPending(null);moveRow(-1)}}><ArrowUp size={16}/></button><button type="button" aria-label="行下移" title="行下移" disabled={row>=table.rows.length-1} onClick={()=>{setPending(null);moveRow(1)}}><ArrowDown size={16}/></button><button type="button" aria-label="删除行" title="删除行" disabled={!table.rows.length} onClick={removeRow}><Trash2 size={16}/></button></div>
    <div className="ate-control"><span><Columns3 size={16}/> 列</span><select aria-label="选择列" value={column} onChange={e=>{setPending(null);setColumn(Number(e.target.value))}}>{table.headers.map((_,i)=><option key={i} value={i}>第 {i+1} 列</option>)}</select><button type="button" aria-label="添加列" title="在所选列后添加" disabled={table.headers.length>=MAX_COLUMNS} onClick={()=>{setPending(null);addColumn()}}><Plus size={16}/></button><button type="button" aria-label="列左移" title="列左移" disabled={column<=0} onClick={()=>{setPending(null);moveColumn(-1)}}><ArrowLeft size={16}/></button><button type="button" aria-label="列右移" title="列右移" disabled={column>=table.headers.length-1} onClick={()=>{setPending(null);moveColumn(1)}}><ArrowRight size={16}/></button><button type="button" aria-label="删除列" title="删除列" disabled={table.headers.length<=1} onClick={removeColumn}><Trash2 size={16}/></button></div>
    <label className="ate-alignment">当前列对齐<select aria-label="当前列对齐" value={table.align[column]??''} onChange={e=>{setPending(null);setTable(t=>({...t,align:t.align.map((v,i)=>i===column?(e.target.value||null) as ArticleTable['align'][number]:v)}))}}><option value="">默认</option><option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option></select></label>
    <button type="button" className="ate-paste-toggle" aria-expanded={showPaste} onClick={()=>{setPending(null);setShowPaste(v=>!v)}}><ClipboardPaste size={16}/>粘贴表格数据</button>
   </div>
   {showPaste&&<section className="ate-paste" aria-label="Excel 或 CSV 导入"><label>粘贴 Excel / CSV 数据<textarea aria-label="表格粘贴数据" value={paste} onChange={e=>{setPaste(e.target.value);setImported(null);setPending(null);setPasteError('')}} placeholder="从 Excel 复制单元格，或粘贴 CSV 文本。首行为表头。" maxLength={500000}/></label><div className="ate-paste-actions"><select aria-label="导入分隔符" value={delimiter} onChange={e=>{setDelimiter(e.target.value as typeof delimiter);setImported(null);setPending(null)}}><option value="auto">自动识别</option><option value="tsv">Excel / TSV</option><option value="csv">CSV</option></select><button type="button" disabled={!paste.trim()} onClick={parsePaste}>预览导入</button>{imported&&<button type="button" onClick={replace}>替换当前表格</button>}</div>{pasteError&&<p role="alert" className="ate-alert">{pasteError}</p>}{imported&&<div className="ate-import-preview"><strong>{imported.headers.length} 列 · {imported.rows.length} 数据行</strong><div>{imported.headers.slice(0,5).map((v,i)=><span key={i}>{v||'（空）'}</span>)}</div><div>{imported.rows[0]?.slice(0,5).map((v,i)=><span key={i}>{v||'（空）'}</span>)}</div></div>}</section>}
   {pending&&<div className="ate-confirm" role="alert"><span>{pending.label}</span><button type="button" onClick={()=>setPending(null)}>返回</button><button type="button" className="ate-danger" onClick={()=>{pending.run();setPending(null)}}>确认</button></div>}
   <div className="ate-grid" tabIndex={0} aria-label="表格编辑网格">
    <table><thead><tr><th scope="col" className="ate-row-number">表头</th>{table.headers.map((value,j)=><th scope="col" key={j} className={j===column?'ate-selected-column':''}><small>第 {j+1} 列</small><input maxLength={ARTICLE_TABLE_MAX_CELL_LENGTH} aria-label={'第 '+(j+1)+' 列表头'} value={value} onFocus={()=>select(-1,j)} onChange={e=>edit(-1,j,e.target.value)}/></th>)}</tr></thead><tbody>{table.rows.map((cells,i)=><tr key={i}><th scope="row" className={'ate-row-number'+(i===row?' ate-selected-row':'')}>{i+1}</th>{cells.map((value,j)=><td key={j} className={i===row&&j===column?'ate-selected-cell':''}><input maxLength={ARTICLE_TABLE_MAX_CELL_LENGTH} aria-label={'第 '+(i+1)+' 行第 '+(j+1)+' 列'} value={value} onFocus={()=>select(i,j)} onChange={e=>edit(i,j,e.target.value)}/></td>)}</tr>)}</tbody></table>
   </div>
   <p className="ate-status" aria-live="polite">{table.headers.length} 列 · {table.rows.length} 数据行 <span>{message}</span></p>
  </div>
  <footer className="ate-footer"><span>支持 Markdown 单元格格式</span><button type="button" onClick={onCancel}>取消</button><button type="button" className="ate-primary" onClick={()=>{const error=onApply(clone(table));if(error)setMessage(error)}} disabled={!!pending}>应用表格</button></footer>
 </dialog>
}
