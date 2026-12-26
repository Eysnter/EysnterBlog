import { publicBlogHref } from '../utils/publicBlogNavigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  FileText,
  MessagesSquare,
  Link2,
  Eye,
  PenTool,
  RefreshCw,
  ExternalLink,
  Check,
  Plus,
  Trash2,
  Send,
  Calendar as CalendarIcon,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  BookOpen,
  Blocks,
  Image as ImageIcon,
  Music2,
  Palette,
  Clock,
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Service } from '../services';
import type { MDFile } from '../services/models/MDFile';
import { readVisitSummary } from '../services/visitAnalyticsApi';
import { siteStatsApi, type SiteStatsOverview } from '../services/siteStatsApi';
import { getCurrentUser } from '../utils/auth';
import { API_BASE_URL, getAuthToken } from '../config/api';
import { listAdminArticles } from '../services/articleListApi';
import { localDayKey as toDayKey, shanghaiDayKey, articleDashboardCounts, countOrNull, publishPercentage, dashboardNumber as metric, calendarMayBeIncomplete } from '../utils/dashboardData';
import { useToast } from './useToast';
import type { User } from '../services/models/User';
import { PaperCatEmptySvg, StampBlossomSvg, StampSparkleSvg } from './CozyIcons';
import './CozyDashboard.css';

interface MemoItem {
  id: string;
  text: string;
  done: boolean;
}

interface CommentSummary {
  total: number | null;
  pending: number | null;
}

interface ChartPoint {
  name: string;
  visitors: number;
  pageviews: number;
}

const MEMO_STORAGE_KEY = 'eysnter-cozy-desk-memos-v1';
const DEFAULT_MEMOS: MemoItem[] = [
  { id: 'm1', text: '查看评论与留言', done: false },
  { id: 'm2', text: '写一篇生活或技术笔记', done: false },
  { id: 'm3', text: '挑选组件背景', done: false },
];

const QUICK_ENTRIES = [
  { to: '/appearance?tab=widgets', icon: Blocks, title: '页面组件', desc: '拖拽与单卡背景', tone: 'sky' },
  { to: '/comments', icon: MessagesSquare, title: '评论审核', desc: '留言板与文章评论', tone: 'mint' },
  { to: '/links', icon: Link2, title: '友人账', desc: '友链审批与朋友圈', tone: 'peach' },
  { to: '/albums', icon: ImageIcon, title: '相册画廊', desc: '照片与外链管理', tone: 'lav' },
  { to: '/music', icon: Music2, title: '音乐馆', desc: '歌单与曲目编排', tone: 'sky' },
  { to: '/admin-style', icon: Palette, title: '后台皮肤', desc: '色板与导航样式', tone: 'peach' },
];

function getGreeting(): { text: string; sub: string } {
  const h = new Date().getHours();
  if (h < 6) return { text: '夜深了', sub: '早点休息。' };
  if (h < 11) return { text: '早安', sub: '从容开启今天。' };
  if (h < 14) return { text: '午安', sub: '看看今天的来访。' };
  if (h < 18) return { text: '下午好', sub: '享受午后创作。' };
  return { text: '晚上好', sub: '整理灵感，回复留言。' };
}

