export type PageWidgetScope =
  | 'default'
  | 'home'
  | 'post'
  | 'friends'
  | 'circle'
  | 'music'
  | 'skills'
  | 'dashboard';

export type PageWidgetId =
  | 'profile'
  | 'announcement'
  | 'music'
  | 'latest-moments'
  | 'weather'
  | 'quote'
  | 'time-progress'
  | 'greeting-card'
  | 'recent-comments'
  | 'categories'
  | 'series'
  | 'tags'
  | 'stats'
  | 'visit-stats'
  | 'calendar'
  | 'toc'
  | 'friend-site-card'
  | 'friend-rules'
  | 'friend-stats'
  | 'friend-rss-mini'
  | 'friend-status'
  | 'friend-tags'
  | 'circle-stats'
  | 'circle-sources'
  | 'circle-rank'
  | 'circle-unsub'
  | 'music-overview'
  | 'music-player'
  | 'music-categories'
  | 'music-playlists'
  | 'music-recent'
  | 'skill-summary'
  | 'skill-levels'
  | 'skill-learning'
  | 'skill-categories'
  | 'skill-projects'
  | 'dash-status'
  | 'dash-content'
  | 'dash-today'
  | 'dash-traffic'
  | 'dash-activity'
  | 'dash-popular'
  | 'dash-sources'
  | 'dash-devices'
  | 'dash-browsers'
  | 'dash-regions'
  | 'dash-rhythm'
  | `custom:${string}`;

export type CustomWidgetId = `custom:${string}`;
export type WidgetSurfaceStyle = 'default' | 'glass' | 'borderless' | 'flat';
export type ChartTooltipMode = 'docked' | 'floating' | 'corner' | 'smart';

export const CHART_WIDGET_IDS = new Set<string>([
  'dash-content',
  'dash-traffic',
  'dash-devices',
  'dash-browsers',
  'dash-sources',
  'dash-status',
  'skill-summary',
  'skill-levels',
  'skill-categories',
  'friend-stats',
  'friend-status',
  'circle-stats',
  'music-overview',
  'music-categories',
]);

export interface WidgetVisibility {
  desktop?: boolean;
  tablet?: boolean;
  mobile?: boolean;
}

export interface CustomWidgetDef {
  id: CustomWidgetId;
  name: string;
  kind: 'markdown' | 'poster' | 'links' | 'countdown';
  content: string;
  imageUrl?: string;
  targetDate?: string;
  linkUrl?: string;
  linkText?: string;
}

export function isCustomWidgetId(id: string): id is CustomWidgetId {
  return /^custom:[a-z0-9_-]{1,32}$/.test(id);
}

export function sanitizeWidgetVisibility(raw: unknown): WidgetVisibility | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const desktop = obj.desktop !== false;
  const tablet = obj.tablet !== false;
  const mobile = obj.mobile !== false;
  if (desktop && tablet && mobile) return undefined;
  return { desktop, tablet, mobile };
}

export function sanitizeCustomWidgets(raw: unknown): CustomWidgetDef[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomWidgetDef[] = [];
  for (const entry of raw.slice(0, 24)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!isCustomWidgetId(id) || seen.has(id)) continue;
    seen.add(id);
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 40) : '';
    if (!name) continue;
    const kind =
      obj.kind === 'poster' || obj.kind === 'links' || obj.kind === 'countdown'
        ? obj.kind
        : 'markdown';
    const content = typeof obj.content === 'string' ? obj.content.slice(0, 4000) : '';
    const imageUrl =
      typeof obj.imageUrl === 'string' && /^(?:https?:\/\/|\/)/i.test(obj.imageUrl.trim())
        ? obj.imageUrl.trim().slice(0, 800)
        : '';
    const targetDate =
      typeof obj.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.targetDate.trim())
        ? obj.targetDate.trim()
        : '';
    const linkUrl =
      typeof obj.linkUrl === 'string' && /^(?:https?:\/\/|\/)/i.test(obj.linkUrl.trim())
        ? obj.linkUrl.trim().slice(0, 800)
        : '';
    const linkText = typeof obj.linkText === 'string' ? obj.linkText.trim().slice(0, 40) : '';
    out.push({
      id,
      name,
      kind,
      content,
      ...(imageUrl ? { imageUrl } : {}),
      ...(targetDate ? { targetDate } : {}),
      ...(linkUrl ? { linkUrl } : {}),
      ...(linkText ? { linkText } : {}),
    });
  }
  return out;
}

export function customWidgetToCatalogEntry(def: CustomWidgetDef): WidgetCatalogEntry {
  const kindMap: Record<CustomWidgetDef['kind'], string> = {
    markdown: '自定义图文卡',
    poster: '自定义海报/二维码卡',
    links: '自定义快捷链接卡',
    countdown: '自定义纪念日倒计时',
  };
  return {
    id: def.id,
    name: def.name,
    desc: kindMap[def.kind],
    category: 'global',
    categoryLabel: '自由卡片',
    iconKey: def.kind === 'countdown' ? 'clock' : def.kind === 'links' ? 'compass' : 'layers',
  };
}

export function resolveWidgetCatalogEntry(
  id: PageWidgetId,
  customWidgets: readonly CustomWidgetDef[] = [],
): WidgetCatalogEntry {
  const builtin = WIDGET_CATALOG_MAP[id];
  if (builtin) return builtin;
  const custom = customWidgets.find((w) => w.id === id);
  if (custom) return customWidgetToCatalogEntry(custom);
  return {
    id,
    name: id.startsWith('custom:') ? `自由卡片 (${id.slice(7)})` : id,
    desc: '自定义自由卡片',
    category: 'global',
    categoryLabel: '自由卡片',
    iconKey: 'layers',
  };
}

export type WidgetCardBgMode = 'default' | 'color' | 'gradient' | 'image' | 'inherit' | 'transparent';
export type WidgetCardBgPosition = 'right' | 'center' | 'cover' | 'left';

export interface WidgetCardBg {
  /** False pauses decoration without discarding the saved background. */
  enabled?: boolean;
  mode: WidgetCardBgMode;
  color?: string;
  gradient?: string;
  imageUrl?: string;
  imagePos?: WidgetCardBgPosition;
  imageX?: number;
  imageY?: number;
  scale?: number;
  blur?: number;
  mobileHide?: boolean;
  veilStrength?: number;
  opacity?: number;
}

export interface WidgetBgGradientPreset {
  id: string;
  label: string;
  light: string;
  dark: string;
}

