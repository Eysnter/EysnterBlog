import { useAdminPaginationScroll } from '../utils/useAdminPaginationScroll';
import { useCallback, useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { Upload, Plus, Search, Calendar, FileText, FolderTree, Globe, Lock, Download, Archive, Trash2, Pencil, Loader2, X, Pin, ArrowUpToLine, GripVertical, MoreHorizontal, List, LayoutGrid, Tags } from 'lucide-react';
import { MdService } from '../services';
import { API_BASE_URL, getAuthToken } from '../config/api';
import type { MDFile } from '../services/models/MDFile';
import { listAdminArticles, type ArticleListStatus, type ArticleListSort, type ArticleListStats, type ArticleListOptions } from '../services/articleListApi';
import { canReorderArticles, mergeArticleTags, runArticleBatch } from '../utils/articleListActions';
import { useToast } from '../components/useToast';
import { ConfirmModal, PromptModal } from '../components/Modal';
import './MDFiles.css';

export default function MDFiles() {
  const [files, setFiles] = useState<MDFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  useAdminPaginationScroll(page);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [advancedOpen,setAdvancedOpen]=useState(false);
  const [status, setStatus] = useState<ArticleListStatus>('all');
  const [category,setCategory]=useState('');
  const [subcategory,setSubcategory]=useState('');
  const [tag,setTag]=useState('');
  const [year,setYear]=useState('');
  const [dateFrom,setDateFrom]=useState('');
  const [dateTo,setDateTo]=useState('');
  const [pinned,setPinned]=useState(false);
  const [sort,setSort]=useState<ArticleListSort>('default');
  const [stats,setStats]=useState<ArticleListStats>();
  const [options,setOptions]=useState<ArticleListOptions>();
  const [mode,setMode]=useState<'compact'|'cards'>(()=>{try{return localStorage.getItem('article-list-view-v1')==='cards'?'cards':'compact'}catch{return 'compact'}});
  const [menuId,setMenuId]=useState<number|null>(null);
  const [menuPlacement,setMenuPlacement]=useState<{left:number;top?:number;bottom?:number;maxHeight:number;width:number}>();
  const closeRowMenu=()=>{const id=menuId;setMenuId(null);if(id!==null)document.getElementById('article-more-'+id)?.focus({preventScroll:true})};
  const openRowMenu=(id:number,anchor:HTMLElement)=>{
    if(menuId===id){setMenuId(null);return;}
    const rect=anchor.getBoundingClientRect(),width=Math.min(window.innerWidth-16,window.innerWidth<=540?155:172),below=window.innerHeight-rect.bottom-12,above=rect.top-12;
    const upward=below<340&&above>below;
    setMenuPlacement({left:Math.max(8,Math.min(rect.right-width,window.innerWidth-width-8)),...(upward?{bottom:window.innerHeight-rect.top+4}:{top:rect.bottom+4}),maxHeight:Math.max(60,upward?above:below),width});
    setMenuId(id);
  };
  const [renameFile,setRenameFile]=useState<MDFile|null>(null);
  const [renameBusy,setRenameBusy]=useState(false);
  const [batchKind,setBatchKind]=useState<'category'|'tags'|null>(null);
  const [batchValue,setBatchValue]=useState('');
  const [batchSub,setBatchSub]=useState('');
  const [batchTagMode,setBatchTagMode]=useState<'add'|'replace'>('add');
  const [batchConfirm,setBatchConfirm]=useState<'public'|'private'|'category'|'tags'|null>(null);
  const [batchArchive,setBatchArchive]=useState(false);
  const [failedIds,setFailedIds]=useState<number[]>([]);
  const [loadError,setLoadError]=useState(false);
  const preserveSelectionOnClamp=useRef(false);
  const batchFailedRef=useRef<number[]>([]);
  const batchLock=useRef(false);
  const listRequest=useRef<AbortController|null>(null);
  const reorderAllowed=canReorderArticles({search,category,subcategory,tag,status,sort,year:year?Number(year):undefined,date_from:dateFrom,date_to:dateTo,pinned:pinned?true:undefined});
  const [uploading, setUploading] = useState(false);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadTags, setUploadTags] = useState('');
  const [uploadIsPublic, setUploadIsPublic] = useState(true);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [archiveTargetId, setArchiveTargetId] = useState<number | null>(null);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchDeleteConfirm, setBatchDeleteConfirm] = useState(false);
  const [batchProcessing, setBatchProcessing] = useState(false);
  const [reorderingId, setReorderingId] = useState<number | null>(null);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);
  const [dragGhost, setDragGhost] = useState<{ x: number; y: number; title: string } | null>(null);
  const filesRef = useRef<MDFile[]>(files);
  filesRef.current = files;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const limit = 20;

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(()=>{if(!preserveSelectionOnClamp.current){setSelectedIds([]);setFailedIds([]);setBatchKind(null)}preserveSelectionOnClamp.current=false;setMenuId(null);},[page]);
  useEffect(()=>{setPage(1);setSelectedIds([]);setFailedIds([]);setBatchKind(null);setMenuId(null)},[search,status,category,subcategory,tag,year,dateFrom,dateTo,pinned,sort]);
  useEffect(()=>{try{localStorage.setItem('article-list-view-v1',mode)}catch{}},[mode]);
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();searchInputRef.current?.focus();}
      if(e.key==='Escape'&&menuId!==null){e.preventDefault();setMenuId(null);document.getElementById('article-more-'+menuId)?.focus();}
    };
    const outside=(e:PointerEvent)=>{if(!(e.target instanceof Element)||!e.target.closest('.article-row-menu,.article-row-menu-panel'))setMenuId(null)};
    const closeOnViewportChange=(event:Event)=>{if(!(event.target instanceof Element)||!event.target.closest('.article-row-menu-panel'))setMenuId(null)};
    window.addEventListener('keydown',onKey);document.addEventListener('pointerdown',outside);
    if(menuId!==null){document.querySelector<HTMLElement>('.article-row-menu-portal button:not([disabled])')?.focus({preventScroll:true});window.addEventListener('resize',closeOnViewportChange);document.addEventListener('scroll',closeOnViewportChange,true);}
    return()=>{window.removeEventListener('keydown',onKey);document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',closeOnViewportChange);document.removeEventListener('scroll',closeOnViewportChange,true)};
  },[menuId]);

  const loadFiles = useCallback(async () => {
    listRequest.current?.abort();const controller=new AbortController();listRequest.current=controller;
    setLoading(true);setLoadError(false);
    try {
      const response = await listAdminArticles({skip:(page-1)*limit,limit,search:search.trim()||undefined,status,category:category||undefined,subcategory:subcategory||undefined,tag:tag||undefined,sort,pinned:pinned?true:undefined,year:year?Number(year):undefined,date_from:dateFrom||undefined,date_to:dateTo||undefined},controller.signal);
      if(controller.signal.aborted)return;
      setFiles(response.files||[]);setTotal(response.total||0);setStats(response.stats);setOptions(response.options);
      const lastPage=Math.max(1,Math.ceil((response.total||0)/limit));if(page>lastPage){preserveSelectionOnClamp.current=batchLock.current&&batchFailedRef.current.length>0;setPage(lastPage);}
    } catch (error) {
      if(!controller.signal.aborted){setLoadError(true);console.error('加载文章失败:',error);toast.error('加载文章失败，请重试');}
    } finally {if(!controller.signal.aborted)setLoading(false);}
  }, [page,search,status,category,subcategory,tag,sort,pinned,year,dateFrom,dateTo,toast]);

  useEffect(()=>{void loadFiles();return()=>listRequest.current?.abort()},[loadFiles]);

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await MdService.deleteMdFileApiV1MdFilesFileIdDelete(deleteTargetId);
      toast.success('文章已成功删除');
      loadFiles();
    } catch (error) {
      console.error('删除失败:', error);
      toast.error('删除失败');
    } finally {
      setDeleteTargetId(null);
    }
  };

  const confirmArchive = async (reason: string) => {
    if (!archiveTargetId) return;
    try {
      await MdService.archiveMdFileApiV1MdFilesFileIdArchivePost(archiveTargetId, reason || '');
      toast.success('文章归档成功');
      loadFiles();
    } catch (error) {
      console.error('归档失败:', error);
      toast.error('归档失败');
    } finally {
      setArchiveTargetId(null);
    }
  };

  const authHeaders = () => {
    const token = getAuthToken();
    return token ? { Authorization: `Bearer ${token}` } : undefined;
  };

  const handleMoveToTop = async (file: MDFile) => {
    setReorderingId(file.id);
    try {
      await axios.post(
        `${API_BASE_URL}/api/v1/md-files/${file.id}/move`,
        { action: 'top' },
        { headers: authHeaders(), withCredentials: true }
      );
      toast.success(file.pinned ? '已移至置顶首位' : '已移至最前（置顶之后）');
      await loadFiles();
    } catch (error) {
      console.error('移动排序失败:', error);
      toast.error('移动排序失败');
    } finally {
      setReorderingId(null);
    }
  };

  const handleDropReorder = async (fromId: number, targetFile: MDFile) => {
    setDraggedId(null);
    setDragOverId(null);
    setDragGhost(null);
    if (!fromId || fromId === targetFile.id) return;
    const draggedFile = filesRef.current.find((f) => f.id === fromId);
    if (!draggedFile) return;
    if (Boolean(draggedFile.pinned) !== Boolean(targetFile.pinned)) {
      toast.warning('置顶文章与普通文章分别排序，请先调整置顶状态');
      return;
    }
    setReorderingId(fromId);
    try {
      await axios.post(
        `${API_BASE_URL}/api/v1/md-files/reorder`,
        { dragged_id: fromId, target_id: targetFile.id },
        { headers: authHeaders(), withCredentials: true }
      );
      toast.success('文章顺序已更新，首页刷新即生效');
      await loadFiles();
    } catch (error) {
      console.error('拖拽排序失败:', error);
      toast.error('拖拽排序失败');
    } finally {
      setReorderingId(null);
    }
  };

  /**
   * 基于 Pointer 事件的拖拽排序（替代原生 HTML5 draggable）：
   * 1. 拖拽按住鼠标期间完全放行原生滚轮（wheel），可直接用滚轮上下滚动文章列表；
   * 2. 光标靠近列表顶部/底部边缘时同样平滑自动滚屏；
   * 3. 滚动过程中实时命中更新目标文章高亮框。
   */
  const handleRowPointerDown = (e: React.PointerEvent<HTMLDivElement>, file: MDFile) => {
    if (!reorderAllowed || batchProcessing || e.button !== 0 || reorderingId !== null) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('a, button, input, label, select, textarea, summary')) return;

    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    let lastX = startX;
    let lastY = startY;
    let currentOverId: number | null = null;
    let rafId = 0;

    const scrollContainer = document.querySelector<HTMLElement>('.content-wrapper');

    const updateHitTarget = (x: number, y: number) => {
      const els = document.elementsFromPoint(x, y);
      const rowEl = els.find(
        (el) => el instanceof HTMLElement && el.dataset.fileRowId,
      ) as HTMLElement | undefined;
      const hitId = rowEl ? Number(rowEl.dataset.fileRowId) : null;
      const nextOver = hitId && hitId !== file.id ? hitId : null;
      if (nextOver !== currentOverId) {
        currentOverId = nextOver;
        setDragOverId(nextOver);
      }
    };

    const tickAutoScroll = () => {
      if (!active) return;
      if (scrollContainer) {
        const rect = scrollContainer.getBoundingClientRect();
        const edge = 96;
        if (lastY < rect.top + edge) {
          const ratio = Math.min(1, (rect.top + edge - lastY) / edge);
          scrollContainer.scrollTop -= Math.ceil(5 + ratio * 14);
          updateHitTarget(lastX, lastY);
        } else if (lastY > rect.bottom - edge) {
          const ratio = Math.min(1, (lastY - (rect.bottom - edge)) / edge);
          scrollContainer.scrollTop += Math.ceil(5 + ratio * 14);
          updateHitTarget(lastX, lastY);
        }
      }
      rafId = window.requestAnimationFrame(tickAutoScroll);
    };

    const onMove = (ev: PointerEvent) => {
      lastX = ev.clientX;
      lastY = ev.clientY;
      if (!active) {
        if (Math.hypot(lastX - startX, lastY - startY) < 6) return;
        active = true;
        document.body.style.userSelect = 'none';
        setDraggedId(file.id);
        rafId = window.requestAnimationFrame(tickAutoScroll);
      }
      setDragGhost({ x: lastX, y: lastY, title: file.title });
      updateHitTarget(lastX, lastY);
    };

    const onScroll = () => {
      if (active) updateHitTarget(lastX, lastY);
    };

    const cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      scrollContainer?.removeEventListener('scroll', onScroll);
      setDraggedId(null);
      setDragOverId(null);
      setDragGhost(null);
    };

    const onUp = () => {
      const targetId = currentOverId;
      const wasActive = active;
      cleanup();
      if (wasActive && targetId && targetId !== file.id) {
        const targetFile = filesRef.current.find((f) => f.id === targetId);
        if (targetFile) void handleDropReorder(file.id, targetFile);
      }
    };

    const onCancel = () => cleanup();

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    scrollContainer?.addEventListener('scroll', onScroll, { passive: true });
  };

  const handleDownload = async (id: number) => {
    try {
      const file = files.find(f => f.id === id);
      const filename = file?.original_filename || file?.title || `file-${id}.md`;
      const response = await MdService.downloadMdFileApiV1MdFilesFileIdDownloadGet(id);
      let content = '';
      if (typeof response === 'string') {
        content = response;
      } else if (response && typeof response === 'object') {
        content = 'content' in response && typeof response.content === 'string'
          ? response.content : JSON.stringify(response, null, 2);
      }
      const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename.endsWith('.md') ? filename : `${filename}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success('文件下载已开始');
    } catch (error) {
      console.error('下载失败:', error);
      toast.error('下载文件失败');
    }
  };
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFailedIds([]);
    if (e.target.checked) {
      setSelectedIds(files.map((f) => f.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: number) => {
    setFailedIds(prev=>prev.filter(x=>x!==id));
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const executeBatch=async(action:(id:number)=>Promise<unknown>,label:string)=>{
    if(batchLock.current||!selectedIds.length)return;
    batchLock.current=true;setBatchProcessing(true);
    const ids=[...selectedIds];
    try {
      const result=await runArticleBatch(ids,action);
      batchFailedRef.current=result.failed;setSelectedIds(result.failed);setFailedIds(result.failed);if(!result.failed.length)setBatchKind(null);
      if(result.failed.length)toast.warning(`${label}：成功 ${result.succeeded.length} 篇，失败 ${result.failed.length} 篇，已保留失败项供重试`);
      else toast.success(`${label}：成功 ${result.succeeded.length} 篇`);
      await loadFiles();
    } finally {batchLock.current=false;setBatchProcessing(false)}
  };
  const handleBatchPublish=(is_public:boolean)=>executeBatch(id=>MdService.updateMdFileApiV1MdFilesFileIdPut(id,{is_public}),is_public?'批量公开':'批量私密');
  const confirmBatchDelete=()=>{setBatchDeleteConfirm(false);void executeBatch(id=>MdService.deleteMdFileApiV1MdFilesFileIdDelete(id),'批量删除')};
  const applyBatchMetadata=async()=>{
    if(batchKind==='category'){
      const value=batchValue.trim(),sub=batchSub.trim();
      if(!value&&sub){toast.warning('请先填写一级分类');return;}
      await executeBatch(id=>MdService.updateMdFileApiV1MdFilesFileIdPut(id,{category:value||null,subcategory:sub||null}),'批量分类');
    }else if(batchKind==='tags'){
      const entered=batchValue.trim(),tagMode=batchTagMode;
      if(!entered&&tagMode==='add'){toast.warning('请输入新增标签');return;}
      await executeBatch(async id=>{
        const previous=tagMode==='add'?await MdService.getMdFileApiV1MdFilesFileIdGet(id):null;
        return MdService.updateMdFileApiV1MdFilesFileIdPut(id,{tags:mergeArticleTags(previous?.tags,entered,tagMode)||null});
      },tagMode==='add'?'批量追加标签':'批量替换标签');
    }
  };
  const renameArticle=async(value:string)=>{
    const file=renameFile,title=value.trim();if(!file||renameBusy)return;
    if(!title||title.length>200){toast.warning('请输入 1–200 字标题');return}
    if(title===file.title){setRenameFile(null);return}
    setRenameBusy(true);
    try{await MdService.updateMdFileApiV1MdFilesFileIdPut(file.id,{title});setRenameFile(null);toast.success('标题已更新');await loadFiles()}
    catch{toast.error('标题修改失败，请重试')}finally{setRenameBusy(false)}
  };
  const openBatchEditor=(kind:'category'|'tags')=>{setBatchKind(kind);setBatchValue('');setBatchSub('');setBatchTagMode('add')};
  const clearFilters=()=>{setSearch('');setStatus('all');setCategory('');setSubcategory('');setTag('');setYear('');setDateFrom('');setDateTo('');setPinned(false);setSort('default')};
  const filterDisabled=batchProcessing;
  const extraFilterCount=[subcategory,tag,year,dateFrom,dateTo].filter(Boolean).length;
  const visibleSelected=files.filter(f=>selectedIds.includes(f.id)).length;
  const summaryItems:[string,number|undefined,()=>void,boolean][]=[
    ['全部',stats?.total,()=>{setStatus('all');setPinned(false)},status==='all'&&!pinned],
    ['已设公开',stats?.public,()=>{setStatus('public');setPinned(false)},status==='public'&&!pinned],
    ['私有',stats?.private,()=>{setStatus('private');setPinned(false)},status==='private'&&!pinned],
    ['草稿（私有且未定日期）',stats?.draft,()=>{setStatus('draft');setPinned(false)},status==='draft'&&!pinned],
    ['置顶',stats?.pinned,()=>{setStatus('all');setPinned(true)},pinned],
  ];

  const handleTogglePublic = async (id: number) => {
    try {
      await MdService.toggleFilePublicStatusApiV1MdFilesFileIdTogglePublicPost(id);
      toast.success('已切换公开/私有状态');
      loadFiles();
    } catch (error) {
      console.error('切换状态失败:', error);
      toast.error('切换公开状态失败');
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileInputRef.current?.files?.[0]) {
      toast.warning('请选择要上传的 MD 文件');
      return;
    }
    if (!uploadTitle.trim()) {
      toast.warning('请输入文章标题');
      return;
    }
    setUploading(true);
    try {
      const file = fileInputRef.current.files[0];
      const formData = {
        title: uploadTitle,
        description: uploadDescription || null,
        tags: uploadTags || null,
        is_public: uploadIsPublic,
        file,
      };
      await MdService.uploadMdFileApiV1MdFilesUploadPost(formData);
      toast.success('Markdown 文件上传成功！');
      setShowUploadForm(false);
      setUploadTitle('');
      setUploadDescription('');
      setUploadTags('');
      setUploadIsPublic(true);
      if (fileInputRef.current) fileInputRef.current.value = '';
      loadFiles();
    } catch (error) {
      console.error('上传失败:', error);
      toast.error('上传文件失败，请检查格式');
    } finally {
      setUploading(false);
    }
  };

  const totalPages = Math.ceil(total / limit);

  // 生成页码序列：当前页附近展开，两端用省略号折叠（如 1 … 4 5 6 … 20）
  const getPageNumbers = (): (number | '…')[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | '…')[] = [];
    const showSet = new Set<number>([
      1,
      totalPages,
      page - 1,
      page,
      page + 1,
    ]);
    // 补充边界，保证首尾显示
    if (page <= 3) {
      [2, 3, 4].forEach((p) => showSet.add(p));
    }
    if (page >= totalPages - 2) {
      [totalPages - 1, totalPages - 2, totalPages - 3].forEach((p) => showSet.add(p));
    }
    const sorted = [...showSet].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      pages.push(sorted[i]);
      if (i < sorted.length - 1 && sorted[i + 1] - sorted[i] > 1) {
        pages.push('…');
      }
    }
    return pages;
  };

  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);

  return (
    <div className="wc-page md-files-page">
      <div className="wc-page-header">
        <div className="wc-page-heading">
          <span className="wc-accent-bar" />
          <div>
            <h1 className="wc-page-title">博客文章</h1>
            <p className="wc-page-subtitle">管理你的 Markdown 文章与发布状态。</p>
          </div>
        </div>
        <div className="wc-page-actions">
          <button type="button" className="wc-btn wc-btn-secondary" onClick={() => setShowUploadForm(!showUploadForm)}>
            <Upload size={14} /> {showUploadForm ? '取消' : '上传文件'}
          </button>
          <Link to="/md-files/new" className="wc-btn wc-btn-primary">
            <Plus size={14} /> 新建文章
          </Link>
        </div>
      </div>

      {showUploadForm && <div className="wc-panel md-upload-panel">
          <h2 className="article-upload-heading">上传 Markdown 文件</h2>
          <div className="wc-panel-body">
            <form className="wc-form" onSubmit={handleUpload}>
              <div className="wc-field">
                <label className="wc-label">文章标题</label>
                <input className="wc-input" type="text" value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} placeholder="请输入文章标题" required />
              </div>
              <div className="wc-field">
                <label className="wc-label">选择 MD 文件</label>
                <input className="wc-input" ref={fileInputRef} type="file" accept=".md" required style={{ height: 'auto', padding: '0.5rem 0.875rem' }} />
                <p className="wc-help">支持 .md 格式文件</p>
              </div>
              <div className="wc-field">
                <label className="wc-label">描述</label>
                <input className="wc-input" type="text" value={uploadDescription} onChange={(e) => setUploadDescription(e.target.value)} placeholder="文章描述（可选）" />
              </div>
              <div className="wc-field">
                <label className="wc-label">标签</label>
                <input className="wc-input" type="text" value={uploadTags} onChange={(e) => setUploadTags(e.target.value)} placeholder="多个标签用逗号分隔（可选）" />
              </div>
              <label className="wc-check">
                <input type="checkbox" checked={uploadIsPublic} onChange={(e) => setUploadIsPublic(e.target.checked)} />
                公开
              </label>
              <div className="wc-form-actions">
                <button type="submit" className="wc-btn wc-btn-primary" disabled={uploading}>
                  {uploading ? '上传中...' : '上传'}
                </button>
                <button type="button" className="wc-btn wc-btn-secondary" onClick={() => { setShowUploadForm(false); setUploadTitle(''); setUploadDescription(''); setUploadTags(''); setUploadIsPublic(true); if (fileInputRef.current) fileInputRef.current.value = ''; }}>
                  取消
                </button>
              </div>
            </form>
          </div>
      </div>}

      <div className="article-list-summary" aria-label="文章状态统计">
        {summaryItems.map(([label,count,action,active])=><button key={label} type="button" className={`article-summary-item ${active?'active':''}`} disabled={filterDisabled} aria-pressed={active} aria-label={label} title={label} onClick={action}><span className="article-summary-full">{label}</span><span className="article-summary-short" aria-hidden="true">{label.startsWith('草稿')?'草稿':label}</span><strong>{count??'—'}</strong></button>)}
      </div>
      <section className="article-filter-panel" aria-label="文章筛选">
        <div className="article-filter-primary" data-mobile-expanded={advancedOpen}>
          <div className="wc-search article-search"><Search size={16} className="wc-search-icon"/><input ref={searchInputRef} className="wc-search-input" aria-label="搜索文章" placeholder="搜索文章标题或标签 (Ctrl+F)" value={search} disabled={filterDisabled} onChange={e=>setSearch(e.target.value)}/>{search&&<button type="button" className="wc-icon-btn" aria-label="清除搜索" onClick={()=>setSearch('')} disabled={filterDisabled}><X size={15}/></button>}</div>
          <label className="article-filter-field article-primary-category"><span>一级分类</span><select className="wc-input" aria-label="一级分类" value={category} disabled={filterDisabled} onChange={e=>{setCategory(e.target.value);setSubcategory('')}}><option value="">全部分类</option>{options?.categories.map(c=><option key={c.name}>{c.name}</option>)}</select></label>
          <label className="article-filter-field article-primary-sort"><span>排序</span><select className="wc-input" aria-label="排序" value={sort} disabled={filterDisabled} onChange={e=>setSort(e.target.value as ArticleListSort)}><option value="default">默认（置顶与手动）</option><option value="published-desc">发布日期 · 新到旧</option><option value="published-asc">发布日期 · 旧到新</option><option value="created-desc">创建时间 · 新到旧</option><option value="created-asc">创建时间 · 旧到新</option><option value="updated-desc">更新时间 · 新到旧</option><option value="updated-asc">更新时间 · 旧到新</option></select></label>
          <div className="article-view-switch" role="group" aria-label="文章列表视图"><button className={mode==='compact'?'active':''} type="button" aria-pressed={mode==='compact'} onClick={()=>setMode('compact')}><List size={16}/> 列表</button><button className={mode==='cards'?'active':''} type="button" aria-pressed={mode==='cards'} onClick={()=>setMode('cards')}><LayoutGrid size={16}/> 卡片</button></div>
          <button type="button" className="wc-btn wc-btn-secondary article-more-filters" aria-expanded={advancedOpen} aria-controls="article-advanced-filters" onClick={()=>setAdvancedOpen(!advancedOpen)}>{advancedOpen?'收起筛选':'更多筛选'}{extraFilterCount>0&&`（${extraFilterCount}）`}</button>
          <button type="button" className="wc-btn wc-btn-secondary article-clear-filters" onClick={clearFilters} disabled={filterDisabled||reorderAllowed}>清除筛选</button>
        </div>
        <div className="article-filter-secondary" id="article-advanced-filters" hidden={!advancedOpen}>

          <label className="article-filter-field"><span>二级分类</span><select className="wc-input" aria-label="二级分类" value={subcategory} disabled={filterDisabled} onChange={e=>setSubcategory(e.target.value)}><option value="">全部子分类</option>{[...new Set((options?.categories||[]).filter(c=>!category||c.name===category).flatMap(c=>c.subcategories))].map(c=><option key={c}>{c}</option>)}</select></label>
          <label className="article-filter-field"><span>标签</span><select className="wc-input" aria-label="标签" value={tag} disabled={filterDisabled} onChange={e=>setTag(e.target.value)}><option value="">全部标签</option>{options?.tags.map(t=><option key={t}>{t}</option>)}</select></label>
          <label className="article-filter-field"><span>年份</span><select className="wc-input" aria-label="年份" value={year} disabled={filterDisabled} onChange={e=>setYear(e.target.value)}><option value="">全部年份</option>{options?.years.map(y=><option key={y}>{y}</option>)}</select></label>
          <label className="article-filter-field article-date-filter"><span>开始日期</span><input className="wc-input" aria-label="开始日期" type="date" value={dateFrom} max={dateTo||undefined} disabled={filterDisabled} onChange={e=>setDateFrom(e.target.value)}/></label>
          <label className="article-filter-field article-date-filter"><span>结束日期</span><input className="wc-input" aria-label="结束日期" type="date" value={dateTo} min={dateFrom||undefined} disabled={filterDisabled} onChange={e=>setDateTo(e.target.value)}/></label>

        </div>
      </section>
      <div className="article-selection-bar">
        <label className="wc-check"><input type="checkbox" checked={files.length>0&&visibleSelected===files.length} onChange={handleSelectAll} disabled={loading||loadError||batchProcessing}/> 全选本页</label>
        <span>{selectedIds.length?`已选择 ${selectedIds.length} 篇`:`当前结果 ${total} 篇`}</span>
        <span className="article-sort-hint">{status==='draft'?'草稿：私有且未定发布日期；':''}{reorderAllowed?'可拖动调整文章顺序':'筛选或按时间排序时不可拖动'}</span>
        {selectedIds.length>0&&<button className="wc-btn wc-btn-ghost" disabled={batchProcessing} onClick={()=>{setSelectedIds([]);setFailedIds([]);setBatchKind(null)}}>取消选择</button>}
      </div>
      {selectedIds.length>0&&<section className="article-batch-bar" aria-label="批量操作">
        <div className="article-batch-actions"><strong>{batchProcessing?'正在处理…':`批量操作 · ${selectedIds.length} 篇`}</strong><button className="wc-btn wc-btn-secondary" disabled={batchProcessing} onClick={()=>openBatchEditor('category')}><FolderTree size={14}/> 分类</button><button className="wc-btn wc-btn-secondary" disabled={batchProcessing} onClick={()=>openBatchEditor('tags')}><Tags size={14}/> 标签</button><button className="wc-btn wc-btn-secondary" disabled={batchProcessing} onClick={()=>setBatchConfirm('public')}><Globe size={14}/> 批量公开</button><button className="wc-btn wc-btn-secondary" disabled={batchProcessing} onClick={()=>setBatchConfirm('private')}><Lock size={14}/> 批量私密</button><button className="wc-btn wc-btn-secondary" disabled={batchProcessing} onClick={()=>setBatchArchive(true)}><Archive size={14}/> 归档</button><button className="wc-btn wc-btn-danger" disabled={batchProcessing} onClick={()=>setBatchDeleteConfirm(true)}><Trash2 size={14}/> 批量删除</button></div>
        {failedIds.length>0&&<p className="article-batch-failed" role="status">上次操作失败 {failedIds.length} 篇（编号 {failedIds.join('、')}），已保留失败项。请核对后重试。</p>}
        {batchKind&&<div className="article-batch-form"><strong>{batchKind==='category'?'替换分类（留空则清除）':'设置标签'}</strong>{batchKind==='category'?<><label>一级分类<input className="wc-input" maxLength={100} value={batchValue} onChange={e=>setBatchValue(e.target.value)} list="article-batch-categories" disabled={batchProcessing}/><datalist id="article-batch-categories">{options?.categories.map(c=><option key={c.name} value={c.name}/>)}</datalist></label><label>二级分类<input className="wc-input" maxLength={100} value={batchSub} onChange={e=>setBatchSub(e.target.value)} disabled={batchProcessing}/></label></>:<><label>处理方式<select className="wc-input" value={batchTagMode} onChange={e=>setBatchTagMode(e.target.value as 'add'|'replace')} disabled={batchProcessing}><option value="add">追加（保留原标签）</option><option value="replace">替换（空值清除全部标签）</option></select></label><label>标签（逗号分隔）<input className="wc-input" maxLength={1000} value={batchValue} onChange={e=>setBatchValue(e.target.value)} disabled={batchProcessing}/></label></>}<button className="wc-btn wc-btn-primary" disabled={batchProcessing||(batchKind==='category'&&!batchValue.trim()&&!!batchSub.trim())||(batchKind==='tags'&&batchTagMode==='add'&&!batchValue.trim())} onClick={()=>setBatchConfirm(batchKind)}>应用到已选文章</button><button className="wc-btn wc-btn-ghost" disabled={batchProcessing} onClick={()=>setBatchKind(null)}>取消</button></div>}
      </section>}

      {loading ? (
        <div className="wc-loading"><Loader2 size={18} className="wc-spinner" /> 加载中...</div>
      ) : loadError ? <div className="wc-empty"><p>文章列表加载失败</p><button type="button" className="wc-btn wc-btn-secondary" onClick={()=>void loadFiles()}>重新加载</button></div> : (
        <>
          <div className={`wc-list article-list article-list-${mode}`}>
            {files.length === 0 ? (
              <div className="wc-empty">
                <div className="wc-empty-icon"><FileText size={24} strokeWidth={1.5} /></div>
                <p>暂无文章</p>
              </div>
            ) : (
              files.map((file) => {
                const isPinned = Boolean(file.pinned);
                const busy = reorderingId === file.id || batchProcessing;
                return (
                <div
                  key={file.id}
                  data-file-row-id={file.id}
                  onPointerDown={(e) => handleRowPointerDown(e, file)}
                  className={`wc-list-row ${isPinned?'article-row-pinned':''} ${selectedIds.includes(file.id) ? 'row-selected' : ''} ${menuId===file.id?'article-row-open':''}`}
                  style={{
                    outline: dragOverId === file.id ? '2px dashed var(--primary-500, #ec4899)' : undefined,
                    outlineOffset: dragOverId === file.id ? '-2px' : undefined,
                    opacity: draggedId === file.id ? 0.45 : 1,
                    cursor: !reorderAllowed ? undefined : draggedId === file.id ? 'grabbing' : 'grab',
                  }}
                >
                  <span
                    title={!reorderAllowed ? '清空搜索后可拖拽排序' : '拖拽调整文章顺序'}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      cursor: !reorderAllowed ? 'default' : 'grab',
                      opacity: !reorderAllowed ? 0.25 : 0.55,
                      paddingRight: '0.2rem',
                    }}
                  >
                    <GripVertical size={15} />
                  </span>
                  <label className="wc-check row-check-wrap">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(file.id)}
                      aria-label={`选择 ${file.title}`} disabled={batchProcessing} onChange={() => handleToggleSelect(file.id)}
                    />
                  </label>
                  <div className="wc-list-row-main">
                    <h3 className="wc-list-row-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      {isPinned && (
                        <span
                          className="wc-badge"
                          style={{ background: 'rgba(245, 158, 11, 0.18)', color: '#b45309', fontSize: '0.7rem' }}
                        >
                          <Pin size={10} /> 置顶
                        </span>
                      )}
                      <Link to={`/md-files/${file.id}/edit`} className="article-row-title-link">{file.title}</Link>
                    </h3>
                    <p className="wc-list-row-desc article-row-description">{file.description || '无描述'}</p>
                    <div className="wc-list-row-meta" title={`${file.published||new Date(file.created_at).toLocaleDateString()} · 保存记录 ${file.word_count} · ${[file.category,file.subcategory].filter(Boolean).join(' / ')||'未分类'} · ${file.is_public?'公开':'私有'}`}>
                      <span className={file.is_public ? 'wc-badge wc-badge-success' : 'wc-badge wc-badge-muted'} title={file.is_public?'已设为公开权限；实际前台显示还取决于日期和保护状态':file.published?'私有文章':'私有且未定发布日期的草稿'}>
                        {file.is_public ? <><Globe size={10} /> 已设公开</> : <><Lock size={10} /> {file.published?'私有':'草稿'}</>}
                      </span>
                      <span><Calendar size={12} /> {file.published || new Date(file.created_at).toLocaleDateString()}</span>
                      <span title="旧文章保留原计数；新保存按正文非空白字符统计"><FileText size={12} /> 记录 {file.word_count}</span>
                      {file.category && (
                        <span title="一级分类 / 二级分类">
                          <FolderTree size={12} /> {file.category}{file.subcategory ? ` › ${file.subcategory}` : ''}
                        </span>
                      )}
                    </div>
                    {file.tags && (
                      <div className="wc-tag-row" title={file.tags}>
                        {file.tags.split(/[,，;；]/).filter(t=>t.trim()).map((tag, i) => (
                          <span key={i} className="wc-tag">{tag.trim()}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="wc-list-row-actions article-row-actions">
                    <Link to={`/md-files/${file.id}/edit`} className="wc-btn wc-btn-secondary article-edit-link" title="编辑" aria-label={`编辑 ${file.title}`}><Pencil size={14}/><span>编辑</span></Link>
                    <div className="article-row-menu">
                      <button id={`article-more-${file.id}`} type="button" className="wc-icon-btn" disabled={busy} aria-label={`${file.title} 更多操作`} aria-expanded={menuId===file.id} onClick={e=>openRowMenu(file.id,e.currentTarget)} title="更多操作"><MoreHorizontal size={18}/></button>
                      {menuId===file.id&&menuPlacement&&createPortal(<div className="article-row-menu-panel article-row-menu-portal" style={menuPlacement} role="group" aria-label="文章操作" onBlur={e=>{if(e.relatedTarget instanceof Node&&!e.currentTarget.contains(e.relatedTarget)&&e.relatedTarget!==document.getElementById('article-more-'+file.id))setMenuId(null)}}>
                        <button type="button" onClick={()=>{closeRowMenu();setRenameFile(file)}}><Pencil size={14}/> 修改标题</button>
                        <button type="button" disabled={!reorderAllowed||busy} onClick={()=>{closeRowMenu();void handleMoveToTop(file)}}><ArrowUpToLine size={14}/> 移到最前</button>
                        <button type="button" onClick={()=>{closeRowMenu();void MdService.updateMdFileApiV1MdFilesFileIdPut(file.id,{pinned:!isPinned}).then(()=>{toast.success('置顶状态已更新');void loadFiles()}).catch(()=>toast.error('置顶操作失败'))}}><Pin size={14}/>{isPinned?'取消置顶':'设为置顶'}</button>
                        <button type="button" onClick={()=>{closeRowMenu();void handleDownload(file.id)}}><Download size={14}/> 下载 Markdown</button>
                        <button type="button" onClick={()=>{closeRowMenu();if(file.is_public||window.confirm('确认公开此文章？'))void handleTogglePublic(file.id)}}>{file.is_public?<Lock size={14}/>:<Globe size={14}/>} {file.is_public?'设为私有':'设为公开'}</button>
                        <button type="button" onClick={()=>{closeRowMenu();setArchiveTargetId(file.id)}}><Archive size={14}/> 归档</button>
                        <button type="button" className="article-menu-danger" title="删除" onClick={()=>{closeRowMenu();setDeleteTargetId(file.id)}}><Trash2 size={14}/> 删除</button>
                      </div>,document.fullscreenElement||document.body)}
                    </div>
                  </div>
                </div>
                );
              })
            )}
          </div>

          {dragGhost && (
            <div
              style={{
                position: 'fixed',
                left: dragGhost.x + 14,
                top: dragGhost.y - 16,
                zIndex: 9999,
                pointerEvents: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                maxWidth: 320,
                padding: '0.48rem 0.9rem',
                borderRadius: '999px',
                background: 'rgba(255, 255, 255, 0.95)',
                border: '1.5px solid var(--primary-500, #ec4899)',
                color: '#1f2937',
                fontSize: '0.84rem',
                fontWeight: 700,
                boxShadow: '0 12px 28px -8px rgba(15, 23, 42, 0.28)',
                backdropFilter: 'blur(8px)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              <GripVertical size={14} style={{ flexShrink: 0, color: 'var(--primary-500, #ec4899)' }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{dragGhost.title}</span>
            </div>
          )}

          {total > 0 && (
            <div className="wc-pagination-wrap">
              <span className="wc-pagination-total">
                共 {total} 篇 · 第 {startItem}–{endItem} 篇
              </span>
              {totalPages > 1 && (
                <div className="wc-pagination">
                  <button
                    type="button"
                    className="wc-pagination-btn"
                    disabled={batchProcessing || page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    上一页
                  </button>
                  {getPageNumbers().map((p, i) =>
                    p === '…' ? (
                      <span key={`ellipsis-${i}`} className="wc-pagination-ellipsis">…</span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        className={`wc-pagination-btn ${p === page ? 'active' : ''}`}
                        disabled={batchProcessing} onClick={() => setPage(p)}
                      >
                        {p}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    className="wc-pagination-btn"
                    disabled={batchProcessing || page >= totalPages}
                    onClick={() => setPage(page + 1)}
                  >
                    下一页
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* 底部多选批量操作悬浮玻璃岛 */}
      <ConfirmModal isOpen={batchConfirm!==null} title="确认批量操作" message={batchConfirm==='public'?`确认将 ${selectedIds.length} 篇文章设为公开？`:batchConfirm==='private'?`确认将 ${selectedIds.length} 篇文章设为私有？`:batchConfirm==='category'?`确认替换 ${selectedIds.length} 篇文章的分类？原分类将被覆盖。`:`确认对 ${selectedIds.length} 篇文章${batchTagMode==='add'?'追加':'替换'}标签？`} onCancel={()=>setBatchConfirm(null)} onConfirm={()=>{const action=batchConfirm;setBatchConfirm(null);if(action==='public'||action==='private')void handleBatchPublish(action==='public');else if(action)void applyBatchMetadata()}}/>
      <PromptModal isOpen={batchArchive} title="批量归档" message={`将 ${selectedIds.length} 篇文章归档，可填写归档原因（选填）。`} onConfirm={reason=>{setBatchArchive(false);void executeBatch(id=>MdService.archiveMdFileApiV1MdFilesFileIdArchivePost(id,reason),'批量归档')}} onCancel={()=>setBatchArchive(false)}/>
      <PromptModal isOpen={renameFile!==null} title="修改文章标题" message="仅修改文章标题，不改变正文内容。" defaultValue={renameFile?.title} onConfirm={renameArticle} onCancel={()=>{if(!renameBusy)setRenameFile(null)}}/>

      {/* 批量删除确认弹窗 */}
      <ConfirmModal
        isOpen={batchDeleteConfirm}
        title="批量删除确认"
        message={`确定要彻底删除选中的 ${selectedIds.length} 篇文章吗？此操作无法撤销。`}
        variant="danger"
        confirmText="批量彻底删除"
        onConfirm={confirmBatchDelete}
        onCancel={() => setBatchDeleteConfirm(false)}
      />

      {/* 删除确认弹窗 */}
      <ConfirmModal
        isOpen={deleteTargetId !== null}
        title="确认删除文章"
        message="确定要彻底删除这篇文章吗？此操作无法撤销。"
        variant="danger"
        confirmText="彻底删除"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />

      {/* 归档输入弹窗 */}
      <PromptModal
        isOpen={archiveTargetId !== null}
        title="文章归档"
        message="请输入归档原因或备注（可选）："
        placeholder="例如：内容已过期 / 重构整理..."
        onConfirm={confirmArchive}
        onCancel={() => setArchiveTargetId(null)}
      />
    </div>
  );
}
