import { requestError } from '../utils/requestError';
import { useCallback, useEffect, useState, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Upload, Loader2 } from 'lucide-react';
import { Service } from '../services';
import type { LinkCreate, LinkUpdate, Link } from '../services';
import './LinkEdit.css';

export default function LinkEdit() {
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id;
  const navigate = useNavigate();
  const imageUploadRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: '',
    url: '',
    description: '',
    image_url: '',
    image_type: 'external',
    tags: '',
    category: 'friend',
    is_active: true,
    sort_order: 0,
    rss_url: '',
    is_recommended: false,
    recommendation_tier: 'static' as 'static'|'animated',
    recommendation_reason: '',
    visibility_status: 'normal' as 'normal'|'temporarily_unavailable',
    is_mutual: false,
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');

  const loadLink = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const link: Link = await Service.getLinkApiV1LinksLinkIdGet(Number(id));
      setFormData({
        name: link.name || '',
        url: link.url || '',
        description: link.description || '',
        image_url: link.image_url || '',
        image_type: link.image_type === 'minio' ? 'minio' : 'external',
        tags: link.tags || '',
        category: link.category || 'friend',
        is_active: link.is_active ?? true,
        sort_order: link.sort_order || 0,
        rss_url: link.rss_url || '',
        is_recommended: link.is_recommended ?? false,
        recommendation_tier:link.recommendation_tier||'static',
        recommendation_reason:link.recommendation_reason||'',
        visibility_status:link.visibility_status||'normal',
        is_mutual: link.is_mutual ?? false,
      });
    } catch (error) {
      console.error('加载链接失败:', error);
      setError('加载链接失败');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (isEdit && id) {
      loadLink();
    }
  }, [loadLink, id, isEdit]);

  const handleImageUpload = async () => {
    if (!imageUploadRef.current?.files?.[0]) {
      alert('请选择要上传的图片');
      return;
    }

    setUploadingImage(true);
    try {
      const file = imageUploadRef.current.files[0];
      const formData = {
        file: file,
      };
      
      let response;
      if (isEdit && id) {
        // 编辑模式：上传到指定链接
        response = await Service.uploadImageToLinkApiV1LinksLinkIdUploadImagePost(
          Number(id),
          formData
        );
      } else {
        // 新建模式：先上传图片
        response = await Service.uploadLinkImageApiV1LinksUploadImagePost(formData);
      }
      
      // 根据API响应更新表单
      if (response.image_url) {
        setFormData(prev => ({
          ...prev,
          image_url: response.image_url || '',
          image_type: 'minio'
        }));
        alert('图片上传成功！');
      }
      
      if (imageUploadRef.current) {
        imageUploadRef.current.value = '';
      }
    } catch (error) {
      console.error('上传图片失败:', error);
      alert('上传图片失败，请查看控制台');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || saving || uploadingImage) return;
    setError('');
    setSaving(true);

    try {
      if (isEdit && id) {
        const updateData: LinkUpdate & Pick<LinkCreate, 'image_type'> = {
          image_type: formData.image_type,
          name: formData.name || null,
          url: formData.url || null,
          description: formData.description || null,
          image_url: formData.image_url || null,
          tags: formData.tags || null,
          category: formData.category.trim() || 'friend',
          is_active: formData.is_active,
          sort_order: formData.sort_order,
          rss_url: formData.rss_url.trim() || null,
          is_recommended: formData.is_recommended,
          recommendation_tier:formData.recommendation_tier,
          recommendation_reason:formData.recommendation_reason.trim()||null,
          visibility_status:formData.visibility_status,
          is_mutual: formData.is_mutual,
        };
        await Service.updateLinkApiV1LinksLinkIdPut(Number(id), updateData);
      } else {
        const createData: LinkCreate = {
          name: formData.name,
          url: formData.url,
          description: formData.description || null,
          image_url: formData.image_url || null,
          image_type: formData.image_type,
          tags: formData.tags || null,
          category: formData.category.trim() || 'friend',
          is_active: formData.is_active,
          sort_order: formData.sort_order,
          rss_url: formData.rss_url.trim() || null,
          is_recommended: formData.is_recommended,
          recommendation_tier:formData.recommendation_tier,
          recommendation_reason:formData.recommendation_reason.trim()||null,
          visibility_status:formData.visibility_status,
          is_mutual: formData.is_mutual,
        };
        await Service.createLinkApiV1LinksPost(createData);
      }
      navigate('/links');
    } catch (error) {
      console.error('保存失败:', error);
      setError(requestError(error).message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="wc-page">
      <div className="wc-page-header">
        <div className="wc-page-heading">
          <span className="wc-accent-bar" />
          <div>
            <h1 className="wc-page-title">{isEdit ? '编辑链接' : '新建链接'}</h1>
            <p className="wc-page-subtitle">填写链接的名称、地址与展示信息。</p>
          </div>
        </div>
        <div className="wc-page-actions">
          <button type="button" onClick={() => navigate('/links')} className="wc-btn wc-btn-ghost">
            取消
          </button>
        </div>
      </div>

      {loading ? (
        <div className="wc-loading" style={{ minHeight: '12rem' }}><Loader2 size={18} className="wc-spinner" />加载中...</div>
      ) : (
        <div className="wc-card wc-card-pad">
          <form onSubmit={handleSubmit} className="wc-form-grid">
            {error && <div className="wc-alert wc-alert-error wc-field-span">{error}</div>}

            <div className="wc-field">
              <label htmlFor="name" className="wc-label">名称<span className="wc-required">*</span></label>
              <input
                id="name"
                type="text"
                className="wc-input"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                placeholder="请输入链接名称"
              />
            </div>

            <div className="wc-field">
              <label htmlFor="url" className="wc-label">URL<span className="wc-required">*</span></label>
              <input
                id="url"
                type="url"
                className="wc-input"
                value={formData.url}
                onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                required
                placeholder="https://example.com"
              />
            </div>

            <div className="wc-field wc-field-span">
              <label htmlFor="description" className="wc-label">描述</label>
              <textarea
                id="description"
                className="wc-textarea"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={3}
                placeholder="请输入链接描述"
              />
            </div>

            <div className="wc-field">
              <label htmlFor="category" className="wc-label">分类</label>
              <input
                id="category"
                type="text"
                className="wc-input"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                placeholder="请输入分类"
              />
            </div>

            <div className="wc-field">
              <label htmlFor="tags" className="wc-label">标签</label>
              <input
                id="tags"
                type="text"
                className="wc-input"
                value={formData.tags}
                onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                placeholder="多个标签用逗号分隔"
              />
            </div>

            <div className="wc-field">
              <label htmlFor="image_url" className="wc-label">图片URL</label>
              <div className="wc-input-group">
                <input
                  id="image_url"
                  type={formData.image_type === 'minio' ? 'text' : 'url'}
                  className="wc-input"
                  value={formData.image_url}
                  onChange={(e) => setFormData({ ...formData, image_url: e.target.value, image_type: 'external' })}
                  placeholder="https://example.com/image.png"
                />
                <input
                  ref={imageUploadRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleImageUpload}
                />
                <button
                  type="button"
                  onClick={() => imageUploadRef.current?.click()}
                  disabled={uploadingImage}
                  className="wc-btn wc-btn-secondary"
                >
                  <Upload size={14} /> {uploadingImage ? '上传中...' : '上传图片'}
                </button>
              </div>
              {formData.image_url && (
                <div className="link-edit-preview">
                  {/* 外链图可能被防盗链拦截或受访问者代理影响，预览统一走后端图片代理 */}
                  <img
                    src={formData.image_url.startsWith('/') ? formData.image_url : `/api/proxy-image?url=${encodeURIComponent(formData.image_url)}`}
                    alt="预览"
                  />
                </div>
              )}
            </div>

            <div className="wc-field">
              <label htmlFor="image_type" className="wc-label">图片来源</label>
              <input
                id="image_type"
                className="wc-input"
                readOnly
                value={formData.image_type === 'minio' ? '对象存储' : '外部链接'}
              />
            </div>

            <div className="wc-field wc-field-span">
              <label htmlFor="rss_url" className="wc-label">RSS / Atom 订阅地址（选填，留空将尝试自动发现）</label>
              <input
                id="rss_url"
                type="url"
                className="wc-input"
                value={formData.rss_url}
                onChange={(e) => setFormData({ ...formData, rss_url: e.target.value })}
                placeholder="https://example.com/rss.xml 或 atom.xml"
              />
            </div>

            <div className="wc-field">
              <label htmlFor="sort_order" className="wc-label">排序</label>
              <input
                id="sort_order"
                type="number"
                className="wc-input"
                value={formData.sort_order}
                onChange={(e) => setFormData({ ...formData, sort_order: Number(e.target.value) })}
                min="0"
              />
            </div>

            <div className="wc-field link-edit-check-field" style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center' }}>
              <label className="wc-check">
                <input
                  type="checkbox"
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                />
                激活展示
              </label>
              <label className="wc-check">
                <input
                  type="checkbox"
                  checked={formData.is_recommended}
                  onChange={(e) => setFormData({ ...formData, is_recommended: e.target.checked })}
                />
                推荐友链（荐）
              </label>
              <label className="wc-check">
                <input
                  type="checkbox"
                  checked={formData.is_mutual}
                  onChange={(e) => setFormData({ ...formData, is_mutual: e.target.checked })}
                />
                已互链（友）
              </label>
            </div>

            {formData.is_recommended&&<>
              <div className="wc-field">
                <label htmlFor="recommendation_tier" className="wc-label">推荐展示效果</label>
                <select id="recommendation_tier" className="wc-select" value={formData.recommendation_tier} onChange={e=>setFormData({...formData,recommendation_tier:e.target.value as 'static'|'animated'})}>
                  <option value="static">静态星章 · 柔和装饰</option>
                  <option value="animated">动态星章 · 流光效果</option>
                </select>
              </div>
              <div className="wc-field">
                <label htmlFor="recommendation_reason" className="wc-label">推荐理由</label>
                <input id="recommendation_reason" className="wc-input" maxLength={300} value={formData.recommendation_reason} onChange={e=>setFormData({...formData,recommendation_reason:e.target.value})} placeholder="它值得推荐在哪里？"/>
              </div>
            </>}
            <div className="wc-field wc-field-span">
              <label htmlFor="visibility_status" className="wc-label">公开友链状态（与自动探测独立）</label>
              <select id="visibility_status" className="wc-select" value={formData.visibility_status} onChange={e=>setFormData({...formData,visibility_status:e.target.value as 'normal'|'temporarily_unavailable'})}>
                <option value="normal">正常展示</option><option value="temporarily_unavailable">暂时失联 · 保留记录并暂停跳转</option>
              </select>
              <small>失联不删除友链，恢复后可改回正常。</small>
            </div>
            <div className="wc-form-actions wc-field-span">
              <button type="submit" className="wc-btn wc-btn-primary" disabled={saving || uploadingImage || loading}>
                {saving ? '保存中...' : '保存'}
              </button>
              <button
                type="button"
                className="wc-btn wc-btn-ghost"
                onClick={() => navigate('/links')}
                disabled={saving}
              >
                取消
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