export const WIDGET_BG_GRADIENT_PRESETS: WidgetBgGradientPreset[] = [
  {"id":"island-paper","label":"奶油手账","light":"repeating-linear-gradient(0deg, #b8957330 0 1px, transparent 1px 18px), repeating-linear-gradient(90deg, #b8957330 0 1px, transparent 1px 18px), linear-gradient(135deg, #fffaf0, #f7f3df)","dark":"repeating-linear-gradient(0deg, #f4e3c51b 0 1px, transparent 1px 18px), repeating-linear-gradient(90deg, #f4e3c51b 0 1px, transparent 1px 18px), linear-gradient(135deg, #322c26, #3d332c)"},
  {"id":"island-dots","label":"薄荷波点","light":"radial-gradient(circle, #88c5ad66 1px, transparent 2px) 0 0 / 18px 18px, linear-gradient(145deg, #effaf4, #e0f2ec)","dark":"radial-gradient(circle, #88c5ad4d 1px, transparent 2px) 0 0 / 18px 18px, linear-gradient(145deg, #152d2c, #233f39)"},
  {"id":"island-gingham","label":"樱粉格纹","light":"repeating-linear-gradient(0deg, #eab5c444 0 10px, transparent 10px 20px), repeating-linear-gradient(90deg, #eab5c444 0 10px, transparent 10px 20px), linear-gradient(135deg, #fff5f8, #f9e6eb)","dark":"repeating-linear-gradient(0deg, #f0b5c424 0 10px, transparent 10px 20px), repeating-linear-gradient(90deg, #f0b5c424 0 10px, transparent 10px 20px), linear-gradient(135deg, #37242e, #462e3b)"},
  {"id":"island-sunshine","label":"暖阳纸绘","light":"radial-gradient(circle at 15% 15%, #fff 0, #fff5 22%, transparent 35%), linear-gradient(135deg, #fff9e6, #fbe3c9)","dark":"radial-gradient(circle at 15% 15%, #ffe4b72b 0, transparent 35%), linear-gradient(135deg, #342c24, #48352b)"},
  {
    id: 'sakura-mist',
    label: '樱粉晨雾',
    light: 'linear-gradient(135deg, #fff1f7 0%, #fce4f0 55%, #f7d4e7 100%)',
    dark: 'linear-gradient(135deg, #381e2e 0%, #2c182a 55%, #401e34 100%)',
  },
  {
    id: 'sky-mint',
    label: '晴空薄荷',
    light: 'linear-gradient(135deg, #eefaff 0%, #e7f8f4 55%, #dcf2fc 100%)',
    dark: 'linear-gradient(135deg, #162e38 0%, #16302e 55%, #182a3a 100%)',
  },
  {
    id: 'violet-nebula',
    label: '紫罗兰星云',
    light: 'linear-gradient(135deg, #f5f0ff 0%, #ece8ff 55%, #f6e8fc 100%)',
    dark: 'linear-gradient(135deg, #2a2040 0%, #221c38 55%, #32203e 100%)',
  },
  {
    id: 'warm-sunset',
    label: '暖杏落日',
    light: 'linear-gradient(135deg, #fff7ed 0%, #feebe0 55%, #fde2e8 100%)',
    dark: 'linear-gradient(135deg, #3a241a 0%, #341e20 55%, #3a1c26 100%)',
  },
  {
    id: 'aurora-ice',
    label: '极光冰蓝',
    light: 'linear-gradient(135deg, #f0f7ff 0%, #eaf3ff 55%, #f1ecff 100%)',
    dark: 'linear-gradient(135deg, #18263a 0%, #1c2438 55%, #24203c 100%)',
  },
  {
    id: 'midnight-ink',
    label: '静谧暮灰',
    light: 'linear-gradient(135deg, #f2f4f9 0%, #e8ecf5 55%, #e0e6f2 100%)',
    dark: 'linear-gradient(135deg, #181c28 0%, #1e2332 55%, #161a26 100%)',
  },
];

export const WIDGET_BG_COLOR_PRESETS: Array<{ label: string; color: string }> = [
  { label: '樱花浅粉', color: '#fdf1f6' },
  { label: '薄荷冰绿', color: '#eef9f4' },
  { label: '晴空淡蓝', color: '#eef6ff' },
  { label: '薰衣草紫', color: '#f5f0ff' },
  { label: '奶油暖杏', color: '#fff6eb' },
  { label: '柔雾月白', color: '#f3f4f8' },
  { label: '夜樱深紫', color: '#2b2030' },
  { label: '深海静蓝', color: '#1b2636' },
];

export const WIDGET_BG_IMAGE_PRESETS: Array<{ id: string; label: string; url: string }> = [
  { id: 'ae-pv', label: '绯樱少女 · 暖光', url: '/images/analytics/summary/summary-pageviews.webp' },
  { id: 'ae-today-pv', label: '晴空少女 · 阅读', url: '/images/analytics/summary/summary-today-pageviews.webp' },
  { id: 'ae-today-uv', label: '花瓣少女 · 轻盈', url: '/images/analytics/summary/summary-today-visitors.webp' },
  { id: 'ae-uv', label: '星夜少女 · 柔和', url: '/images/analytics/summary/summary-visitors.webp' },
  { id: 'ae-hero', label: '樱瓣星光 · 横幅', url: '/images/analytics/analytics-hero.png' },
];

const SAFE_BG_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/;
const SAFE_BG_GRADIENT_KEY_RE = /^[a-z0-9-]{1,40}$/;
const SAFE_BG_GRADIENT_CSS_RE = /^(?:linear|radial)-gradient\([^;{}<>\\]{6,220}\)$/;

function clampBgInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeWidgetCardBg(raw: unknown): WidgetCardBg | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const mode = obj.mode;
  if (mode === 'default' && obj.enabled === false) return { mode, enabled:false };
  if (mode === 'inherit' || mode === 'transparent') return { mode, ...(obj.enabled===false?{enabled:false}:{}) };
  if (mode !== 'color' && mode !== 'gradient' && mode !== 'image') return undefined;
  const out: WidgetCardBg = { mode, ...(obj.enabled===false?{enabled:false}:{}) };
  if (mode === 'color') {
    const color = typeof obj.color === 'string' ? obj.color.trim() : '';
    out.color = SAFE_BG_COLOR_RE.test(color) ? color : '#fdf1f6';
    out.opacity = clampBgInt(obj.opacity, 15, 100, 92);
  } else if (mode === 'gradient') {
    const gradient = typeof obj.gradient === 'string' ? obj.gradient.trim() : '';
    const isSafeCss = SAFE_BG_GRADIENT_CSS_RE.test(gradient) && !/url\s*\(|expression|@import/i.test(gradient);
    out.gradient = SAFE_BG_GRADIENT_KEY_RE.test(gradient) || isSafeCss ? gradient : 'sakura-mist';
    out.opacity = clampBgInt(obj.opacity, 15, 100, 95);
  } else {
    const url = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
    if (url && url.length <= 1000 && !/[\u0000-\u001f"'\\)\n\r]/.test(url) && /^(?:https?:\/\/|\/)/i.test(url)) {
      out.imageUrl = url;
    }
    out.imagePos =
      obj.imagePos === 'center' || obj.imagePos === 'cover' || (obj.imagePos === 'right' || obj.imagePos === 'left')
        ? obj.imagePos
        : 'right';
    out.veilStrength = clampBgInt(obj.veilStrength, 0, 95, 72);
    out.opacity = clampBgInt(obj.opacity, 20, 100, 88);
    if (typeof obj.imageX === "number") out.imageX = clampBgInt(obj.imageX,0,100,50);
    if (typeof obj.imageY === "number") out.imageY = clampBgInt(obj.imageY,0,100,50);
    if (typeof obj.scale === "number") out.scale = clampBgInt(obj.scale,100,200,100);
    if (typeof obj.blur === "number") out.blur = clampBgInt(obj.blur,0,16,0);
    if (obj.mobileHide === true) out.mobileHide = true;
  }
  return out;
}

export interface PageWidgetItem {
  id: PageWidgetId;
  slot: 'top' | 'sticky';
  collapseAfter?: number;
  cardBg?: WidgetCardBg;
  visibility?: WidgetVisibility;
  customTitle?: string;
  defaultCollapsed?: boolean;
  surfaceStyle?: WidgetSurfaceStyle;
  chartTooltipMode?: ChartTooltipMode;
}

export interface PageWidgetLayout {
  left: PageWidgetItem[];
  right: PageWidgetItem[];
}

export type PageWidgetsConfig = Record<PageWidgetScope, PageWidgetLayout>;

export interface WidgetCatalogEntry {
  id: PageWidgetId;
  name: string;
  desc: string;
  category: 'global' | PageWidgetScope;
  categoryLabel: string;
  iconKey: string;
  collapsible?: boolean;
  defaultCollapseAfter?: number;
  /** Genuine data-context constraint; category denotes the card's origin only. */
  onlyScopes?: PageWidgetScope[];
}

export interface PageScopeMeta {
  key: PageWidgetScope;
  label: string;
  routeHint: string;
  desc: string;
  hasDedicated: boolean;
}

export const PAGE_SCOPE_LIST: PageScopeMeta[] = [
  {
    key: 'default',
    label: '全站默认',
    routeHint: '归档 / 动态 / 相册 / 追番 / 关于等',
    desc: '普通页面的基准左右侧栏模板，未单独覆写的常规页面均继承此处配置',
    hasDedicated: false,
  },
  {
    key: 'home',
    label: '主页',
    routeHint: '/',
    desc: '博客首页的左右侧栏组件编排，可与文章页及其他页面完全区分',
    hasDedicated: false,
  },
  {
    key: 'post',
    label: '文章详情页',
    routeHint: '/posts/*',
    desc: '阅读单篇博客文章时的左右侧栏配置，支持挂载 6 级折叠「文章目录」',
    hasDedicated: true,
  },
  {
    key: 'friends',
    label: '友人账',
    routeHint: '/friends/',
    desc: '友人账独立三栏页面，支持编排本站名片、申请须知、友圈速览等专属组件及通用组件',
    hasDedicated: true,
  },
  {
    key: 'circle',
    label: '朋友圈',
    routeHint: '/circle/',
    desc: '朋友圈独立三栏页面，支持编排友圈统计、好友筛选、活跃榜等专属组件及通用组件',
    hasDedicated: true,
  },
  {
    key: 'music',
    label: '音乐馆',
    routeHint: '/music/',
    desc: '音乐馆独立三栏页面，支持编排黑胶唱片机、音乐概览、流派分类、歌单速览等组件',
    hasDedicated: true,
  },
  {
    key: 'skills',
    label: '技能展示',
    routeHint: '/skills/',
    desc: '技能脑图独立三栏页面，支持编排技能统计、熟练度条、学习概览、项目关联环等组件',
    hasDedicated: true,
  },
  {
    key: 'dashboard',
    label: '站点仪表盘',
    routeHint: '/dashboard/',
    desc: '站点仪表盘独立三栏页面，支持编排运行状态、内容概览和七种独立统计卡片，均可跨页使用',
    hasDedicated: true,
  },
];

export const WIDGET_CATALOG: WidgetCatalogEntry[] = [
  // ==================== 全站通用组件 ====================
  {
    id: 'profile',
    name: '个人资料卡',
    desc: '展示站长头像、昵称、个性签名与社交外链图标（添加后可在组件设置中切换风格）',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'user',
  },
  {
    id: 'announcement',
    name: '站点公告',
    desc: '展示网站配置里填写的 Markdown 公告，支持多行排版与重要通知提示',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'megaphone',
  },
  {
    id: 'music',
    name: '迷你音乐播放器',
    desc: '紧凑型侧栏歌单播放器与迷你旋转唱片，访客切页不中断背景音乐',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'music',
  },
  {
    id: 'categories',
    name: '文章分类',
    desc: '展示站点文章分类及各分类篇数，可自定义默认折叠展示条数',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'folder',
    collapsible: true,
    defaultCollapseAfter: 5,
  },
  {
    id: 'series',
    name: '文章系列',
    desc: '展示连载专栏列表，便于读者按系列连续阅读长篇教程',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'book',
    collapsible: true,
    defaultCollapseAfter: 5,
  },
  {
    id: 'tags',
    name: '标签云',
    desc: '聚合展示全站热门文章标签，支持自定义展示上限与点击快速筛选',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'tag',
    collapsible: true,
    defaultCollapseAfter: 6,
  },
  {
    id: 'stats',
    name: '站点统计',
    desc: '自动汇总文章总数、动态数、总字数及站点累计运行天数',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'bar-chart',
  },
  {
    id: 'visit-stats', name: '访问统计', desc: '近30日浏览量、匿名访客估计、会话及平均停留；仅公开统计开启时显示数据', category: 'global', categoryLabel: '全站通用', iconKey: 'bar-chart',
  },
  {
    id: 'calendar',
    name: '月度文章日历',
    desc: '以月历高亮标记发文日期，点击有文日期直接展开当日文章列表',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'calendar',
  },
  {
    id: 'latest-moments',
    name: '最新动态',
    desc: '展示最新公开日记/动态摘录与置顶标记，可配置显示条数并一键直达动态页',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'moments',
    collapsible: true,
    defaultCollapseAfter: 3,
  },
  {
    id: 'weather',
    name: '天气预报',
    desc: '自动定位访客城市展示实时气温与高低温，展开查看风力、湿度、空气质量与日出日落',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'weather',
  },
  {
    id: 'quote',
    name: '今日一言',
    desc: '每日精选一句文艺名言，支持点击随机切换',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'quote',
  },
  {
    id: 'time-progress',
    name: '时光刻度',
    desc: '今日/本周/本月/今年流光进度条 + 建站生命刻度，直观感知时间流动',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'clock',
  },
  {
    id: 'greeting-card',
    name: '星语问候',
    desc: '随昼夜时段、二十四节气与站点纪念日自动变幻氛围的动态问候卡片',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'quote',
  },
  {
    id: 'recent-comments',
    name: '最新评论',
    desc: '实时展示全站最新文章评论与留言板动态，支持配置显示条数',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'moments',
    collapsible: true,
    defaultCollapseAfter: 4,
  },
  {
    id: 'toc',
    name: '文章目录 (TOC)',
    desc: '支持 6 级折叠大纲与阅读进度指示条，仅在文章详情页生效',
    category: 'post',
    categoryLabel: '源自文章页',
    iconKey: 'list',
    onlyScopes: ['post'],
  },

  // ==================== 友人账专属组件 ====================
  {
    id: 'friend-site-card',
    name: '本站友链名片',
    desc: '展示本站头像/名称/简介/URL/RSS，支持文本、YAML、JSON 三格式一键复制',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'id-card',
  },
  {
    id: 'friend-rules',
    name: '友链申请须知',
    desc: '可折叠的互链要求与 RSS 自动收录说明，引导访客规范提交申请',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'book-open',
  },
  {
    id: 'friend-stats',
    name: '友人账概览与漫游',
    desc: '统计好友数、RSS 订阅数与友圈文章数，内置「随机漫游友站」和「前往朋友圈」按钮',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'compass',
  },
  {
    id: 'friend-rss-mini',
    name: '友圈最新动态速览',
    desc: '滚动展示最新 8 篇友链 RSS 聚合文章，点击直达原文或进入完整朋友圈',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'rss',
  },
  {
    id: 'friend-status',
    name: '申请进度查询',
    desc: '在友人账查询友链申请进度；跨页使用时前往申请查询入口',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'search',
  },
  {
    id: 'friend-tags',
    name: '友链标签云',
    desc: '汇总友链标签，在友人账内联动筛选，跨页使用时前往友人账',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'tags',
  },

  // ==================== 朋友圈专属组件 ====================
  {
    id: 'circle-stats',
    name: '友圈数据概览',
    desc: '2x2 指标卡展示收录文章、订阅友链、近 7 日更新、友人总数及最近抓取时间',
    category: 'circle',
    categoryLabel: '源自朋友圈',
    iconKey: 'pie-chart',
  },
  {
    id: 'circle-sources',
    name: '按好友筛选',
    desc: '列出订阅友链及篇数，在朋友圈内联动筛选，跨页时前往朋友圈',
    category: 'circle',
    categoryLabel: '源自朋友圈',
    iconKey: 'users',
  },
  {
    id: 'circle-rank',
    name: '近期活跃博主榜',
    desc: '按最近发文时间排行活跃好友，在朋友圈内联动筛选，跨页时前往朋友圈',
    category: 'circle',
    categoryLabel: '源自朋友圈',
    iconKey: 'flame',
  },
  {
    id: 'circle-unsub',
    name: 'RSS 收录说明与入口',
    desc: '说明自动探测机制、展示待配置 RSS 的友链列表并提供快速申请加入按钮',
    category: 'circle',
    categoryLabel: '源自朋友圈',
    iconKey: 'radio',
  },

  // ==================== 音乐馆专属组件 ====================
  {
    id: 'music-overview',
    name: '音乐概览统计',
    desc: '展示公开歌单数、曲目总数、累计播放次数与收藏数 4 宫格概览',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'disc',
  },
  {
    id: 'music-player',
    name: '黑胶唱片机',
    desc: 'WitchCat 风格旋转黑胶唱盘、金属唱臂、自定义细进度条与切歌控制面板',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'play-circle',
  },
  {
    id: 'music-categories',
    name: '音乐分类分布',
    desc: '按流行、ACG、摇滚、电子等流派展示曲目占比进度条',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'bar-chart',
  },
  {
    id: 'music-playlists',
    name: '歌单速览切换',
    desc: '紧凑展示歌单封面与曲数，在音乐馆内切换歌单，跨页时前往对应歌单',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'list-music',
  },
  {
    id: 'music-recent',
    name: '最近歌曲速播',
    desc: '展示精选/最近 5 首歌曲，在音乐馆内切歌，跨页时前往对应歌曲',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'clock',
  },

  // ==================== 技能展示专属组件 ====================
  {
    id: 'skill-summary',
    name: '技能统计双卡',
    desc: '高亮展示总技能数量与平均学习经验（年）两项核心指标',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'brain',
  },
  {
    id: 'skill-levels',
    name: '熟练度等级分布',
    desc: '按专家、高级、中级、初级展示各项技能熟练度分布进度条',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'award',
  },
  {
    id: 'skill-learning',
    name: '学习概览卡',
    desc: '汇总累计学习总天数以及持续投入时间最长的王牌技能',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'calendar',
  },
  {
    id: 'skill-categories',
    name: '技能分类快捷导航',
    desc: '展示技能分类计数，在技能页展开对应脑图分支，跨页时前往对应分类',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'layers',
  },
  {
    id: 'skill-projects',
    name: '项目关联环形图',
    desc: '可视化展示技能与公开项目的覆盖率环形图及关联项目总数',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'git-branch',
  },

  // ==================== 站点仪表盘专属组件 ====================
  {
    id: 'dash-status',
    name: '站点运行状态',
    desc: '展示服务在线状态、自启动累计运行时长以及公开文章与动态数量',
    category: 'dashboard',
    categoryLabel: '源自仪表盘',
    iconKey: 'activity',
  },
  {
    id: 'dash-content',
    name: '内容数量概览',
    desc: '汇总文章、相册、照片与动态/日记 4 类内容资产计数',
    category: 'dashboard',
    categoryLabel: '源自仪表盘',
    iconKey: 'database',
  },
  {
    id: 'dash-today',
    name: '今日流量速览',
    desc: '展示今日浏览量与匿名日访客估计',
    category: 'dashboard',
    categoryLabel: '源自仪表盘',
    iconKey: 'trending-up',
  },
  {id:'dash-traffic',name:'访客趋势',desc:'最近七天浏览量与访客趋势',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'trending-up'},
  {id:'dash-activity',name:'访客活跃时间',desc:'公开活跃时间热力图',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'calendar'},
  {id:'dash-popular',name:'热门内容',desc:'热门公开页面与文章排行',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'book',collapsible:true,defaultCollapseAfter:4},
  {id:'dash-sources',name:'访问来源',desc:'公开来源域名排行',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'link',collapsible:true,defaultCollapseAfter:4},
  {id:'dash-devices',name:'设备分布',desc:'手机、电脑和平板浏览量构成',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'monitor',collapsible:true,defaultCollapseAfter:4},
  {id:'dash-browsers',name:'浏览器偏好',desc:'交互式圆环展示访客浏览器浏览量分布',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'globe',collapsible:true,defaultCollapseAfter:4},
  {id:'dash-regions',name:'访客地域分布',desc:'中国轮廓地图 + TOP 访客地域匿名聚合排行',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'globe',collapsible:true,defaultCollapseAfter:5},
  {id:'dash-rhythm',name:'创作更新节奏',desc:'展示最近更新频率、连续活跃天数与累计创作产出',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'activity'},
];

export const WIDGET_CATALOG_MAP: Record<PageWidgetId, WidgetCatalogEntry> =
  WIDGET_CATALOG.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<PageWidgetId, WidgetCatalogEntry>);

