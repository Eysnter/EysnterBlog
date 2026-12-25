export interface SidebarWidgetConfig {
  type:
    | 'profile'
    | 'music'
    | 'announcement'
    | 'categories'
    | 'series'
    | 'tags'
    | 'stats'
    | 'visit-stats'
    | 'calendar'
    | 'toc';
  enable: boolean;
  column: 'primary' | 'secondary';
  slot: 'top' | 'sticky';
  collapseAfter?: number;
}

export interface AppearanceSettings {
  version: number;
  theme: {
    hue: number;
    style: string;
    spec: '2021' | '2025';
    defaultMode: 'light' | 'dark' | 'auto';
    fixedHue: boolean;
    wallpaperMode: 'banner' | 'fullscreen' | 'overlay' | 'none';
    textureEnable: boolean;
    texturePreset: 'none' | 'starlight' | 'cyber-dots' | 'topography' | 'geometric' | 'sakura';
    textureOpacity: number;
    textureMotion: boolean;
  };
  banner: {
    desktopImages: string[];
    mobileImages: string[];
    position: 'top' | 'center' | 'bottom';
    dimEnable: boolean;
    dimOpacity: number;
    wavesEnable: boolean;
    homeTextEnable: boolean;
    homeTitle: string;
    homeSubtitles: string[];
    typewriterEnable: boolean;
    typewriterSpeed: number;
    carouselEnable: boolean;
    carouselInterval: number;
    carouselAnimation: 'ken-burns' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'none';
  };
  layout: {
    pageWidthSingle: number;
    pageWidthDual: number;
    articleMaxWidth: number;
    topAppBarAlign: 'left' | 'center';
    progressStyle: 'dual' | 'single' | 'none';
    pageSize: number;
    listMode: 'list' | 'grid';
    coverPosition: 'left' | 'right';
    cardWidth: 'compact' | 'regular' | 'relaxed';
    globalCoverDisplay: 'follow' | 'hide' | 'show';
    cardRadius: 'sharp' | 'standard' | 'rounded' | 'pill';
  };
  sidebar: {
    enable: boolean;
    arrangement: 'single' | 'dual';
    side: 'left' | 'right';
    widgets: SidebarWidgetConfig[];
  };
  fonts: {
    cjkPreset: string;
    cjkCustomName: string;
    cjkCustomUrl: string;
    latinPreset: string;
    latinCustomName: string;
    latinCustomUrl: string;
    monoPreset: string;
    monoCustomName: string;
    monoCustomUrl: string;
    baseFontSize: number;
    articleLineHeight: number;
    codeFontSize: number;
  };
  article: {
    codeLightTheme: string;
    codeDarkTheme: string;
    showLineNumbers: boolean;
    lastUpdatedEnable: boolean;
    lastUpdatedMinDays: number;
    discoveryEnable: boolean;
    relatedCount: number;
    randomCount: number;
    shareEnable: boolean;
    licenseEnable: boolean;
    licenseName: string;
    licenseUrl: string;
  };
  extras: {
    siteStartDate: string;
    fabEnable: boolean;
    fabAlign: 'end' | 'start';
    fabSize: 'small' | 'medium';
    contextMenuEnable: boolean;
    footerCustomHtml: string;
    visitorPanel: {
      colorStyle: boolean;
      colorSpec: boolean;
      wallpaperMode: boolean;
      layoutMode: boolean;
      reduceMotion: boolean;
      texture: boolean;
    };
    customCss: string;
  };
}

