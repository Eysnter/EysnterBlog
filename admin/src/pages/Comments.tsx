import { publicBlogHref } from '../utils/publicBlogNavigation';
import { useEffect, useRef, useState } from 'react';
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

type CommentStatus = 'all' | 'pending' | 'approved' | 'hidden';
type CommentSource = 'all' | 'guestbook' | 'posts';
interface CommentQuery {
  status: CommentStatus;
  source: CommentSource;
  q: string;
  page: number;
  pageSize: number;
}
const defaultQuery: CommentQuery = { status: 'all', source: 'all', q: '', page: 1, pageSize: 20 };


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
  const [query, setQuery] = useState('');
  const [request, setRequest] = useState<CommentQuery>(defaultQuery);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const sequence = useRef(0);
  const [replyTargetId, setReplyTargetId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updateRequest = (patch: Partial<CommentQuery>) => {
    // Invalidate in-flight results immediately, even before effect cleanup.
    sequence.current++;
    setLoading(true);
    setLoadError('');
    setRequest(current => ({ ...current, ...patch }));
  };

  const refresh = () => updateRequest({});
  const search = () => updateRequest({ q: query.trim(), page: 1 });
  const reset = () => {
    setQuery('');
    updateRequest({ status: 'all', source: 'all', q: '', page: 1 });
  };

  useEffect(() => {
    const controller = new AbortController();
    const id = ++sequence.current;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await axios.get('/api/v1/comments', {
          params: {
            status: request.status, source: request.source, q: request.q || undefined,
            page: request.page, page_size: request.pageSize,
          },
          headers: authHeaders(),
          signal: controller.signal,
        });
        if (controller.signal.aborted || id !== sequence.current) return;
        setItems(Array.isArray(res.data?.items) ? res.data.items : []);
        if (res.data?.counts) setCounts(res.data.counts);
        setPagination({
          total: Number(res.data.total) || 0,
          page: Number(res.data.page) || 1,
          totalPages: Math.max(1, Number(res.data.total_pages) || 1),
        });
      } catch {
        if (!controller.signal.aborted && id === sequence.current) setLoadError('加载评论失败，请重试。');
      } finally {
        if (!controller.signal.aborted && id === sequence.current) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [request]);


  const patchItem = async (id: number, patch: Record<string, unknown>, msg: string) => {
    try {
      await axios.patch(`/api/v1/comments/${id}`, patch, { headers: authHeaders() });
      toast.success(msg);
      refresh();
    } catch {
      toast.error('操作失败');
    }
  };

  const handleReply = async (id: number) => {
    if (submitting || !replyText.trim()) return;
    setSubmitting(true);
    try {
      await axios.post(`/api/v1/comments/${id}/reply`, { content: replyText.trim() }, { headers: authHeaders() });
      toast.success('已以站主身份回复');
      setReplyTargetId(null);
      setReplyText('');
      refresh();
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
      refresh();
    } catch {
      toast.error('删除失败');
    }
  };

  const pageHref = (key: string) => {
    if (key === 'guestbook') return publicBlogHref('/guestbook/');
    if (key.startsWith('post:')) return publicBlogHref(`/posts/${encodeURIComponent(key.slice(5))}/`);
    return publicBlogHref();
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <header className="wc-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '16px 20px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquare size={20} /> 评论与留言管理
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            审核、回复与管理评论。
          </p>
        </div>
        <a href={publicBlogHref('/guestbook/')} target="_blank" rel="noopener noreferrer" className="wc-btn wc-btn-secondary" style={{ textDecoration: 'none' }}>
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
                className={`wc-btn ${request.status === key ? 'wc-btn-primary' : 'wc-btn-secondary'}`}
                aria-pressed={request.status === key}
                onClick={() => updateRequest({ status: key, page: 1 })}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
            <select className="appearance-input" aria-label="评论来源" value={request.source}
              onChange={e => updateRequest({ source: e.target.value as CommentSource, page: 1 })}>
              <option value="all">全部来源</option>
              <option value="guestbook">留言板</option>
              <option value="posts">文章评论</option>
            </select>
            <form style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}
              onSubmit={e => { e.preventDefault(); search(); }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', minWidth: 0 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--text-secondary)' }} />
                <input className="appearance-input" aria-label="搜索评论" maxLength={200}
                  style={{ paddingLeft: 30, width: 'min(220px, 65vw)' }} value={query}
                  onChange={e => setQuery(e.target.value)} placeholder="昵称或评论内容" />
              </div>
              <button type="submit" className="wc-btn wc-btn-secondary">搜索</button>
              <button type="button" className="wc-btn wc-btn-secondary" onClick={reset}>重置</button>
            </form>
          </div>

        </div>

        {loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>加载中…</p>
        ) : loadError ? (
          <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{loadError}</span>
            <button type="button" className="wc-btn wc-btn-secondary" onClick={refresh}>重试</button>
          </div>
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
        {!loadError && (
          <nav aria-label="评论分页" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTop: '1px solid var(--hairline)', paddingTop: 12 }}>
            <span role="status" style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              共 {pagination.total} 条 · 第 {pagination.page} / {pagination.totalPages} 页
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
                每页
                <select className="appearance-input" aria-label="每页条数" value={request.pageSize}
                  onChange={e => updateRequest({ pageSize: Number(e.target.value), page: 1 })}>
                  {[20, 50, 100].map(size => <option key={size} value={size}>{size} 条</option>)}
                </select>
              </label>
              <button type="button" className="wc-btn wc-btn-secondary" disabled={loading || pagination.page <= 1}
                onClick={() => updateRequest({ page: 1 })}>首页</button>
              <button type="button" className="wc-btn wc-btn-secondary" disabled={loading || pagination.page <= 1}
                onClick={() => updateRequest({ page: pagination.page - 1 })}>上一页</button>
              <button type="button" className="wc-btn wc-btn-secondary" disabled={loading || pagination.page >= pagination.totalPages}
                onClick={() => updateRequest({ page: pagination.page + 1 })}>下一页</button>
              <button type="button" className="wc-btn wc-btn-secondary" disabled={loading || pagination.page >= pagination.totalPages}
                onClick={() => updateRequest({ page: pagination.totalPages })}>末页</button>
            </div>
          </nav>
        )}

      </section>
    </div>
  );
}