export const DEFAULT_PAGE_WIDGETS: PageWidgetsConfig = {
  default: {
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'music', slot: 'top' },
      { id: 'announcement', slot: 'top' },
      { id: 'categories', slot: 'sticky', collapseAfter: 5 },
      { id: 'series', slot: 'sticky', collapseAfter: 5 },
      { id: 'tags', slot: 'sticky', collapseAfter: 6 },
    ],
    right: [
      { id: 'stats', slot: 'top' },
      { id: 'calendar', slot: 'top' },
    ],
  },
  home: {
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'music', slot: 'top' },
      { id: 'announcement', slot: 'top' },
      { id: 'categories', slot: 'sticky', collapseAfter: 5 },
      { id: 'series', slot: 'sticky', collapseAfter: 5 },
      { id: 'tags', slot: 'sticky', collapseAfter: 6 },
    ],
    right: [
      { id: 'stats', slot: 'top' },
      { id: 'calendar', slot: 'top' },
    ],
  },
  post: {
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'music', slot: 'top' },
      { id: 'categories', slot: 'sticky', collapseAfter: 5 },
      { id: 'series', slot: 'sticky', collapseAfter: 5 },
      { id: 'tags', slot: 'sticky', collapseAfter: 6 },
    ],
    right: [
      { id: 'calendar', slot: 'top' },
      { id: 'toc', slot: 'sticky' },
    ],
  },
  friends: {
    left: [
      { id: 'friend-site-card', slot: 'top' },
      { id: 'friend-rules', slot: 'top' },
      { id: 'friend-stats', slot: 'top' },
    ],
    right: [
      { id: 'friend-rss-mini', slot: 'top' },
      { id: 'friend-status', slot: 'top' },
      { id: 'friend-tags', slot: 'top' },
    ],
  },
  circle: {
    left: [
      { id: 'circle-stats', slot: 'top' },
      { id: 'circle-sources', slot: 'top' },
    ],
    right: [
      { id: 'circle-rank', slot: 'top' },
      { id: 'circle-unsub', slot: 'top' },
    ],
  },
  music: {
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'music-overview', slot: 'top' },
    ],
    right: [
      { id: 'music-player', slot: 'top' },
      { id: 'music-categories', slot: 'top' },
      { id: 'music-playlists', slot: 'top' },
      { id: 'music-recent', slot: 'top' },
    ],
  },
  skills: {
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'skill-summary', slot: 'top' },
      { id: 'skill-levels', slot: 'top' },
    ],
    right: [
      { id: 'skill-learning', slot: 'top' },
      { id: 'skill-categories', slot: 'top' },
      { id: 'skill-projects', slot: 'top' },
    ],
  },
  dashboard: {
    left: [],
    right: [
      { id: 'dash-devices', slot: 'top', collapseAfter: 4 },
      { id: 'dash-browsers', slot: 'top', collapseAfter: 4 },
      { id: 'dash-regions', slot: 'top', collapseAfter: 5 },
      { id: 'dash-sources', slot: 'top', collapseAfter: 4 },
      { id: 'dash-status', slot: 'top' },
    ],
  },
};

