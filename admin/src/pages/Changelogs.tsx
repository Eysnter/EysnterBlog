import { publicBlogHref } from '../utils/publicBlogNavigation';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { History, Pin, Plus, Pencil, Trash2, Check, X, Sparkles, ExternalLink } from 'lucide-react';
import { getAuthToken } from '../config/api';
import { useToast } from '../components/useToast';

interface ChangelogItem {
  id: number;
  version: string;
  title: string;
  content: string;
  category: 'feat' | 'design' | 'fix' | 'milestone';
  release_date: string;
  is_pinned: boolean;
  is_published: boolean;
  sort_order: number;
  tags: string[];
}

const CAT_META: Record<ChangelogItem['category'], { label: string; color: string }> = {
  milestone: { label: '里程碑', color: '#8b5cf6' },
  feat: { label: '新功能', color: '#10b981' },
  design: { label: '视觉设计', color: '#ec4899' },
  fix: { label: '修复优化', color: '#f59e0b' },
};

const emptyForm = () => ({
  version: 'v2.5.1',
  title: '',
  content: '',
  category: 'feat' as ChangelogItem['category'],
  release_date: new Date().toISOString().slice(0, 10),
  is_pinned: false,
  is_published: true,
  sort_order: 0,
  tags: '',
});

function authHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function Changelogs() {
  const toast = useToast();
  const [items, setItems] = useState<ChangelogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/v1/changelogs', { headers: authHeaders() });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch {
      toast.error('加载更新日志失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setShowForm(true);
  };

  const openEdit = (item: ChangelogItem) => {
    setEditingId(item.id);
    setForm({
      version: item.version,
      title: item.title,
      content: item.content,
      category: item.category,
      release_date: item.release_date,
      is_pinned: item.is_pinned,
      is_published: item.is_published,
      sort_order: item.sort_order,
      tags: (item.tags || []).join(', '),
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!form.version.trim() || !form.title.trim()) {
      toast.error('请填写版本号和更新标题');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await axios.put(`/api/v1/changelogs/${editingId}`, form, { headers: authHeaders() });
        toast.success('更新日志已修改');
      } else {
        await axios.post('/api/v1/changelogs', form, { headers: authHeaders() });
        toast.success('更新日志已发布');
      }
      setShowForm(false);
      await load();
    } catch {
      toast.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('确认删除这条更新日志吗？')) return;
    try {
      await axios.delete(`/api/v1/changelogs/${id}`, { headers: authHeaders() });
      toast.success('已删除');
      await load();
    } catch {
      toast.error('删除失败');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <header className="wc-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '16px 20px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={20} /> 站点更新日志
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            管理前台 `/changelog/` 演进里程碑页面，支持版本分类、置顶与 Markdown 列表条目。
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <a href={publicBlogHref('/changelog/')} target="_blank" rel="noopener noreferrer" className="wc-btn wc-btn-secondary" style={{ textDecoration: 'none' }}>
            <ExternalLink size={14} /> 查看前台
          </a>
          <button type="button" className="wc-btn wc-btn-primary" onClick={openCreate}>
            <Plus size={15} /> 发布新版本日志
          </button>
        </div>
      </header>

      {showForm && (
        <section className="wc-card" style={{ padding: 20, display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} /> {editingId ? '编辑更新日志' : '新增更新日志'}
            </strong>
            <button type="button" className="wc-btn wc-btn-secondary" onClick={() => setShowForm(false)}>
              <X size={14} /> 关闭
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>版本号 *</span>
              <input className="appearance-input" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} placeholder="v2.5.0" />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>更新类型</span>
              <select className="appearance-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ChangelogItem['category'] })}>
                <option value="milestone">里程碑</option>
                <option value="feat">新功能</option>
                <option value="design">视觉设计</option>
                <option value="fix">修复优化</option>
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>发布日期</span>
              <input type="date" className="appearance-input" value={form.release_date} onChange={(e) => setForm({ ...form, release_date: e.target.value })} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>标签（逗号分隔）</span>
              <input className="appearance-input" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="组件系统, 动效" />
            </label>
          </div>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            <span>更新标题 *</span>
            <input className="appearance-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="一句话概括本次版本亮点" />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            <span>更新条目（建议每行以 `- ` 开头）</span>
            <textarea rows={5} className="appearance-input" style={{ height: 'auto', padding: 10 }} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="- 新增了某某功能&#10;- 优化了某某交互体验" />
          </label>
          <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={form.is_pinned} onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })} />
              置顶里程碑
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} />
              前台公开展示
            </label>
            <button type="button" className="wc-btn wc-btn-primary" style={{ marginLeft: 'auto' }} disabled={saving} onClick={handleSubmit}>
              <Check size={14} /> {saving ? '保存中…' : '保存并发布'}
            </button>
          </div>
        </section>
      )}

      <section className="wc-card" style={{ padding: 20 }}>
        {loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>加载中…</p>
        ) : items.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>暂无更新日志，点击右上角发布第一条吧。</p>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {items.map((item) => {
              const cat = CAT_META[item.category] || CAT_META.feat;
              return (
                <article
                  key={item.id}
                  style={{
                    border: '1px solid var(--hairline, #e5e5ef)',
                    borderRadius: 12,
                    padding: '14px 16px',
                    display: 'grid',
                    gap: 8,
                    opacity: item.is_published ? 1 : 0.6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: 13, padding: '2px 8px', borderRadius: 999, background: `${cat.color}1a`, color: cat.color }}>
                        {item.version} · {cat.label}
                      </span>
                      {item.is_pinned && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, color: '#8b5cf6', fontWeight: 600 }}>
                          <Pin size={12} /> 置顶
                        </span>
                      )}
                      {!item.is_published && <span style={{ fontSize: 12, color: '#999' }}>已隐藏</span>}
                      <strong style={{ fontSize: 15 }}>{item.title}</strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{item.release_date}</span>
                      <button type="button" className="wc-btn wc-btn-secondary" onClick={() => openEdit(item)}>
                        <Pencil size={13} /> 编辑
                      </button>
                      <button type="button" className="wc-btn wc-btn-secondary" style={{ color: '#c73c4d' }} onClick={() => void handleDelete(item.id)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  {item.content && (
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, lineHeight: 1.65, color: 'var(--text-secondary)' }}>
                      {item.content}
                    </pre>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
