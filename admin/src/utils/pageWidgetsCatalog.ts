import {widgetType,normalizeIslandCenterItems,type IslandCenterItem} from './islandCenterLayout';
export type PageWidgetScope =
  | 'default'
  | 'home'
  | 'post'
  | 'friends'
  | 'circle'
  | 'music'
  | 'skills'
  | 'dashboard';

export type PageWidgetId = `tags-copy-${string}` | `dash-rhythm-copy-${string}`
  | 'profile'
  | 'announcement'
  | 'music'
  | 'latest-moments'
  | 'weather'
  | 'quote'
  | 'time-progress'
  | 'island-clock'
  | 'greeting-card'
  | 'recent-comments'
  | 'categories'
  | 'series'
  | 'tags'
  | 'stats'
  | 'visit-stats'
  | 'calendar'
  | 'toc'
  | 'chat-overview'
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
  const builtin = WIDGET_CATALOG_MAP[widgetType(id) as PageWidgetId];
  if (builtin && builtin.id !== id) return {...builtin,id,name:builtin.name+" · 副本"};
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

export type IslandWidgetClockStyle='digital'|'analog'|'flip'|'lcd';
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
  clockStyle?: IslandWidgetClockStyle;
  /** Optional minimum card height in px. Absent = natural height. */
  minHeight?: number;
  recentStyle?: "cards" | "timeline";
  recentMode?: "scroll" | "pagination";
}

export function widgetInstanceOptions(raw:Record<string,unknown>,id:string):Pick<PageWidgetItem,"minHeight"|"recentStyle"|"recentMode"> {
 const result:Pick<PageWidgetItem,"minHeight"|"recentStyle"|"recentMode">={};
 if(typeof raw.minHeight==="number"&&Number.isFinite(raw.minHeight)&&raw.minHeight>0)result.minHeight=Math.max(80,Math.min(1200,Math.round(raw.minHeight)));
 if(id==="friend-rss-mini"){
  if(raw.recentStyle==="cards"||raw.recentStyle==="timeline")result.recentStyle=raw.recentStyle;
  if(raw.recentMode==="scroll"||raw.recentMode==="pagination")result.recentMode=raw.recentMode;
 }
 return result;
}

export interface PageWidgetLayout {
  left: PageWidgetItem[];
  right: PageWidgetItem[];
  center?: IslandCenterItem[];
  clockPlacementVersion?:1;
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
  islandOnly?:boolean;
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
    desc: '普通页面侧栏默认模板（未单独设置时继承）',
    hasDedicated: false,
  },
  {
    key: 'home',
    label: '主页',
    routeHint: '/',
    desc: '首页独立侧栏',
    hasDedicated: false,
  },
  {
    key: 'post',
    label: '文章详情页',
    routeHint: '/posts/*',
    desc: '文章侧栏与 6 级目录',
    hasDedicated: true,
  },
  {
    key: 'friends',
    label: '友人账',
    routeHint: '/friends/',
    desc: '友人账侧栏与专属组件',
    hasDedicated: true,
  },
  {
    key: 'circle',
    label: '朋友圈',
    routeHint: '/circle/',
    desc: '朋友圈侧栏与专属组件',
    hasDedicated: true,
  },
  {
    key: 'music',
    label: '音乐馆',
    routeHint: '/music/',
    desc: '音乐馆侧栏、唱片机与歌单',
    hasDedicated: true,
  },
  {
    key: 'skills',
    label: '技能展示',
    routeHint: '/skills/',
    desc: '技能侧栏、统计与项目关联',
    hasDedicated: true,
  },
  {
    key: 'dashboard',
    label: '站点仪表盘',
    routeHint: '/dashboard/',
    desc: '仪表盘侧栏与跨页统计卡',
    hasDedicated: true,
  },
];

