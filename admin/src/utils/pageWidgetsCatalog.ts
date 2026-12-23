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
  | 'categories'
  | 'series'
  | 'tags'
  | 'stats'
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
  | 'dash-today';

export interface PageWidgetItem {
  id: PageWidgetId;
  slot: 'top' | 'sticky';
  collapseAfter?: number;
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
    desc: '站点仪表盘独立三栏页面，支持编排运行状态、内容概览、今日流量及通用组件',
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
    id: 'toc',
    name: '文章目录 (TOC)',
    desc: '支持 6 级折叠大纲与阅读进度指示条，仅在文章详情页生效',
    category: 'post',
    categoryLabel: '文章页专属',
    iconKey: 'list',
    onlyScopes: ['post'],
  },

  // ==================== 友人账专属组件 ====================
  {
    id: 'friend-site-card',
    name: '本站友链名片',
    desc: '展示本站头像/名称/简介/URL/RSS，支持文本、YAML、JSON 三格式一键复制',
    category: 'friends',
    categoryLabel: '友人账专属',
    iconKey: 'id-card',
    onlyScopes: ['friends'],
  },
  {
    id: 'friend-rules',
    name: '友链申请须知',
    desc: '可折叠的互链要求与 RSS 自动收录说明，引导访客规范提交申请',
    category: 'friends',
    categoryLabel: '友人账专属',
    iconKey: 'book-open',
    onlyScopes: ['friends'],
  },
  {
    id: 'friend-stats',
    name: '友人账概览与漫游',
    desc: '统计好友数、RSS 订阅数与友圈文章数，内置「随机漫游友站」和「前往朋友圈」按钮',
    category: 'friends',
    categoryLabel: '友人账专属',
    iconKey: 'compass',
    onlyScopes: ['friends'],
  },
  {
    id: 'friend-rss-mini',
    name: '友圈最新动态速览',
    desc: '滚动展示最新 8 篇友链 RSS 聚合文章，点击直达原文或进入完整朋友圈',
    category: 'friends',
    categoryLabel: '友人账专属',
    iconKey: 'rss',
    onlyScopes: ['friends'],
  },
  {
    id: 'friend-status',
    name: '申请进度查询',
    desc: '访客输入提交过的站点地址即可实时查看「待审核 / 已批准 / 已拒绝」及站长备注',
    category: 'friends',
    categoryLabel: '友人账专属',
    iconKey: 'search',
    onlyScopes: ['friends'],
  },
  {
    id: 'friend-tags',
    name: '友链标签云',
    desc: '汇总友链标签，点击任意标签与中栏友链列表联动过滤',
    category: 'friends',
    categoryLabel: '友人账专属',
    iconKey: 'tags',
    onlyScopes: ['friends'],
  },

  // ==================== 朋友圈专属组件 ====================
  {
    id: 'circle-stats',
    name: '友圈数据概览',
    desc: '2x2 指标卡展示收录文章、订阅友链、近 7 日更新、友人总数及最近抓取时间',
    category: 'circle',
    categoryLabel: '朋友圈专属',
    iconKey: 'pie-chart',
    onlyScopes: ['circle'],
  },
  {
    id: 'circle-sources',
    name: '按好友筛选',
    desc: '列出本站主理人与全部已订阅友链及篇数，点击实时过滤中栏朋友圈文章',
    category: 'circle',
    categoryLabel: '朋友圈专属',
    iconKey: 'users',
    onlyScopes: ['circle'],
  },
  {
    id: 'circle-rank',
    name: '近期活跃博主榜',
    desc: '按最近发文时间排行展示活跃好友，带金银铜名次徽章并支持点击筛选',
    category: 'circle',
    categoryLabel: '朋友圈专属',
    iconKey: 'flame',
    onlyScopes: ['circle'],
  },
  {
    id: 'circle-unsub',
    name: 'RSS 收录说明与入口',
    desc: '说明自动探测机制、展示待配置 RSS 的友链列表并提供快速申请加入按钮',
    category: 'circle',
    categoryLabel: '朋友圈专属',
    iconKey: 'radio',
    onlyScopes: ['circle'],
  },

  // ==================== 音乐馆专属组件 ====================
  {
    id: 'music-overview',
    name: '音乐概览统计',
    desc: '展示公开歌单数、曲目总数、累计播放次数与收藏数 4 宫格概览',
    category: 'music',
    categoryLabel: '音乐馆专属',
    iconKey: 'disc',
    onlyScopes: ['music'],
  },
  {
    id: 'music-player',
    name: '黑胶唱片机',
    desc: 'WitchCat 风格旋转黑胶唱盘、金属唱臂、自定义细进度条与切歌控制面板',
    category: 'music',
    categoryLabel: '音乐馆专属',
    iconKey: 'play-circle',
    onlyScopes: ['music'],
  },
  {
    id: 'music-categories',
    name: '音乐分类分布',
    desc: '按流行、ACG、摇滚、电子等流派展示曲目占比进度条',
    category: 'music',
    categoryLabel: '音乐馆专属',
    iconKey: 'bar-chart',
    onlyScopes: ['music'],
  },
  {
    id: 'music-playlists',
    name: '歌单速览切换',
    desc: '紧凑展示所有歌单封面与曲数，点击即可在中栏切换当前歌单',
    category: 'music',
    categoryLabel: '音乐馆专属',
    iconKey: 'list-music',
    onlyScopes: ['music'],
  },
  {
    id: 'music-recent',
    name: '最近歌曲速播',
    desc: '展示精选/最近 5 首歌曲，点击直接切歌播放',
    category: 'music',
    categoryLabel: '音乐馆专属',
    iconKey: 'clock',
    onlyScopes: ['music'],
  },

  // ==================== 技能展示专属组件 ====================
  {
    id: 'skill-summary',
    name: '技能统计双卡',
    desc: '高亮展示总技能数量与平均学习经验（年）两项核心指标',
    category: 'skills',
    categoryLabel: '技能页专属',
    iconKey: 'brain',
    onlyScopes: ['skills'],
  },
  {
    id: 'skill-levels',
    name: '熟练度等级分布',
    desc: '按专家、高级、中级、初级展示各项技能熟练度分布进度条',
    category: 'skills',
    categoryLabel: '技能页专属',
    iconKey: 'award',
    onlyScopes: ['skills'],
  },
  {
    id: 'skill-learning',
    name: '学习概览卡',
    desc: '汇总累计学习总天数以及持续投入时间最长的王牌技能',
    category: 'skills',
    categoryLabel: '技能页专属',
    iconKey: 'calendar',
    onlyScopes: ['skills'],
  },
  {
    id: 'skill-categories',
    name: '技能分类快捷导航',
    desc: '展示后端、前端、数据库、开发工具等分类计数，点击直接展开对应脑图分支',
    category: 'skills',
    categoryLabel: '技能页专属',
    iconKey: 'layers',
    onlyScopes: ['skills'],
  },
  {
    id: 'skill-projects',
    name: '项目关联环形图',
    desc: '可视化展示技能与公开项目的覆盖率环形图及关联项目总数',
    category: 'skills',
    categoryLabel: '技能页专属',
    iconKey: 'git-branch',
    onlyScopes: ['skills'],
  },

  // ==================== 站点仪表盘专属组件 ====================
  {
    id: 'dash-status',
    name: '站点运行状态',
    desc: '展示服务在线状态、自启动累计运行时长以及公开文章与动态数量',
    category: 'dashboard',
    categoryLabel: '仪表盘专属',
    iconKey: 'activity',
    onlyScopes: ['dashboard'],
  },
  {
    id: 'dash-content',
    name: '内容数量概览',
    desc: '汇总文章、相册、照片与动态/日记 4 类内容资产计数',
    category: 'dashboard',
    categoryLabel: '仪表盘专属',
    iconKey: 'database',
    onlyScopes: ['dashboard'],
  },
  {
    id: 'dash-today',
    name: '今日流量速览',
    desc: '实时展示站点今日请求量与今日独立访客数',
    category: 'dashboard',
    categoryLabel: '仪表盘专属',
    iconKey: 'trending-up',
    onlyScopes: ['dashboard'],
  },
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
    left: [
      { id: 'profile', slot: 'top' },
      { id: 'dash-status', slot: 'top' },
    ],
    right: [
      { id: 'dash-content', slot: 'top' },
      { id: 'dash-today', slot: 'top' },
    ],
  },
};

export function clonePageWidgets(src: PageWidgetsConfig = DEFAULT_PAGE_WIDGETS): PageWidgetsConfig {
  const out = {} as PageWidgetsConfig;
  for (const meta of PAGE_SCOPE_LIST) {
    const scope = meta.key;
    out[scope] = {
      left: (src[scope]?.left || []).map((item) => ({ ...item })),
      right: (src[scope]?.right || []).map((item) => ({ ...item })),
    };
  }
  return out;
}

export function getAvailableWidgetsForScope(scope: PageWidgetScope): WidgetCatalogEntry[] {
  return WIDGET_CATALOG.filter((entry) => {
    if (!entry.onlyScopes) return true;
    return entry.onlyScopes.includes(scope);
  });
}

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
        if (!id || !allowed.has(id) || seen.has(id)) continue;
        seen.add(id);
        const next: PageWidgetItem = {
          id,
          slot: rec.slot === 'sticky' ? 'sticky' : 'top',
        };
        if (typeof rec.collapseAfter === 'number' && Number.isFinite(rec.collapseAfter)) {
          next.collapseAfter = Math.max(1, Math.min(50, Math.round(rec.collapseAfter)));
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