export function clonePageWidgets(src: PageWidgetsConfig = DEFAULT_PAGE_WIDGETS): PageWidgetsConfig {
  const out = {} as PageWidgetsConfig;
  for (const meta of PAGE_SCOPE_LIST) {
    const scope = meta.key;
    out[scope] = {
      left: (src[scope]?.left || []).map((item) => ({
        ...item,
        ...(item.cardBg ? { cardBg: { ...item.cardBg } } : {}),
        ...(item.visibility ? { visibility: { ...item.visibility } } : {}),
      })),
      right: (src[scope]?.right || []).map((item) => ({
        ...item,
        ...(item.cardBg ? { cardBg: { ...item.cardBg } } : {}),
        ...(item.visibility ? { visibility: { ...item.visibility } } : {}),
      })),
    };
  }
  return out;
}

export function getAvailableWidgetsForScope(
  scope: PageWidgetScope,
  customWidgets: readonly CustomWidgetDef[] = [],
): WidgetCatalogEntry[] {
  const builtins = WIDGET_CATALOG.filter((entry) => {
    if (!entry.onlyScopes) return true;
    return entry.onlyScopes.includes(scope);
  });
  return [...builtins, ...customWidgets.map(customWidgetToCatalogEntry)];
}

export interface BuiltinLayoutPreset {
  id: string;
  name: string;
  desc: string;
  build: () => PageWidgetsConfig;
}

