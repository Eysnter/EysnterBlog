import { publicBlogHref } from '../utils/publicBlogNavigation';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { Receipt, Plus, Pencil, Trash2, Check, X, ExternalLink } from 'lucide-react';
import { getAuthToken } from '../config/api';
import { useToast } from '../components/useToast';

interface BillItem {
  id: number;
  name: string;
  category: 'domain' | 'server' | 'storage' | 'cdn' | 'ai' | 'other';
  category_label: string;
  amount: number;
  annualized: number;
  currency: string;
  billing_cycle: 'yearly' | 'monthly' | 'one_time';
  provider: string;
  paid_date: string;
  next_due_date: string;
  note: string;
  is_published: boolean;
  sort_order: number;
}

interface BillSummary {
  count: number;
  yearly_recurring: number;
  monthly_avg: number;
  one_time_total: number;
  total_spent: number;
}

const CYCLE_LABEL: Record<BillItem['billing_cycle'], string> = {
  yearly: '按年续费',
  monthly: '按月续费',
  one_time: '一次性支出',
};

const emptyForm = () => ({
  name: '',
  category: 'server' as BillItem['category'],
  amount: 0,
  currency: 'CNY',
  billing_cycle: 'yearly' as BillItem['billing_cycle'],
  provider: '',
  paid_date: new Date().toISOString().slice(0, 10),
  next_due_date: '',
  note: '',
  is_published: true,
  sort_order: 0,
});

function authHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function Bills() {
  const toast = useToast();
  const [items, setItems] = useState<BillItem[]>([]);
  const [summary, setSummary] = useState<BillSummary>({
    count: 0,
    yearly_recurring: 0,
    monthly_avg: 0,
    one_time_total: 0,
    total_spent: 0,
  });
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/v1/bills', { headers: authHeaders() });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch {
      toast.error('加载建站账单失败');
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

  const openEdit = (item: BillItem) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      category: item.category,
      amount: item.amount,
      currency: item.currency,
      billing_cycle: item.billing_cycle,
      provider: item.provider,
      paid_date: item.paid_date,
      next_due_date: item.next_due_date,
      note: item.note,
      is_published: item.is_published,
      sort_order: item.sort_order,
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('请填写费用项目名称');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, amount: Number(form.amount) || 0 };
      if (editingId) {
        await axios.put(`/api/v1/bills/${editingId}`, payload, { headers: authHeaders() });
        toast.success('账单记录已更新');
      } else {
        await axios.post('/api/v1/bills', payload, { headers: authHeaders() });
        toast.success('账单记录已添加');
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
    if (!window.confirm('确认删除这条账单记录吗？')) return;
    try {
      await axios.delete(`/api/v1/bills/${id}`, { headers: authHeaders() });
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
            <Receipt size={20} /> 建站透明账单
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            管理前台 `/bills/` 建站开销透明页，自动折算年化/月均成本与分类占比。
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <a href={publicBlogHref('/bills/')} target="_blank" rel="noopener noreferrer" className="wc-btn wc-btn-secondary" style={{ textDecoration: 'none' }}>
            <ExternalLink size={14} /> 查看前台
          </a>
          <button type="button" className="wc-btn wc-btn-primary" onClick={openCreate}>
            <Plus size={15} /> 新增账单项
          </button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {[
          { label: '年化固定开销', value: `¥ ${summary.yearly_recurring.toFixed(2)}` },
          { label: '折合月均运维', value: `¥ ${summary.monthly_avg.toFixed(2)}` },
          { label: '一次性投入', value: `¥ ${summary.one_time_total.toFixed(2)}` },
          { label: '累计记录条目', value: `${summary.count} 项` },
        ].map((kpi) => (
          <div key={kpi.label} className="wc-card" style={{ padding: '14px 18px' }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{kpi.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {showForm && (
        <section className="wc-card" style={{ padding: 20, display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>{editingId ? '编辑账单项' : '新增账单项'}</strong>
            <button type="button" className="wc-btn wc-btn-secondary" onClick={() => setShowForm(false)}>
              <X size={14} /> 关闭
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>项目名称 *</span>
              <input className="appearance-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="如：主域名续费" />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>费用分类</span>
              <select className="appearance-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as BillItem['category'] })}>
                <option value="domain">域名注册</option>
                <option value="server">云服务器</option>
                <option value="storage">对象存储 / 图床</option>
                <option value="cdn">CDN 加速</option>
                <option value="ai">AI 生图与接口</option>
                <option value="other">其他杂项</option>
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>金额（元）*</span>
              <input type="number" step="0.01" min="0" className="appearance-input" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>计费周期</span>
              <select className="appearance-select" value={form.billing_cycle} onChange={(e) => setForm({ ...form, billing_cycle: e.target.value as BillItem['billing_cycle'] })}>
                <option value="yearly">按年续费</option>
                <option value="monthly">按月续费</option>
                <option value="one_time">一次性支出</option>
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>服务商</span>
              <input className="appearance-input" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} placeholder="阿里云 / 腾讯云 / Cloudflare" />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>支付日期</span>
              <input type="date" className="appearance-input" value={form.paid_date} onChange={(e) => setForm({ ...form, paid_date: e.target.value })} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
              <span>下次续费日（选填）</span>
              <input type="date" className="appearance-input" value={form.next_due_date} onChange={(e) => setForm({ ...form, next_due_date: e.target.value })} />
            </label>
          </div>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            <span>用途说明</span>
            <input className="appearance-input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="说明这项开销支撑了博客哪部分服务" />
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} />
              在前台公开展示
            </label>
            <button type="button" className="wc-btn wc-btn-primary" style={{ marginLeft: 'auto' }} disabled={saving} onClick={handleSubmit}>
              <Check size={14} /> {saving ? '保存中…' : '保存账单'}
            </button>
          </div>
        </section>
      )}

      <section className="wc-card" style={{ padding: 20 }}>
        {loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>加载中…</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid var(--hairline, #e5e5ef)',
                  borderRadius: 12,
                  padding: '12px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  opacity: item.is_published ? 1 : 0.6,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{item.name}</strong>
                    <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 999, background: 'var(--bg-secondary, #f2f1f7)' }}>
                      {item.category_label}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {CYCLE_LABEL[item.billing_cycle]} {item.provider ? `· ${item.provider}` : ''}
                    </span>
                  </div>
                  {item.note && <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>{item.note}</div>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ fontSize: 16 }}>¥ {item.amount.toFixed(2)}</strong>
                  <button type="button" className="wc-btn wc-btn-secondary" onClick={() => openEdit(item)}>
                    <Pencil size={13} /> 编辑
                  </button>
                  <button type="button" className="wc-btn wc-btn-secondary" style={{ color: '#c73c4d' }} onClick={() => void handleDelete(item.id)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
