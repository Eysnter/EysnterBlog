import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  BarChart3,
  Shuffle,
  FolderOpen,
  ExternalLink,
  Pencil,
  Trash2,
  ChevronDown,
  Globe,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Rss,
  Sparkles,
  Users,
  Inbox,
  Mail,
} from 'lucide-react';
import { Service } from '../services';
import type { Link as LinkType } from '../services/models/Link';
import { AvailabilitySelect } from '../components/ManagedList';
import { useManagedPage } from '../services/managedLists';
import type { LinkCategoryStats } from '../services/models/LinkCategoryStats';
import {
  friendAdminApi,
  type FriendApplication,
  type FriendCircleOverview,
  type FriendHealthOverview,
} from '../services/friendAdminApi';
import './Links.css';

type ActiveTab = 'links' | 'applications' | 'circle';

function formatDateTime(value?: string | null) {
  if (!value) return '暂无';
  const dt = new Date(value.endsWith('Z') ? value : `${value}Z`);
  if (Number.isNaN(dt.getTime())) return value.slice(0, 16).replace('T', ' ');
  return dt.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function Links() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('links');
  const [availability, setAvailability] = useState('all');
  const [tags, setTags] = useState('');
  const { items: links, total, page, setPage, loading, error, limit, reload: loadLinks } =
    useManagedPage<LinkType>('/api/v1/links/list', { availability, tags });
  const [stats, setStats] = useState<LinkCategoryStats[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [showStats, setShowStats] = useState(false);
  const [health,setHealth]=useState<FriendHealthOverview|null>(null);
  const [healthLoading,setHealthLoading]=useState(false);
  const [healthError,setHealthError]=useState('');
  const loadHealth=useCallback(()=>friendAdminApi.getHealth().then(setHealth).catch(()=>{}),[]);
  useEffect(()=>{void loadHealth();},[loadHealth]);
  const refreshHealth=async()=>{
    setHealthLoading(true);setHealthError('');
    try{setHealth(await friendAdminApi.refreshHealth());}
    catch{setHealthError('检测未完成，请稍后再试');}
    finally{setHealthLoading(false);}
  };
  const ownerClick=(id:number)=>{
    if(!globalThis.crypto?.randomUUID)return;
    void friendAdminApi.trackOwnerClick(id,crypto.randomUUID()).then(()=>loadHealth()).catch(()=>{});
  };
  const healthLabel=(id:number)=>{
    const h=health?.items?.[String(id)];
    if(!h||h.status==="unknown")return "未检测";
    if(h.status==="offline")return "暂时失联";
    if(h.status==="blocked")return "安全校验未通过";
    if(h.status==="restricted")return "访问受限";
    return h.latency_ms!=null?h.latency_ms+" ms":h.status==="slow"?"较慢":"在线";
  };

  const [randomLinks, setRandomLinks] = useState<LinkType[]>([]);
  const [showRandom, setShowRandom] = useState(false);
  const [randomCategory, setRandomCategory] = useState<string>('');

  // 友链申请审批状态
  const [applications, setApplications] = useState<FriendApplication[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [appFilter, setAppFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [appLoading, setAppLoading] = useState(false);
  const [appBusyId, setAppBusyId] = useState<number | null>(null);
  const [appNotice, setAppNotice] = useState<string>('');
  const [approveOptions, setApproveOptions] = useState<
    Record<number, { is_recommended: boolean; is_mutual: boolean; category: string }>
  >({});

  // 朋友圈 RSS 聚合状态
  const [circleData, setCircleData] = useState<FriendCircleOverview | null>(null);
  const [circleLoading, setCircleLoading] = useState(false);
  const [circleRefreshing, setCircleRefreshing] = useState(false);
  const [circleNotice, setCircleNotice] = useState('');

  const loadApplications = useCallback(async (statusOverride?: string) => {
    setAppLoading(true);
    try {
      const data = await friendAdminApi.listApplications(statusOverride ?? appFilter);
      setApplications(data.items || []);
      setPendingCount(data.pending_count || 0);
    } catch (err) {
      console.error('加载友链申请失败:', err);
    } finally {
      setAppLoading(false);
    }
  }, [appFilter]);

  const loadCircle = useCallback(async () => {
    setCircleLoading(true);
    try {
      const data = await friendAdminApi.getCircleOverview();
      setCircleData(data);
    } catch (err) {
      console.error('加载朋友圈聚合状态失败:', err);
    } finally {
      setCircleLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Service.getCategoryStatsApiV1LinksCategoriesStatsGet()
      .then((data) => { if (active) setStats(Array.isArray(data) ? data : []); })
      .catch((err) => console.error('加载统计失败:', err));
    Service.getAllTagsApiV1LinksTagsAllGet()
      .then((data) => { if (active) setAllTags(Array.isArray(data) ? data : []); })
      .catch((err) => console.error('加载标签失败:', err));
    friendAdminApi
      .listApplications('pending')
      .then((data) => { if (active) setPendingCount(data.pending_count || 0); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (activeTab === 'applications') {
      loadApplications(appFilter);
    } else if (activeTab === 'circle') {
      loadCircle();
    }
  }, [activeTab, appFilter, loadApplications, loadCircle]);

  const handleGetRandomLinks = async (category?: string) => {
    try {
      let randomData: LinkType[];
      if (category) {
        randomData = await Service.getRandomLinksByCategoryApiV1LinksRandomCategoryGet(category, 5);
      } else {
        randomData = await Service.getRandomLinksApiV1LinksRandomGet(undefined, 5);
      }
      setRandomLinks(Array.isArray(randomData) ? randomData : []);
      setShowRandom(true);
    } catch (err) {
      console.error('获取随机链接失败:', err);
    }
  };

  const handleGetLinksByTags = (tag: string) => {
    setTags((previous) => (previous === tag ? '' : tag));
    setPage(1);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确定要删除这个链接吗？')) return;
    try {
      await Service.deleteLinkApiV1LinksLinkIdDelete(id);
      loadLinks();
    } catch (err) {
      console.error('删除失败:', err);
      alert('删除失败');
    }
  };

  const handleApprove = async (app: FriendApplication) => {
    setAppBusyId(app.id);
    setAppNotice('');
    try {
      const opts = approveOptions[app.id] || {
        is_recommended: false,
        is_mutual: true,
        category: app.category || 'friend',
      };
      await friendAdminApi.approveApplication(app.id, {
        category: opts.category || 'friend',
        tags: app.tags || undefined,
        rss_url: app.rss_url || undefined,
        is_recommended: opts.is_recommended,
        is_mutual: opts.is_mutual,
        review_note: '已通过审核并加入友人账',
      });
      setAppNotice(`已批准「${app.name}」并自动加入友人账！`);
      await Promise.all([loadApplications(appFilter), loadLinks()]);
    } catch (err) {
      console.error('批准失败:', err);
      alert('批准申请失败，请稍后重试');
    } finally {
      setAppBusyId(null);
    }
  };

  const handleReject = async (app: FriendApplication) => {
    const reason = prompt(`请输入拒绝「${app.name}」的原因（选填，将展示给查询进度的申请者）：`, '站点暂不符合互链要求');
    if (reason === null) return;
    setAppBusyId(app.id);
    setAppNotice('');
    try {
      await friendAdminApi.rejectApplication(app.id, reason);
      setAppNotice(`已拒绝「${app.name}」的友链申请。`);
      await loadApplications(appFilter);
    } catch (err) {
      console.error('拒绝失败:', err);
      alert('操作失败');
    } finally {
      setAppBusyId(null);
    }
  };

  const handleDeleteApp = async (app: FriendApplication) => {
    if (!confirm(`确定删除「${app.name}」的申请记录吗？`)) return;
    setAppBusyId(app.id);
    try {
      await friendAdminApi.deleteApplication(app.id);
      await loadApplications(appFilter);
    } catch (err) {
      console.error('删除申请失败:', err);
      alert('删除失败');
    } finally {
      setAppBusyId(null);
    }
  };

  const handleRefreshCircle = async () => {
    setCircleRefreshing(true);
    setCircleNotice('');
    try {
      const res = await friendAdminApi.refreshCircle();
      setCircleNotice(res.message || `已同步 ${res.total_articles} 篇文章`);
      await Promise.all([loadCircle(), loadLinks()]);
    } catch (err) {
      console.error('刷新朋友圈 RSS 失败:', err);
      setCircleNotice('抓取失败，请检查网络连接或后端日志');
    } finally {
      setCircleRefreshing(false);
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="wc-page">
      <div className="wc-page-header">
        <div className="wc-page-heading">
          <span className="wc-accent-bar" />
          <div>
            <h1 className="wc-page-title">友人账 &amp; 朋友圈管理</h1>
            <p className="wc-page-subtitle">友链管理、申请审核与 RSS 同步。</p>
          </div>
        </div>
        <div className="wc-page-actions">
          {activeTab === 'links' && (
            <>
              <button type="button" className="wc-btn wc-btn-secondary" onClick={() => setShowStats(!showStats)}>
                <BarChart3 size={14} /> {showStats ? '隐藏统计' : '统计'}
              </button>
              <button type="button" className="wc-btn wc-btn-secondary" onClick={() => { setShowRandom(!showRandom); if (!showRandom) handleGetRandomLinks(); }}>
                <Shuffle size={14} /> {showRandom ? '隐藏随机' : '随机'}
              </button>
              <button type="button" className="wc-btn wc-btn-secondary" onClick={refreshHealth} disabled={healthLoading}><RefreshCw size={14}/> {healthLoading?'检测中…':'检测友链连通性'}</button>
              <Link to="/links/new" className="wc-btn wc-btn-primary">
                <Plus size={14} /> 新建友链
              </Link>
            </>
          )}
          {activeTab === 'applications' && (
            <button type="button" className="wc-btn wc-btn-secondary" onClick={() => loadApplications(appFilter)} disabled={appLoading}>
              <RefreshCw size={14} className={appLoading ? 'wc-spinner' : ''} /> 刷新列表
            </button>
          )}
          {activeTab === 'circle' && (
            <button type="button" className="wc-btn wc-btn-primary" onClick={handleRefreshCircle} disabled={circleRefreshing}>
              {circleRefreshing ? <Loader2 size={14} className="wc-spinner" /> : <Rss size={14} />}
              {circleRefreshing ? '正在抓取全部友链 RSS...' : '立即抓取更新朋友圈 RSS'}
            </button>
          )}
        </div>
      </div>

      {healthError&&<p role="status">{healthError}</p>}
      {activeTab==='links'&&Object.values(health?.items||{}).some(h=>h.status==='blocked')&&<p className="wc-page-subtitle">部分目标无法安全确认公网 DNS（本机代理 Fake-IP 等情形），暂不判定为失联；可检查针对友站的真实公网解析。</p>}
      {health?.checked_at&&activeTab==='links'&&<p className="wc-page-subtitle">上次服务端检测：{formatDateTime(health.checked_at.replace(/Z$/,''))}</p>}
      {/* 三大功能标签页切换 */}
      <div className="links-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'links'}
          className={`links-tab ${activeTab === 'links' ? 'active' : ''}`}
          onClick={() => setActiveTab('links')}
        >
          <Users size={15} />
          <span>友人账列表</span>
          <span className="links-tab-count">{total}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'applications'}
          className={`links-tab ${activeTab === 'applications' ? 'active' : ''}`}
          onClick={() => setActiveTab('applications')}
        >
          <Inbox size={15} />
          <span>友链申请审批</span>
          {pendingCount > 0 && <span className="links-tab-badge">{pendingCount}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'circle'}
          className={`links-tab ${activeTab === 'circle' ? 'active' : ''}`}
          onClick={() => setActiveTab('circle')}
        >
          <Rss size={15} />
          <span>朋友圈 RSS 聚合</span>
          {circleData?.stats && <span className="links-tab-count">{circleData.stats.total_articles}</span>}
        </button>
      </div>

      {/* ==================== TAB 1: 友人账列表 ==================== */}
      {activeTab === 'links' && (
        <>
          {showStats && (
            <section className="wc-panel links-panel">
              <button type="button" className="wc-panel-header open" onClick={() => setShowStats(!showStats)}>
                链接统计 <ChevronDown size={16} className="wc-panel-toggle" />
              </button>
              <div className="wc-panel-body">
                <div className="links-stats-grid">
                  {stats.length > 0 && (
                    <div>
                      <h4>分类统计</h4>
                      <div className="links-stat-list">
                        {stats.map((stat, i) => (
                          <div key={i} className="links-stat-item">
                            <span>{stat.category || '未分类'}</span>
                            <span className="links-stat-count">{stat.count || 0}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {allTags.length > 0 && (
                    <div>
                      <h4>所有标签</h4>
                      <div className="links-tags-wrap">
                        {allTags.map((tag, i) => (
                          <button key={i} type="button" className="wc-chip" onClick={() => handleGetLinksByTags(tag)}>
                            {tag}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {showRandom && (
            <section className="wc-panel links-panel">
              <button type="button" className="wc-panel-header open" onClick={() => setShowRandom(!showRandom)}>
                随机链接 <ChevronDown size={16} className="wc-panel-toggle" />
              </button>
              <div className="wc-panel-body">
                <div className="links-panel-controls">
                  <select value={randomCategory} onChange={(e) => setRandomCategory(e.target.value)} className="wc-select links-random-select">
                    <option value="">全部分类</option>
                    {stats.map((stat, i) => (
                      <option key={i} value={stat.category || ''}>{stat.category || '未分类'}</option>
                    ))}
                  </select>
                  <button type="button" className="wc-btn wc-btn-secondary" onClick={() => handleGetRandomLinks(randomCategory || undefined)}>
                    <RefreshCw size={14} /> 换一批
                  </button>
                </div>
                {randomLinks.length > 0 ? (
                  <div className="wc-list">
                    {randomLinks.map((link) => (
                      <div key={link.id} className="wc-list-row">
                        <div className="wc-list-row-main">
                          <h3 className="wc-list-row-title">
                            <a href={link.url} target="_blank" rel="noopener noreferrer" className="wc-link" onClick={()=>ownerClick(link.id)}>{link.name}</a>
                          </h3>
                          {link.description && <p className="wc-list-row-desc">{link.description}</p>}
                          <div className="wc-list-row-meta">
                            <span><Globe size={12} /> <span className="links-url">{link.url}</span></span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="links-empty-inline">暂无随机链接</div>
                )}
              </div>
            </section>
          )}

          <div className="wc-page-actions" style={{ marginBottom: '0.75rem' }}>
            <AvailabilitySelect value={availability} onChange={(value) => { setAvailability(value); setPage(1); }} />
            {tags && <button type="button" className="wc-chip" onClick={() => handleGetLinksByTags(tags)}>清除标签 {tags} ×</button>}
            {error && <button type="button" onClick={loadLinks}>{error}</button>}
          </div>

          {loading ? (
            <div className="wc-loading"><Loader2 size={18} className="wc-spinner" />加载中...</div>
          ) : (
            <>
              <div className="wc-list">
                {links.length === 0 ? (
                  <div className="wc-empty">
                    <span className="wc-empty-icon"><ExternalLink size={24} strokeWidth={1.5} /></span>
                    <p>暂无链接</p>
                  </div>
                ) : (
                  links.map((link) => (
                    <div key={link.id} className="wc-list-row">
                      {link.image_url && (
                        <img
                          src={link.image_url.startsWith('/') ? link.image_url : `/api/proxy-image?url=${encodeURIComponent(link.image_url)}`}
                          alt={link.name}
                          className="links-avatar-thumb"
                          referrerPolicy="no-referrer"
                          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                        />
                      )}
                      <div className="wc-list-row-main">
                        <h3 className="wc-list-row-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <a href={link.url} target="_blank" rel="noopener noreferrer" className="wc-link" onClick={()=>ownerClick(link.id)}>{link.name}</a>
                          {link.is_recommended && <span className="links-pill links-pill-amber"><Sparkles size={11} /> {link.recommendation_tier==="animated"?"动态推荐":"静态推荐"}</span>}
                          {link.is_mutual && <span className="links-pill links-pill-violet">互链</span>}
                          {link.visibility_status==="temporarily_unavailable"&&<span className="links-pill">人工标记失联</span>}
                          <span className="links-pill" title="服务端实际探测结果">{healthLabel(link.id)}</span>
                          <span className="links-pill" title="仅统计本博客实际点击">访客 {health?.counts?.[String(link.id)]?.visitor_clicks??(health?0:"—")} / 站主 {health?.counts?.[String(link.id)]?.owner_clicks??(health?0:"—")}</span>
                          {(link.rss_status === 'ok' || link.rss_url) && (
                            <span className={`links-pill ${link.rss_status === 'ok' ? 'links-pill-green' : 'links-pill-blue'}`}>
                              <Rss size={11} /> {link.rss_status === 'ok' ? 'RSS 已收录' : '已填 RSS'}
                            </span>
                          )}
                        </h3>
                        {link.description && <p className="wc-list-row-desc">{link.description}</p>}
                        <div className="wc-list-row-meta">
                          <span><Globe size={12} /> <span className="links-url">{link.url}</span></span>
                          {!link.is_active && <span className="wc-badge wc-badge-muted">已停用</span>}
                          <span><FolderOpen size={12} /> {link.category || '未分类'}</span>
                          {link.last_article_at && (
                            <span><Clock size={12} /> 最近更新 {formatDateTime(link.last_article_at)}</span>
                          )}
                          {typeof link.tags === 'string' && link.tags && (
                            <span className="wc-tag-row">
                              {link.tags.split(',').filter((t) => t.trim()).map((tag, i) => (
                                <span key={i} className="wc-tag">{tag.trim()}</span>
                              ))}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="wc-list-row-actions">
                        <Link to={`/links/${link.id}/edit`} className="wc-icon-btn" title="编辑"><Pencil size={15} /></Link>
                        <button type="button" className="wc-icon-btn wc-icon-btn-danger" onClick={() => handleDelete(link.id)} title="删除"><Trash2 size={15} /></button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {totalPages > 1 && (
                <div className="wc-pagination">
                  <button type="button" className="wc-pagination-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>上一页</button>
                  <span className="wc-pagination-info">{page} / {totalPages}</span>
                  <button type="button" className="wc-pagination-btn" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ==================== TAB 2: 友链申请审批 ==================== */}
      {activeTab === 'applications' && (
        <div className="links-apps-section">
          <div className="links-filter-bar">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`links-filter-pill ${appFilter === st ? 'active' : ''}`}
                onClick={() => setAppFilter(st)}
              >
                {st === 'pending' && `待审核 (${pendingCount})`}
                {st === 'approved' && '已批准'}
                {st === 'rejected' && '已拒绝'}
                {st === 'all' && '全部记录'}
              </button>
            ))}
          </div>

          {appNotice && <div className="links-notice-banner">{appNotice}</div>}

          {appLoading ? (
            <div className="wc-loading"><Loader2 size={18} className="wc-spinner" />正在加载友链申请...</div>
          ) : applications.length === 0 ? (
            <div className="wc-empty">
              <span className="wc-empty-icon"><Inbox size={26} strokeWidth={1.5} /></span>
              <p>当前筛选下暂无友链申请</p>
            </div>
          ) : (
            <div className="links-app-list">
              {applications.map((app) => {
                const opts = approveOptions[app.id] || {
                  is_recommended: false,
                  is_mutual: true,
                  category: app.category || 'friend',
                };
                const busy = appBusyId === app.id;
                return (
                  <div key={app.id} className={`links-app-card status-${app.status}`}>
                    <div className="links-app-top">
                      <div className="links-app-head">
                        {app.avatar_url ? (
                          <img
                            src={`/api/proxy-image?url=${encodeURIComponent(app.avatar_url)}`}
                            alt={app.name}
                            className="links-app-avatar"
                            referrerPolicy="no-referrer"
                            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                          />
                        ) : (
                          <div className="links-app-avatar links-app-avatar-fallback">{app.name.slice(0, 1)}</div>
                        )}
                        <div className="links-app-meta">
                          <div className="links-app-title-row">
                            <h3>{app.name}</h3>
                            <span className={`links-status-badge status-${app.status}`}>
                              {app.status === 'pending' && '待审核'}
                              {app.status === 'approved' && '已批准'}
                              {app.status === 'rejected' && '已拒绝'}
                            </span>
                            <span className="links-pill links-pill-blue">
                              {app.apply_type === 'edit' ? '信息变更' : '新友链申请'}
                            </span>
                          </div>
                          <a href={app.url} target="_blank" rel="noopener noreferrer" className="wc-link links-url" style={{ fontSize: '0.82rem' }}>
                            {app.url}
                          </a>
                          {app.description && <p className="links-app-desc">{app.description}</p>}
                        </div>
                      </div>
                      <span className="links-app-time">提交于 {formatDateTime(app.created_at)}</span>
                    </div>

                    <div className="links-app-details">
                      {app.rss_url && (
                        <div><strong>RSS：</strong><span className="links-url">{app.rss_url}</span></div>
                      )}
                      {app.email && (
                        <div><Mail size={12} style={{ verticalAlign: '-2px' }} /> <strong>邮箱：</strong>{app.email}</div>
                      )}
                      {app.tags && (
                        <div><strong>标签：</strong>{app.tags}</div>
                      )}
                      {app.original_url && (
                        <div><strong>原站地址：</strong><span className="links-url">{app.original_url}</span></div>
                      )}
                      {app.note && (
                        <div className="links-app-note"><strong>申请留言：</strong>{app.note}</div>
                      )}
                      {app.review_note && app.status !== 'pending' && (
                        <div className="links-app-review-note">
                          <strong>审批备注：</strong>{app.review_note}
                          {app.reviewed_at && <span>（{formatDateTime(app.reviewed_at)}）</span>}
                        </div>
                      )}
                    </div>

                    <div className="links-app-footer">
                      {app.status === 'pending' ? (
                        <>
                          <div className="links-app-options">
                            <input
                              type="text"
                              className="wc-input links-cat-input"
                              value={opts.category}
                              onChange={(e) =>
                                setApproveOptions((prev) => ({
                                  ...prev,
                                  [app.id]: { ...opts, category: e.target.value },
                                }))
                              }
                              placeholder="分类（默认 friend）"
                              title="批准后的分类"
                            />
                            <label className="wc-check">
                              <input
                                type="checkbox"
                                checked={opts.is_mutual}
                                onChange={(e) =>
                                  setApproveOptions((prev) => ({
                                    ...prev,
                                    [app.id]: { ...opts, is_mutual: e.target.checked },
                                  }))
                                }
                              />
                              已互链
                            </label>
                            <label className="wc-check">
                              <input
                                type="checkbox"
                                checked={opts.is_recommended}
                                onChange={(e) =>
                                  setApproveOptions((prev) => ({
                                    ...prev,
                                    [app.id]: { ...opts, is_recommended: e.target.checked },
                                  }))
                                }
                              />
                              推荐友链
                            </label>
                          </div>
                          <div className="links-app-actions">
                            <button
                              type="button"
                              className="wc-btn wc-btn-primary"
                              disabled={busy}
                              onClick={() => handleApprove(app)}
                            >
                              {busy ? <Loader2 size={14} className="wc-spinner" /> : <CheckCircle2 size={14} />}
                              批准并加入友人账
                            </button>
                            <button
                              type="button"
                              className="wc-btn wc-btn-secondary"
                              disabled={busy}
                              onClick={() => handleReject(app)}
                            >
                              <XCircle size={14} /> 拒绝
                            </button>
                            <button
                              type="button"
                              className="wc-icon-btn wc-icon-btn-danger"
                              disabled={busy}
                              onClick={() => handleDeleteApp(app)}
                              title="删除记录"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="links-app-actions" style={{ marginLeft: 'auto' }}>
                          {app.approved_link_id && (
                            <Link to={`/links/${app.approved_link_id}/edit`} className="wc-btn wc-btn-secondary">
                              <Pencil size={13} /> 编辑对应友链
                            </Link>
                          )}
                          <button
                            type="button"
                            className="wc-icon-btn wc-icon-btn-danger"
                            disabled={busy}
                            onClick={() => handleDeleteApp(app)}
                            title="删除记录"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: 朋友圈 RSS 聚合 ==================== */}
      {activeTab === 'circle' && (
        <div className="links-circle-section">
          {circleNotice && <div className="links-notice-banner">{circleNotice}</div>}

          {circleLoading && !circleData ? (
            <div className="wc-loading"><Loader2 size={18} className="wc-spinner" />正在读取朋友圈数据...</div>
          ) : circleData ? (
            <>
              <div className="links-circle-stats">
                <div className="links-cstat-card">
                  <span className="links-cstat-label">启用友链数</span>
                  <strong className="links-cstat-val">{circleData.stats.total_friends}</strong>
                </div>
                <div className="links-cstat-card">
                  <span className="links-cstat-label">已成功订阅 RSS</span>
                  <strong className="links-cstat-val">{circleData.stats.subscribed_friends}</strong>
                </div>
                <div className="links-cstat-card">
                  <span className="links-cstat-label">聚合文章总数</span>
                  <strong className="links-cstat-val">{circleData.stats.total_articles}</strong>
                </div>
                <div className="links-cstat-card">
                  <span className="links-cstat-label">最近抓取时间</span>
                  <strong className="links-cstat-time">{formatDateTime(circleData.stats.last_sync_at)}</strong>
                </div>
              </div>

              <div className="wc-card wc-card-pad" style={{ marginBottom: '1rem' }}>
                <h3 className="links-sub-heading">友链 RSS 源状态</h3>
                <div className="links-source-grid">
                  {[...circleData.sources, ...circleData.unsubscribed].map((src) => (
                    <div key={src.id} className="links-source-row">
                      <div className="links-source-main">
                        <div className="links-source-name">
                          <strong>{src.name}</strong>
                          <span className={`links-pill ${src.rss_status === 'ok' ? 'links-pill-green' : src.rss_status === 'error' ? 'links-pill-red' : 'links-pill-muted'}`}>
                            {src.rss_status === 'ok' ? `正常 · ${src.article_count || 0} 篇` : src.rss_status === 'error' ? '抓取失败' : '未发现 RSS'}
                          </span>
                        </div>
                        <div className="links-source-sub">
                          {src.rss_url ? <span className="links-url">{src.rss_url}</span> : <span>自动探测（可手动设址）</span>}
                          {src.rss_error && <span className="links-source-err"> · {src.rss_error}</span>}
                        </div>
                      </div>
                      <Link to={`/links/${src.id}/edit`} className="wc-btn wc-btn-secondary" style={{ flexShrink: 0 }}>
                        配置 RSS
                      </Link>
                    </div>
                  ))}
                </div>
              </div>

              <div className="wc-card wc-card-pad">
                <h3 className="links-sub-heading">最新聚合文章预览（前 20 条）</h3>
                {circleData.articles.length === 0 ? (
                  <p className="links-empty-inline">暂无文章，点击右上角更新 RSS。</p>
                ) : (
                  <div className="wc-list">
                    {circleData.articles.slice(0, 20).map((art) => (
                      <div key={art.id} className="wc-list-row">
                        <div className="wc-list-row-main">
                          <h4 className="wc-list-row-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <a href={art.article_url} target="_blank" rel="noopener noreferrer" className="wc-link">{art.title}</a>
                            {art.is_own_site && <span className="links-pill links-pill-violet">本站</span>}
                          </h4>
                          {art.summary && <p className="wc-list-row-desc">{art.summary}</p>}
                          <div className="wc-list-row-meta">
                            <span>{art.friend_name}</span>
                            <span><Clock size={12} /> {formatDateTime(art.published_at)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
