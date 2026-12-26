import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { Send, Globe, Lock, Edit3, Trash2, RefreshCw, ImagePlus, Pin, PinOff, MapPin, Smile, X, Upload, Download } from 'lucide-react';
import { Service } from '../services';
import type { DiaryResponse } from '../services/models/DiaryResponse';
import { API_BASE_URL, getAuthToken } from '../config/api';
import MediaUploadModal from '../components/MediaUploadModal';
import AdminImage from '../components/AdminImage';
import './Moments.css';

const SHIRONE_MOOD_PRESETS = [
  { label: '无心情图标', value: '' },
  { label: '开心 / 激动', value: 'material-symbols:sentiment-excited-outline-rounded' },
  { label: '编码 / 开发', value: 'material-symbols:code-blocks-outline-rounded' },
  { label: '阅读 / 笔记', value: 'material-symbols:auto-stories-outline-rounded' },
  { label: '桌面 / 折腾', value: 'material-symbols:desktop-windows-outline-rounded' },
  { label: '音乐 / 听歌', value: 'material-symbols:music-note-rounded' },
  { label: '灵感 / 想法', value: 'material-symbols:lightbulb-outline-rounded' },
  { label: '日常 / 微笑', value: 'material-symbols:mood-rounded' },
];

type GalleryImage = { src: string; alt?: string };
type Visibility = 'all' | 'public' | 'private';
type MomentCounts = Record<Visibility, number>;
type ManagedMoments = { diaries: DiaryResponse[]; total: number; counts: MomentCounts };
const PAGE_SIZE = 20;
const EMPTY_COUNTS: MomentCounts = { all: 0, public: 0, private: 0 };

function MomentPager({page, total, loading, onPage, label}: {page:number; total:number; loading:boolean; onPage:(page:number)=>void; label:string}) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return <nav className="moments-pager wc-pagination-wrap" data-moments-pager aria-label={label}>
    <span className="wc-pagination-total">共 {total} 条 · {page} / {pages} 页</span>
    <div className="wc-pagination">
      <button type="button" className="wc-pagination-btn" disabled={loading || page===1} onClick={()=>onPage(1)}>首页</button>
      <button type="button" className="wc-pagination-btn" disabled={loading || page===1} onClick={()=>onPage(page-1)}>上一页</button>
      <button type="button" className="wc-pagination-btn" disabled={loading || page>=pages} onClick={()=>onPage(page+1)}>下一页</button>
      <button type="button" className="wc-pagination-btn" disabled={loading || page>=pages} onClick={()=>onPage(pages)}>末页</button>
      <form className="moments-jump" onSubmit={e=>{e.preventDefault();const value=Number(new FormData(e.currentTarget).get('page'));if(Number.isSafeInteger(value)&&value>=1&&value<=pages)onPage(value)}}>
        <input key={page} type="number" name="page" aria-label="跳转页码" min={1} max={pages} defaultValue={page} disabled={loading}/>
        <button type="submit" className="wc-pagination-btn" disabled={loading}>跳转</button>
      </form>
    </div>
  </nav>;
}