export const WIDGET_CATALOG: WidgetCatalogEntry[] = [
  // ==================== 全站通用组件 ====================
  {id:'chat-overview',name:'聊天室概览',desc:'显示开放的公开房间数量与入口，不读取私房间或聊天内容',category:'global',categoryLabel:'全站通用',iconKey:'chat'},
  {id:'island-clock',name:'岛屿时刻',desc:'实时时钟与日期，可选择四种样式',category:'global',categoryLabel:'海岛通用',iconKey:'clock',islandOnly:true},
  {
    id: 'profile',
    name: '个人资料卡',
    desc: '头像、签名、社交链接；可换样式',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'user',
  },
  {
    id: 'announcement',
    name: '站点公告',
    desc: '多行 Markdown 站点公告',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'megaphone',
  },
  {
    id: 'music',
    name: '迷你音乐播放器',
    desc: '侧栏播放器 · 跨页续播',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'music',
  },
  {
    id: 'categories',
    name: '文章分类',
    desc: '文章分类与篇数；可设展示数',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'folder',
    collapsible: true,
    defaultCollapseAfter: 5,
  },
  {
    id: 'series',
    name: '文章系列',
    desc: '按系列阅读连载文章',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'book',
    collapsible: true,
    defaultCollapseAfter: 5,
  },
  {
    id: 'tags',
    name: '标签云',
    desc: '热门标签 · 展示数及筛选',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'tag',
    collapsible: true,
    defaultCollapseAfter: 6,
  },
  {
    id: 'stats',
    name: '站点统计',
    desc: '文章、字数、动态与运行天数',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'bar-chart',
  },
  {
    id: 'visit-stats', name: '访问统计', desc: '近 30 日访问统计；需开启公开统计', category: 'global', categoryLabel: '全站通用', iconKey: 'bar-chart',
  },
  {
    id: 'calendar',
    name: '月度文章日历',
    desc: '月历标记发文；点击查看文章',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'calendar',
  },
  {
    id: 'latest-moments',
    name: '最新动态',
    desc: '最新公开动态与置顶；可设展示数',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'moments',
    collapsible: true,
    defaultCollapseAfter: 3,
  },
  {
    id: 'weather',
    name: '天气预报',
    desc: '访客城市天气及气象详情',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'weather',
  },
  {
    id: 'quote',
    name: '今日一言',
    desc: '每日一句 · 点击切换',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'quote',
  },
  {
    id: 'time-progress',
    name: '时光刻度',
    desc: '日、周、月、年与建站进度',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'clock',
  },
  {
    id: 'greeting-card',
    name: '星语问候',
    desc: '随时段、节气、纪念日变化',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'quote',
  },
  {
    id: 'recent-comments',
    name: '最新评论',
    desc: '最新评论及留言；可设展示数',
    category: 'global',
    categoryLabel: '全站通用',
    iconKey: 'moments',
    collapsible: true,
    defaultCollapseAfter: 4,
  },
  {
    id: 'toc',
    name: '文章目录 (TOC)',
    desc: '6 级折叠目录与阅读进度（仅文章页）',
    category: 'post',
    categoryLabel: '源自文章页',
    iconKey: 'list',
    onlyScopes: ['post'],
  },

  // ==================== 友人账专属组件 ====================
  {
    id: 'friend-site-card',
    name: '本站友链名片',
    desc: '友链名片 · 文本、YAML、JSON 复制',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'id-card',
  },
  {
    id: 'friend-rules',
    name: '友链申请须知',
    desc: '互链要求及 RSS 收录说明',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'book-open',
  },
  {
    id: 'friend-stats',
    name: '友人账概览与漫游',
    desc: '友链数量、RSS 及友圈入口',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'compass',
  },
  {
    id: 'friend-rss-mini',
    name: '友圈最新动态速览',
    desc: '最新 RSS 动态 · 原文与友圈入口',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'rss',
  },
  {
    id: 'friend-status',
    name: '申请进度查询',
    desc: '查询友链申请进度',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'search',
  },
  {
    id: 'friend-tags',
    name: '友链标签云',
    desc: '友链标签 · 筛选入口',
    category: 'friends',
    categoryLabel: '源自友人账',
    iconKey: 'tags',
  },

  // ==================== 朋友圈专属组件 ====================
  {
    id: 'circle-stats',
    name: '友圈数据概览',
    desc: '文章、订阅、近 7 日更新与抓取时间',
    category: 'circle',
    categoryLabel: '源自朋友圈',
    iconKey: 'pie-chart',
  },
  {
    id: 'circle-sources',
    name: '按好友筛选',
    desc: 'RSS 订阅好友与篇数 · 筛选',
    category: 'circle',
    categoryLabel: '源自朋友圈',
    iconKey: 'users',
  },
  {
    id: 'circle-rank',
    name: '近期活跃博主榜',
    desc: '近期发文好友排行 · 筛选',
    category: 'circle',
    categoryLabel: '源自朋友圈',
    iconKey: 'flame',
  },
  {
    id: 'circle-unsub',
    name: 'RSS 收录说明与入口',
    desc: 'RSS 待配置列表与申请入口',
    category: 'circle',
    categoryLabel: '源自朋友圈',
    iconKey: 'radio',
  },

  // ==================== 音乐馆专属组件 ====================
  {
    id: 'music-overview',
    name: '音乐概览统计',
    desc: '公开歌单、曲目与收藏统计',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'disc',
  },
  {
    id: 'music-player',
    name: '黑胶唱片机',
    desc: '主题播放器 · 进度、音量与切歌',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'play-circle',
  },
  {
    id: 'music-categories',
    name: '音乐分类分布',
    desc: '流派分类与曲目占比',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'bar-chart',
  },
  {
    id: 'music-playlists',
    name: '歌单速览切换',
    desc: '歌单封面、曲数及切换入口',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'list-music',
  },
  {
    id: 'music-recent',
    name: '最近歌曲速播',
    desc: '精选/近期曲目及播放入口',
    category: 'music',
    categoryLabel: '源自音乐馆',
    iconKey: 'clock',
  },

  // ==================== 技能展示专属组件 ====================
  {
    id: 'skill-summary',
    name: '技能统计双卡',
    desc: '技能数量与平均经验',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'brain',
  },
  {
    id: 'skill-levels',
    name: '熟练度等级分布',
    desc: '技能熟练度分布',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'award',
  },
  {
    id: 'skill-learning',
    name: '学习概览卡',
    desc: '累计学习天数与投入最多的技能',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'calendar',
  },
  {
    id: 'skill-categories',
    name: '技能分类快捷导航',
    desc: '技能分类计数与筛选',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'layers',
  },
  {
    id: 'skill-projects',
    name: '项目关联环形图',
    desc: '技能覆盖率与关联项目数',
    category: 'skills',
    categoryLabel: '源自技能页',
    iconKey: 'git-branch',
  },

  // ==================== 站点仪表盘专属组件 ====================
  {
    id: 'dash-status',
    name: '站点运行状态',
    desc: '在线状态、运行时长及内容数',
    category: 'dashboard',
    categoryLabel: '源自仪表盘',
    iconKey: 'activity',
  },
  {
    id: 'dash-content',
    name: '内容数量概览',
    desc: '文章、相册、照片与动态统计',
    category: 'dashboard',
    categoryLabel: '源自仪表盘',
    iconKey: 'database',
  },
  {
    id: 'dash-today',
    name: '今日流量速览',
    desc: '今日浏览量与匿名访客估算',
    category: 'dashboard',
    categoryLabel: '源自仪表盘',
    iconKey: 'trending-up',
  },
  {id:'dash-traffic',name:'访客趋势',desc:'最近七天浏览量与访客趋势',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'trending-up'},
  {id:'dash-activity',name:'访客活跃时间',desc:'公开活跃时间热力图',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'calendar'},
  {id:'dash-popular',name:'热门内容',desc:'热门公开页面与文章排行',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'book',collapsible:true,defaultCollapseAfter:4},
  {id:'dash-sources',name:'访问来源',desc:'公开来源域名排行',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'link',collapsible:true,defaultCollapseAfter:4},
  {id:'dash-devices',name:'设备分布',desc:'手机、电脑和平板浏览量构成',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'monitor',collapsible:true,defaultCollapseAfter:4},
  {id:'dash-browsers',name:'浏览器偏好',desc:'访客浏览器分布',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'globe',collapsible:true,defaultCollapseAfter:4},
  {id:'dash-regions',name:'访客地域分布',desc:'匿名访客地域聚合排行',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'globe',collapsible:true,defaultCollapseAfter:5},
  {id:'dash-rhythm',name:'创作更新节奏',desc:'更新频率、活跃天数与累计产出',category:'dashboard',categoryLabel:'源自仪表盘',iconKey:'activity'},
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
      ...(src[scope]?.center?{center:src[scope].center.map(item=>({...item,...(item.cardBg?{cardBg:{...item.cardBg}}:{}),...(item.visibility?{visibility:{...item.visibility}}:{})}))}:{}),
      ...(src[scope]?.clockPlacementVersion===1?{clockPlacementVersion:1 as const}:{}),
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
  theme:'shirone'|'island-journal'='shirone',
): WidgetCatalogEntry[] {
  const builtins = WIDGET_CATALOG.filter((entry) => {
    if(entry.islandOnly&&theme!=='island-journal')return false;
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
    desc: '双侧栏丰富组件，部分含插画背景',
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
    desc: '首页清爽；文章页仅目录与简介',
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
    desc: '恢复均衡默认布局，无自定义背景',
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
        if (!(w.type in WIDGET_CATALOG_MAP)||w.type==='island-clock') continue;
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
        Object.assign(next,widgetInstanceOptions(rec,id));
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
export function centerBackgroundSource(backgrounds:CenterCardBackgrounds, selected:CenterCardSelectionId|null, dark:boolean):CenterCardKey|undefined {
  const base=centerCardBaseId(selected);
  if(!selected||!base)return undefined;
  for(const id of selected===base?[base]:[selected,base]){
    const night:CenterCardKey=`${id}:dark`;
    if(dark&&backgrounds[night])return night;
    if(backgrounds[id])return id;
  }
  return undefined;
}

export function isCenterCardSelection(raw:unknown):raw is CenterCardSelectionId {
  return typeof raw==='string'&&!raw.endsWith(':dark')&&!!centerCardBaseId(raw);
}
export type CenterCardMinHeights=Partial<Record<CenterCardSelectionId,number>>;
export function sanitizeCenterCardMinHeights(raw:unknown):CenterCardMinHeights{
 const result:CenterCardMinHeights={};
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return result;
 for(const [key,value] of Object.entries(raw).slice(0,500)){
  if(isCenterCardSelection(key)&&typeof value==="number"&&Number.isFinite(value)&&value>0)result[key as CenterCardSelectionId]=Math.max(80,Math.min(1200,Math.round(value)));
 }
 return result;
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
  return {...layout,left:clean(layout.left),right:clean(layout.right)};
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

export function normalizeIslandClockStyle(value:unknown):IslandWidgetClockStyle|undefined{return value==='digital'||value==='analog'||value==='flip'||value==='lcd'?value:undefined;}
type LegacyIslandClock={showHudClock?:unknown;clockStyle?:unknown};
function migrateIslandClock(layout:PageWidgetLayout,legacy:LegacyIslandClock={}):PageWidgetLayout{
 const fallback=layout.clockPlacementVersion===1?'digital' as const:normalizeIslandClockStyle(legacy.clockStyle)||'digital';
 const normalize=(items:PageWidgetItem[])=>items.map(item=>item.id==='island-clock'?{...item,clockStyle:normalizeIslandClockStyle(item.clockStyle)||fallback}:item);
 const left=normalize(layout.left),right=normalize(layout.right);
 if(layout.clockPlacementVersion!==1&&legacy.showHudClock!==false&&![...left,...right].some(x=>x.id==='island-clock'))right.unshift({id:'island-clock',slot:'top',clockStyle:fallback});
 return {...layout,left,right,clockPlacementVersion:1};
}
for(const {key} of PAGE_SCOPE_LIST)DEFAULT_ISLAND_PAGE_WIDGETS[key]=migrateIslandClock(DEFAULT_ISLAND_PAGE_WIDGETS[key]);
export function normalizeAdminIslandPageWidgets(raw: unknown,legacy:LegacyIslandClock={}): PageWidgetsConfig {
  const result = clonePageWidgets(DEFAULT_ISLAND_PAGE_WIDGETS);
  for(const {key} of PAGE_SCOPE_LIST){const layout=result[key];result[key]=migrateIslandClock({...layout,clockPlacementVersion:undefined,left:layout.left.filter(x=>x.id!=='island-clock'),right:layout.right.filter(x=>x.id!=='island-clock')},legacy);}
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;
  for (const meta of PAGE_SCOPE_LIST) {
    const scope = meta.key;
    const rawScope = obj[scope];
    if (!rawScope || typeof rawScope !== 'object') continue;
    const allowed = new Set(getAvailableWidgetsForScope(scope,[],'island-journal').map((w) => w.id));
    const seen = new Set<string>();
    const cleanList = (arr: unknown): PageWidgetItem[] => {
      if (!Array.isArray(arr)) return [];
      const out: PageWidgetItem[] = [];
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const id = typeof rec.id === 'string' ? (rec.id as PageWidgetId) : null;
        if (!id || (!allowed.has(widgetType(id) as PageWidgetId) && !isCustomWidgetId(id)) || seen.has(id)) continue;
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
        if(id==='island-clock'){const clockStyle=normalizeIslandClockStyle(rec.clockStyle);if(clockStyle)next.clockStyle=clockStyle;}
        const cardBg=sanitizeWidgetCardBg(rec.cardBg);if(cardBg)next.cardBg=cardBg;
        if(rec.surfaceStyle==='glass'||rec.surfaceStyle==='borderless'||rec.surfaceStyle==='flat')next.surfaceStyle=rec.surfaceStyle;
        if(rec.chartTooltipMode==='docked'||rec.chartTooltipMode==='floating'||rec.chartTooltipMode==='corner'||rec.chartTooltipMode==='smart')next.chartTooltipMode=rec.chartTooltipMode;
        Object.assign(next,widgetInstanceOptions(rec,id));
        out.push(next);
      }
      return out;
    };
    const sObj = rawScope as Record<string, unknown>;
    result[scope] = migrateIslandClock({
      left: cleanList(sObj.left),
      right: cleanList(sObj.right),
      ...(sObj.clockPlacementVersion===1?{clockPlacementVersion:1 as const}:{}),
      ...(Array.isArray(sObj.center)?{center:normalizeIslandCenterItems(sObj.center,scope,seen,(entry,id)=>({id,slot:entry.slot==='sticky'?'sticky':'top',...widgetInstanceOptions(entry,id),...(typeof entry.customTitle==='string'?{customTitle:entry.customTitle.trim().slice(0,40)}:{}),...(sanitizeWidgetCardBg(entry.cardBg)?{cardBg:sanitizeWidgetCardBg(entry.cardBg)}:{}),...(sanitizeWidgetVisibility(entry.visibility)?{visibility:sanitizeWidgetVisibility(entry.visibility)}:{}),...(typeof entry.collapseAfter==='number'&&Number.isFinite(entry.collapseAfter)?{collapseAfter:Math.max(1,Math.min(50,Math.round(entry.collapseAfter)))}:{}),...(entry.defaultCollapsed===true?{defaultCollapsed:true}:{}),...(entry.surfaceStyle==='glass'||entry.surfaceStyle==='borderless'||entry.surfaceStyle==='flat'?{surfaceStyle:entry.surfaceStyle}:{}),...(entry.chartTooltipMode==='docked'||entry.chartTooltipMode==='floating'||entry.chartTooltipMode==='corner'||entry.chartTooltipMode==='smart'?{chartTooltipMode:entry.chartTooltipMode}:{})}))}:{}),
    },legacy);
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