export const DEFAULT_SETTINGS: AppearanceSettings = {
  version: 1,
  theme: {
    hue: 315,
    style: 'tonalSpot',
    spec: '2025',
    defaultMode: 'auto',
    fixedHue: false,
    wallpaperMode: 'banner',
    textureEnable: true,
    texturePreset: 'starlight',
    textureOpacity: 0.12,
    textureMotion: true,
  },
  banner: {
    desktopImages: [],
    mobileImages: [],
    position: 'center',
    dimEnable: true,
    dimOpacity: 0.24,
    wavesEnable: true,
    homeTextEnable: true,
    homeTitle: '',
    homeSubtitles: [],
    typewriterEnable: true,
    typewriterSpeed: 100,
    carouselEnable: true,
    carouselInterval: 6000,
    carouselAnimation: 'ken-burns',
  },
  layout: {
    pageWidthSingle: 85,
    pageWidthDual: 96,
    articleMaxWidth: 820,
    topAppBarAlign: 'center',
    progressStyle: 'dual',
    pageSize: 8,
    listMode: 'list',
    coverPosition: 'right',
    cardWidth: 'regular',
    globalCoverDisplay: 'follow',
    cardRadius: 'standard',
  },
  sidebar: {
    enable: true,
    arrangement: 'dual',
    side: 'left',
    widgets: [
      { type: 'profile', enable: true, column: 'primary', slot: 'top' },
      { type: 'music', enable: true, column: 'primary', slot: 'top' },
      { type: 'announcement', enable: true, column: 'primary', slot: 'top' },
      { type: 'categories', enable: true, column: 'primary', slot: 'sticky', collapseAfter: 5 },
      { type: 'series', enable: true, column: 'primary', slot: 'sticky', collapseAfter: 5 },
      { type: 'tags', enable: true, column: 'primary', slot: 'sticky', collapseAfter: 6 },
      { type: 'stats', enable: true, column: 'secondary', slot: 'top' },
      { type: 'calendar', enable: true, column: 'secondary', slot: 'top' },
      { type: 'toc', enable: true, column: 'secondary', slot: 'sticky' },
    ],
  },
  fonts: {
    cjkPreset: 'default',
    cjkCustomName: '',
    cjkCustomUrl: '',
    latinPreset: 'default',
    latinCustomName: '',
    latinCustomUrl: '',
    monoPreset: 'default',
    monoCustomName: '',
    monoCustomUrl: '',
    baseFontSize: 16,
    articleLineHeight: 1.75,
    codeFontSize: 14,
  },
  article: {
    codeLightTheme: 'github-light',
    codeDarkTheme: 'github-dark',
    showLineNumbers: true,
    lastUpdatedEnable: true,
    lastUpdatedMinDays: 180,
    discoveryEnable: true,
    relatedCount: 4,
    randomCount: 4,
    shareEnable: true,
    licenseEnable: true,
    licenseName: 'CC BY-NC-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  },
  extras: {
    siteStartDate: '2025-03-20',
    fabEnable: true,
    fabAlign: 'end',
    fabSize: 'medium',
    contextMenuEnable: true,
    footerCustomHtml: '',
    visitorPanel: {
      colorStyle: true,
      colorSpec: true,
      wallpaperMode: true,
      layoutMode: true,
      reduceMotion: true,
      texture: true,
    },
    customCss: '',
  },
};

export const HUE_PRESETS = [
  { label: '樱粉紫', hue: 315 },
  { label: '梦幻紫', hue: 262 },
  { label: '海盐蓝', hue: 225 },
  { label: '薄荷青', hue: 175 },
  { label: '森野绿', hue: 135 },
  { label: '暖杏橙', hue: 35 },
  { label: '蔷薇红', hue: 350 },
];

export const M3_STYLES = [
  { value: 'tonalSpot', label: '柔和协调', desc: 'Tonal Spot（默认）' },
  { value: 'vibrant', label: '鲜艳活力', desc: 'Vibrant' },
  { value: 'expressive', label: '表现力撞色', desc: 'Expressive' },
  { value: 'content', label: '内容忠实', desc: 'Content' },
  { value: 'fidelity', label: '高保真主色', desc: 'Fidelity' },
  { value: 'rainbow', label: '彩虹多彩', desc: 'Rainbow' },
  { value: 'fruitSalad', label: '果味双拼', desc: 'Fruit Salad' },
  { value: 'neutral', label: '克制中性', desc: 'Neutral' },
  { value: 'monochrome', label: '极简黑白', desc: 'Monochrome' },
];

export const TEXTURE_PRESETS = [
  { value: 'none', label: '无纹理', desc: '纯色底面' },
  { value: 'starlight', label: '星光点点', desc: 'Starlight' },
  { value: 'sakura', label: '樱花飘落', desc: 'Sakura' },
  { value: 'cyber-dots', label: '赛博点阵', desc: 'Cyber Dots' },
  { value: 'topography', label: '等高线', desc: 'Topography' },
  { value: 'geometric', label: '几何网格', desc: 'Geometric' },
];

export const WIDGET_LABELS: Record<SidebarWidgetConfig['type'], { name: string; desc: string; collapsible?: boolean }> = {
  profile: { name: '个人资料卡', desc: '头像、昵称、个性签名与社交图标' },
  music: { name: '侧栏音乐播放器', desc: '歌单播放控制与迷你唱片' },
  announcement: { name: '站点公告', desc: '支持 Markdown 换行的公告卡片' },
  categories: { name: '文章分类', desc: '分类聚合导航列表', collapsible: true },
  series: { name: '系列合集', desc: '文章系列归组列表', collapsible: true },
  tags: { name: '标签云', desc: '热门文章标签胶囊', collapsible: true },
  stats: { name: '站点统计', desc: '文章数、总字数、已运行天数' },
  'visit-stats': { name: '访问统计', desc: '近30日公开访问汇总' },
  calendar: { name: '文章日历', desc: '按月展示文章发布活跃度' },
  toc: { name: '文章目录 (TOC)', desc: '文章详情页吸顶大纲定位' },
};

export const CODE_THEMES_LIGHT = [
  'github-light',
  'one-light',
  'vitesse-light',
  'catppuccin-latte',
  'rose-pine-dawn',
  'solarized-light',
  'min-light',
];

export const CODE_THEMES_DARK = [
  'github-dark',
  'one-dark-pro',
  'vitesse-dark',
  'catppuccin-mocha',
  'tokyo-night',
  'dracula',
  'nord',
  'rose-pine',
  'solarized-dark',
  'min-dark',
];

export interface PreviewFontInfo {
  family: string;
  stylesheet?: string;
  localUrl?: string;
  localFormat?: string;
}

export const PREVIEW_FONT_MAP: Record<string, PreviewFontInfo> = {
  '975maru-sc': {
    family: '"975Maru SC"',
    stylesheet: 'https://fontsapi.zeoseven.com/184/main/result.css',
  },
  'zen-maru-gothic': {
    family: '"Zen Maru Gothic Local"',
    localUrl: '/fonts/ZenMaruGothic-Medium.ttf',
    localFormat: 'truetype',
  },
  hanalei: {
    family: '"Hanalei Local"',
    localUrl: '/fonts/Hanalei.woff2',
    localFormat: 'woff2',
  },
  'zcool-kuaile': {
    family: '"ZCOOL KuaiLe"',
    stylesheet: 'https://fonts.loli.net/css2?family=ZCOOL+KuaiLe&display=swap',
  },
  'misans-normal': {
    family: '"MiSans"',
    stylesheet: 'https://unpkg.com/misans@4.1.0/lib/Normal/MiSans-Normal.min.css',
  },
  'misans-regular': {
    family: '"MiSans"',
    stylesheet: 'https://unpkg.com/misans@4.1.0/lib/Normal/MiSans-Regular.min.css',
  },
  'misans-semibold': {
    family: '"MiSans"',
    stylesheet: 'https://unpkg.com/misans@4.1.0/lib/Normal/MiSans-Semibold.min.css',
  },
  'moon-stars-kai': {
    family: '"MoonStarsKaiT Bold", "MoonStarsKai"',
    stylesheet: 'https://cn-font.claude-code-best.win/packages/moon-stars-kai/dist/MoonStarsKaiT-Bold/result.css',
  },
  'lxgw-wenkai': {
    family: '"LXGW WenKai Screen", "LXGW WenKai"',
    stylesheet: 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.min.css',
  },
  'noto-sans-sc': {
    family: '"Noto Sans SC"',
    stylesheet: 'https://fonts.loli.net/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap',
  },
  'noto-serif-sc': {
    family: '"Noto Serif SC"',
    stylesheet: 'https://fonts.loli.net/css2?family=Noto+Serif+SC:wght@400;600;700&display=swap',
  },
  inter: {
    family: '"Inter"',
    stylesheet: 'https://fonts.loli.net/css2?family=Inter:wght@400;500;600;700&display=swap',
  },
  outfit: {
    family: '"Outfit"',
    stylesheet: 'https://fonts.loli.net/css2?family=Outfit:wght@400;500;600;700&display=swap',
  },
  'plus-jakarta-sans': {
    family: '"Plus Jakarta Sans"',
    stylesheet: 'https://fonts.loli.net/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
  },
  'jetbrains-mono': {
    family: '"JetBrains Mono"',
    stylesheet: 'https://fonts.loli.net/css2?family=JetBrains+Mono:wght@400;500;600&display=swap',
  },
  'fira-code': {
    family: '"Fira Code"',
    stylesheet: 'https://fonts.loli.net/css2?family=Fira+Code:wght@400;500;600&display=swap',
  },
};

export function mergeWithDefaults(raw: Partial<AppearanceSettings> | null | undefined): AppearanceSettings {
  const s = raw || {};
  const widgets = Array.isArray(s.sidebar?.widgets) && s.sidebar!.widgets.length > 0
    ? s.sidebar!.widgets
    : DEFAULT_SETTINGS.sidebar.widgets;
  const seen = new Set(widgets.map((w) => w.type));
  const fullWidgets = [
    ...widgets,
    ...DEFAULT_SETTINGS.sidebar.widgets.filter((d) => !seen.has(d.type)),
  ];
  return {
    version: s.version ?? 1,
    theme: { ...DEFAULT_SETTINGS.theme, ...(s.theme || {}) },
    banner: {
      ...DEFAULT_SETTINGS.banner,
      ...(s.banner || {}),
      desktopImages: Array.isArray(s.banner?.desktopImages) ? s.banner!.desktopImages : [],
      mobileImages: Array.isArray(s.banner?.mobileImages) ? s.banner!.mobileImages : [],
      homeSubtitles: Array.isArray(s.banner?.homeSubtitles) ? s.banner!.homeSubtitles : [],
    },
    layout: { ...DEFAULT_SETTINGS.layout, ...(s.layout || {}), listMode: ["grid", "grid-2", "grid-3"].includes(String(s.layout?.listMode)) ? "grid" : "list" },
    sidebar: {
      ...DEFAULT_SETTINGS.sidebar,
      ...(s.sidebar || {}),
      widgets: fullWidgets,
    },
    fonts: { ...DEFAULT_SETTINGS.fonts, ...(s.fonts || {}) },
    article: { ...DEFAULT_SETTINGS.article, ...(s.article || {}) },
    extras: {
      ...DEFAULT_SETTINGS.extras,
      ...(s.extras || {}),
      visitorPanel: {
        ...DEFAULT_SETTINGS.extras.visitorPanel,
        ...(s.extras?.visitorPanel || {}),
      },
    },
  };
}

export interface SectionProps {
  settings: AppearanceSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppearanceSettings>>;
}

export interface AssetProps extends SectionProps {
  uploadingKey: string | null;
  uploadAsset: (file: File, kind: "banner" | "font", key: string, onDone: (url: string) => void) => Promise<void>;
}