export const BUILTIN_LAYOUT_PRESETS: BuiltinLayoutPreset[] = [
  {
    id: 'anime-full',
    name: '二次元星愿全装',
    desc: '双栏满载：资料卡 + 星语问候 + 时光刻度 + 音乐 + 节气日历 + 最新动态，部分卡片自带柔雾插画背景',
    build: () => {
      const cfg = clonePageWidgets(DEFAULT_PAGE_WIDGETS);
      cfg.home = {
        left: [
          { id: 'profile', slot: 'top', cardBg: { mode: 'image', imageUrl: '/images/analytics/summary/summary-pageviews.webp', imagePos: 'right', veilStrength: 68, opacity: 90 } },
          { id: 'greeting-card', slot: 'top', cardBg: { mode: 'gradient', gradient: 'sakura-mist', opacity: 95 } },
          { id: 'music', slot: 'top' },
          { id: 'announcement', slot: 'top' },
          { id: 'categories', slot: 'sticky', collapseAfter: 5 },
          { id: 'tags', slot: 'sticky', collapseAfter: 12 },
        ],
        right: [
          { id: 'time-progress', slot: 'top', cardBg: { mode: 'gradient', gradient: 'sky-mint', opacity: 94 } },
          { id: 'stats', slot: 'top' },
          { id: 'calendar', slot: 'top' },
          { id: 'latest-moments', slot: 'sticky', collapseAfter: 3 },
        ],
      };
      return cfg;
    },
  },
  {
    id: 'focus-reading',
    name: '极简专注阅读',
    desc: '主页留白清爽、文章页仅保留目录与简介，减少视觉干扰',
    build: () => {
      const cfg = clonePageWidgets(DEFAULT_PAGE_WIDGETS);
      cfg.home = {
        left: [
          { id: 'profile', slot: 'top' },
          { id: 'categories', slot: 'sticky', collapseAfter: 6 },
        ],
        right: [
          { id: 'time-progress', slot: 'top' },
          { id: 'tags', slot: 'sticky', collapseAfter: 10 },
        ],
      };
      cfg.post = {
        left: [{ id: 'profile', slot: 'top' }],
        right: [{ id: 'toc', slot: 'sticky' }],
      };
      return cfg;
    },
  },
  {
    id: 'factory-balanced',
    name: '标准均衡双栏',
    desc: '回到系统默认均衡排布，不附带自定义卡片背景',
    build: () => clonePageWidgets(DEFAULT_PAGE_WIDGETS),
  },
];

export function normalizeAdminPageWidgets(
  raw: unknown,
  legacyWidgets?: Array<{
    type: string;
    enable: boolean;
    column: 'primary' | 'secondary';
    slot: 'top' | 'sticky';
    showOnPost: boolean;
    collapseAfter?: number;
  }>,
  side: 'left' | 'right' = 'left',
): PageWidgetsConfig {
  const result = clonePageWidgets(DEFAULT_PAGE_WIDGETS);
  const deriveFromLegacy = () => {
    if (!Array.isArray(legacyWidgets) || legacyWidgets.length === 0) return null;
    const primaryKey = side === 'right' ? 'right' : 'left';
    const secondaryKey = side === 'right' ? 'left' : 'right';
    const build = (forPost: boolean): PageWidgetLayout => {
      const layout: PageWidgetLayout = { left: [], right: [] };
      for (const w of legacyWidgets) {
        if (!w.enable) continue;
        if (w.type === 'toc' && !forPost) continue;
        if (forPost && !w.showOnPost) continue;
        if (!(w.type in WIDGET_CATALOG_MAP)) continue;
        const target = w.column === 'secondary' ? secondaryKey : primaryKey;
        layout[target].push({
          id: w.type as PageWidgetId,
          slot: w.slot === 'sticky' ? 'sticky' : 'top',
          ...(typeof w.collapseAfter === 'number' ? { collapseAfter: w.collapseAfter } : {}),
        });
      }
      return layout;
    };
    const nonPost = build(false);
    return {
      default: { left: nonPost.left.map((x) => ({ ...x })), right: nonPost.right.map((x) => ({ ...x })) },
      home: { left: nonPost.left.map((x) => ({ ...x })), right: nonPost.right.map((x) => ({ ...x })) },
      post: build(true),
    };
  };

  if (!raw || typeof raw !== 'object') {
    const derived = deriveFromLegacy();
    if (derived) {
      result.default = derived.default;
      result.home = derived.home;
      result.post = derived.post;
    }
    return result;
  }

  const obj = raw as Record<string, unknown>;
  for (const meta of PAGE_SCOPE_LIST) {
    const scope = meta.key;
    const rawScope = obj[scope];
    if (!rawScope || typeof rawScope !== 'object') continue;
    const allowed = new Set(getAvailableWidgetsForScope(scope).map((w) => w.id));
    const seen = new Set<string>();
    const cleanList = (arr: unknown): PageWidgetItem[] => {
      if (!Array.isArray(arr)) return [];
      const out: PageWidgetItem[] = [];
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const id = typeof rec.id === 'string' ? (rec.id as PageWidgetId) : null;
        if (!id || (!allowed.has(id) && !isCustomWidgetId(id)) || seen.has(id)) continue;
        seen.add(id);
        const next: PageWidgetItem = {
          id,
          slot: rec.slot === 'sticky' ? 'sticky' : 'top',
        };
        if (typeof rec.collapseAfter === 'number' && Number.isFinite(rec.collapseAfter)) {
          next.collapseAfter = Math.max(1, Math.min(50, Math.round(rec.collapseAfter)));
        }
        const cardBg = sanitizeWidgetCardBg(rec.cardBg);
        if (cardBg) {
          next.cardBg = cardBg;
        }
        const visibility = sanitizeWidgetVisibility(rec.visibility);
        if (visibility) {
          next.visibility = visibility;
        }
        if (typeof rec.customTitle === 'string' && rec.customTitle.trim()) {
          next.customTitle = rec.customTitle.trim().slice(0, 40);
        }
        if (rec.defaultCollapsed === true) {
          next.defaultCollapsed = true;
        }
        if (rec.surfaceStyle === 'glass' || rec.surfaceStyle === 'borderless' || rec.surfaceStyle === 'flat') {
          next.surfaceStyle = rec.surfaceStyle;
        }
        if (
          rec.chartTooltipMode === 'docked' ||
          rec.chartTooltipMode === 'floating' ||
          rec.chartTooltipMode === 'corner' ||
          rec.chartTooltipMode === 'smart'
        ) {
          next.chartTooltipMode = rec.chartTooltipMode;
        }
        out.push(next);
      }
      return out;
    };
    const sObj = rawScope as Record<string, unknown>;
    result[scope] = {
      left: cleanList(sObj.left),
      right: cleanList(sObj.right),
    };
  }
  return result;
}

