import { useEffect, useState } from 'react';
import axios from 'axios';
import {
  CheckCircle2,
  EyeOff,
  ExternalLink,
  MessageSquare,
  Pin,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { getAuthToken } from '../config/api';
import { useToast } from '../components/useToast';

interface AdminCommentItem {
  id: number;
  page_key: string;
  page_title: string;
  parent_id: number | null;
  reply_to_nickname: string;
  nickname: string;
  email: string;
  website: string;
  avatar_url: string;
  content: string;
  mood_tag: string;
  mood_label: string;
  mood_emoji: string;
  is_owner: boolean;
  is_pinned: boolean;
  status: 'approved' | 'pending' | 'hidden';
  likes: number;
  ua_label: string;
  created_at: string;
}

interface CommentCounts {
  total: number;
  approved: number;
  pending: number;
  hidden: number;
  guestbook: number;
  posts: number;
}

function authHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function Comments() {
  const toast = useToast();
  const [items, setItems] = useState<AdminCommentItem[]>([]);
  const [counts, setCounts] = useState<CommentCounts>({
    total: 0,
    approved: 0,
    pending: 0,
    hidden: 0,
    guestbook: 0,
    posts: 0,
  });
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'hidden'>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [replyTargetId, setReplyTargetId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async (st = statusFilter, q = query) => {
    setLoading(true);
    try {
      const res = await axios.get('/api/v1/comments', {
        params: { status: st, q: q.trim() || undefined },
        headers: authHeaders(),
      });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
      if (res.data?.counts) setCounts(res.data.counts);
    } catch {
      toast.error('加载评论列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(statusFilter, query);
  }, [statusFilter]);

  const patchItem = async (id: number, patch: Record<string, unknown>, msg: string) => {
    try {
      await axios.patch(`/api/v1/comments/${id}`, patch, { headers: authHeaders() });
      toast.success(msg);
      await load(statusFilter, query);
    } catch {
      toast.error('操作失败');
    }
  };

  const handleReply = async (id: number) => {
    if (!replyText.trim()) return;
    setSubmitting(true);
    try {
      await axios.post(`/api/v1/comments/${id}/reply`, { content: replyText.trim() }, { headers: authHeaders() });
      toast.success('已以站主身份回复');
      setReplyTargetId(null);
      setReplyText('');
      await load(statusFilter, query);
    } catch {
      toast.error('回复发送失败');
    } finally {
      setSubmitting(false);
    }
  };

  const formatLocalTime = (raw?: string) => {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw.replace('T', ' ').slice(0, 16);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('确认删除该条评论及其子回复吗？')) return;
    try {
      await axios.delete(`/api/v1/comments/${id}`, { headers: authHeaders() });
      toast.success('评论已删除');
      await load(statusFilter, query);
    } catch {
      toast.error('删除失败');
    }
  };

  const pageHref = (key: string) => {
    if (key === 'guestbook') return 'http://127.0.0.1:13471/guestbook/';
    if (key.startsWith('post:')) return `http://127.0.0.1:13471/posts/${key.slice(5)}/`;
    return 'http://127.0.0.1:13471/';
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <header className="wc-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '16px 20px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquare size={20} /> 评论与留言管理
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            统一审核与管理全站文章评论及星光留言板，支持站主认证快捷回复、置顶精选与一键隐藏。
          </p>
        </div>
        <a href="http://127.0.0.1:13471/guestbook/" target="_blank" rel="noopener noreferrer" className="wc-btn wc-btn-secondary" style={{ textDecoration: 'none' }}>
          <ExternalLink size={14} /> 查看留言板
        </a>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        {[
          { label: '全站评论总数', value: counts.total },
          { label: '待审核', value: counts.pending, accent: counts.pending > 0 ? '#d97706' : undefined },
          { label: '留言板留言', value: counts.guestbook },
          { label: '文章评论', value: counts.posts },
        ].map((kpi) => (
          <div key={kpi.label} className="wc-card" style={{ padding: '14px 18px' }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{kpi.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: kpi.accent }}>{kpi.value}</div>
          </div>
        ))}
      </div>

      <section className="wc-card" style={{ padding: 16, display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([
              ['all', `全部 (${counts.total})`],
              ['pending', `待审核 (${counts.pending})`],
              ['approved', `已发布 (${counts.approved})`],
              ['hidden', `已隐藏 (${counts.hidden})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`wc-btn ${statusFilter === key ? 'wc-btn-primary' : 'wc-btn-secondary'}`}
                onClick={() => setStatusFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--text-secondary)' }} />
              <input
                className="appearance-input"
                style={{ paddingLeft: 30, width: 220 }}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void load(statusFilter, query); }}
                placeholder="搜索昵称或评论内容..."
              />
            </div>
            <button type="button" className="wc-btn wc-btn-secondary" onClick={() => void load(statusFilter, query)}>
              搜索
            </button>
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>加载中…</p>
        ) : items.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', padding: '20px 0', textAlign: 'center' }}>当前筛选下暂无评论记录。</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {items.map((item) => (
              <article
                key={item.id}
                style={{
                  border: '1px solid var(--hairline, #e5e5ef)',
                  borderRadius: 12,
                  padding: '14px 16px',
                  display: 'grid',
                  gap: 8,
                  opacity: item.status === 'hidden' ? 0.62 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{item.nickname}</strong>
                    {item.is_owner && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: '#7c5cbf22', color: '#7c5cbf' }}>
                        <ShieldCheck size={11} /> 站主
                      </span>
                    )}
                    <span style={{ fontSize: 11.5, padding: '2px 8px', borderRadius: 999, background: 'var(--bg-secondary, #f2f1f7)' }}>
                      {item.mood_emoji} {item.mood_label}
                    </span>
                    {item.is_pinned && (
                      <span style={{ fontSize: 11.5, color: '#8b5cf6', fontWeight: 600 }}>★ 已置顶</span>
                    )}
                    <span
                      style={{
                        fontSize: 11.5,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: item.status === 'approved' ? '#10b9811a' : item.status === 'pending' ? '#f59e0b1f' : '#94a3b822',
                        color: item.status === 'approved' ? '#059669' : item.status === 'pending' ? '#d97706' : '#64748b',
                      }}
                    >
                      {item.status === 'approved' ? '已发布' : item.status === 'pending' ? '待审核' : '已隐藏'}
                    </span>
                    <a href={pageHref(item.page_key)} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: 'var(--primary-600)', textDecoration: 'none' }}>
                      [{item.page_key === 'guestbook' ? '留言板' : item.page_title || item.page_key}]
                    </a>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {formatLocalTime(item.created_at)} {item.ua_label ? `· ${item.ua_label}` : ''}
                  </div>
                </div>

                {item.reply_to_nickname && (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    回复 @{item.reply_to_nickname}
                  </div>
                )}

                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{item.content}</p>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', paddingTop: 4 }}>
                  {item.status !== 'approved' && (
                    <button type="button" className="wc-btn wc-btn-secondary" onClick={() => void patchItem(item.id, { status: 'approved' }, '已审核通过')}>
                      <CheckCircle2 size={13} /> 通过
                    </button>
                  )}
                  {item.status !== 'hidden' && (
                    <button type="button" className="wc-btn wc-btn-secondary" onClick={() => void patchItem(item.id, { status: 'hidden' }, '已隐藏该评论')}>
                      <EyeOff size={13} /> 隐藏
                    </button>
                  )}
                  <button type="button" className="wc-btn wc-btn-secondary" onClick={() => void patchItem(item.id, { is_pinned: !item.is_pinned }, item.is_pinned ? '已取消置顶' : '已置顶精选')}>
                    <Pin size={13} /> {item.is_pinned ? '取消置顶' : '置顶'}
                  </button>
                  <button
                    type="button"
                    className="wc-btn wc-btn-secondary"
                    onClick={() => {
                      setReplyTargetId(replyTargetId === item.id ? null : item.id);
                      setReplyText('');
                    }}
                  >
                    <Reply size={13} /> 站主回复
                  </button>
                  <button type="button" className="wc-btn wc-btn-secondary" style={{ color: '#c73c4d', marginLeft: 'auto' }} onClick={() => void handleDelete(item.id)}>
                    <Trash2 size={13} /> 删除
                  </button>
                </div>

                {replyTargetId === item.id && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                    <input
                      className="appearance-input"
                      style={{ flex: 1 }}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') void handleReply(item.id); }}
                      placeholder={`以站主身份回复 @${item.nickname}...`}
                    />
                    <button type="button" className="wc-btn wc-btn-primary" disabled={submitting || !replyText.trim()} onClick={() => void handleReply(item.id)}>
                      <Send size={13} /> 发送回复
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