export default function CozyDashboard() {
  const toast = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [overview, setOverview] = useState<SiteStatsOverview | null>(null);
  const [recentFiles, setRecentFiles] = useState<MDFile[]>([]);
  const [allStampDays, setAllStampDays] = useState<Map<string, Array<{ title: string; kind: 'post' | 'diary' }>>>(new Map());
  const [counts, setCounts] = useState<{posts:number|null;publishedPosts:number|null;diaries:number|null;links:number|null;pendingApps:number|null}>({posts:null,publishedPosts:null,diaries:null,links:null,pendingApps:null});
  const [commentStats, setCommentStats] = useState<CommentSummary>({ total: null, pending: null });
  const [todayVisitors, setTodayVisitors] = useState<number | null>(null);
  const [chartRows, setChartRows] = useState<ChartPoint[]>([]);
  const [leftTab, setLeftTab] = useState<'calendar' | 'trend'>('calendar');
  const [trendDays, setTrendDays] = useState<7 | 30>(30);
  const [noteTab, setNoteTab] = useState<'memo' | 'diary'>('memo');
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDay, setSelectedDay] = useState<string>(() => toDayKey(new Date()));
  const [loading, setLoading] = useState(true);
  const loadLock=useRef(false);
  const [recentFailed,setRecentFailed]=useState(false);
  const [trendStatus,setTrendStatus]=useState<"pending"|"ready"|"disabled"|"error">("pending");
  const [calendarScope,setCalendarScope]=useState<{posts:string[]|null;postTotal:number|null;diaries:string[]|null;diaryTotal:number|null}>({posts:null,postTotal:null,diaries:null,diaryTotal:null});

  const [memos, setMemos] = useState<MemoItem[]>(() => {
    try {
      const raw = localStorage.getItem(MEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_MEMOS;
  });
  const [newMemo, setNewMemo] = useState('');
  const [quickDraft, setQuickDraft] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);

  const persistMemos = (next: MemoItem[]) => {
    setMemos(next);
    try {
      localStorage.setItem(MEMO_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const loadAll = async () => {
    if(loadLock.current)return false;loadLock.current=true;setLoading(true);
    const token = getAuthToken();
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : undefined;
    try {
      // Global article stats and a bounded creation-date calendar sample come
      // from the same metadata-only catalog. Recent edited posts use their own
      // server-side sort; private owner diaries use the existing owner scope.
      const results = await Promise.allSettled([
        getCurrentUser(),
        listAdminArticles({skip:0,limit:100,sort:"created-desc"}),
        Service.getDiariesApiV1DiariesGet(0,40,false),
        axios.get(API_BASE_URL+'/api/v1/links/list',{params:{category:"friend",include_inactive:true,page:1,size:1},headers:authHeaders,withCredentials:true}),
        siteStatsApi.getUptime(),
        readVisitSummary(30),
        axios.get(API_BASE_URL+'/api/v1/comments',{params:{page_size:1},headers:authHeaders,withCredentials:true}),
        axios.get(API_BASE_URL+'/api/v1/links/applications',{params:{status:"pending",limit:1},headers:authHeaders,withCredentials:true}),
        listAdminArticles({skip:0,limit:5,sort:"updated-desc"}),
      ]);
      if(results[0].status==="fulfilled")setUser(results[0].value);
      const mdRes=results[1].status==="fulfilled"?results[1].value:null;
      const recentRes=results[8].status==="fulfilled"?results[8].value:null;
      const files=Array.isArray(mdRes?.files)?mdRes.files:null;
      setRecentFiles(Array.isArray(recentRes?.files)?recentRes.files:[]);
      setRecentFailed(!Array.isArray(recentRes?.files));
      const diaryRes=results[2].status==="fulfilled"?results[2].value:null;
      const diaries=Array.isArray(diaryRes?.diaries)?diaryRes.diaries:null;
      const linksRes=results[3].status==="fulfilled"?results[3].value.data:null;
      const appsRes=results[7].status==="fulfilled"?results[7].value.data:null;
      const articleCounts=articleDashboardCounts(mdRes??recentRes);
      const diaryTotal=countOrNull(diaryRes?.total);
      const actualCounts={...articleCounts,diaries:diaryTotal,links:countOrNull(linksRes?.total),pendingApps:countOrNull(appsRes?.pending_count)};
      setCounts(actualCounts);
      const runtime=results[4].status==="fulfilled"?results[4].value:null;
      const uptime=runtime&&countOrNull(runtime.uptime_days)!==null?runtime:null;
      setOverview(uptime);
      const summary=results[5].status==="fulfilled"?results[5].value:null;
      setTrendStatus(summary?(summary.enabled?"ready":"disabled"):"error");
      setTodayVisitors(summary?.enabled ? summary.trend.find(point=>point.date===shanghaiDayKey(new Date()))?.visitors??null : null);
      setChartRows(summary?.enabled ? summary.trend.map(item=>({name:item.date.slice(5),visitors:item.visitors,pageviews:item.pageviews})) : []);
      const comments=results[6].status==="fulfilled"?results[6].value.data?.counts:null;
      const actualComments={total:countOrNull(comments?.total),pending:countOrNull(comments?.pending)};
      setCommentStats(actualComments);
      const stampMap=new Map<string,Array<{title:string;kind:"post"|"diary"}>>();
      for(const f of files??[]){
        const k=toDayKey(f.created_at||f.updated_at);if(!k)continue;
        const arr=stampMap.get(k)||[];arr.push({title:f.title||f.original_filename||"文章",kind:"post"});stampMap.set(k,arr);
      }
      for(const d of diaries??[]){
        const k=toDayKey(d.created_at);if(!k)continue;
        const arr=stampMap.get(k)||[];arr.push({title:d.title||"日常随笔",kind:"diary"});stampMap.set(k,arr);
      }
      setAllStampDays(stampMap);
      setCalendarScope({posts:files?.map(f=>toDayKey(f.created_at||f.updated_at))??null,postTotal:countOrNull(mdRes?.total),diaries:diaries?.map(d=>toDayKey(d.created_at))??null,diaryTotal});
      return results.every(result=>result.status==="fulfilled")&&Object.values(actualCounts).every(value=>value!==null)&&actualComments.total!==null&&actualComments.pending!==null&&!!summary&&!!uptime;
    } finally {
      loadLock.current=false;setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const greeting = getGreeting();

  // BloomTasks 进度环数据（公开率与待办完成度）
  const publishPercent = publishPercentage(counts.posts,counts.publishedPosts);
  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - (publishPercent??0) / 100);

  const calendarCells = useMemo(() => {
    const { year, month } = calMonth;
    const first = new Date(year, month, 1);
    const totalDays = new Date(year, month + 1, 0).getDate();
    const startOffset = (first.getDay() + 6) % 7;
    const cells: Array<{ key: string; day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ key: `pad-${i}`, day: null });
    const p = (n: number) => String(n).padStart(2, '0');
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ key: `${year}-${p(month + 1)}-${p(d)}`, day: d });
    }
    return cells;
  }, [calMonth]);

  const todayKey = toDayKey(new Date());
  const selectedStamps = allStampDays.get(selectedDay) || [];
  const incompleteCalendar=calendarMayBeIncomplete(selectedDay,calendarScope.posts,calendarScope.postTotal)||calendarMayBeIncomplete(selectedDay,calendarScope.diaries,calendarScope.diaryTotal);

  const handleAddMemo = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newMemo.trim();
    if (!text) return;
    persistMemos([{ id: `${Date.now()}`, text, done: false }, ...memos]);
    setNewMemo('');
  };

  const handleSaveQuickDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickDraft.trim()) {
      toast.warning('先写一句此刻的灵感吧');
      return;
    }
    setSavingDraft(true);
    try {
      await Service.createDiaryApiV1DiariesPost({
        title: `手账随记 · ${new Date().toLocaleDateString('zh-CN')}`,
        content: quickDraft.trim(),
        is_public: false,
      });
      toast.success('已存入私密日记本');
      setQuickDraft('');
      void loadAll();
    } catch {
      toast.error('保存失败，请稍后重试');
    } finally {
      setSavingDraft(false);
    }
  };

  const shiftMonth=(delta:number)=>{
    const date=new Date(calMonth.year,calMonth.month+delta,1);
    const day=Math.min(Number(selectedDay.slice(-2))||1,new Date(date.getFullYear(),date.getMonth()+1,0).getDate());
    setCalMonth({year:date.getFullYear(),month:date.getMonth()});
    setSelectedDay(toDayKey(new Date(date.getFullYear(),date.getMonth(),day)));
  };

  return (
    <div className="cozy-desk-page">
      {/* Row 1: BloomTasks 风格轻盈 Hero 卡片 */}
      <section className="cozy-hero">
        <div className="cozy-hero__left">
          <h1>
            {greeting.text}，{user?.username || 'Eysnter'}
          </h1>
          <p>{greeting.sub}</p>
        </div>

        <div className="cozy-hero__right">
          <div className="cozy-uptime-chip">
            {overview && <span className="cozy-status-dot" />}
            <span>{overview ? "运行中" : "运行时间未知"}</span>
            {overview?.uptime_days !== null && overview?.uptime_days !== undefined ? <strong>{overview.uptime_days} 天</strong> : null}
          </div>
          <Link to="/md-files/new" className="wc-btn wc-btn-primary">
            <PenTool size={14} /> 写新文章
          </Link>
          <a
            href={publicBlogHref()}
            target="_blank"
            rel="noopener noreferrer"
            className="wc-btn wc-btn-secondary"
          >
            <ExternalLink size={14} /> 前台
          </a>
          <button
            type="button"
            className="cozy-round-action"
            onClick={async()=>{if(await loadAll())toast.success("数据已同步");else toast.warning("部分数据未能同步");}}
            disabled={loading}
            title="刷新数据"
            aria-label="刷新数据"
          >
            <RefreshCw size={15} className={loading ? 'wc-spinner' : ''} />
          </button>
        </div>
      </section>

      {/* Row 2: BloomTasks 5 格概览行（圆环进度 + 4 张柔色小图标卡） */}
      <section className="cozy-analytics-row" aria-label="核心概览">
        <div className="cozy-stat-card cozy-stat-card--ring">
          <div className="cozy-ring-box">
            <svg width="68" height="68" viewBox="0 0 68 68" className="cozy-ring-svg">
              <circle cx="34" cy="34" r={ringRadius} fill="none" stroke="var(--cozy-track)" strokeWidth="5.5" />
              <circle
                cx="34"
                cy="34"
                r={ringRadius}
                fill="none"
                stroke="var(--cozy-accent)"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="cozy-ring-val">{publishPercent===null?"—":publishPercent+"%"}</span>
          </div>
          <div className="cozy-ring-meta">
            <strong>内容公开率</strong>
            <p>已公开 {metric(counts.publishedPosts)} / {metric(counts.posts)} 篇文章 · {metric(counts.diaries)} 篇随记</p>
          </div>
        </div>

        <Link to="/md-files" className="cozy-stat-card">
          <span className="cozy-stat-ico cozy-stat-ico--sky">
            <FileText size={20} />
          </span>
          <div className="cozy-stat-info">
            <strong className="cozy-stat-num">{metric(counts.posts)}</strong>
            <span className="cozy-stat-lbl">博客文章</span>
            <small>{metric(counts.diaries)} 条随记</small>
          </div>
        </Link>

        <Link to="/comments" className="cozy-stat-card">
          <span className="cozy-stat-ico cozy-stat-ico--mint">
            <MessagesSquare size={20} />
          </span>
          <div className="cozy-stat-info">
            <strong className="cozy-stat-num">
              {metric(commentStats.total)}
              {(commentStats.pending??0) > 0 && <em className="cozy-mini-badge">{commentStats.pending} 待审</em>}
            </strong>
            <span className="cozy-stat-lbl">评论留言</span>
            <small>{(commentStats.pending??0) > 0 ? '有待审核项' : commentStats.pending===null?'审核状态未知':'全部已处理'}</small>
          </div>
        </Link>

        <Link to="/links" className="cozy-stat-card">
          <span className="cozy-stat-ico cozy-stat-ico--peach">
            <Link2 size={20} />
          </span>
          <div className="cozy-stat-info">
            <strong className="cozy-stat-num">
              {metric(counts.links)}
              {(counts.pendingApps??0) > 0 && <em className="cozy-mini-badge">{counts.pendingApps} 新</em>}
            </strong>
            <span className="cozy-stat-lbl">友人账</span>
            <small>{(counts.pendingApps??0) > 0 ? '待审批友链' : counts.pendingApps===null?'审批状态未知':'稳定收录中'}</small>
          </div>
        </Link>

        <Link to="/visitors" className="cozy-stat-card">
          <span className="cozy-stat-ico cozy-stat-ico--lav">
            <Eye size={20} />
          </span>
          <div className="cozy-stat-info">
            <strong className="cozy-stat-num">{todayVisitors ?? "—"}</strong>
            <span className="cozy-stat-lbl">今日访客</span>
            <small>{trendStatus==="disabled"?"未启用统计":trendStatus==="error"?"统计读取失败":"近 30 天脉冲"}</small>
          </div>
        </Link>
      </section>

      {/* Row 3: BloomTasks 黄金比例主区 (1fr) + 右侧边工作台 (340px) */}
      <div className="cozy-workspace-grid">
        <div className="cozy-primary-col">
          {/* 创作日历 & 访问趋势 */}
          <section className="wc-card cozy-panel">
            <header className="cozy-panel__head">
              <div className="cozy-panel__title">
                {leftTab === 'calendar' ? <CalendarIcon size={16} /> : <TrendingUp size={16} />}
                <h2 title={leftTab==="calendar"?"仅载入最近100篇文章及40篇本人随记":undefined}>{leftTab === 'calendar' ? '创作印章日历' : ('近 ' + trendDays + ' 天访问趋势')}</h2>
              </div>
              <div className="cozy-pill-tabs">
                <button
                  type="button"
                  className={leftTab === 'calendar' ? 'is-active' : ''}
                  onClick={() => setLeftTab('calendar')}
                >
                  印章日历
                </button>
                <button
                  type="button"
                  className={leftTab === 'trend' ? 'is-active' : ''}
                  onClick={() => setLeftTab('trend')}
                >
                  访客趋势
                </button>
              </div>
            </header>

            {leftTab === 'calendar' ? (
              <div className="cozy-cal-wrap">
                <div className="cozy-cal-bar">
                  <button type="button" className="cozy-cal-nav" onClick={() => shiftMonth(-1)} aria-label="上个月">
                    <ChevronLeft size={15} />
                  </button>
                  <strong>
                    {calMonth.year} 年 {calMonth.month + 1} 月
                  </strong>
                  <button type="button" className="cozy-cal-nav" onClick={() => shiftMonth(1)} aria-label="下个月">
                    <ChevronRight size={15} />
                  </button>
                </div>

                <div className="cozy-cal-weekdays">
                  {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </div>

                <div className="cozy-cal-grid">
                  {calendarCells.map((cell) => {
                    if (!cell.day) return <span key={cell.key} />;
                    const stamps = allStampDays.get(cell.key);
                    const hasPost = stamps?.some((s) => s.kind === 'post');
                    const isToday = cell.key === todayKey;
                    const isSelected = cell.key === selectedDay;
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        className={`cozy-cal-cell${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}${
                          stamps ? ' has-stamp' : ''
                        }`}
                        onClick={() => setSelectedDay(cell.key)}
                      >
                        <span>{cell.day}</span>
                        {stamps && (
                          <span className="cozy-cal-stamp">
                            {hasPost ? <StampBlossomSvg size={11} /> : <StampSparkleSvg size={10} />}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="cozy-cal-detail">
                  <div className="cozy-cal-detail__date">
                    <Clock size={12.5} /> {selectedDay}{loading?" · 载入中":incompleteCalendar?" · 近期记录（可能不全）":""}
                  </div>
                  {selectedStamps.length === 0 ? (
                    <p className="cozy-cal-detail__empty">{loading?"创作记录加载中":incompleteCalendar?"此日期超出近期载入范围，或记录读取不完整。":"当日暂无创作记录，点击右上角「写新文章」点亮这一天。"}</p>
                  ) : (
                    <ul>
                      {selectedStamps.map((s, idx) => (
                        <li key={`${s.title}-${idx}`}>
                          <span className={`cozy-tag-chip ${s.kind === 'post' ? 'is-post' : 'is-diary'}`}>
                            {s.kind === 'post' ? '文章' : '随记'}
                          </span>
                          <strong>{s.title}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="cozy-chart-box">
                <div className="cozy-pill-tabs" role="group" aria-label="趋势时间范围">{([7,30] as const).map(days=><button key={days} type="button" className={trendDays===days?'is-active':''} aria-pressed={trendDays===days} onClick={()=>setTrendDays(days)}>近 {days} 天</button>)}</div>
                {chartRows.length === 0 ? (
                  <div className="cozy-empty-box">
                    <PaperCatEmptySvg size={54} />
                    <p>{trendStatus==="error"?"访问趋势暂不可用":trendStatus==="disabled"?"尚未启用访问统计":trendStatus==="pending"?"数据加载中":("近 "+trendDays+" 天暂无访问记录")}</p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={235}>
                    <AreaChart data={chartRows.slice(-trendDays)} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="cozyPvGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--cozy-accent)" stopOpacity={0.34} />
                          <stop offset="95%" stopColor="var(--cozy-accent)" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="cozyUvGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--cozy-accent-2)" stopOpacity={0.32} />
                          <stop offset="95%" stopColor="var(--cozy-accent-2)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--cozy-border)" />
                      <XAxis dataKey="name" tick={{ fill: 'var(--cozy-ink-soft)', fontSize: 11 }} />
                      <YAxis tick={{ fill: 'var(--cozy-ink-soft)', fontSize: 11 }} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          background: 'var(--cozy-paper-solid)',
                          border: '1px solid var(--cozy-border-strong)',
                          borderRadius: 12,
                          color: 'var(--cozy-ink)',
                          fontSize: 12,
                        }}
                      />
                      <Area type="monotone" dataKey="pageviews" name="浏览量" stroke="var(--cozy-accent)" strokeWidth={2.2} fill="url(#cozyPvGrad)" />
                      <Area type="monotone" dataKey="visitors" name="访客数" stroke="var(--cozy-accent-2)" strokeWidth={2.2} fill="url(#cozyUvGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            )}
          </section>

          {/* 最近打磨文章 */}
          <section className="wc-card cozy-panel">
            <header className="cozy-panel__head">
              <div className="cozy-panel__title">
                <BookOpen size={16} />
                <h2>最近打磨的文章</h2>
              </div>
              <Link to="/md-files" className="cozy-more-link">
                全部文章 →
              </Link>
            </header>

            {recentFiles.length === 0 ? (
              <div className="cozy-empty-box">
                <PaperCatEmptySvg size={54} />
                <p>{loading?"最近文章加载中":recentFailed?"最近文章暂不可用":"书桌上还没有文章，点击「写新文章」开启第一篇创作吧"}</p>
              </div>
            ) : (
              <div className="cozy-post-list">
                {recentFiles.map((file) => (
                  <Link
                    key={file.id}
                    to={`/md-files/${file.id}/edit`}
                    className={`cozy-post-item${file.is_public === true ? ' is-live' : ''}`}
                  >
                    <div className="cozy-post-item__body">
                      <strong>{file.title || file.original_filename}</strong>
                      <span>
                        {file.category || '未分类'} · {toDayKey(file.updated_at || file.created_at)}
                      </span>
                    </div>
                    <span className={`cozy-state-pill ${file.is_public === true ? 'is-pub' : 'is-draft'}`}>
                      {file.is_public===true?'已公开':file.is_public===false?(file.published?'私有':'草稿'):'未知'}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* 右侧 340px 轻盈工作台栏（BloomTasks .sidebar-workspace 同款比例） */}
        <aside className="cozy-side-col">
          <section className="wc-card cozy-panel">
            <header className="cozy-panel__head">
              <div className="cozy-panel__title">
                <Sparkles size={15} />
                <h2>桌面便签本</h2>
              </div>
              <div className="cozy-pill-tabs">
                <button
                  type="button"
                  className={noteTab === 'memo' ? 'is-active' : ''}
                  onClick={() => setNoteTab('memo')}
                >
                  待办
                </button>
                <button
                  type="button"
                  className={noteTab === 'diary' ? 'is-active' : ''}
                  onClick={() => setNoteTab('diary')}
                >
                  速记
                </button>
              </div>
            </header>

            {noteTab === 'memo' ? (
              <div className="cozy-memo-wrap">
                <form className="cozy-memo-form" onSubmit={handleAddMemo}>
                  <input
                    type="text"
                    value={newMemo}
                    onChange={(e) => setNewMemo(e.target.value)}
                    placeholder="添加一条小事..."
                    maxLength={80}
                  />
                  <button type="submit" className="cozy-inline-add" aria-label="添加待办">
                    <Plus size={15} />
                  </button>
                </form>

                {memos.length === 0 ? (
                  <div className="cozy-empty-box cozy-empty-box--sm">
                    <PaperCatEmptySvg size={44} />
                    <p>今天的小事都完成啦</p>
                  </div>
                ) : (
                  <ul className="cozy-memo-list">
                    {memos.map((m) => (
                      <li key={m.id} className={m.done ? 'is-done' : ''}>
                        <button
                          type="button"
                          className="cozy-memo-check"
                          onClick={() =>
                            persistMemos(memos.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)))
                          }
                          aria-label={m.done ? '取消完成' : '标记完成'}
                        >
                          {m.done && <Check size={11} />}
                        </button>
                        <span>{m.text}</span>
                        <button
                          type="button"
                          className="cozy-memo-del"
                          onClick={() => persistMemos(memos.filter((x) => x.id !== m.id))}
                          aria-label="删除"
                        >
                          <Trash2 size={12.5} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <form className="cozy-diary-form" onSubmit={handleSaveQuickDiary}>
                <textarea
                  rows={4}
                  value={quickDraft}
                  onChange={(e) => setQuickDraft(e.target.value)}
                  placeholder="记下灵感或心情…"
                />
                <div className="cozy-diary-form__foot">
                  <span>仅自己可见</span>
                  <button type="submit" className="wc-btn wc-btn-primary" disabled={savingDraft}>
                    <Send size={13} /> {savingDraft ? '保存中' : '存入日记'}
                  </button>
                </div>
              </form>
            )}
          </section>

          <section className="wc-card cozy-panel">
            <header className="cozy-panel__head">
              <div className="cozy-panel__title">
                <Blocks size={15} />
                <h2>常用功能</h2>
              </div>
            </header>

            <div className="cozy-quick-grid">
              {QUICK_ENTRIES.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.to} to={item.to} className="cozy-quick-tile">
                    <span className={`cozy-quick-ico cozy-stat-ico--${item.tone}`}>
                      <Icon size={16} />
                    </span>
                    <div className="cozy-quick-txt">
                      <strong>{item.title}</strong>
                      <small>{item.desc}</small>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