export const CENTER_CARD_CATALOG = [
  {
    "scope": "dashboard",
    "id": "dashboard-hero",
    "label": "统计横幅"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-visitors",
    "label": "累计访客"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-pageviews",
    "label": "累计浏览"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-today-visitors",
    "label": "今日访客"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-today-pageviews",
    "label": "今日浏览"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-trend",
    "label": "访问趋势"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-rhythm",
    "label": "创作节奏"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-activity",
    "label": "访问活跃度"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-devices",
    "label": "设备分布"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-browsers",
    "label": "浏览器偏好"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-sources",
    "label": "流量来源"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-region",
    "label": "地域分布"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-popular",
    "label": "热门文章"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-footer",
    "label": "统计页页脚"
  },
  {
    "scope": "dashboard",
    "id": "dashboard-empty",
    "label": "统计空状态"
  },
  {
    "scope":"post",
    "id":"post-body-card",
    "label":"文章正文卡片"
  },
  {
    "scope": "home",
    "id": "home-post-card",
    "label": "文章列表卡片（统一）"
  },
  {
    "scope": "friends",
    "id": "friends-hero",
    "label": "友人账横幅"
  },
  {
    "scope": "friends",
    "id": "friends-filter",
    "label": "友链筛选"
  },
  {
    "scope": "friends",
    "id": "friends-card",
    "label": "友链卡片（统一）"
  },
  {
    "scope": "friends",
    "id": "friends-apply",
    "label": "友链申请"
  },
  {
    "scope": "circle",
    "id": "circle-hero",
    "label": "朋友圈横幅"
  },
  {
    "scope": "circle",
    "id": "circle-random",
    "label": "随机文章"
  },
  {
    "scope": "circle",
    "id": "circle-toolbar",
    "label": "朋友圈工具栏"
  },
  {
    "scope": "circle",
    "id": "circle-article",
    "label": "朋友圈文章（统一）"
  },
  {
    "scope": "circle",
    "id": "circle-pagination",
    "label": "朋友圈分页"
  },
  {
    "scope": "music",
    "id": "music-header",
    "label": "音乐馆横幅"
  },
  {
    "scope": "music",
    "id": "music-playlists",
    "label": "推荐歌单"
  },
  {
    "scope": "music",
    "id": "music-playlist-card",
    "label": "歌单卡片（统一）"
  },
  {
    "scope": "music",
    "id": "music-tracks",
    "label": "曲目列表"
  },
  {
    "scope": "skills",
    "id": "skills-main",
    "label": "技能展示主卡片"
  }
] as const;

