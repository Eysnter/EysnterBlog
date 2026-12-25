import { useEffect, useState } from 'react';
import { listAdminArticles } from '../services/articleListApi';
import type { MDFile } from '../services/models/MDFile';
import type { CenterCardInstanceId } from '../utils/pageWidgetsCatalog';

type PublicCard = { id: CenterCardInstanceId; title: string };
const PAGE_SIZE = 20;
function isPublished(row: MDFile): boolean {
  const m = row.parsed_metadata || {};
  const published = row.published || m.published;
  return Number.isSafeInteger(row.id) && row.id > 0 && row.is_public === true &&
    !row.encrypted && !m.draft && !m.encrypted && !m.password && !m.private && !m.hidden &&
    !(published && (!Number.isFinite(Date.parse(String(published))) || Date.parse(String(published)) > Date.now()));
}
async function publicArticleCard(row: MDFile): Promise<PublicCard> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('eysnter-center-card-v1:home-post-card:' + row.id));
  const token = Array.from(new Uint8Array(hash).slice(0,12), b => b.toString(16).padStart(2,'0')).join('');
  return { id: ('home-post-card--' + token) as CenterCardInstanceId, title: row.title };
}

/** Authenticated, lazy-paged selection; never transfers raw article IDs/content into the preview frame. */
export default function ArticleCardInstancePicker({ selected, onSelect }: {selected?:string|null; onSelect:(id:CenterCardInstanceId)=>void}) {
  const [open,setOpen] = useState(false);
  const [query,setQuery] = useState('');
  const [search,setSearch] = useState('');
  const [page,setPage] = useState(0);
  const [rows,setRows] = useState<PublicCard[]>([]);
  const [total,setTotal] = useState(0);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState(false);
  const [reload,setReload] = useState(0);
  useEffect(() => {
    if(!open) return;
    const controller = new AbortController();
    setLoading(true); setError(false);
    listAdminArticles({skip:page*PAGE_SIZE,limit:PAGE_SIZE,search:search||undefined,status:'public',is_public:true},controller.signal)
      .then(async result => {
        const safe = await Promise.all(result.files.filter(isPublished).map(publicArticleCard));
        if(!controller.signal.aborted) {setRows(safe);setTotal(result.total);}
      }).catch(() => {if(!controller.signal.aborted) {setError(true);setRows([]);setTotal(0);}})
      .finally(() => {if(!controller.signal.aborted)setLoading(false);});
    return () => controller.abort();
  },[open,page,search,reload]);
  return <details className="wbg-presets" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>选择单篇公开文章</summary>
    {open&&<>
      <p className="wbg-note">可选择预览外的文章，保存后会在该文章真实卡片生效。</p>
      <form className="wbg-select-field" onSubmit={e=>{e.preventDefault();setPage(0);setSearch(query.trim());setReload(n=>n+1);}}>
        <label htmlFor="wc-article-search">搜索文章</label>
        <input id="wc-article-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="输入文章标题"/>
        <button className="wbg-upload-btn" type="submit">搜索</button>
      </form>
      {loading?<p role="status" className="wbg-note">加载中…</p>:error?<p className="wbg-note">读取失败。<button type="button" className="wbg-reset-btn" onClick={()=>setReload(n=>n+1)}>重试</button></p>:<>
        <ul style={{listStyle:'none',padding:0,display:'grid',gap:5,maxHeight:210,overflowY:'auto'}}>
          {rows.map(row=><li key={row.id}><button className="wbg-upload-btn" type="button" aria-pressed={selected===row.id} style={{textAlign:'left',width:'100%',fontWeight:selected===row.id?700:400}} onClick={()=>onSelect(row.id)}>{selected===row.id?'✓ ':''}{row.title}</button></li>)}
        </ul>
        {!rows.length&&<p className="wbg-note">此页没有可选的公开文章。</p>}
        <div className="wbg-modes"><button type="button" disabled={page===0} onClick={()=>setPage(p=>p-1)}>上一页</button><span className="wbg-note">{page+1} / {Math.max(1,Math.ceil(total/PAGE_SIZE))}</span><button type="button" disabled={(page+1)*PAGE_SIZE>=total} onClick={()=>setPage(p=>p+1)}>下一页</button></div>
      </>}
    </>}
  </details>;
}
