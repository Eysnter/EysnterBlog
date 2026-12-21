import axios from 'axios';
import { requestError } from '../utils/requestError';
import { API_BASE_URL, getAuthToken } from '../config/api';
import MediaUploadModal from '../components/MediaUploadModal';
import AdminImage from '../components/AdminImage';
import { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ImagePlus, Loader2, Download, Copy, Trash2, MapPin, Smile, Images } from 'lucide-react';
import { Service } from '../services';
import type { DiaryCreate, DiaryUpdate, DiaryResponse } from '../services';
import './DiaryEdit.css';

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

export default function DiaryEdit() {
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id;
  const navigate = useNavigate();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [formData, setFormData] = useState({
    title: '',
    content: '',
    weather: '',
    mood: '',
    location: '',
    pinned: false,
    gallery_images: [] as GalleryImage[],
    tags: [] as string[],
    tagInput: '',
    is_public: false,
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [mediaModalMode, setMediaModalMode] = useState<'gallery' | 'inline' | null>(null);
  const [copiedUrl, setCopiedUrl] = useState('');
  const [error, setError] = useState('');

  const loadDiary = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const diary: DiaryResponse = await Service.getDiaryApiV1DiariesDiaryIdGet(Number(id));
      const gal: GalleryImage[] = Array.isArray(diary.gallery_images)
        ? diary.gallery_images
            .filter((item): item is GalleryImage => Boolean(item && typeof item.src === 'string' && item.src.trim()))
            .map((item) => ({ src: item.src, alt: item.alt || '' }))
        : [];
      setFormData({
        title: diary.title || '',
        content: diary.content || '',
        weather: diary.weather || '',
        mood: diary.mood || '',
        location: diary.location || '',
        pinned: Boolean(diary.pinned),
        gallery_images: gal,
        tags: diary.tags || [],
        tagInput: '',
        is_public: Boolean(diary.is_public),
      });
    } catch (err) {
      console.error('加载日记失败:', err);
      setError('加载日记失败');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (isEdit && id) {
      loadDiary();
    }
  }, [loadDiary, id, isEdit]);

  const handleAddTag = () => {
    if (formData.tagInput.trim()) {
      setFormData({
        ...formData,
        tags: [...formData.tags, formData.tagInput.trim()],
        tagInput: '',
      });
    }
  };

  const handleRemoveTag = (index: number) => {
    setFormData({
      ...formData,
      tags: formData.tags.filter((_, i) => i !== index),
    });
  };

  const insertMarkdownAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setFormData((prev) => ({
        ...prev,
        content: prev.content ? `${prev.content}\n${snippet}` : snippet,
      }));
      return;
    }
    const start = el.selectionStart ?? formData.content.length;
    const end = el.selectionEnd ?? formData.content.length;
    const before = formData.content.slice(0, start);
    const after = formData.content.slice(end);
    const prefix = before && !before.endsWith('\n') ? '\n' : '';
    const suffix = after && !after.startsWith('\n') ? '\n' : '';
    const nextContent = `${before}${prefix}${snippet}${suffix}${after}`;
    setFormData((prev) => ({ ...prev, content: nextContent }));
    requestAnimationFrame(() => {
      const pos = start + prefix.length + snippet.length;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const uploadImageFile = async (file: File): Promise<string | null> => {
    const fd = new FormData();
    fd.append('file', file);
    if (isEdit && id) {
      fd.append('diary_id', id);
    }
    const token = getAuthToken();
    const res = await axios.post(`${API_BASE_URL}/api/v1/diaries/images/upload`, fd, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      withCredentials: true,
    });
    return res.data?.image_url || null;
  };

  const handleUploadFiles = async (files: File[]) => {
    if (!files.length) return;
    const targetMode = mediaModalMode || 'inline';
    setUploadingImage(true);
    setError('');
    try {
      const uploaded: GalleryImage[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setUploadProgress(`上传中 ${i + 1}/${files.length}：${f.name}`);
        const url = await uploadImageFile(f);
        if (url) {
          uploaded.push({ src: url, alt: f.name.replace(/\.[^.]+$/, '') });
        }
      }
      if (uploaded.length) {
        if (targetMode === 'gallery') {
          setFormData((prev) => ({
            ...prev,
            gallery_images: [...prev.gallery_images, ...uploaded],
          }));
        } else {
          insertMarkdownAtCursor(uploaded.map((u) => `![${u.alt || ''}](${u.src})`).join('\n'));
        }
      }
      setMediaModalMode(null);
    } catch (err) {
      console.error('上传图片失败:', err);
      const msg = requestError(err).message || '上传图片失败';
      setError(`上传图片失败: ${msg}`);
    } finally {
      setUploadingImage(false);
      setUploadProgress('');
    }
  };

  const handleAddExternalUrl = async (url: string, title?: string) => {
    const alt = (title || '').trim();
    if (mediaModalMode === 'gallery') {
      setFormData((prev) => ({
        ...prev,
        gallery_images: [...prev.gallery_images, { src: url, alt }],
      }));
    } else {
      insertMarkdownAtCursor(`![${alt}](${url})`);
    }
  };

  const handleUpdateGalleryItem = (index: number, patch: Partial<GalleryImage>) => {
    setFormData((prev) => ({
      ...prev,
      gallery_images: prev.gallery_images.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));
  };

  const handleRemoveGalleryItem = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      gallery_images: prev.gallery_images.filter((_, idx) => idx !== index),
    }));
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(''), 1500);
    } catch {
      // ignore clipboard fallback
    }
  };

  const handleDownloadMd = async () => {
    if (!id) return;
    try {
      const token = getAuthToken();
      const res = await axios.get(`${API_BASE_URL}/api/v1/diaries/${id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        withCredentials: true,
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/markdown;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `moment-${id}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(requestError(err).message || '下载动态文件失败');
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    setIsDragging(false);
    setMediaModalMode('inline');
    await handleUploadFiles(files);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imageFiles: File[] = [];
    for (const item of Array.from(e.clipboardData.items)) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (!imageFiles.length) return;
    e.preventDefault();
    setMediaModalMode('inline');
    await handleUploadFiles(imageFiles);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.content.trim()) {
      setError('标题和内容不能为空');
      return;
    }

    setSaving(true);
    setError('');

    const cleanGallery = formData.gallery_images
      .map((item) => ({ src: item.src.trim(), alt: (item.alt || '').trim() }))
      .filter((item) => Boolean(item.src));

    try {
      if (isEdit && id) {
        const updateData: DiaryUpdate = {
          title: formData.title,
          content: formData.content,
          weather: formData.weather || null,
          mood: formData.mood || null,
          location: formData.location.trim() || null,
          pinned: formData.pinned,
          gallery_images: cleanGallery,
          tags: formData.tags,
          is_public: formData.is_public,
        };
        await Service.updateDiaryApiV1DiariesDiaryIdPut(Number(id), updateData);
      } else {
        const createData: DiaryCreate = {
          title: formData.title,
          content: formData.content,
          weather: formData.weather || null,
          mood: formData.mood || null,
          location: formData.location.trim() || null,
          pinned: formData.pinned,
          gallery_images: cleanGallery,
          tags: formData.tags,
          is_public: formData.is_public,
        };
        await Service.createDiaryApiV1DiariesPost(createData);
      }
      navigate(-1);
    } catch (err) {
      console.error('保存失败:', err);
      setError(requestError(err).message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const isCustomMood =
    Boolean(formData.mood) && !SHIRONE_MOOD_PRESETS.some((p) => p.value === formData.mood);

  return (
    <div className="wc-page diary-edit-page">
      <div className="wc-page-header">
        <div className="wc-page-heading">
          <button type="button" className="wc-btn wc-btn-ghost" onClick={() => navigate(-1)}>
            <ChevronLeft size={18} /> 返回
          </button>
          <span className="wc-accent-bar" />
          <div>
            <h1 className="wc-page-title">{isEdit ? '编辑日记 / 动态' : '新建日记 / 动态'}</h1>
          </div>
        </div>
        <div className="wc-page-actions">
          {isEdit && id && (
            <button type="button" className="wc-btn wc-btn-secondary" onClick={handleDownloadMd}>
              <Download size={14} /> 下载 MD
            </button>
          )}
          <button type="button" className="wc-btn wc-btn-secondary" onClick={() => navigate(-1)}>
            取消
          </button>
        </div>
      </div>

      <MediaUploadModal
        open={mediaModalMode !== null}
        title={mediaModalMode === 'gallery' ? '添加配图到画廊（Shirone 规范）' : '插入图片到 Markdown 正文'}
        multiple
        uploading={uploadingImage}
        uploadProgress={uploadProgress}
        onClose={() => setMediaModalMode(null)}
        onUploadFiles={handleUploadFiles}
        onAddExternalUrl={handleAddExternalUrl}
      />

      {loading ? (
        <div className="wc-loading" style={{ minHeight: '12rem' }}>
          <Loader2 size={18} className="wc-spinner" /> 加载中...
        </div>
      ) : (
        <div className="wc-card wc-card-pad">
          <form onSubmit={handleSubmit} className="wc-form">
            {error && <div className="wc-alert wc-alert-error">{error}</div>}

            <div className="wc-field">
              <label className="wc-label" htmlFor="title">标题 / 摘要 *</label>
              <input
                id="title"
                className="wc-input"
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
                placeholder="请输入标题或摘要（动态页按 Shirone 规范直接渲染正文）"
              />
            </div>

            <div className="wc-field">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
                <label className="wc-label" htmlFor="diary-content" style={{ margin: 0 }}>
                  正文内容（支持标准 Markdown 与 Shirone 进阶语法）*
                </label>
                <button
                  type="button"
                  onClick={() => setMediaModalMode('inline')}
                  disabled={uploadingImage}
                  className="wc-btn wc-btn-secondary wc-btn-sm"
                >
                  <ImagePlus size={14} /> 正文插图 / 外链
                </button>
              </div>
              <textarea
                id="diary-content"
                ref={textareaRef}
                className={`wc-textarea ${isDragging ? 'diary-content-editor-dragging' : ''}`}
                rows={10}
                value={formData.content}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                onDrop={handleDrop}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onPaste={handlePaste}
                placeholder="支持 Markdown（图片、表格、代码块、公式）与 Shirone 增强语法（:::note、:::file-tree、:::code-tree、||剧透|| 等）"
                style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', lineHeight: 1.65 }}
                required
              />
              <p className="wc-help">提示：可直接拖拽或粘贴图片到正文，也可在下方「配图画廊」管理 Shirone 多图网格</p>
            </div>

            {/* Shirone 配图画廊编辑器：展示每张图片的缩略图、可编辑直链和说明 */}
            <div className="wc-field">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                <label className="wc-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Images size={14} /> 配图画廊（Shirone 多图网格，共 {formData.gallery_images.length} 张）
                </label>
                <button
                  type="button"
                  onClick={() => setMediaModalMode('gallery')}
                  disabled={uploadingImage}
                  className="wc-btn wc-btn-secondary wc-btn-sm"
                >
                  <ImagePlus size={14} /> 添加配图 / 外链
                </button>
              </div>

              {formData.gallery_images.length === 0 ? (
                <div
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: '12px',
                    border: '1px dashed rgba(148,163,184,0.35)',
                    fontSize: '0.82rem',
                    opacity: 0.72,
                  }}
                >
                  暂无画廊配图，点击右上角「添加配图 / 外链」可上传本地图片或填入图片外链。
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {formData.gallery_images.map((img, idx) => (
                    <div
                      key={`${idx}-${img.src}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.65rem',
                        borderRadius: '12px',
                        border: '1px solid rgba(148,163,184,0.28)',
                        background: 'rgba(255,255,255,0.45)',
                      }}
                    >
                      <div
                        style={{
                          width: '68px',
                          height: '68px',
                          borderRadius: '10px',
                          overflow: 'hidden',
                          flexShrink: 0,
                          background: 'rgba(15,23,42,0.06)',
                          border: '1px solid rgba(148,163,184,0.25)',
                        }}
                      >
                        <AdminImage
                          src={img.src}
                          alt={img.alt || `配图 ${idx + 1}`}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      </div>
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <input
                          type="text"
                          className="wc-input"
                          value={img.src}
                          onChange={(e) => handleUpdateGalleryItem(idx, { src: e.target.value })}
                          placeholder="图片链接（支持 https:// 外链或 /images/... 本地路径）"
                          style={{ fontSize: '0.8rem', fontFamily: 'ui-monospace, monospace' }}
                        />
                        <input
                          type="text"
                          className="wc-input"
                          value={img.alt || ''}
                          onChange={(e) => handleUpdateGalleryItem(idx, { alt: e.target.value })}
                          placeholder="图片说明 / alt（可选）"
                          style={{ fontSize: '0.8rem' }}
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', flexShrink: 0 }}>
                        <button
                          type="button"
                          className="wc-icon-btn"
                          onClick={() => handleCopyUrl(img.src)}
                          title={copiedUrl === img.src ? '已复制链接' : '复制图片链接'}
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          className="wc-icon-btn wc-icon-btn-danger"
                          onClick={() => handleRemoveGalleryItem(idx)}
                          title="删除这张配图"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="wc-form-grid">
              <div className="wc-field">
                <label className="wc-label" htmlFor="mood">
                  <Smile size={12} style={{ display: 'inline', marginRight: '4px' }} /> 心情图标（Shirone）
                </label>
                <select
                  id="mood"
                  className="wc-input"
                  value={formData.mood}
                  onChange={(e) => setFormData({ ...formData, mood: e.target.value })}
                >
                  {SHIRONE_MOOD_PRESETS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                  {isCustomMood && <option value={formData.mood}>自定义：{formData.mood}</option>}
                </select>
              </div>

              <div className="wc-field">
                <label className="wc-label" htmlFor="location">
                  <MapPin size={12} style={{ display: 'inline', marginRight: '4px' }} /> 地点
                </label>
                <input
                  id="location"
                  className="wc-input"
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  placeholder="例如：书桌前 / At my desk"
                />
              </div>

              <div className="wc-field">
                <label className="wc-label" htmlFor="weather">天气</label>
                <input
                  id="weather"
                  className="wc-input"
                  type="text"
                  value={formData.weather}
                  onChange={(e) => setFormData({ ...formData, weather: e.target.value })}
                  placeholder="例如: 晴天"
                />
              </div>
            </div>

            <div className="wc-field">
              <label className="wc-label">标签</label>
              <div className="wc-input-group">
                <input
                  className="wc-input"
                  type="text"
                  value={formData.tagInput}
                  onChange={(e) => setFormData({ ...formData, tagInput: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="输入标签后按回车添加"
                />
                <button type="button" onClick={handleAddTag} className="wc-btn wc-btn-secondary">
                  添加
                </button>
              </div>
              {formData.tags.length > 0 && (
                <div className="wc-tag-row diary-edit-tags">
                  {formData.tags.map((tag, index) => (
                    <span key={index} className="wc-tag">
                      {tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(index)}
                        className="diary-edit-tag-remove"
                        title="移除"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
              <label className="wc-check">
                <input
                  type="checkbox"
                  checked={formData.is_public}
                  onChange={(e) => setFormData({ ...formData, is_public: e.target.checked })}
                />
                公开（勾选后同步展示在前台「动态」页）
              </label>
              <label className="wc-check">
                <input
                  type="checkbox"
                  checked={formData.pinned}
                  onChange={(e) => setFormData({ ...formData, pinned: e.target.checked })}
                />
                置顶动态
              </label>
            </div>

            <div className="wc-form-actions">
              <button type="submit" className="wc-btn wc-btn-primary" disabled={saving}>
                {saving ? '保存中...' : '保存'}
              </button>
              <button type="button" className="wc-btn wc-btn-ghost" onClick={() => navigate(-1)} disabled={saving}>
                取消
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