export type CenterCardId = (typeof CENTER_CARD_CATALOG)[number]['id'];
export type CenterCardInstanceId = `${'home-post-card'|'friends-card'|'circle-article'|'music-playlist-card'}--${string}`;
export type CenterCardSelectionId = CenterCardId | CenterCardInstanceId;
export type CenterCardKey = CenterCardSelectionId | `${CenterCardSelectionId}:dark`;
export type CenterCardBackgrounds = Partial<Record<CenterCardKey, WidgetCardBg>>;
const CENTER_IDS=new Set<string>(CENTER_CARD_CATALOG.map(c=>c.id));
const INSTANCE_RE=/^(home-post-card|friends-card|circle-article|music-playlist-card)--[a-f0-9]{24}$/;
export function centerCardBaseId(raw:unknown): CenterCardId|undefined {
  if(typeof raw!=='string')return undefined;
  const key=raw.replace(/:dark$/,'');
  if(CENTER_IDS.has(key))return key as CenterCardId;
  const match=key.match(INSTANCE_RE);
  return match?match[1] as CenterCardId:undefined;
}
export function isCenterCardSelection(raw:unknown):raw is CenterCardSelectionId {
  return typeof raw==='string'&&!raw.endsWith(':dark')&&!!centerCardBaseId(raw);
}
export interface CardBgPreset { name: string; background: WidgetCardBg }
export function sanitizeCenterCardBackgrounds(raw: unknown): CenterCardBackgrounds {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const result: CenterCardBackgrounds = {};
  for (const { id } of CENTER_CARD_CATALOG) {
    for (const key of [id, id + ':dark'] as const) {
      if(key.endsWith(":dark") && (source[key] as WidgetCardBg | undefined)?.mode==="default"){result[key as keyof CenterCardBackgrounds]={mode:"default",...((source[key] as WidgetCardBg).enabled===false?{enabled:false}:{})};continue;}
      const bg = sanitizeWidgetCardBg(source[key]);
      if (bg && (bg.mode !== 'image' || bg.imageUrl)) result[key as keyof CenterCardBackgrounds] = bg;
    }
  }
  let count=0;
  for(const [key,value] of Object.entries(source)){
    if(!INSTANCE_RE.test(key.replace(/:dark$/,'')) || count>=500)continue;
    if((value as WidgetCardBg | undefined)?.mode==='default'){result[key as CenterCardKey]={mode:'default',...((value as WidgetCardBg).enabled===false?{enabled:false}:{})};count++;continue;}
    const bg=sanitizeWidgetCardBg(value);
    if(bg&&(bg.mode!=='image'||bg.imageUrl)){result[key as CenterCardKey]=bg;count++}
  }
  return result;
}
export function applyCenterCardBackgroundChange(current:CenterCardBackgrounds,key:CenterCardKey,bg?:WidgetCardBg,target?:'page'|'all'):CenterCardBackgrounds {
  const base=centerCardBaseId(key);if(!base)return current;
  const dark=key.endsWith(':dark'),scope=CENTER_CARD_CATALOG.find(c=>c.id===base)?.scope;
  const keys:CenterCardKey[]=target?CENTER_CARD_CATALOG.filter(c=>target==='all'||c.scope===scope).map(c=>(c.id+(dark?':dark':'')) as CenterCardKey):[key];
  const next={...current};
  for(const k of keys){if(bg&&(bg.mode!=='default'||bg.enabled===false||k.endsWith(':dark')||k.includes('--')))next[k]={...bg};else delete next[k];}
  return next;
}
/** Only suggest a repair when at least two sidebar cards match an existing main-card background byte-for-byte after normalization. Do not mutate saved settings. */
export function findDuplicateSideBackgrounds(layout:PageWidgetLayout,backgrounds:CenterCardBackgrounds,scope:PageWidgetScope):PageWidgetId[]{
  const signature=(bg?:WidgetCardBg)=>{const normalized=sanitizeWidgetCardBg(bg);return normalized?JSON.stringify(normalized):''};
  const allowed=new Set(CENTER_CARD_CATALOG.filter(c=>c.scope===scope).map(c=>signature(backgrounds[c.id])).filter(Boolean));
  const groups=new Map<string,PageWidgetId[]>();
  for(const item of [...layout.left,...layout.right]){const key=signature(item.cardBg);if(!key||!allowed.has(key))continue;groups.set(key,[...(groups.get(key)||[]),item.id]);}
  return [...new Set([...groups.values()].filter(ids=>ids.length>=2).flat())];
}
export function clearSideBackgrounds(layout:PageWidgetLayout,ids:readonly PageWidgetId[]):PageWidgetLayout{
  const selected=new Set(ids);const clean=(items:PageWidgetItem[])=>items.map(item=>{if(!selected.has(item.id))return item;const result={...item};delete result.cardBg;return result});
  return {left:clean(layout.left),right:clean(layout.right)};
}
export const DEFAULT_ISLAND_PAGE_WIDGETS: PageWidgetsConfig = {
  default: {
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'announcement', slot: 'top' },
      { id: 'categories', slot: 'sticky', collapseAfter: 6 },
    ],
    right: [
      { id: 'stats', slot: 'top' },
      { id: 'calendar', slot: 'top' },
      { id: 'tags', slot: 'sticky', collapseAfter: 8 },
    ],
  },
  home: {
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'announcement', slot: 'top' },
      { id: 'music', slot: 'top' },
      { id: 'categories', slot: 'sticky', collapseAfter: 6 },
    ],
    right: [
      { id: 'stats', slot: 'top' },
      { id: 'calendar', slot: 'top' },
      { id: 'latest-moments', slot: 'top', collapseAfter: 3 },
      { id: 'tags', slot: 'sticky', collapseAfter: 8 },
    ],
  },
  post: {
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'categories', slot: 'sticky', collapseAfter: 6 },
      { id: 'tags', slot: 'sticky', collapseAfter: 8 },
    ],
    right: [
      { id: 'toc', slot: 'sticky' },
      { id: 'recent-comments', slot: 'top', collapseAfter: 4 },
    ],
  },
  friends: {
    left: [
      { id: 'friend-stats', slot: 'top' },
      { id: 'friend-site-card', slot: 'top' },
      { id: 'friend-tags', slot: 'sticky' },
    ],
    right: [
      { id: 'friend-rules', slot: 'top' },
      { id: 'friend-status', slot: 'top' },
      { id: 'friend-rss-mini', slot: 'sticky' },
    ],
  },
  circle: {
    left: [
      { id: 'circle-stats', slot: 'top' },
      { id: 'circle-sources', slot: 'sticky' },
    ],
    right: [
      { id: 'circle-rank', slot: 'top' },
      { id: 'circle-unsub', slot: 'sticky' },
    ],
  },
  music: {
    left: [
      { id: 'music-overview', slot: 'top' },
      { id: 'music-playlists', slot: 'sticky' },
    ],
    right: [
      { id: 'music-categories', slot: 'top' },
      { id: 'music-recent', slot: 'sticky' },
    ],
  },
  skills: {
    left: [
      { id: 'skill-summary', slot: 'top' },
      { id: 'skill-levels', slot: 'sticky' },
    ],
    right: [
      { id: 'skill-categories', slot: 'top' },
      { id: 'skill-learning', slot: 'top' },
      { id: 'skill-projects', slot: 'sticky' },
    ],
  },
  dashboard: {
    left: [
      { id: 'dash-status', slot: 'top' },
      { id: 'dash-today', slot: 'top' },
      { id: 'dash-content', slot: 'sticky' },
    ],
    right: [
      { id: 'dash-traffic', slot: 'top' },
      { id: 'dash-popular', slot: 'top', collapseAfter: 5 },
      { id: 'dash-sources', slot: 'sticky', collapseAfter: 4 },
    ],
  },
};

export function normalizeAdminIslandPageWidgets(raw: unknown): PageWidgetsConfig {
  const result = clonePageWidgets(DEFAULT_ISLAND_PAGE_WIDGETS);
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;
  for (const meta of PAGE_SCOPE_LIST) {
    const scope = meta.key;
    const rawScope = obj[scope];
    if (!rawScope || typeof rawScope !== 'object') continue;
    const allowed = new Set(getAvailableWidgetsForScope(scope).map((w) => w.id));
    const seen = new Set<string>();
    const cleanList = (arr: unknown): PageWidgetItem[] => {
      if (!Array.isArray(arr)) return [];
      const out: PageWidgetItem[] = [];
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const id = typeof rec.id === 'string' ? (rec.id as PageWidgetId) : null;
        if (!id || (!allowed.has(id) && !isCustomWidgetId(id)) || seen.has(id)) continue;
        seen.add(id);
        const next: PageWidgetItem = {
          id,
          slot: rec.slot === 'sticky' ? 'sticky' : 'top',
        };
        if (typeof rec.collapseAfter === 'number' && Number.isFinite(rec.collapseAfter)) {
          next.collapseAfter = Math.max(1, Math.min(50, Math.round(rec.collapseAfter)));
        }
        const visibility = sanitizeWidgetVisibility(rec.visibility);
        if (visibility) next.visibility = visibility;
        if (typeof rec.customTitle === 'string' && rec.customTitle.trim()) {
          next.customTitle = rec.customTitle.trim().slice(0, 40);
        }
        if (rec.defaultCollapsed === true) next.defaultCollapsed = true;
        out.push(next);
      }
      return out;
    };
    const sObj = rawScope as Record<string, unknown>;
    result[scope] = {
      left: cleanList(sObj.left),
      right: cleanList(sObj.right),
    };
  }
  return result;
}

export function sanitizeCardBgPresets(raw: unknown): CardBgPreset[] {
  if (!Array.isArray(raw)) return [];
  const result: CardBgPreset[] = [];
  for (const entry of raw.slice(0,24)) {
    const name = typeof entry?.name === 'string' ? entry.name.trim().slice(0,32) : '';
    const background = sanitizeWidgetCardBg(entry?.background);
    if (name && background && (background.mode !== 'image' || background.imageUrl) && !result.some(p=>p.name===name)) result.push({name,background});
  }
  return result;
}