export default function Moments() {
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const showToast = useCallback((text: string, type: 'success' | 'error') => {
    setNotice({ text, type });
  }, []);
  const [items, setItems] = useState<DiaryResponse[]>([]);
  const [params, setParams] = useSearchParams();
  const rawFilter = params.get('visibility');
  const filterScope: Visibility = rawFilter==='public'||rawFilter==='private' ? rawFilter : 'all';
  const rawPage=Number(params.get('page')||1);
  const page=Number.isSafeInteger(rawPage)&&rawPage>0&&rawPage<=Math.floor(Number.MAX_SAFE_INTEGER/PAGE_SIZE) ? rawPage : 1;
  const [counts, setCounts] = useState<MomentCounts>(EMPTY_COUNTS);
  const [total, setTotal] = useState(0);
  const [reload, setReload] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const listRef=useRef<HTMLDivElement>(null);
  const lastScrolled=useRef('1:all');
  const [loadedKey,setLoadedKey]=useState('');
  const changeView=useCallback((nextPage:number,visibility:Visibility)=>{
    setParams(prev=>{ const next=new URLSearchParams(prev);if(nextPage===1)next.delete('page');else next.set('page',String(nextPage));if(visibility==='all')next.delete('visibility');else next.set('visibility',visibility);return next },{replace:true});
  },[setParams]);
  const refreshMoments=()=>setReload(n=>n+1);
  const newestMoments=()=>{changeView(1,'all');refreshMoments();};
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [pendingMutation,setPendingMutation]=useState<number|null>(null);
  const mutationBusy=useRef(false);
  const startMutation=(id:number)=>{if(mutationBusy.current)return false;mutationBusy.current=true;setPendingMutation(id);return true;};
  const finishMutation=()=>{mutationBusy.current=false;setPendingMutation(null);};

  const [content, setContent] = useState('');
  const [location, setLocation] = useState('');
  const [mood, setMood] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [pinned, setPinned] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [uploadingMd, setUploadingMd] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const mdFileInputRef = useRef<HTMLInputElement>(null);

  const handleUploadMdFiles = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setUploadingMd(true);
    let ok = 0;
    let fail = 0;
    try {
      const token = getAuthToken();
      for (const file of Array.from(fileList)) {
        try {
          const fd = new FormData();
          fd.append('file', file);
          await axios.post(`${API_BASE_URL}/api/v1/diaries/upload`, fd, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            withCredentials: true,
          });
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      if (ok > 0) {
        showToast(`成功导入 ${ok} 条动态${fail > 0 ? `（失败 ${fail} 条）` : ''}，刷新前台即可生效`, 'success');
        newestMoments();
      } else {
        showToast('上传动态文件失败，请确认文件为 UTF-8 的 .md 或 .mdx 格式且正文非空', 'error');
      }
    } finally {
      setUploadingMd(false);
      if (mdFileInputRef.current) mdFileInputRef.current.value = '';
    }
  };

  const handleDownloadMd = async (item: DiaryResponse) => {
    try {
      const token = getAuthToken();
      const res = await axios.get(`${API_BASE_URL}/api/v1/diaries/${item.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        withCredentials: true,
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/markdown;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = item.created_at ? item.created_at.slice(0, 10) : 'moment';
      a.download = `${dateStr}-moment-${item.id}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('下载动态文件失败', 'error');
    }
  };

  useEffect(()=>{
    const abort=new AbortController();
    let live=true;
    setLoading(true);setLoadFailed(false);
    const token=getAuthToken();
    axios.get<ManagedMoments>(`${API_BASE_URL}/api/v1/diaries/manage`,{
      signal:abort.signal,withCredentials:true,
      headers:token?{Authorization:`Bearer ${token}`}:undefined,
      params:{skip:(page-1)*PAGE_SIZE,limit:PAGE_SIZE,visibility:filterScope},
    }).then(({data})=>{
      if(!live)return;
      setCounts(data.counts);setTotal(data.total);
      const last=Math.max(1,Math.ceil(data.total/PAGE_SIZE));
      if(page>last){changeView(last,filterScope);return;}
      setItems(data.diaries);
      setLoadedKey(page+':'+filterScope);
      setLoading(false);
    }).catch(()=>{
      if(!live)return;
      setItems([]);setLoadFailed(true);setLoading(false);showToast('加载动态列表失败','error');
    });
    return ()=>{live=false;abort.abort();};
  },[page,filterScope,reload,changeView,showToast]);

  useEffect(()=>{
    const key=`${page}:${filterScope}`;
    if(loading||loadedKey!==key||lastScrolled.current===key)return;
    lastScrolled.current=key;
    listRef.current?.scrollIntoView({block:'start',behavior:'instant'});
  },[page,filterScope,loading,loadedKey]);


  const handleUploadFiles = async (files: File[]) => {
    if (!files.length) return;
    setUploadingImage(true);
    try {
      const token = getAuthToken();
      const added: GalleryImage[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setUploadProgress(`上传中 ${i + 1}/${files.length}：${f.name}`);
        const fd = new FormData();
        fd.append('file', f);
        const res = await axios.post(`${API_BASE_URL}/api/v1/diaries/images/upload`, fd, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          withCredentials: true,
        });
        if (res.data?.image_url) {
          added.push({ src: res.data.image_url, alt: f.name.replace(/\.[^.]+$/, '') });
        }
      }
      if (added.length) {
        setGallery((prev) => [...prev, ...added]);
      }
      setMediaModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '上传图片失败', 'error');
    } finally {
      setUploadingImage(false);
      setUploadProgress('');
    }
  };

  const handleAddExternalUrl = async (url: string, alt?: string) => {
    setGallery((prev) => [...prev, { src: url, alt: (alt || '').trim() }]);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      showToast('请输入动态内容', 'error');
      return;
    }
    setPublishing(true);
    try {
      const tags = tagsText
        .split(/[,，\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      const firstLine = content.trim().split('\n')[0]?.slice(0, 60) || '动态';
      await Service.createDiaryApiV1DiariesPost({
        title: firstLine,
        content: content.trim(),
        mood: mood || null,
        location: location.trim() || null,
        pinned,
        gallery_images: gallery.length > 0 ? gallery : null,
        tags,
        is_public: isPublic,
      });
      setContent('');
      setLocation('');
      setMood('');
      setTagsText('');
      setPinned(false);
      setGallery([]);
      setIsPublic(true);
      showToast('动态已按 Shirone 规范发布，前台动态页刷新即生效', 'success');
      newestMoments();
    } catch {
      showToast('发布动态失败', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleTogglePin = async (item: DiaryResponse) => {
    if(!startMutation(item.id))return;
    try {
      await Service.updateDiaryApiV1DiariesDiaryIdPut(item.id, {
        pinned: !item.pinned,
      });
      showToast(item.pinned ? '已取消置顶' : '已置顶到动态页最上方', 'success');
      refreshMoments();
    } catch {
      showToast('切换置顶失败', 'error');
    } finally { finishMutation(); }
  };

  const handleTogglePublic = async (item: DiaryResponse) => {
    if(!startMutation(item.id))return;
    try {
      await Service.updateDiaryApiV1DiariesDiaryIdPut(item.id, {
        is_public: !item.is_public,
      });
      showToast(item.is_public ? '已设为私密（前台隐藏）' : '已公开发布到动态页', 'success');
      refreshMoments();
    } catch {
      showToast('切换可见性失败', 'error');
    } finally { finishMutation(); }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('确认删除这条动态？删除后无法恢复。')) return;
    if(!startMutation(id))return;
    try {
      await Service.deleteDiaryApiV1DiariesDiaryIdDelete(id);
      showToast('动态已删除', 'success');
      refreshMoments();
    } catch {
      showToast('删除动态失败', 'error');
    } finally { finishMutation(); }
  };

  const publicCount = counts.public;
  const privateCount = counts.private;
  const pager = (label:string) => <MomentPager page={page} total={total} loading={loading} onPage={n=>changeView(n,filterScope)} label={label}/>;

  return (
    <div className="wc-page">
      <div className="wc-page-header">
        <div>
          <h1 className="wc-page-title">日记管理</h1>
          <p className="wc-page-subtitle">
            统一管理前台「动态 · 日记」（/moments/）与私密日记：共 {counts.all} 条（公开动态 {publicCount} 条 · 私密日记 {privateCount} 条）
          </p>
        </div>
        <div className="wc-header-actions">
          <input
            ref={mdFileInputRef}
            type="file"
            accept=".md,.mdx,.markdown"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => handleUploadMdFiles(e.target.files)}
          />
          <button
            type="button"
            className="wc-btn wc-btn-primary"
            onClick={() => mdFileInputRef.current?.click()}
            disabled={uploadingMd}
          >
            <Upload size={15} />
            {uploadingMd ? '上传中...' : '上传 MD / MDX'}
          </button>
          <button type="button" className="wc-btn wc-btn-secondary" onClick={refreshMoments} disabled={loading}>
            <RefreshCw size={15} />
            刷新
          </button>
          <Link to="/diaries/new" className="wc-btn wc-btn-secondary">
            图文完整编辑
          </Link>
        </div>
      </div>

      {notice && (
        <div
          className="wc-card"
          style={{
            marginBottom: '1rem',
            padding: '0.75rem 1rem',
            color: notice.type === 'error' ? '#dc2626' : '#059669',
            fontWeight: 600,
          }}
        >
          {notice.text}
        </div>
      )}

      {/* Shirone 规范动态发布器 */}
      <form className="wc-card" onSubmit={handlePublish} style={{ marginBottom: '1.25rem', padding: '1.25rem' }}>
        <div className="wc-field" style={{ marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.35rem' }}>
            <label htmlFor="moment-content" className="wc-label" style={{ margin: 0 }}>
              动态正文（支持 Markdown 与 Shirone 进阶语法）<span className="wc-required">*</span>
            </label>
            <button
              type="button"
              className="wc-btn wc-btn-secondary wc-btn-sm"
              onClick={() => setMediaModalOpen(true)}
              disabled={uploadingImage}
            >
              <ImagePlus size={14} /> 上传照片 / 外链
            </button>
          </div>
          <textarea
            id="moment-content"
            ref={contentRef}
            className="wc-textarea"
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="记录日常…支持 Markdown、:::note、:::file-tree、||剧透|| 等"
            required
          />
        </div>

        {/* 配图画廊预览（对齐 Shirone MomentGallery） */}
        {gallery.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginBottom: '0.85rem' }}>
            {gallery.map((img, idx) => (
              <div
                key={`${img.src}-${idx}`}
                style={{
                  position: 'relative',
                  width: '76px',
                  height: '76px',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  border: '1px solid rgba(148,163,184,0.35)',
                }}
              >
                <AdminImage
                  src={img.src}
                  alt={img.alt || '配图'}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                <button
                  type="button"
                  title="移除配图"
                  onClick={() => setGallery((prev) => prev.filter((_, i) => i !== idx))}
                  style={{
                    position: 'absolute',
                    top: '3px',
                    right: '3px',
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    border: 'none',
                    background: 'rgba(15,23,42,0.72)',
                    color: '#fff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Shirone 规范元数据行：心情、地点、标签 */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem', marginBottom: '0.85rem' }}>
          <div className="wc-field" style={{ margin: 0 }}>
            <label className="wc-label" htmlFor="moment-mood" style={{ fontSize: '0.78rem' }}>
              <Smile size={12} style={{ display: 'inline', marginRight: '4px' }} /> 心情图标
            </label>
            <select
              id="moment-mood"
              className="wc-input"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
            >
              {SHIRONE_MOOD_PRESETS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div className="wc-field" style={{ margin: 0 }}>
            <label className="wc-label" htmlFor="moment-location" style={{ fontSize: '0.78rem' }}>
              <MapPin size={12} style={{ display: 'inline', marginRight: '4px' }} /> 地点（可选）
            </label>
            <input
              id="moment-location"
              type="text"
              className="wc-input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="例如：书桌前 / 上海"
            />
          </div>
          <div className="wc-field" style={{ margin: 0 }}>
            <label className="wc-label" htmlFor="moment-tags" style={{ fontSize: '0.78rem' }}>
              标签（逗号分隔）
            </label>
            <input
              id="moment-tags"
              type="text"
              className="wc-input"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="如：daily, dev, wallpaper"
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
            <label className="wc-check">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
              />
              公开展示到动态页
            </label>
            <label className="wc-check">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              置顶动态
            </label>
          </div>
          <button type="submit" className="wc-btn wc-btn-primary" disabled={publishing || !content.trim()}>
            <Send size={15} />
            {publishing ? '发布中...' : '发布动态'}
          </button>
        </div>

        <MediaUploadModal
          open={mediaModalOpen}
          title="添加动态配图 / 外链"
          multiple
          uploading={uploadingImage}
          uploadProgress={uploadProgress}
          onClose={() => setMediaModalOpen(false)}
          onUploadFiles={handleUploadFiles}
          onAddExternalUrl={handleAddExternalUrl}
        />
      </form>

      {/* 动态列表 */}
      <div className="wc-card moments-list" ref={listRef} style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          {(
            [
              ['all', `全部 (${counts.all})`],
              ['public', `公开动态 (${publicCount})`],
              ['private', `私密日记 (${privateCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`wc-btn wc-btn-sm ${filterScope === key ? 'wc-btn-primary' : 'wc-btn-secondary'}`}
              aria-pressed={filterScope===key} onClick={() => changeView(1,key)}
            >
              {label}
            </button>
          ))}
        </div>
        {!loadFailed&&total>0&&pager("列表上方分页")}
        {loading ? (
          <p className="wc-muted">加载中...</p>
        ) : loadFailed ? (<div role="alert" className="wc-muted">列表加载失败。 <button type="button" className="wc-btn wc-btn-secondary" onClick={refreshMoments}>重试</button></div>) : items.length === 0 ? (
          <p className="wc-muted">当前筛选下暂无记录。</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {items.map((item) => {
              const gallery = (Array.isArray(item.gallery_images) ? item.gallery_images : []).filter(img => img?.src);
              const legacyImages = (item.images || []).filter(img => img.image_url)
                .map(img => ({src: img.image_url, alt: img.original_filename}));
              const inlineImages = legacyImages.length || gallery.length ? [] :
                Array.from((item.content || '').matchAll(/!\[([^\]]*)\]\(([^)]+)\)|\[image\]\(([^)]+)\)/gi),
                  m => ({src: m[2] || m[3], alt: m[1] || '日记图片'}));
              const gal = [...new Map([...inlineImages, ...legacyImages, ...gallery].map(img => [img.src, img])).values()];
              return (
                <div
                  key={item.id} data-moment-id={item.id} aria-busy={pendingMutation===item.id}
                  style={{
                    padding: '1rem',
                    borderRadius: '0.85rem',
                    border: item.pinned
                      ? '1px solid rgba(245,158,11,0.45)'
                      : '1px solid var(--wc-border, rgba(128,128,128,0.18))',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      {item.pinned && (
                        <span
                          className="wc-badge"
                          style={{
                            fontSize: '0.72rem',
                            padding: '0.15rem 0.55rem',
                            borderRadius: '999px',
                            background: 'rgba(245,158,11,0.18)',
                            color: '#b45309',
                          }}
                        >
                          <Pin size={10} /> 置顶
                        </span>
                      )}
                      <span
                        className="wc-badge"
                        style={{
                          fontSize: '0.72rem',
                          padding: '0.15rem 0.55rem',
                          borderRadius: '999px',
                          background: item.is_public ? 'rgba(16,185,129,0.15)' : 'rgba(148,163,184,0.2)',
                          color: item.is_public ? '#059669' : '#64748b',
                        }}
                      >
                        {item.is_public ? '公开' : '私密'}
                      </span>
                      {item.location && (
                        <span style={{ fontSize: '0.76rem', opacity: 0.72, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <MapPin size={12} /> {item.location}
                        </span>
                      )}
                      {gal.length > 0 && (
                        <span style={{ fontSize: '0.74rem', opacity: 0.7 }}>
                          · {gal.length} 张配图
                        </span>
                      )}
                      <span style={{ fontSize: '0.78rem', opacity: 0.6 }}>
                        {item.created_at ? new Date(item.created_at).toLocaleString('zh-CN') : ''}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="wc-btn wc-btn-secondary wc-btn-sm"
                        disabled={pendingMutation!==null} onClick={() => handleTogglePin(item)}
                      >
                        {item.pinned ? <><PinOff size={13} /> 取消置顶</> : <><Pin size={13} /> 置顶</>}
                      </button>
                      <button
                        type="button"
                        className="wc-btn wc-btn-secondary wc-btn-sm"
                        disabled={pendingMutation!==null} onClick={() => handleTogglePublic(item)}
                      >
                        {item.is_public ? <><Lock size={13} /> 设私密</> : <><Globe size={13} /> 公开</>}
                      </button>
                      <button
                        type="button"
                        className="wc-btn wc-btn-secondary wc-btn-sm"
                        onClick={() => handleDownloadMd(item)}
                      >
                        <Download size={13} /> 下载 MD
                      </button>
                      <Link to={`/diaries/${item.id}/edit`} className="wc-btn wc-btn-secondary wc-btn-sm">
                        <Edit3 size={13} /> 编辑
                      </Link>
                      <button
                        type="button"
                        className="wc-btn wc-btn-danger wc-btn-sm"
                        disabled={pendingMutation!==null} onClick={() => handleDelete(item.id)}
                      >
                        <Trash2 size={13} /> 删除
                      </button>
                    </div>
                  </div>
                  {item.title?.trim() && item.title.trim() !== item.content?.trim().split(/\r?\n/)[0] && <strong style={{overflowWrap:"anywhere"}}>{item.title}</strong>}
                  <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.6 }}>{item.content}</p>
                  {gal.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.2rem' }}>
                      {gal.map((img, idx) => (
                        <div
                          key={`${img.src}-${idx}`}
                          title={img.src}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            padding: '0.28rem 0.55rem 0.28rem 0.28rem',
                            borderRadius: '10px',
                            border: '1px solid rgba(148,163,184,0.28)',
                            background: 'rgba(148,163,184,0.08)',
                            maxWidth: '280px',
                          }}
                        >
                          <AdminImage
                            src={img.src}
                            alt={img.alt || '配图'}
                            style={{ width: '38px', height: '38px', borderRadius: '7px', objectFit: 'cover', flexShrink: 0 }}
                          />
                          <span
                            style={{
                              fontSize: '0.72rem',
                              opacity: 0.78,
                              fontFamily: 'ui-monospace, monospace',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {img.src}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {Array.isArray(item.tags) && item.tags.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {item.tags.map((t) => (
                        <span
                          key={t}
                          style={{
                            fontSize: '0.72rem',
                            padding: '0.1rem 0.5rem',
                            borderRadius: '999px',
                            background: 'rgba(139,92,246,0.12)',
                          }}
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      {!loadFailed&&total>0&&pager("列表下方分页")}
      </div>
    </div>
  );
}
