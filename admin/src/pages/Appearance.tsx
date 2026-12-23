import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  Palette,
  Layout as LayoutIcon,
  PanelLeft,
  Blocks,
  Type,
  FileCode2,
  Sliders,
  FolderCog,
  Save,
  RotateCcw,
  Download,
  Upload,
  Plus,
  Trash2,
  Loader2,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ListTree,
  Undo2,
} from 'lucide-react';
import { getAuthToken } from '../config/api';
import { useToast } from '../components/useToast';
import PageWidgetsManager from '../components/PageWidgetsManager';
import {
  DEFAULT_PAGE_WIDGETS,
  clonePageWidgets,
  normalizeAdminPageWidgets,
  WIDGET_CATALOG_MAP,
  type PageWidgetId,
  type PageWidgetScope,
  type PageWidgetsConfig,
} from '../utils/pageWidgetsCatalog';
import { previewAdminCursor, normalizeCursorSize, normalizeCursorPreset } from '../utils/adminCursor';
import './Appearance.css';

type TabKey = 'theme' | 'layout' | 'widgets' | 'article' | 'manage';

function resolveTabKey(raw: string | null): TabKey {
  if (raw === 'sidebar') return 'layout';
  if (raw === 'fonts') return 'article';
  if (raw === 'extras') return 'manage';
  if (raw === 'theme' || raw === 'layout' || raw === 'widgets' || raw === 'article' || raw === 'manage') {
    return raw;
  }
  return 'theme';
}
type CardHoverStyle = 'shirone' | 'witchcat' | 'glow' | 'scale' | 'none';
type CoverStyle = 'inset' | 'full-height';
type CoverHoverTrigger = 'card' | 'image-only' | 'none';
type CoverCategoryBadgeMode = 'off' | 'cover-only' | 'all';
type GlobalCardBorderHover = 'none' | 'subtle' | 'vivid';
type CardTextHoverStyle = 'shirone' | 'independent';
type CardMetaStyle = 'shirone' | 'bottom-text' | 'top-text';
type BrandIconMode = 'accent' | 'avatar' | 'custom' | 'none';
type ProfileCardStyle = 'shirone' | 'witchcat' | 'reference' | 'minimal';
type TagChipStyle = 'shirone' | 'tinted' | 'outlined';
type TagSortMode = 'shirone' | 'alpha' | 'smart-pack' | 'count';
type TocStyle = 'tree' | 'shirone';
type TocBadgeStyle = 'layered' | 'number' | 'dot' | 'minimal';
type TocDefaultExpand = 'all' | 'first' | 'collapsed';
type TocIndicatorMode = 'merged' | 'single';
type CursorPreset =
  | 'default'
  | 'doll-classic'
  | 'doll-angel'
  | 'doll-sakura'
  | 'chunyun'
  | 'custom';
type RightClickMode = 'custom' | 'block' | 'native';
type MascotModel = 'langcore';

interface SocialLinkConfig {
  name: string;
  icon: string;
  url: string;
}

interface SidebarWidgetConfig {
  type:
    | 'profile'
    | 'music'
    | 'announcement'
    | 'categories'
    | 'series'
    | 'tags'
    | 'stats'
    | 'calendar'
    | 'toc';
  enable: boolean;
  column: 'primary' | 'secondary';
  slot: 'top' | 'sticky';
  showOnPost: boolean;
  collapseAfter?: number;
}

interface AppearanceSettings {
  version: number;
  theme: {
    hue: number;
    style: string;
    spec: '2021' | '2025';
    defaultMode: 'light' | 'dark' | 'auto';
    fixedHue: boolean;
    wallpaperMode: 'banner' | 'none';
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
    sidebarWidth: number;
    articleMaxWidth: number;
    topAppBarAlign: 'left' | 'center';
    progressStyle: 'dual' | 'single' | 'none';
    pageSize: number;
    listMode: 'list' | 'grid';
    coverPosition: 'left' | 'right';
    cardWidth: 'compact' | 'regular' | 'relaxed';
    globalCoverDisplay: 'follow' | 'hide' | 'show';
    cardRadius: 'sharp' | 'standard' | 'rounded' | 'pill';
    cardHoverStyle: CardHoverStyle;
    coverStyle: CoverStyle;
    coverHoverTrigger: CoverHoverTrigger;
    showCoverCategoryBadge: boolean;
    coverCategoryBadgeMode: CoverCategoryBadgeMode;
    globalCardBorderHover: GlobalCardBorderHover;
    cardTextHoverStyle: CardTextHoverStyle;
    cardMetaStyle: CardMetaStyle;
    showTitleAccentBar: boolean;
    brandIconMode: BrandIconMode;
    brandCustomIcon: string;
  };
  sidebar: {
    enable: boolean;
    arrangement: 'single' | 'dual';
    side: 'left' | 'right';
    profileCardStyle: ProfileCardStyle;
    tagChipStyle: TagChipStyle;
    tagSortMode: TagSortMode;
    announcementClosable: boolean;
    socialLinks: SocialLinkConfig[];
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
    headingPreset: string;
    headingWeight: number;
    cardTitleSize: number;
    baseFontSize: number;
    articleLineHeight: number;
    codeFontSize: number;
  };
  article: {
    entranceMotion: 'float' | 'none';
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
    tocStyle: TocStyle;
    tocDepth: number;
    tocBadgeStyle: TocBadgeStyle;
    tocDefaultExpand: TocDefaultExpand;
    tocIndicatorMode: TocIndicatorMode;
    tocAutoExpand: boolean;
    tocShowToolbar: boolean;
  };
  extras: {
    siteStartDate: string;
    fabEnable: boolean;
    fabAlign: 'end' | 'start';
    fabSize: 'small' | 'medium';
    contextMenuEnable: boolean;
    rightClickMode: RightClickMode;
    cursorPreset: CursorPreset;
    cursorCustomUrl: string;
    cursorSize: number;
    mascot: {
      enable: boolean;
      model: MascotModel;
      position: 'bottom-left' | 'bottom-right';
      size: 'small' | 'medium' | 'large';
      hideOnMobile: boolean;
      greeting: string;
    };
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
  pageWidgets: PageWidgetsConfig;
  /** 后台管理界面样式（由「系统 → 后台样式」维护，保存博客外观时原样透传保留） */
  adminUi?: Record<string, unknown>;
}

const DEFAULT_SETTINGS: AppearanceSettings = {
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
    sidebarWidth: 17.5,
    articleMaxWidth: 820,
    topAppBarAlign: 'center',
    progressStyle: 'dual',
    pageSize: 8,
    listMode: 'list',
    coverPosition: 'right',
    cardWidth: 'regular',
    globalCoverDisplay: 'follow',
    cardRadius: 'standard',
    cardHoverStyle: 'shirone',
    coverStyle: 'inset',
    coverHoverTrigger: 'card',
    showCoverCategoryBadge: false,
    coverCategoryBadgeMode: 'off',
    globalCardBorderHover: 'none',
    cardTextHoverStyle: 'independent',
    cardMetaStyle: 'shirone',
    showTitleAccentBar: true,
    brandIconMode: 'accent',
    brandCustomIcon: '',
  },
  sidebar: {
    enable: true,
    arrangement: 'dual',
    side: 'left',
    profileCardStyle: 'shirone',
    tagChipStyle: 'shirone',
    tagSortMode: 'shirone',
    announcementClosable: false,
    socialLinks: [
      { name: 'Bilibili', icon: 'fa7-brands:bilibili', url: 'https://space.bilibili.com' },
      { name: 'Pixiv', icon: 'fa7-brands:pixiv', url: 'https://www.pixiv.net' },
      { name: 'GitHub', icon: 'fa7-brands:github', url: 'https://github.com/Eysnter' },
      { name: 'Twitter', icon: 'fa7-brands:twitter', url: 'https://x.com' },
    ],
    widgets: [
      { type: 'profile', enable: true, column: 'primary', slot: 'top', showOnPost: true },
      { type: 'music', enable: true, column: 'primary', slot: 'top', showOnPost: true },
      { type: 'announcement', enable: true, column: 'primary', slot: 'top', showOnPost: false },
      { type: 'categories', enable: true, column: 'primary', slot: 'sticky', showOnPost: true, collapseAfter: 5 },
      { type: 'series', enable: true, column: 'primary', slot: 'sticky', showOnPost: true, collapseAfter: 5 },
      { type: 'tags', enable: true, column: 'primary', slot: 'sticky', showOnPost: true, collapseAfter: 6 },
      { type: 'stats', enable: true, column: 'secondary', slot: 'top', showOnPost: false },
      { type: 'calendar', enable: true, column: 'secondary', slot: 'top', showOnPost: true },
      { type: 'toc', enable: true, column: 'secondary', slot: 'sticky', showOnPost: true },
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
    headingPreset: 'inherit',
    headingWeight: 600,
    cardTitleSize: 22,
    baseFontSize: 16,
    articleLineHeight: 1.75,
    codeFontSize: 14,
  },
  article: {
    entranceMotion: 'float',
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
    tocStyle: 'tree',
    tocDepth: 4,
    tocBadgeStyle: 'layered',
    tocDefaultExpand: 'all',
    tocIndicatorMode: 'merged',
    tocAutoExpand: true,
    tocShowToolbar: true,
  },
  extras: {
    siteStartDate: '2025-03-20',
    fabEnable: true,
    fabAlign: 'end',
    fabSize: 'medium',
    contextMenuEnable: true,
    rightClickMode: 'custom',
    cursorPreset: 'chunyun',
    cursorCustomUrl: '',
    cursorSize: 32,
    mascot: {
      enable: true,
      model: 'langcore',
      position: 'bottom-left',
      size: 'medium',
      hideOnMobile: true,
      greeting: '你好呀！欢迎来到 Eysnter 的博客 ✨',
    },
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
  pageWidgets: clonePageWidgets(DEFAULT_PAGE_WIDGETS),
};

const SECTION_META: Record<TabKey, { title: string; subtitle: string }> = {
  theme: {
    title: '主题与背景',
    subtitle: '配色方案、背景纹理与横幅壁纸',
  },
  layout: {
    title: '布局与卡片',
    subtitle: '页宽、侧栏布局与文章卡片动效',
  },
  widgets: {
    title: '页面组件',
    subtitle: '按页面编排左右侧栏小组件，并调整组件设置',
  },
  article: {
    title: '字体与文章',
    subtitle: '字体排版、文章目录、代码块与文末配置',
  },
  manage: {
    title: '高级与配置',
    subtitle: '建站信息、桌面交互、备份与缓存推送',
  },
};

const HUE_PRESETS = [
  { label: '樱粉紫', hue: 315 },
  { label: '梦幻紫', hue: 262 },
  { label: '海盐蓝', hue: 225 },
  { label: '薄荷青', hue: 175 },
  { label: '森野绿', hue: 135 },
  { label: '暖杏橙', hue: 35 },
  { label: '蔷薇红', hue: 350 },
];

const M3_STYLES = [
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

const TEXTURE_PRESETS = [
  { value: 'none', label: '无纹理', desc: '纯色底面' },
  { value: 'starlight', label: '星光点点', desc: 'Starlight' },
  { value: 'sakura', label: '樱花飘落', desc: 'Sakura' },
  { value: 'cyber-dots', label: '赛博点阵', desc: 'Cyber Dots' },
  { value: 'topography', label: '等高线', desc: 'Topography' },
  { value: 'geometric', label: '几何网格', desc: 'Geometric' },
];

const CARD_HOVER_STYLES: { value: CardHoverStyle; label: string; desc: string }[] = [
  { value: 'shirone', label: '经典联动', desc: '标题变色 + 箭头滑出 + 封面遮罩' },
  { value: 'witchcat', label: '轻盈上浮', desc: '卡片抬升 + 阴影加深 + 封面缩放' },
  { value: 'glow', label: '柔光抬升', desc: '上浮 + 主题色光晕边框' },
  { value: 'scale', label: '微缩放立体', desc: '平滑微放大 + 层次阴影' },
  { value: 'none', label: '极简静止', desc: '关闭位移，仅保留色彩反馈' },
];

const COVER_STYLE_OPTIONS: { value: CoverStyle; label: string; desc: string }[] = [
  { value: 'inset', label: '内缩圆角封面', desc: '四周保留留白与内圆角' },
  { value: 'full-height', label: '全高贴边封面', desc: '贴合卡片边缘与外圆角裁剪' },
];

const COVER_HOVER_TRIGGER_OPTIONS: { value: CoverHoverTrigger; label: string; desc: string }[] = [
  { value: 'image-only', label: '移入图片触发', desc: '悬停文字时静止，移入封面才触发缩放' },
  { value: 'card', label: '悬停整卡触发', desc: '悬停卡片任意位置同步触发封面动效' },
  { value: 'none', label: '封面静止', desc: '关闭封面缩放与遮罩动效' },
];

const COVER_BADGE_MODE_OPTIONS: { value: CoverCategoryBadgeMode; label: string; desc: string }[] = [
  { value: 'off', label: '不显示角标', desc: '保持简洁卡片样式' },
  { value: 'cover-only', label: '有封面时显示', desc: '在封面右上角显示分类胶囊' },
  { value: 'all', label: '全部卡片显示', desc: '所有卡片均显示，无封面按钮自动避让' },
];

const GLOBAL_CARD_BORDER_OPTIONS: { value: GlobalCardBorderHover; label: string; desc: string }[] = [
  { value: 'none', label: '关闭边框高亮', desc: '无边框柔和卡片风格' },
  { value: 'subtle', label: '柔光细框 (1px)', desc: '悬停卡片呈现主题色细边框' },
  { value: 'vivid', label: '鲜明亮框 (2px)', desc: '悬停卡片呈现主题色粗亮框与微光晕' },
];

const CARD_TEXT_HOVER_OPTIONS: { value: CardTextHoverStyle; label: string; desc: string }[] = [
  { value: 'independent', label: '文字独立高亮', desc: '移入标题或摘要时各自独立高亮响应' },
  { value: 'shirone', label: '整卡同步联动', desc: '移入卡片任意位置时标题统一高亮' },
];

const CARD_META_STYLE_OPTIONS: { value: CardMetaStyle; label: string; desc: string }[] = [
  { value: 'shirone', label: '图标胶囊（标题下）', desc: '日期、分类与字数以图标块显示' },
  { value: 'bottom-text', label: '沉底纯文字', desc: '日期与字数移至底部，呈现低饱和纯文字' },
  { value: 'top-text', label: '标题下纯文字', desc: '位于标题下方，去掉图标方框' },
];

const BRAND_ICON_MODE_OPTIONS: { value: BrandIconMode; label: string; desc: string }[] = [
  { value: 'accent', label: '竖线装饰条', desc: '主题色竖线搭配站点名称' },
  { value: 'avatar', label: '站长圆形头像', desc: '自动复用当前个人资料头像' },
  { value: 'custom', label: '自定义图标', desc: '上传专属 Logo 或填写图片外链' },
  { value: 'none', label: '纯文字标题', desc: '仅显示站点名称' },
];

const PROFILE_CARD_STYLE_OPTIONS: { value: ProfileCardStyle; label: string; desc: string }[] = [
  { value: 'shirone', label: '标准大图卡', desc: '上方大方角头像 + 昵称与社交图标' },
  { value: 'reference', label: '统计大图卡', desc: '全宽头像 + 方圆角社交钮 + 底部统计行' },
  { value: 'witchcat', label: '圆形头像卡', desc: '居中渐变环圆头像 + 柔和社交小钮' },
  { value: 'minimal', label: '极简横向卡', desc: '左头像右简介，节省侧栏高度' },
];

const TAG_CHIP_STYLE_OPTIONS: { value: TagChipStyle; label: string; desc: string }[] = [
  { value: 'shirone', label: '浅灰胶囊', desc: '柔和全圆角胶囊标签' },
  { value: 'tinted', label: '主题色方圆角', desc: '浅主题色底 + 悬停反色高亮' },
  { value: 'outlined', label: '细描边方圆角', desc: '透明底主题色线框 + 悬停填充' },
];

const TAG_SORT_MODE_OPTIONS: { value: TagSortMode; label: string; desc: string }[] = [
  { value: 'shirone', label: '默认折叠排序', desc: '按字母排序，超出后显示查看全部' },
  { value: 'alpha', label: 'A–Z 字典序', desc: '英文在前、中文拼音在后' },
  { value: 'smart-pack', label: '行内智能补位', desc: '短词自动填补每行右侧空缺' },
  { value: 'count', label: '文章数热度', desc: '关联文章最多的标签靠前' },
];

const TOC_STYLE_OPTIONS: { value: TocStyle; label: string; desc: string }[] = [
  {
    value: 'tree',
    label: '多级折叠大纲',
    desc: '支持最多 6 级折叠、引导虚线、滑动高亮与进度条',
  },
  {
    value: 'shirone',
    label: '扁平缩进大纲',
    desc: '轻量扁平缩进列表 + 胶囊高亮条',
  },
];

const TOC_BADGE_STYLE_OPTIONS: { value: TocBadgeStyle; label: string; desc: string }[] = [
  { value: 'layered', label: '6 级递进徽标（原味）', desc: '数字圆章 → 实心点 → 空心圈 → − → • → ✦' },
  { value: 'number', label: '分级序号 (1 / 1.1)', desc: '按章节结构自动生成多级小数编号' },
  { value: 'dot', label: '极简圆点', desc: '顶级实心主色点 + 子级柔和细点' },
  { value: 'minimal', label: '纯文字无徽标', desc: '隐藏所有前导编号与图标，专注标题文字' },
];

const TOC_EXPAND_OPTIONS: { value: TocDefaultExpand; label: string; desc: string }[] = [
  { value: 'all', label: '默认全部展开', desc: '进入文章时完整展示所有层级大纲' },
  { value: 'first', label: '仅展开顶级章节', desc: '只展开一级章节，深层子目录默认收起' },
  { value: 'collapsed', label: '默认全部收起（长文推荐）', desc: '初始最紧凑，随阅读自动展开当前所在章节' },
];

const TOC_INDICATOR_OPTIONS: { value: TocIndicatorMode; label: string; desc: string }[] = [
  { value: 'merged', label: '视口多标题融合条', desc: '覆盖视口内所有可见标题并平滑伸缩' },
  { value: 'single', label: '当前单标题高亮', desc: '仅高亮当前阅读的单条标题' },
];

const CURSOR_PRESET_OPTIONS: {
  value: CursorPreset;
  label: string;
  desc: string;
  preview?: string;
}[] = [
  { value: 'chunyun', label: '小椿芸动态光标', desc: '15 种原始状态 · 138 步动画 · 点击即时试用', preview: '/cursors/chunyun.png' },
  { value: 'doll-sakura', label: '樱粉猫耳娃娃', desc: 'AI 生图樱花猫耳萌娃', preview: '/cursors/doll-sakura.png' },
  { value: 'doll-angel', label: '站长天使萌娃', desc: '白发天使抱企鹅贴纸光标', preview: '/cursors/doll-angel-v2.png' },
  { value: 'doll-classic', label: '元气白猫萌娃', desc: '经典手绘开心猫耳萌娃', preview: '/cursors/doll-classic.png' },
  { value: 'default', label: '系统默认光标', desc: '使用操作系统原生鼠标指针' },
  { value: 'custom', label: '自定义上传光标', desc: '上传透明 PNG/SVG 或填外链' },
];

const RIGHT_CLICK_MODE_OPTIONS: { value: RightClickMode; label: string; desc: string }[] = [
  { value: 'custom', label: '禁用浏览器右键 · 启用博客菜单', desc: '拦截原生右键，弹出博客快捷菜单（默认）' },
  { value: 'block', label: '完全禁用右键', desc: '拦截浏览器原生右键，不弹出任何菜单' },
  { value: 'native', label: '允许浏览器原生右键', desc: '恢复浏览器默认右键菜单（方便审查与复制）' },
];

const MASCOT_MODEL_OPTIONS: { value: MascotModel; label: string; desc: string }[] = [
  { value: 'langcore', label: '语核酱 (Banana WebGL)', desc: '47 层模型，支持视线跟随、眨眼与物理摆动' },
];

const SOCIAL_ICON_OPTIONS: { value: string; label: string }[] = [
  { value: 'fa7-brands:bilibili', label: 'Bilibili' },
  { value: 'fa7-brands:pixiv', label: 'Pixiv' },
  { value: 'fa7-brands:github', label: 'GitHub' },
  { value: 'fa7-brands:twitter', label: 'Twitter' },
  { value: 'fa7-brands:x-twitter', label: 'X (Twitter)' },
  { value: 'fa7-brands:steam', label: 'Steam' },
  { value: 'fa7-brands:qq', label: 'QQ' },
  { value: 'fa7-brands:weixin', label: '微信 WeChat' },
  { value: 'fa7-brands:telegram', label: 'Telegram' },
  { value: 'fa7-brands:discord', label: 'Discord' },
  { value: 'fa7-brands:youtube', label: 'YouTube' },
  { value: 'fa7-brands:weibo', label: '微博 Weibo' },
  { value: 'fa7-brands:zhihu', label: '知乎 Zhihu' },
  { value: 'material-symbols:mail-rounded', label: '电子邮箱 Email' },
  { value: 'material-symbols:rss-feed-rounded', label: 'RSS 订阅' },
];

const CODE_THEMES_LIGHT = [
  'github-light',
  'one-light',
  'vitesse-light',
  'catppuccin-latte',
  'rose-pine-dawn',
  'solarized-light',
  'min-light',
];

const CODE_THEMES_DARK = [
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

interface FontOptionItem {
  value: string;
  label: string;
  tag: string;
  sample: string;
  family: string;
  stylesheet?: string;
  localUrl?: string;
  localFormat?: string;
}

const CJK_FONT_OPTIONS: FontOptionItem[] = [
  {
    value: 'default',
    label: 'Yozai 悠哉圆体',
    tag: '默认',
    sample: '醉后不知天在水，满船清梦压星河',
    family: 'system-ui, sans-serif',
  },
  {
    value: 'cjkfonts-allseto',
    label: 'cjkFonts 全濑体 (Allseto)',
    tag: '本地 + 云端全字库',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"cjkFonts Allseto Local", "cjkFonts 全瀨體", system-ui, sans-serif',
    localUrl: '/fonts/cjkFonts-allseto-v1-11.woff2',
    localFormat: 'woff2',
    stylesheet: 'https://fontsapi.zeoseven.com/200/main/result.css',
  },
  {
    value: '975maru-sc',
    label: '975Maru SC 975 圆体',
    tag: 'my-blog 默认',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"975Maru SC", system-ui, sans-serif',
    stylesheet: 'https://fontsapi.zeoseven.com/184/main/result.css',
  },
  {
    value: 'zen-maru-gothic',
    label: 'Zen Maru Gothic 禅丸圆体',
    tag: '本地极速',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"Zen Maru Gothic Local", system-ui, sans-serif',
    localUrl: '/fonts/ZenMaruGothic-Medium.ttf',
    localFormat: 'truetype',
  },
  {
    value: 'hanalei',
    label: 'Hanalei 花礼体',
    tag: '本地极速',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"Hanalei Local", system-ui, sans-serif',
    localUrl: '/fonts/Hanalei.woff2',
    localFormat: 'woff2',
  },
  {
    value: 'zcool-kuaile',
    label: 'ZCOOL KuaiLe 站酷快乐体',
    tag: 'WitchBlog',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"ZCOOL KuaiLe", system-ui, sans-serif',
    stylesheet: 'https://fonts.loli.net/css2?family=ZCOOL+KuaiLe&display=swap',
  },
  {
    value: 'moon-stars-kai',
    label: 'Moon Stars Kai 星月楷体',
    tag: 'my-blog',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"MoonStarsKaiT Bold", "MoonStarsKai", serif',
    stylesheet: 'https://cn-font.claude-code-best.win/packages/moon-stars-kai/dist/MoonStarsKaiT-Bold/result.css',
  },
  {
    value: 'lxgw-wenkai',
    label: '霞鹜文楷 LXGW WenKai',
    tag: '在线分片',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"LXGW WenKai Screen", "LXGW WenKai", serif',
    stylesheet: 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.min.css',
  },
  {
    value: 'noto-sans-sc',
    label: '思源黑体 Noto Sans SC',
    tag: '在线镜像',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"Noto Sans SC", system-ui, sans-serif',
    stylesheet: 'https://fonts.loli.net/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap',
  },
  {
    value: 'noto-serif-sc',
    label: '思源宋体 Noto Serif SC',
    tag: '在线镜像',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"Noto Serif SC", serif',
    stylesheet: 'https://fonts.loli.net/css2?family=Noto+Serif+SC:wght@400;600;700&display=swap',
  },
  {
    value: 'system',
    label: '系统默认中文字体',
    tag: '零流量',
    sample: '醉后不知天在水，满船清梦压星河',
    family: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif',
  },
  {
    value: 'custom',
    label: '自定义上传 / 外链字体',
    tag: '自定义',
    sample: '支持 .woff2 / .woff / .ttf / .otf',
    family: 'inherit',
  },
];

const LATIN_FONT_OPTIONS: FontOptionItem[] = [
  {
    value: 'default',
    label: 'Outfit',
    tag: '默认',
    sample: 'Eysnter Blog · 0123456789',
    family: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    stylesheet: 'https://fonts.loli.net/css2?family=Outfit:wght@400;500;600;700&display=swap',
  },
  {
    value: 'cjkfonts-allseto',
    label: 'cjkFonts 全濑体 (Allseto)',
    tag: '手写风统一',
    sample: 'Eysnter Blog · 0123456789',
    family: '"cjkFonts Allseto Local", "cjkFonts 全瀨體", ui-sans-serif, sans-serif',
    localUrl: '/fonts/cjkFonts-allseto-v1-11.woff2',
    localFormat: 'woff2',
    stylesheet: 'https://fontsapi.zeoseven.com/200/main/result.css',
  },
  {
    value: 'inter',
    label: 'Inter',
    tag: 'my-blog 推荐',
    sample: 'Eysnter Blog · 0123456789',
    family: '"Inter", ui-sans-serif, system-ui, sans-serif',
    stylesheet: 'https://fonts.loli.net/css2?family=Inter:wght@400;500;600;700&display=swap',
  },
  {
    value: 'zen-maru-gothic',
    label: 'Zen Maru Gothic',
    tag: '本地极速',
    sample: 'Eysnter Blog · 0123456789',
    family: '"Zen Maru Gothic Local", ui-sans-serif, sans-serif',
    localUrl: '/fonts/ZenMaruGothic-Medium.ttf',
    localFormat: 'truetype',
  },
  {
    value: '975maru-sc',
    label: '975Maru SC',
    tag: '圆体统一',
    sample: 'Eysnter Blog · 0123456789',
    family: '"975Maru SC", ui-sans-serif, sans-serif',
    stylesheet: 'https://fontsapi.zeoseven.com/184/main/result.css',
  },
  {
    value: 'plus-jakarta-sans',
    label: 'Plus Jakarta Sans',
    tag: '几何柔和',
    sample: 'Eysnter Blog · 0123456789',
    family: '"Plus Jakarta Sans", ui-sans-serif, sans-serif',
    stylesheet: 'https://fonts.loli.net/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
  },
  {
    value: 'system',
    label: '系统默认无衬线',
    tag: '零流量',
    sample: 'Eysnter Blog · 0123456789',
    family: 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    value: 'custom',
    label: '自定义上传 / 外链字体',
    tag: '自定义',
    sample: '支持 .woff2 / .woff / .ttf / .otf',
    family: 'inherit',
  },
];

const MONO_FONT_OPTIONS: FontOptionItem[] = [
  {
    value: 'default',
    label: 'JetBrains Mono',
    tag: '默认',
    sample: 'const ok = (0 !== 1) && true;',
    family: '"JetBrains Mono", ui-monospace, monospace',
    stylesheet: 'https://fonts.loli.net/css2?family=JetBrains+Mono:wght@400;500;600&display=swap',
  },
  {
    value: 'jetbrains-mono',
    label: 'JetBrains Mono (在线)',
    tag: '编程连字',
    sample: 'const ok = (0 !== 1) && true;',
    family: '"JetBrains Mono", ui-monospace, monospace',
    stylesheet: 'https://fonts.loli.net/css2?family=JetBrains+Mono:wght@400;500;600&display=swap',
  },
  {
    value: 'fira-code',
    label: 'Fira Code',
    tag: '经典等宽',
    sample: 'const ok = (0 !== 1) && true;',
    family: '"Fira Code", ui-monospace, monospace',
    stylesheet: 'https://fonts.loli.net/css2?family=Fira+Code:wght@400;500;600&display=swap',
  },
  {
    value: 'system',
    label: '系统等宽字体',
    tag: 'Consolas',
    sample: 'const ok = (0 !== 1) && true;',
    family: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  },
  {
    value: 'custom',
    label: '自定义上传 / 外链字体',
    tag: '自定义',
    sample: '支持 .woff2 / .woff / .ttf / .otf',
    family: 'ui-monospace, monospace',
  },
];

const ALL_FONT_OPTIONS = [...CJK_FONT_OPTIONS, ...LATIN_FONT_OPTIONS, ...MONO_FONT_OPTIONS];

function mergeWithDefaults(raw: Partial<AppearanceSettings> | null | undefined): AppearanceSettings {
  const s = raw || {};
  const rawWidgets = Array.isArray(s.sidebar?.widgets) && s.sidebar!.widgets.length > 0
    ? s.sidebar!.widgets
    : DEFAULT_SETTINGS.sidebar.widgets;
  const defaultWidgetMap = new Map(DEFAULT_SETTINGS.sidebar.widgets.map((d) => [d.type, d]));
  const widgets = rawWidgets.map((w) => {
    const def = defaultWidgetMap.get(w.type);
    return {
      ...(def || {}),
      ...w,
      showOnPost: typeof w.showOnPost === 'boolean' ? w.showOnPost : (def?.showOnPost ?? true),
    } as SidebarWidgetConfig;
  });
  const seen = new Set(widgets.map((w) => w.type));
  const fullWidgets = [
    ...widgets,
    ...DEFAULT_SETTINGS.sidebar.widgets.filter((d) => !seen.has(d.type)),
  ];
  const mergedFonts = { ...DEFAULT_SETTINGS.fonts, ...(s.fonts || {}) };
  // 清理已移除的 MiSans 预设，自动回退 default
  if (mergedFonts.cjkPreset?.startsWith('misans')) mergedFonts.cjkPreset = 'default';
  if (mergedFonts.latinPreset?.startsWith('misans')) mergedFonts.latinPreset = 'default';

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
    layout: {
      ...DEFAULT_SETTINGS.layout,
      ...(s.layout || {}),
      coverCategoryBadgeMode:
        s.layout?.coverCategoryBadgeMode === 'off' ||
        s.layout?.coverCategoryBadgeMode === 'cover-only' ||
        s.layout?.coverCategoryBadgeMode === 'all'
          ? s.layout.coverCategoryBadgeMode
          : s.layout?.showCoverCategoryBadge
            ? 'cover-only'
            : 'off',
    },
    sidebar: {
      ...DEFAULT_SETTINGS.sidebar,
      ...(s.sidebar || {}),
      socialLinks: Array.isArray(s.sidebar?.socialLinks)
        ? s.sidebar!.socialLinks
        : DEFAULT_SETTINGS.sidebar.socialLinks.map((x) => ({ ...x })),
      widgets: fullWidgets,
    },
    fonts: mergedFonts,
    article: { ...DEFAULT_SETTINGS.article, ...(s.article || {}), entranceMotion: s.article?.entranceMotion === 'none' ? 'none' : 'float' },
    extras: {
      ...DEFAULT_SETTINGS.extras,
      ...(s.extras || {}),
      cursorPreset: normalizeCursorPreset(s.extras?.cursorPreset) as CursorPreset,
      cursorSize: normalizeCursorSize(s.extras?.cursorSize),
      rightClickMode:
        s.extras?.rightClickMode === 'custom' ||
        s.extras?.rightClickMode === 'block' ||
        s.extras?.rightClickMode === 'native'
          ? s.extras.rightClickMode
          : typeof s.extras?.contextMenuEnable === 'boolean' && !s.extras.contextMenuEnable
            ? 'block'
            : DEFAULT_SETTINGS.extras.rightClickMode,
      visitorPanel: {
        ...DEFAULT_SETTINGS.extras.visitorPanel,
        ...(s.extras?.visitorPanel || {}),
      },
      mascot: {
        ...DEFAULT_SETTINGS.extras.mascot,
        ...(s.extras?.mascot || {}),
        model: 'langcore',
      },
    },
    pageWidgets: normalizeAdminPageWidgets(
      s.pageWidgets,
      fullWidgets,
      s.sidebar?.side === 'right' ? 'right' : 'left',
    ),
    ...(s.adminUi && typeof s.adminUi === 'object' ? { adminUi: s.adminUi } : {}),
  };
}

function authConfig() {
  const token = getAuthToken();
  return {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    withCredentials: true,
  };
}

function SwitchRow({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string;
  desc?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="appearance-switch-row">
      <div className="appearance-switch-info">
        <strong>{title}</strong>
        {desc && <span>{desc}</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`appearance-toggle ${checked ? 'on' : ''}`}
        onClick={() => onChange(!checked)}
      />
    </div>
  );
}


type WidgetTarget = { id: PageWidgetId; col: 'left' | 'right'; scope: PageWidgetScope };
function TocFields({settings,setSettings}: {settings: AppearanceSettings; setSettings: React.Dispatch<React.SetStateAction<AppearanceSettings>>}) {
  return <>
            <div className="appearance-field">
              <label>目录风格模式（同步作用于侧栏目录与移动端悬浮目录）</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
                {TOC_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.article.tocStyle === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        article: { ...settings.article, tocStyle: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>
                  <span>最大提取标题层级</span>
                  <span className="appearance-range-val">{settings.article.tocDepth} 级</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={2}
                    max={6}
                    step={1}
                    value={settings.article.tocDepth}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        article: { ...settings.article, tocDepth: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <p className="appearance-hint">从文章最浅标题起计算显示层数（推荐 4 级，长文档可开至 6 级）</p>
              </div>

              <div className="appearance-field">
                <label>徽标 / 编号样式</label>
                <select
                  className="appearance-select"
                  value={settings.article.tocBadgeStyle}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: { ...settings.article, tocBadgeStyle: e.target.value as TocBadgeStyle },
                    })
                  }
                >
                  {TOC_BADGE_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} — {opt.desc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {settings.article.tocStyle === 'tree' && (
              <>
                <div className="appearance-field">
                  <label>折叠树初始展开策略</label>
                  <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
                    {TOC_EXPAND_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`appearance-choice-card ${settings.article.tocDefaultExpand === opt.value ? 'active' : ''}`}
                        onClick={() =>
                          setSettings({
                            ...settings,
                            article: { ...settings.article, tocDefaultExpand: opt.value },
                          })
                        }
                      >
                        <strong>{opt.label}</strong>
                        <span>{opt.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="appearance-field">
                  <label>当前阅读高亮指示器模式</label>
                  <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
                    {TOC_INDICATOR_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`appearance-choice-card ${settings.article.tocIndicatorMode === opt.value ? 'active' : ''}`}
                        onClick={() =>
                          setSettings({
                            ...settings,
                            article: { ...settings.article, tocIndicatorMode: opt.value },
                          })
                        }
                      >
                        <strong>{opt.label}</strong>
                        <span>{opt.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="appearance-grid-2">
                  <SwitchRow
                    title="滚动进入折叠章节时自动展开父级"
                    desc="配合「默认全部收起」体验极佳：阅读到哪个章节就自动展开对应分支"
                    checked={settings.article.tocAutoExpand}
                    onChange={(v) =>
                      setSettings({ ...settings, article: { ...settings.article, tocAutoExpand: v } })
                    }
                  />
                  <SwitchRow
                    title="显示顶部阅读进度与展开/折叠工具栏"
                    desc="展示文章实时阅读进度百分比，并提供一键全部展开 / 全部折叠按钮"
                    checked={settings.article.tocShowToolbar}
                    onChange={(v) =>
                      setSettings({ ...settings, article: { ...settings.article, tocShowToolbar: v } })
                    }
                  />
                </div>
              </>
            )}

            {/* 迷你实时结构预览 */}
            <div
              style={{
                marginTop: '0.5rem',
                padding: '0.85rem 1rem',
                borderRadius: '14px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                background: 'rgba(248, 250, 252, 0.65)',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 600, opacity: 0.72, marginBottom: '0.55rem' }}>
                目录预览（{settings.article.tocStyle === 'tree' ? '多级折叠大纲' : '扁平缩进大纲'} · 最多 {settings.article.tocDepth} 级）
              </div>
              {settings.article.tocStyle === 'tree' && settings.article.tocShowToolbar && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    padding: '0.35rem 0.55rem',
                    marginBottom: '0.45rem',
                    borderRadius: '8px',
                    background: 'rgba(236, 72, 153, 0.06)',
                    border: '1px solid rgba(236, 72, 153, 0.16)',
                    fontSize: '0.72rem',
                  }}
                >
                  <span>阅读进度 <strong style={{ color: '#ec4899' }}>42%</strong></span>
                  <span style={{ opacity: 0.7 }}>⏬ 全部展开 · ⏫ 全部折叠</span>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem', fontSize: '0.82rem' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.32rem 0.5rem',
                    borderRadius: '8px',
                    background: 'rgba(236, 72, 153, 0.11)',
                    boxShadow: settings.article.tocStyle === 'tree' ? 'inset 3px 0 0 #ec4899' : undefined,
                    color: '#be185d',
                    fontWeight: 600,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    {settings.article.tocBadgeStyle === 'layered' && (
                      <span style={{ width: 18, height: 18, borderRadius: 999, background: '#ec4899', color: '#fff', fontSize: 11, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>1</span>
                    )}
                    {settings.article.tocBadgeStyle === 'number' && (
                      <span style={{ padding: '0 5px', borderRadius: 5, background: '#ec4899', color: '#fff', fontSize: 11 }}>1</span>
                    )}
                    {settings.article.tocBadgeStyle === 'dot' && (
                      <span style={{ width: 7, height: 7, borderRadius: 999, background: '#ec4899' }} />
                    )}
                    核心架构与索引原理
                  </span>
                  {settings.article.tocStyle === 'tree' && (
                    <span style={{ fontSize: '0.72rem', opacity: 0.7 }}>
                      {settings.article.tocDefaultExpand === 'collapsed' ? '▸' : '▾'}
                    </span>
                  )}
                </div>

                {(settings.article.tocStyle === 'shirone' || settings.article.tocDefaultExpand !== 'collapsed') && (
                  <div
                    style={{
                      marginLeft: settings.article.tocStyle === 'tree' ? '0.75rem' : '1.1rem',
                      paddingLeft: settings.article.tocStyle === 'tree' ? '0.65rem' : 0,
                      borderLeft: settings.article.tocStyle === 'tree' ? '1px dashed rgba(236, 72, 153, 0.35)' : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.24rem',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.25rem 0.45rem',
                        borderRadius: '7px',
                        background:
                          settings.article.tocStyle === 'tree' && settings.article.tocIndicatorMode === 'merged'
                            ? 'rgba(236, 72, 153, 0.08)'
                            : 'transparent',
                        fontSize: '0.79rem',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.42rem' }}>
                        {settings.article.tocBadgeStyle === 'layered' && (
                          <span style={{ width: 6, height: 6, borderRadius: 999, background: '#ec4899' }} />
                        )}
                        {settings.article.tocBadgeStyle === 'number' && (
                          <span style={{ padding: '0 4px', borderRadius: 4, background: 'rgba(148,163,184,0.18)', fontSize: 10 }}>1.1</span>
                        )}
                        {settings.article.tocBadgeStyle === 'dot' && (
                          <span style={{ width: 5, height: 5, borderRadius: 999, background: '#94a3b8' }} />
                        )}
                        B+ 树聚簇索引结构
                      </span>
                      {settings.article.tocStyle === 'tree' && settings.article.tocDepth >= 3 && (
                        <span style={{ fontSize: '0.7rem', opacity: 0.6 }}>
                          {settings.article.tocDefaultExpand === 'first' ? '▸' : '▾'}
                        </span>
                      )}
                    </div>

                    {settings.article.tocDepth >= 3 &&
                      (settings.article.tocStyle === 'shirone' || settings.article.tocDefaultExpand === 'all') && (
                        <div
                          style={{
                            marginLeft: settings.article.tocStyle === 'tree' ? '0.65rem' : '0.9rem',
                            paddingLeft: settings.article.tocStyle === 'tree' ? '0.6rem' : 0,
                            borderLeft: settings.article.tocStyle === 'tree' ? '1px dashed rgba(236, 72, 153, 0.28)' : 'none',
                            paddingBlock: '0.2rem',
                            fontSize: '0.75rem',
                            opacity: 0.8,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                          }}
                        >
                          {settings.article.tocBadgeStyle === 'layered' && (
                            <span style={{ width: 8, height: 8, borderRadius: 999, border: '1.5px solid #ec4899', background: '#fff' }} />
                          )}
                          {settings.article.tocBadgeStyle === 'number' && (
                            <span style={{ padding: '0 4px', borderRadius: 4, background: 'rgba(148,163,184,0.15)', fontSize: 10 }}>1.1.1</span>
                          )}
                          {settings.article.tocBadgeStyle === 'dot' && (
                            <span style={{ width: 5, height: 5, borderRadius: 999, background: '#94a3b8' }} />
                          )}
                          联合索引与最左前缀原则
                        </div>
                      )}
                  </div>
                )}
              </div>
            </div></>;
}

function WidgetSettingsDialog({target,initial,onApply,onClose}: {
  target: WidgetTarget; initial: AppearanceSettings; onApply: (s: AppearanceSettings) => void; onClose: () => void;
}) {
  const [settings,setSettings] = useState(initial);
  const ref = useRef<HTMLDialogElement>(null);
  const {scope,col,id} = target;
  const meta = WIDGET_CATALOG_MAP[id];
  const selected = settings.pageWidgets[scope][col].find(w => w.id === id);
  const [count,setCount] = useState(String(selected?.collapseAfter ?? meta.defaultCollapseAfter ?? 5));
  const n = Number(count);
  const valid = !meta.collapsible || (Number.isInteger(n) && n >= 1 && n <= 50);
  useEffect(() => {
    const d = ref.current!;
    const trigger = document.activeElement as HTMLElement | null;
    d.showModal();
    return () => { d.close(); trigger?.focus({preventScroll:true}); };
  }, []);
  function apply() {
    if (!valid) return;
    const scoped = settings.pageWidgets[scope];
    const next = !meta.collapsible ? settings : {...settings, pageWidgets:{...settings.pageWidgets,
      [scope]:{...scoped,[col]:scoped[col].map(w=>w.id===id?{...w,collapseAfter:n}:w)}}};
    onApply(next);
  }
  return <dialog ref={ref} className="widget-settings-dialog" aria-labelledby="widget-settings-title" onCancel={e=>{e.preventDefault();onClose();}}>
    <header><h2 id="widget-settings-title">{meta.name}设置</h2><button type="button" autoFocus aria-label="关闭设置" className="pwm-mini-btn" onClick={onClose}>×</button></header>
    <div className="widget-settings-body">
      {meta.collapsible && <label className="appearance-field">本页默认展示项数
        <input className="appearance-input" type="number" min={1} max={50} value={count} onChange={e=>setCount(e.target.value)} />
        <small>仅影响当前页面的这个组件，范围 1–50。</small></label>}
      {['profile','tags','announcement','toc'].includes(id) && <p className="appearance-hint">以下为共享设置，使用该组件的页面会同步更新。</p>}
      {id==='profile' && <>            <div className="appearance-field">
              <label>侧边栏个人资料卡样式</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
                {PROFILE_CARD_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.sidebar.profileCardStyle === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        sidebar: { ...settings.sidebar, profileCardStyle: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="appearance-field">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <label style={{ margin: 0 }}>资料卡社交图标与链接</label>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="wc-btn wc-btn-secondary"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        sidebar: {
                          ...prev.sidebar,
                          socialLinks: DEFAULT_SETTINGS.sidebar.socialLinks.map((x) => ({ ...x })),
                        },
                      }))
                    }
                  >
                    <Sparkles size={14} />
                    重置默认 4 图标
                  </button>
                  <button
                    type="button"
                    className="wc-btn wc-btn-secondary"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        sidebar: {
                          ...prev.sidebar,
                          socialLinks: [
                            ...prev.sidebar.socialLinks,
                            { name: 'GitHub', icon: 'fa7-brands:github', url: 'https://github.com' },
                          ],
                        },
                      }))
                    }
                  >
                    <Plus size={14} />
                    添加图标
                  </button>
                </div>
              </div>
              <div className="appearance-image-list">
                {settings.sidebar.socialLinks.map((link, idx) => (
                  <div className="appearance-image-item" key={`social-${idx}`} style={{ flexWrap: 'wrap' }}>
                    <select
                      className="appearance-mini-select"
                      value={link.icon}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSettings((prev) => ({
                          ...prev,
                          sidebar: {
                            ...prev.sidebar,
                            socialLinks: prev.sidebar.socialLinks.map((item, i) =>
                              i === idx ? { ...item, icon: val } : item,
                            ),
                          },
                        }));
                      }}
                    >
                      {SOCIAL_ICON_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      className="appearance-input"
                      style={{ width: 110, flex: 'none' }}
                      placeholder="名称"
                      value={link.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSettings((prev) => ({
                          ...prev,
                          sidebar: {
                            ...prev.sidebar,
                            socialLinks: prev.sidebar.socialLinks.map((item, i) =>
                              i === idx ? { ...item, name: val } : item,
                            ),
                          },
                        }));
                      }}
                    />
                    <input
                      className="appearance-input"
                      style={{ flex: 1, minWidth: 180 }}
                      placeholder="链接地址 https://..."
                      value={link.url}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSettings((prev) => ({
                          ...prev,
                          sidebar: {
                            ...prev.sidebar,
                            socialLinks: prev.sidebar.socialLinks.map((item, i) =>
                              i === idx ? { ...item, url: val } : item,
                            ),
                          },
                        }));
                      }}
                    />
                    <button
                      type="button"
                      className="appearance-icon-btn"
                      title="删除"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          sidebar: {
                            ...prev.sidebar,
                            socialLinks: prev.sidebar.socialLinks.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div></>}
      {id==='tags' && <>            <div className="appearance-field">
              <label>侧栏与文章卡片标签风格</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
                {TAG_CHIP_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.sidebar.tagChipStyle === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        sidebar: { ...settings.sidebar, tagChipStyle: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-field">
              <label>侧栏标签云排序规则</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                {TAG_SORT_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.sidebar.tagSortMode === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        sidebar: { ...settings.sidebar, tagSortMode: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div></>}
      {id==='announcement' && <>            <SwitchRow
              title="允许访客手动关闭公告卡片"
              desc="关闭后隐藏右上角 × 按钮，防止误触关闭"
              checked={settings.sidebar.announcementClosable}
              onChange={(v) =>
                setSettings({
                  ...settings,
                  sidebar: { ...settings.sidebar, announcementClosable: v },
                })
              }
            /></>}
      {id==='toc' && <TocFields settings={settings} setSettings={setSettings}/>}
    </div>
    <footer><small>应用后，点击「保存配置」才会更新博客。</small><button className="wc-btn wc-btn-secondary" type="button" onClick={onClose}>取消</button><button type="button" className="wc-btn wc-btn-primary" disabled={!valid} onClick={apply}>应用</button></footer>
  </dialog>;
}

export default function Appearance() {
  const [widgetTarget,setWidgetTarget] = useState<WidgetTarget|null>(null);
  const [searchParams] = useSearchParams();
  const activeTab: TabKey = resolveTabKey(searchParams.get('tab'));

  const [settings, setSettings] = useState<AppearanceSettings>(DEFAULT_SETTINGS);
  const [savedSnapshot, setSavedSnapshot] = useState<AppearanceSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [desktopUrlInput, setDesktopUrlInput] = useState('');
  const [mobileUrlInput, setMobileUrlInput] = useState('');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [showJsonSnapshot, setShowJsonSnapshot] = useState(false);

  const importInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const isDirty = useMemo(
    () =>
      JSON.stringify(settings) !== JSON.stringify(savedSnapshot) ||
      desktopUrlInput.trim().length > 0 ||
      mobileUrlInput.trim().length > 0,
    [settings, savedSnapshot, desktopUrlInput, mobileUrlInput],
  );

  const handleDiscard = () => {
    setSettings(savedSnapshot);
    setDesktopUrlInput('');
    setMobileUrlInput('');
    toast.info('已放弃未保存修改');
  };

  useEffect(() => {
    loadAppearance();
  }, []);

  useEffect(() => {
    if (!loading) void previewAdminCursor(settings.extras);
  }, [loading, settings.extras.cursorPreset, settings.extras.cursorSize, settings.extras.cursorCustomUrl]);

  // 进入「字体与文章」时，预加载全部可选字体的样式表与本地 @font-face，使每张卡片都能真实预览字体
  useEffect(() => {
    if (activeTab !== 'article') return;
    const styleId = 'appearance-live-font-preview';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const rules: string[] = [];
    const seenFaces = new Set<string>();
    const linksToLoad = new Set<string>();

    for (const opt of ALL_FONT_OPTIONS) {
      if (opt.stylesheet) linksToLoad.add(opt.stylesheet);
      if (opt.localUrl && !seenFaces.has(opt.localUrl)) {
        seenFaces.add(opt.localUrl);
        const fam = opt.family.split(',')[0].replace(/^"|"$/g, '').trim();
        rules.push(
          `@font-face{font-family:"${fam}";src:url("${opt.localUrl}") format("${opt.localFormat || 'truetype'}");font-display:swap;}`,
        );
      }
    }

    const customPairs: Array<[string, string, string]> = [
      [settings.fonts.cjkPreset, settings.fonts.cjkCustomName || 'PreviewCustomCJK', settings.fonts.cjkCustomUrl],
      [settings.fonts.latinPreset, settings.fonts.latinCustomName || 'PreviewCustomLatin', settings.fonts.latinCustomUrl],
      [settings.fonts.monoPreset, settings.fonts.monoCustomName || 'PreviewCustomMono', settings.fonts.monoCustomUrl],
    ];
    for (const [preset, name, url] of customPairs) {
      if (preset === 'custom' && url.trim()) {
        rules.push(`@font-face{font-family:"${name.replace(/"/g, '')}";src:url("${url.trim()}");font-display:swap;}`);
      }
    }
    styleEl.textContent = rules.join('\n');

    linksToLoad.forEach((href) => {
      if (document.querySelector(`link[data-appearance-font="${href}"]`)) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.dataset.appearanceFont = href;
      document.head.appendChild(link);
    });
  }, [
    activeTab,
    settings.fonts.cjkPreset,
    settings.fonts.cjkCustomName,
    settings.fonts.cjkCustomUrl,
    settings.fonts.latinPreset,
    settings.fonts.latinCustomName,
    settings.fonts.latinCustomUrl,
    settings.fonts.monoPreset,
    settings.fonts.monoCustomName,
    settings.fonts.monoCustomUrl,
  ]);

  const loadAppearance = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/v1/site-config/appearance', authConfig());
      const merged = mergeWithDefaults(res.data?.settings ?? res.data?.appearance_settings);
      setSettings(merged);
      setSavedSnapshot(merged);
    } catch (err) {
      console.error('加载博客个性化配置失败:', err);
      toast.error('加载个性化配置失败，已显示默认值');
    } finally {
      setLoading(false);
    }
  };

  const persistSettings = async (
    nextSettings: AppearanceSettings,
    options?: { resetVisitorCache?: boolean; successMessage?: string },
  ) => {
    setSaving(true);
    try {
      const res = await axios.put(
        '/api/v1/site-config/appearance',
        {
          settings: nextSettings,
          reset_visitor_cache: Boolean(options?.resetVisitorCache),
        },
        authConfig(),
      );
      const saved = mergeWithDefaults(res.data?.settings ?? res.data?.appearance_settings);
      setSettings(saved);
      setSavedSnapshot(saved);
      toast.success(options?.successMessage || '配置已保存，刷新前台立即生效');
    } catch (err) {
      console.error('保存个性化配置失败:', err);
      toast.error('保存失败，请检查后端服务状态');
    } finally {
      setSaving(false);
    }
  };

  const parseBannerUrls = (raw: string) =>
    raw
      .split(/[\r\n,]+/)
      .map((item) => item.trim())
      .filter((item) => /^(https?:\/\/|\/\/|\/)/i.test(item));

  const appendDesktopBannerUrls = () => {
    const urls = parseBannerUrls(desktopUrlInput);
    if (urls.length === 0) {
      toast.error('请输入以 http://、https:// 或 / 开头的有效壁纸图片链接');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      banner: {
        ...prev.banner,
        desktopImages: [...prev.banner.desktopImages, ...urls],
      },
    }));
    setDesktopUrlInput('');
    toast.success(`已添加 ${urls.length} 张桌面端轮播壁纸，点击「保存配置」后立即生效`);
  };

  const appendMobileBannerUrls = () => {
    const urls = parseBannerUrls(mobileUrlInput);
    if (urls.length === 0) {
      toast.error('请输入以 http://、https:// 或 / 开头的有效壁纸图片链接');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      banner: {
        ...prev.banner,
        mobileImages: [...prev.banner.mobileImages, ...urls],
      },
    }));
    setMobileUrlInput('');
    toast.success(`已添加 ${urls.length} 张移动端轮播壁纸，点击「保存配置」后立即生效`);
  };

  const handleSave = () => {
    // 若用户在输入框填了壁纸外链但忘记点「添加外链」，保存时自动一并纳入列表
    const pendingDesktop = parseBannerUrls(desktopUrlInput);
    const pendingMobile = parseBannerUrls(mobileUrlInput);
    const nextSettings: AppearanceSettings =
      pendingDesktop.length > 0 || pendingMobile.length > 0
        ? {
            ...settings,
            banner: {
              ...settings.banner,
              desktopImages: [...settings.banner.desktopImages, ...pendingDesktop],
              mobileImages: [...settings.banner.mobileImages, ...pendingMobile],
            },
          }
        : settings;
    if (pendingDesktop.length > 0) setDesktopUrlInput('');
    if (pendingMobile.length > 0) setMobileUrlInput('');

    // 若修改了受浏览器 localStorage 缓存影响的主题/布局项，自动递增版本号确保刷新前台立即看到变化
    const visitorCachedChanged =
      nextSettings.theme.hue !== savedSnapshot.theme.hue ||
      nextSettings.theme.style !== savedSnapshot.theme.style ||
      nextSettings.theme.spec !== savedSnapshot.theme.spec ||
      nextSettings.theme.defaultMode !== savedSnapshot.theme.defaultMode ||
      nextSettings.theme.wallpaperMode !== savedSnapshot.theme.wallpaperMode ||
      nextSettings.theme.texturePreset !== savedSnapshot.theme.texturePreset ||
      nextSettings.theme.textureOpacity !== savedSnapshot.theme.textureOpacity ||
      nextSettings.layout.listMode !== savedSnapshot.layout.listMode;

    void persistSettings(nextSettings, {
      resetVisitorCache: visitorCachedChanged,
      successMessage: `「${SECTION_META[activeTab].title}」已保存，刷新前台立即生效`,
    });
  };

  /** 仅恢复当前板块默认（不影响其它板块配置） */
  const handleResetCurrentSection = () => {
    const title = SECTION_META[activeTab].title;
    if (!window.confirm(`确认仅将「${title}」恢复为默认设置？其它板块配置保持不变。`)) {
      return;
    }
    let next: AppearanceSettings = settings;
    if (activeTab === 'theme') {
      next = {
        ...settings,
        theme: { ...DEFAULT_SETTINGS.theme },
        banner: { ...DEFAULT_SETTINGS.banner },
      };
    } else if (activeTab === 'layout') {
      next = {
        ...settings,
        layout: { ...DEFAULT_SETTINGS.layout },
        sidebar: {
          ...settings.sidebar, enable: DEFAULT_SETTINGS.sidebar.enable, arrangement: DEFAULT_SETTINGS.sidebar.arrangement, side: DEFAULT_SETTINGS.sidebar.side,
        },
      };
    } else if (activeTab === 'widgets') {
      next = {
        ...settings,
        pageWidgets: clonePageWidgets(DEFAULT_PAGE_WIDGETS),
        sidebar: {...DEFAULT_SETTINGS.sidebar, enable:settings.sidebar.enable, arrangement:settings.sidebar.arrangement, side:settings.sidebar.side, widgets:settings.sidebar.widgets},
      };
    } else if (activeTab === 'article') {
      next = {
        ...settings,
        fonts: { ...DEFAULT_SETTINGS.fonts },
        article: { ...DEFAULT_SETTINGS.article },
      };
    } else if (activeTab === 'manage') {
      next = {
        ...settings,
        extras: {
          ...DEFAULT_SETTINGS.extras,
          visitorPanel: { ...DEFAULT_SETTINGS.extras.visitorPanel },
        },
      };
    }
    setSettings(next);
    toast.info(`已重置「${title}」，点击保存后写入数据库`);
  };

  const handleResetAllSections = async () => {
    if (
      !window.confirm(
        '确认重置全部博客个性化设置并立即保存？后台样式设置不受影响。建议先导出 JSON 备份。',
      )
    ) {
      return;
    }
    const fresh: AppearanceSettings = {
      ...DEFAULT_SETTINGS,
      version: settings.version,
      sidebar: {
        ...DEFAULT_SETTINGS.sidebar,
        widgets: DEFAULT_SETTINGS.sidebar.widgets.map((w) => ({ ...w })),
      },
      extras: {
        ...DEFAULT_SETTINGS.extras,
        visitorPanel: { ...DEFAULT_SETTINGS.extras.visitorPanel },
      },
      pageWidgets: clonePageWidgets(DEFAULT_PAGE_WIDGETS),
      ...(settings.adminUi ? { adminUi: settings.adminUi } : {}),
    };
    await persistSettings(fresh, {
      resetVisitorCache: true,
      successMessage: '已重置全部博客外观并推送给访客',
    });
  };

  const handlePushToVisitors = async () => {
    await persistSettings(settings, {
      resetVisitorCache: true,
      successMessage: '已推送最新外观版本给老访客',
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eysnter-appearance-v${settings.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('已导出完整个性化配置 JSON');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const merged = mergeWithDefaults({
        ...parsed,
        ...(settings.adminUi && !parsed?.adminUi ? { adminUi: settings.adminUi } : {}),
      });
      await persistSettings(merged, {
        resetVisitorCache: true,
        successMessage: '已导入配置并保存，刷新前台立即生效',
      });
    } catch {
      toast.error('JSON 文件格式无效，导入失败');
    }
  };

  const uploadAsset = async (
    file: File,
    kind: 'banner' | 'font',
    key: string,
    onDone: (url: string) => void,
  ) => {
    setUploadingKey(key);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await axios.post(
        `/api/v1/site-config/appearance/upload-asset?kind=${kind}`,
        form,
        {
          ...authConfig(),
          headers: {
            ...(authConfig().headers || {}),
            'Content-Type': 'multipart/form-data',
          },
        },
      );
      if (res.data?.url) {
        onDone(res.data.url);
        toast.success(kind === 'font' ? '字体上传成功，保存后前台生效' : '壁纸上传成功');
      }
    } catch (err: unknown) {
      const detail = axios.isAxiosError(err) ? err.response?.data?.detail : '';
      toast.error(detail || '文件上传失败');
    } finally {
      setUploadingKey(null);
    }
  };

  const resolvePreviewSansFamily = () => {
    const latinOpt = LATIN_FONT_OPTIONS.find((o) => o.value === settings.fonts.latinPreset);
    const cjkOpt = CJK_FONT_OPTIONS.find((o) => o.value === settings.fonts.cjkPreset);
    const stripGeneric = (fam: string) =>
      fam
        .split(',')
        .map((p) => p.trim())
        .filter((p) => p && !/^(system-ui|ui-sans-serif|sans-serif|serif|inherit)$/i.test(p))
        .join(', ');
    const latin =
      settings.fonts.latinPreset === 'custom' && settings.fonts.latinCustomUrl
        ? `"${settings.fonts.latinCustomName || 'PreviewCustomLatin'}"`
        : latinOpt && latinOpt.value !== 'custom'
          ? stripGeneric(latinOpt.family)
          : '';
    const cjk =
      settings.fonts.cjkPreset === 'custom' && settings.fonts.cjkCustomUrl
        ? `"${settings.fonts.cjkCustomName || 'PreviewCustomCJK'}"`
        : cjkOpt && cjkOpt.value !== 'default' && cjkOpt.value !== 'custom'
          ? stripGeneric(cjkOpt.family)
          : '';
    const ordered =
      settings.fonts.latinPreset === 'system' && cjk ? [cjk, latin] : [latin, cjk];
    return [...ordered.filter(Boolean), 'system-ui', 'sans-serif'].join(', ');
  };

  const resolvePreviewHeadingFamily = () => {
    if (!settings.fonts.headingPreset || settings.fonts.headingPreset === 'inherit') {
      return resolvePreviewSansFamily();
    }
    const opt = CJK_FONT_OPTIONS.find((o) => o.value === settings.fonts.headingPreset);
    if (!opt || opt.value === 'default' || opt.value === 'custom') {
      return resolvePreviewSansFamily();
    }
    return `${opt.family}, ${resolvePreviewSansFamily()}`;
  };

  const resolvePreviewMonoFamily = () => {
    if (settings.fonts.monoPreset === 'custom' && settings.fonts.monoCustomUrl) {
      return `"${settings.fonts.monoCustomName || 'PreviewCustomMono'}", monospace`;
    }
    const opt = MONO_FONT_OPTIONS.find((o) => o.value === settings.fonts.monoPreset);
    return opt?.family || 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  };

  const renderFontRole = (
    role: 'cjk' | 'latin' | 'mono',
    title: string,
    desc: string,
    options: FontOptionItem[],
  ) => {
    const presetKey = `${role}Preset` as const;
    const nameKey = `${role}CustomName` as const;
    const urlKey = `${role}CustomUrl` as const;
    const currentPreset = settings.fonts[presetKey];
    const currentName = settings.fonts[nameKey];
    const currentUrl = settings.fonts[urlKey];

    return (
      <div className="appearance-font-card" key={role}>
        <div className="appearance-field">
          <label>{title}</label>
          <p className="appearance-hint">{desc}</p>
        </div>

        <div className="appearance-font-grid">
          {options.map((opt) => {
            const active = currentPreset === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`appearance-font-option ${active ? 'active' : ''}`}
                onClick={() =>
                  setSettings({
                    ...settings,
                    fonts: { ...settings.fonts, [presetKey]: opt.value },
                  })
                }
              >
                <div className="appearance-font-option-head">
                  <span className="appearance-font-option-name">{opt.label}</span>
                  <span className="appearance-font-option-tag">{opt.tag}</span>
                </div>
                <div
                  className="appearance-font-sample"
                  style={{
                    fontFamily: opt.family,
                    fontSize: role === 'mono' ? '0.84rem' : '0.96rem',
                  }}
                >
                  {opt.sample}
                </div>
              </button>
            );
          })}
        </div>

        {currentPreset === 'custom' && (
          <div className="appearance-grid-2">
            <div className="appearance-field">
              <label>自定义字体族名称</label>
              <input
                className="appearance-input"
                placeholder="例如：MyCustomFont"
                value={currentName}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    fonts: { ...settings.fonts, [nameKey]: e.target.value },
                  })
                }
              />
            </div>
            <div className="appearance-field">
              <label>字体文件 URL 或本地上传 (.woff2 / .woff / .ttf / .otf)</label>
              <div className="appearance-image-add">
                <input
                  className="appearance-input"
                  style={{ flex: 1 }}
                  placeholder="https://... 或点击右侧上传字体"
                  value={currentUrl}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      fonts: { ...settings.fonts, [urlKey]: e.target.value },
                    })
                  }
                />
                <label className="wc-btn wc-btn-secondary" style={{ margin: 0, cursor: 'pointer' }}>
                  {uploadingKey === `font-${role}` ? (
                    <Loader2 size={15} className="wc-spinner" />
                  ) : (
                    <Upload size={15} />
                  )}
                  上传字体
                  <input
                    type="file"
                    accept=".woff2,.woff,.ttf,.otf"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const baseName = file.name.replace(/\.[^.]+$/, '');
                      uploadAsset(file, 'font', `font-${role}`, (url) => {
                        setSettings((prev) => ({
                          ...prev,
                          fonts: {
                            ...prev.fonts,
                            [urlKey]: url,
                            [nameKey]: prev.fonts[nameKey] || baseName,
                          },
                        }));
                      });
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const currentMeta = SECTION_META[activeTab];

  if (loading) {
    return (
      <div className="wc-page appearance-page">
        <header className="wc-page-header">
          <div className="wc-page-heading">
            <span className="wc-accent-bar" />
            <div>
              <h1 className="wc-page-title">{currentMeta.title}</h1>
              <p className="wc-page-subtitle">{currentMeta.subtitle}</p>
            </div>
          </div>
        </header>
        <div className="wc-loading" style={{ minHeight: '12rem' }}>
          <Loader2 size={18} className="wc-spinner" /> 加载中...
        </div>
      </div>
    );
  }

  return (
    <div className="wc-page appearance-page">
      {/* 与总后台 100% 统一的胶囊页头 */}
      <header className="wc-page-header">
        <div className="wc-page-heading">
          <span className="wc-accent-bar" />
          <div>
            <h1 className="wc-page-title">
              {currentMeta.title}
              <span className="appearance-ver-pill">v{settings.version}</span>
            </h1>
            <p className="wc-page-subtitle">{currentMeta.subtitle}</p>
          </div>
        </div>

        <div className="wc-page-actions">
          <button
            type="button"
            className="wc-btn wc-btn-secondary"
            onClick={handleResetCurrentSection}
            title="仅重置当前板块，不影响其它设置"
          >
            <RotateCcw size={15} />
            恢复本页默认
          </button>
          <a
            href="http://127.0.0.1:13471/"
            target="_blank"
            rel="noopener noreferrer"
            className="wc-btn wc-btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={15} />
            预览前台
          </a>
          <button type="button" className="wc-btn wc-btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 size={15} className="wc-spinner" /> : <Save size={15} />}
            {saving ? '保存中...' : '保存配置'}
          </button>
        </div>
      </header>

      {/* 1. 配色与背景 */}
      {activeTab === 'theme' && (
        <>
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <Palette size={18} />
              Material 3 动态配色
            </h2>

            <div className="appearance-field">
              <label>
                <span>主题种子色相 (HCT Hue)</span>
                <span className="appearance-range-val">{settings.theme.hue}°</span>
              </label>
              <div className="appearance-hue-wrap">
                <div className="appearance-hue-bar">
                  <div
                    className="appearance-hue-swatch"
                    style={{ background: `hsl(${settings.theme.hue}, 78%, 60%)` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    className="appearance-hue-slider"
                    value={settings.theme.hue}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        theme: { ...settings.theme, hue: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <div className="appearance-hue-presets">
                  {HUE_PRESETS.map((p) => (
                    <button
                      key={p.hue}
                      type="button"
                      className="appearance-hue-chip"
                      onClick={() =>
                        setSettings({ ...settings, theme: { ...settings.theme, hue: p.hue } })
                      }
                    >
                      <span
                        className="appearance-hue-dot"
                        style={{ background: `hsl(${p.hue}, 78%, 58%)` }}
                      />
                      {p.label} ({p.hue}°)
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="appearance-field">
              <label>调色板风格（9 种 Material 3 算法）</label>
              <div className="appearance-choice-grid">
                {M3_STYLES.map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    className={`appearance-choice-card ${settings.theme.style === st.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({ ...settings, theme: { ...settings.theme, style: st.value } })
                    }
                  >
                    <strong>{st.label}</strong>
                    <span>{st.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>Color Spec 调色规范</label>
                <select
                  className="appearance-select"
                  value={settings.theme.spec}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      theme: { ...settings.theme, spec: e.target.value as '2021' | '2025' },
                    })
                  }
                >
                  <option value="2025">2025 (M3 Expressive 推荐)</option>
                  <option value="2021">2021 (经典 MD3)</option>
                </select>
              </div>
              <div className="appearance-field">
                <label>默认明暗模式</label>
                <select
                  className="appearance-select"
                  value={settings.theme.defaultMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      theme: {
                        ...settings.theme,
                        defaultMode: e.target.value as 'light' | 'dark' | 'auto',
                      },
                    })
                  }
                >
                  <option value="auto">跟随系统 (Auto)</option>
                  <option value="light">浅色模式 (Light)</option>
                  <option value="dark">深色模式 (Dark)</option>
                </select>
              </div>
              <div className="appearance-field">
                <label>默认页面背景模式</label>
                <select
                  className="appearance-select"
                  value={settings.theme.wallpaperMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      theme: {
                        ...settings.theme,
                        wallpaperMode: e.target.value as 'banner' | 'none',
                      },
                    })
                  }
                >
                  <option value="banner">壁纸横幅 (Banner)</option>
                  <option value="none">纯色简约 (None)</option>
                </select>
              </div>
            </div>

            <SwitchRow
              title="锁定访客调色板按钮"
              desc="开启后将隐藏前台右上角的调色盘图标，所有访客统一使用站长设定的主题外观"
              checked={settings.theme.fixedHue}
              onChange={(v) => setSettings({ ...settings, theme: { ...settings.theme, fixedHue: v } })}
            />
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">页面背景纹理</h2>
            <div className="appearance-grid-2">
              <SwitchRow
                title="启用背景纹理层"
                desc="在页面底色上叠加极轻量的 HCT 自适应纹理"
                checked={settings.theme.textureEnable}
                onChange={(v) =>
                  setSettings({ ...settings, theme: { ...settings.theme, textureEnable: v } })
                }
              />
              <SwitchRow
                title="允许纹理微动效"
                desc="关闭后背景纹理完全静止，降低 GPU 占用"
                checked={settings.theme.textureMotion}
                onChange={(v) =>
                  setSettings({ ...settings, theme: { ...settings.theme, textureMotion: v } })
                }
              />
            </div>

            <div className="appearance-field">
              <label>默认纹理预设</label>
              <div className="appearance-choice-grid">
                {TEXTURE_PRESETS.map((tp) => (
                  <button
                    key={tp.value}
                    type="button"
                    className={`appearance-choice-card ${settings.theme.texturePreset === tp.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        theme: {
                          ...settings.theme,
                          texturePreset: tp.value as AppearanceSettings['theme']['texturePreset'],
                        },
                      })
                    }
                  >
                    <strong>{tp.label}</strong>
                    <span>{tp.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-field">
              <label>
                <span>纹理透明度</span>
                <span className="appearance-range-val">{Math.round(settings.theme.textureOpacity * 100)}%</span>
              </label>
              <div className="appearance-range-row">
                <input
                  type="range"
                  min={0.02}
                  max={0.4}
                  step={0.01}
                  value={settings.theme.textureOpacity}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      theme: { ...settings.theme, textureOpacity: Number(e.target.value) },
                    })
                  }
                />
              </div>
            </div>
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">Banner 顶部横幅与轮播</h2>
            <p className="appearance-hint">
              桌面端 / 移动端壁纸列表留空时将自动使用博客内置默认壁纸；添加多张图片并开启轮播后可自动切换。
            </p>

            <div className="appearance-field">
              <label>桌面端壁纸列表（≥ 1024px）</label>
              <div className="appearance-image-list">
                {settings.banner.desktopImages.map((img, idx) => (
                  <div className="appearance-image-item" key={`${img}-${idx}`}>
                    <img src={img} alt="" className="appearance-image-thumb" referrerPolicy="no-referrer" />
                    <span className="appearance-image-url">{img}</span>
                    <button
                      type="button"
                      className="appearance-icon-btn"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          banner: {
                            ...settings.banner,
                            desktopImages: settings.banner.desktopImages.filter((_, i) => i !== idx),
                          },
                        })
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <div className="appearance-image-add">
                  <input
                    className="appearance-input"
                    style={{ flex: 1 }}
                    placeholder="填入桌面壁纸外链 https://...（回车或点添加外链，也可直接点保存）"
                    value={desktopUrlInput}
                    onChange={(e) => setDesktopUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        appendDesktopBannerUrls();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="wc-btn wc-btn-secondary"
                    onClick={appendDesktopBannerUrls}
                  >
                    <Plus size={15} />
                    添加外链
                  </button>
                  <label className="wc-btn wc-btn-secondary" style={{ margin: 0, cursor: 'pointer' }}>
                    {uploadingKey === 'banner-desktop' ? <Loader2 size={15} className="wc-spinner" /> : <Upload size={15} />}
                    上传壁纸
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        uploadAsset(file, 'banner', 'banner-desktop', (url) => {
                          setSettings((prev) => ({
                            ...prev,
                            banner: {
                              ...prev.banner,
                              desktopImages: [...prev.banner.desktopImages, url],
                            },
                          }));
                        });
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="appearance-field">
              <label>移动端壁纸列表（&lt; 1024px 首页）</label>
              <div className="appearance-image-list">
                {settings.banner.mobileImages.map((img, idx) => (
                  <div className="appearance-image-item" key={`${img}-${idx}`}>
                    <img src={img} alt="" className="appearance-image-thumb" referrerPolicy="no-referrer" />
                    <span className="appearance-image-url">{img}</span>
                    <button
                      type="button"
                      className="appearance-icon-btn"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          banner: {
                            ...settings.banner,
                            mobileImages: settings.banner.mobileImages.filter((_, i) => i !== idx),
                          },
                        })
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <div className="appearance-image-add">
                  <input
                    className="appearance-input"
                    style={{ flex: 1 }}
                    placeholder="填入移动端壁纸外链 https://...（回车或点添加外链，也可直接点保存）"
                    value={mobileUrlInput}
                    onChange={(e) => setMobileUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        appendMobileBannerUrls();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="wc-btn wc-btn-secondary"
                    onClick={appendMobileBannerUrls}
                  >
                    <Plus size={15} />
                    添加外链
                  </button>
                  <label className="wc-btn wc-btn-secondary" style={{ margin: 0, cursor: 'pointer' }}>
                    {uploadingKey === 'banner-mobile' ? <Loader2 size={15} className="wc-spinner" /> : <Upload size={15} />}
                    上传壁纸
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        uploadAsset(file, 'banner', 'banner-mobile', (url) => {
                          setSettings((prev) => ({
                            ...prev,
                            banner: {
                              ...prev.banner,
                              mobileImages: [...prev.banner.mobileImages, url],
                            },
                          }));
                        });
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>裁切焦点 (object-position)</label>
                <select
                  className="appearance-select"
                  value={settings.banner.position}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      banner: { ...settings.banner, position: e.target.value as 'top' | 'center' | 'bottom' },
                    })
                  }
                >
                  <option value="top">顶部对齐 (top)</option>
                  <option value="center">居中裁切 (center)</option>
                  <option value="bottom">底部对齐 (bottom)</option>
                </select>
              </div>
              <div className="appearance-field">
                <label>
                  <span>暗化遮罩浓度</span>
                  <span className="appearance-range-val">{Math.round(settings.banner.dimOpacity * 100)}%</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={0}
                    max={0.8}
                    step={0.02}
                    value={settings.banner.dimOpacity}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        banner: { ...settings.banner, dimOpacity: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>
              <div className="appearance-field">
                <label>轮播运镜动效</label>
                <select
                  className="appearance-select"
                  value={settings.banner.carouselAnimation}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      banner: {
                        ...settings.banner,
                        carouselAnimation: e.target.value as AppearanceSettings['banner']['carouselAnimation'],
                      },
                    })
                  }
                >
                  <option value="ken-burns">Ken Burns 电影运镜</option>
                  <option value="zoom-in">缓慢推进 (Zoom In)</option>
                  <option value="zoom-out">缓慢拉远 (Zoom Out)</option>
                  <option value="pan-left">向左平移 (Pan Left)</option>
                  <option value="pan-right">向右平移 (Pan Right)</option>
                  <option value="none">静态无运镜</option>
                </select>
              </div>
            </div>

            <div className="appearance-grid-2">
              <SwitchRow
                title="启用暗化遮罩层"
                desc="提升 Banner 上白色标题与导航栏的可读性"
                checked={settings.banner.dimEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, dimEnable: v } })}
              />
              <SwitchRow
                title="底部水波纹过渡"
                desc="在 Banner 下边缘渲染与页面背景衔接的波浪动效"
                checked={settings.banner.wavesEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, wavesEnable: v } })}
              />
              <SwitchRow
                title="显示首页 Banner 居中标题"
                checked={settings.banner.homeTextEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, homeTextEnable: v } })}
              />
              <SwitchRow
                title="副标题打字机动画"
                checked={settings.banner.typewriterEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, typewriterEnable: v } })}
              />
              <SwitchRow
                title="多图自动轮播"
                checked={settings.banner.carouselEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, carouselEnable: v } })}
              />
              <div className="appearance-field">
                <label>
                  <span>轮播切换间隔</span>
                  <span className="appearance-range-val">{(settings.banner.carouselInterval / 1000).toFixed(1)} 秒</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={3000}
                    max={20000}
                    step={500}
                    value={settings.banner.carouselInterval}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        banner: { ...settings.banner, carouselInterval: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>首页 Banner 主标题（留空则自动使用网站名称）</label>
                <input
                  className="appearance-input"
                  placeholder="例如：Eysnter Blog"
                  value={settings.banner.homeTitle}
                  onChange={(e) =>
                    setSettings({ ...settings, banner: { ...settings.banner, homeTitle: e.target.value } })
                  }
                />
              </div>
              <div className="appearance-field">
                <label>首页 Banner 副标题（每行一句，留空则跟随个性签名）</label>
                <textarea
                  className="appearance-textarea"
                  placeholder="每行输入一句，多句时配合打字机轮流播放..."
                  value={settings.banner.homeSubtitles.join('\n')}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      banner: {
                        ...settings.banner,
                        homeSubtitles: e.target.value
                          .split('\n')
                          .map((line) => line.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                />
              </div>
            </div>
          </section>
        </>
      )}

      {/* 2. 页面与列表布局 */}
      {activeTab === 'layout' && (
        <>
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <LayoutIcon size={18} />
              页面容器、侧栏宽度与正文阅读宽度
            </h2>

            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>
                  <span>单侧栏页框总宽度</span>
                  <span className="appearance-range-val">{settings.layout.pageWidthSingle} rem</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={60}
                    max={120}
                    step={1}
                    value={settings.layout.pageWidthSingle}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, pageWidthSingle: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <p className="appearance-hint">单栏布局下全站最大内容宽度（默认 85rem）</p>
              </div>

              <div className="appearance-field">
                <label>
                  <span>双侧栏页框总宽度</span>
                  <span className="appearance-range-val">{settings.layout.pageWidthDual} rem</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={72}
                    max={136}
                    step={1}
                    value={settings.layout.pageWidthDual}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, pageWidthDual: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <p className="appearance-hint">双侧栏三列模式下全站最大宽度（默认 96rem）</p>
              </div>

              <div className="appearance-field">
                <label>
                  <span>侧边栏列宽</span>
                  <span className="appearance-range-val">{settings.layout.sidebarWidth.toFixed(1)} rem</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={13.5}
                    max={22}
                    step={0.5}
                    value={settings.layout.sidebarWidth}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, sidebarWidth: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <p className="appearance-hint">调窄侧栏可显著扩大中间文章卡片/网格的可视空间（默认 17.5rem）</p>
              </div>

              <div className="appearance-field">
                <label>
                  <span>文章正文最大阅读宽度</span>
                  <span className="appearance-range-val">{settings.layout.articleMaxWidth} px</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={560}
                    max={1400}
                    step={20}
                    value={settings.layout.articleMaxWidth}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, articleMaxWidth: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <p className="appearance-hint">控制文章详情页正文的水平最大宽度</p>
              </div>
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>顶部导航栏菜单对齐</label>
                <select
                  className="appearance-select"
                  value={settings.layout.topAppBarAlign}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      layout: { ...settings.layout, topAppBarAlign: e.target.value as 'left' | 'center' },
                    })
                  }
                >
                  <option value="center">居中对齐 (Center)</option>
                  <option value="left">紧靠标题左对齐 (Left)</option>
                </select>
              </div>

              <div className="appearance-field">
                <label>页面切换进度条样式</label>
                <select
                  className="appearance-select"
                  value={settings.layout.progressStyle}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      layout: { ...settings.layout, progressStyle: e.target.value as 'dual' | 'single' | 'none' },
                    })
                  }
                >
                  <option value="dual">双向扫描双线 (Dual)</option>
                  <option value="single">单向扫描单线 (Single)</option>
                  <option value="none">关闭进度条</option>
                </select>
              </div>

              <div className="appearance-field">
                <label>全站卡片圆角风格</label>
                <select
                  className="appearance-select"
                  value={settings.layout.cardRadius}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      layout: {
                        ...settings.layout,
                        cardRadius: e.target.value as AppearanceSettings['layout']['cardRadius'],
                      },
                    })
                  }
                >
                  <option value="sharp">利落微圆角 (8px)</option>
                  <option value="standard">标准圆角 (16px · 默认)</option>
                  <option value="rounded">柔和圆润 (22px)</option>
                  <option value="pill">大圆角胶囊 (28px)</option>
                </select>
              </div>
            </div>

            <div className="appearance-field">
              <label>顶部导航栏标题图标（站点名称左侧）</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
                {BRAND_ICON_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.layout.brandIconMode === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, brandIconMode: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
              {settings.layout.brandIconMode === 'custom' && (
                <div className="appearance-image-add" style={{ marginTop: '0.5rem', alignItems: 'center' }}>
                  {settings.layout.brandCustomIcon && (
                    <img
                      src={settings.layout.brandCustomIcon}
                      alt=""
                      referrerPolicy="no-referrer"
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '999px',
                        objectFit: 'cover',
                        border: '2px solid rgba(236, 72, 153, 0.35)',
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <input
                    className="appearance-input"
                    style={{ flex: 1 }}
                    placeholder="填入顶栏自定义图标外链 https://... 或点击右侧上传图片"
                    value={settings.layout.brandCustomIcon}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, brandCustomIcon: e.target.value },
                      })
                    }
                  />
                  <label className="wc-btn wc-btn-secondary" style={{ margin: 0, cursor: 'pointer' }}>
                    {uploadingKey === 'brand-icon' ? <Loader2 size={15} className="wc-spinner" /> : <Upload size={15} />}
                    上传图标
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        uploadAsset(file, 'banner', 'brand-icon', (url) => {
                          setSettings((prev) => ({
                            ...prev,
                            layout: { ...prev.layout, brandCustomIcon: url },
                          }));
                        });
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <Sparkles size={18} />
              全站卡片边框高亮与文章卡片悬停交互
            </h2>

            <div className="appearance-field">
              <label>全站任意卡片悬停高亮边框（文章卡 + 侧栏资料/公告/统计/日历/标签/音乐等全部卡片）</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
                {GLOBAL_CARD_BORDER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.layout.globalCardBorderHover === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, globalCardBorderHover: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-field">
              <label>文章标题与描述摘要悬停交互</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
                {CARD_TEXT_HOVER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.layout.cardTextHoverStyle === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, cardTextHoverStyle: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-field">
              <label>文章卡片悬停动效</label>
              <div className="appearance-choice-grid">
                {CARD_HOVER_STYLES.map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    className={`appearance-choice-card ${settings.layout.cardHoverStyle === st.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, cardHoverStyle: st.value },
                      })
                    }
                  >
                    <strong>{st.label}</strong>
                    <span>{st.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <SwitchRow
              title="显示标题左侧装饰竖线"
              desc="关闭后呈现极简大标题样式"
              checked={settings.layout.showTitleAccentBar}
              onChange={(v) =>
                setSettings({
                  ...settings,
                  layout: { ...settings.layout, showTitleAccentBar: v },
                })
              }
            />
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">首页文章列表与封面排版</h2>
            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>
                  <span>首页每页展示文章数</span>
                  <span className="appearance-range-val">{settings.layout.pageSize} 篇</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={3}
                    max={24}
                    step={1}
                    value={settings.layout.pageSize}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, pageSize: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>

              <div className="appearance-field">
                <label>全局文章封面显示策略</label>
                <select
                  className="appearance-select"
                  value={settings.layout.globalCoverDisplay}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      layout: {
                        ...settings.layout,
                        globalCoverDisplay: e.target.value as 'follow' | 'hide' | 'show',
                      },
                    })
                  }
                >
                  <option value="follow">跟随每篇文章各自的封面开关</option>
                  <option value="hide">全局隐藏所有文章封面</option>
                  <option value="show">全局强制显示有封面图的文章</option>
                </select>
              </div>
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>默认列表形态</label>
                <select
                  className="appearance-select"
                  value={settings.layout.listMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      layout: { ...settings.layout, listMode: e.target.value as 'list' | 'grid' },
                    })
                  }
                >
                  <option value="list">经典纵向列表 (List)</option>
                  <option value="grid">瀑布流多列卡片网格 (Grid)</option>
                </select>
              </div>

              <div className="appearance-field">
                <label>列表模式封面图位置</label>
                <select
                  className="appearance-select"
                  value={settings.layout.coverPosition}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      layout: { ...settings.layout, coverPosition: e.target.value as 'left' | 'right' },
                    })
                  }
                >
                  <option value="right">封面在右侧（默认）</option>
                  <option value="left">封面在左侧</option>
                </select>
              </div>

              <div className="appearance-field">
                <label>网格模式单卡最小宽度</label>
                <select
                  className="appearance-select"
                  value={settings.layout.cardWidth}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      layout: { ...settings.layout, cardWidth: e.target.value as 'compact' | 'regular' | 'relaxed' },
                    })
                  }
                >
                  <option value="compact">紧凑密排 (20rem)</option>
                  <option value="regular">标准卡片 (24rem · 推荐)</option>
                  <option value="relaxed">宽松大卡 (28rem)</option>
                </select>
              </div>
            </div>

            <div className="appearance-field">
              <label>文章封面布局形态</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
                {COVER_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.layout.coverStyle === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, coverStyle: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-field">
              <label>封面图片悬停触发方式</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                {COVER_HOVER_TRIGGER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.layout.coverHoverTrigger === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, coverHoverTrigger: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-field">
              <label>文章卡片日期、分类与字数样式</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
                {CARD_META_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.layout.cardMetaStyle === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        layout: { ...settings.layout, cardMetaStyle: opt.value },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="appearance-field">
              <label>文章卡片右上角分类小徽章显示范围</label>
              <div className="appearance-choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
                {COVER_BADGE_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.layout.coverCategoryBadgeMode === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        layout: {
                          ...settings.layout,
                          coverCategoryBadgeMode: opt.value,
                          showCoverCategoryBadge: opt.value !== 'off',
                        },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>



          <section className="wc-card appearance-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
              <h2 className="appearance-section-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                <PanelLeft size={18} />
                侧边栏总开关与单双栏模式
              </h2>
              <Link to="/appearance?tab=widgets" className="wc-btn wc-btn-primary">
                <Blocks size={14} /> 编排各页面左右组件
              </Link>
            </div>

            <div className="appearance-grid-3">
              <SwitchRow
                title="启用博客侧边栏"
                desc="关闭后正文将占满整行宽度"
                checked={settings.sidebar.enable}
                onChange={(v) => setSettings({ ...settings, sidebar: { ...settings.sidebar, enable: v } })}
              />
              <div className="appearance-field">
                <label>侧栏编排模式</label>
                <select
                  className="appearance-select"
                  value={settings.sidebar.arrangement}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sidebar: { ...settings.sidebar, arrangement: e.target.value as 'single' | 'dual' },
                    })
                  }
                >
                  <option value="dual">双侧栏三列布局</option>
                  <option value="single">单侧栏紧凑布局</option>
                </select>
              </div>
              <div className="appearance-field">
                <label>单栏时侧栏位置</label>
                <select
                  className="appearance-select"
                  value={settings.sidebar.side}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sidebar: { ...settings.sidebar, side: e.target.value as 'left' | 'right' },
                    })
                  }
                >
                  <option value="left">位于左侧</option>
                  <option value="right">位于右侧</option>
                </select>
              </div>
            </div>
          </section>
        </>
      )}

      {/* 3. 页面组件管理（按页面独立编排左右栏组件 + 二级组件库添加弹窗） */}
      {activeTab === 'widgets' && (
        <section className="wc-card appearance-section">
          <PageWidgetsManager
            onConfigure={(id,scope,col)=>setWidgetTarget({id,scope,col})}
            value={settings.pageWidgets}
            onChange={(nextPageWidgets) =>
              setSettings((prev) => ({
                ...prev,
                pageWidgets: nextPageWidgets,
              }))
            }
            onNotify={(msg) => toast.info(msg)}
          />
          {widgetTarget && <WidgetSettingsDialog target={widgetTarget} initial={settings} onClose={()=>setWidgetTarget(null)} onApply={s=>{setSettings(s);setWidgetTarget(null);}}/>}
        </section>
      )}

      {/* 4. 字体与文章（字体排版 + 文章目录 TOC + 代码块 + 版权推荐） */}
      {activeTab === 'article' && (
        <>
          <section className="wc-card appearance-section" aria-labelledby="article-entrance-title">
            <h2 className="appearance-section-title" id="article-entrance-title">文章定位动画</h2>
            <div className="appearance-choice-grid" aria-label="文章定位动画">
              {([
                ['float', '浮幕入场', '先回到顶部，再让文章和侧栏从下方浮入阅读位置。滚轮或触碰可随时打断。'],
                ['none', '无动画', '文章和侧栏直接显示在顶部，不做入场位移。'],
              ] as const).map(([value, label, desc]) => (
                <button key={value} type="button"
                  className={`appearance-choice-card ${settings.article.entranceMotion === value ? 'active' : ''}`}
                  aria-pressed={settings.article.entranceMotion === value}
                  onClick={() => setSettings({ ...settings, article: { ...settings.article, entranceMotion: value } })}>
                  <strong>{label}</strong><span>{desc}</span>
                </button>
              ))}
            </div>
            <p className="appearance-hint">保存后，下次打开文章即生效。手机窄屏、系统减少动态效果、返回和目录跳转不播放入场动画。</p>
          </section>

          <section className="wc-card appearance-section">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <h2 className="appearance-section-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                <Type size={18} />
                标题字体、正文字体与代码块字体（点击卡片直接预览与选用）
              </h2>
              <button
                type="button"
                className="wc-btn wc-btn-secondary"
                onClick={() => {
                  setSettings((prev) => ({
                    ...prev,
                    layout: { ...prev.layout, showTitleAccentBar: false },
                    fonts: {
                      ...prev.fonts,
                      headingPreset: 'cjkfonts-allseto',
                      headingWeight: 700,
                      cardTitleSize: 24,
                      cjkPreset: 'zen-maru-gothic',
                      latinPreset: 'zen-maru-gothic',
                    },
                  }));
                  toast.info('已套用「全濑体粗标题 (24px·700) + 禅丸圆体清爽正文」组合，请查看底部预览并点击保存');
                }}
              >
                <Sparkles size={15} />
                套用推荐手写标题 + 圆体正文
              </button>
            </div>
            <p className="appearance-hint">
              标题可独立指定全濑体等手写字体，正文搭配清爽圆体或无衬线字，兼顾视觉层次与长文阅读体验。
            </p>

            <div className="appearance-font-card">
              <div className="appearance-field">
                <label>独立标题字体 (Heading Font · 用于文章标题与卡片标题)</label>
                <p className="appearance-hint">
                  默认「跟随中文字体」；也可单独为标题指定「cjkFonts 全濑体」等手写/艺术字体，与正文形成高级层次对比。
                </p>
                <div className="appearance-font-grid">
                  <button
                    type="button"
                    className={`appearance-font-option ${settings.fonts.headingPreset === 'inherit' ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        fonts: { ...settings.fonts, headingPreset: 'inherit' },
                      })
                    }
                  >
                    <div className="appearance-font-option-head">
                      <span className="appearance-font-option-name">跟随中文字体（默认）</span>
                      <span className="appearance-font-option-tag">统一风格</span>
                    </div>
                    <div
                      className="appearance-font-sample"
                      style={{ fontFamily: resolvePreviewSansFamily(), fontWeight: settings.fonts.headingWeight }}
                    >
                      云函数和负载均衡 · MySQL 核心笔记
                    </div>
                  </button>
                  {CJK_FONT_OPTIONS.filter((o) => o.value !== 'custom' && o.value !== 'default').map((opt) => (
                    <button
                      key={`heading-${opt.value}`}
                      type="button"
                      className={`appearance-font-option ${settings.fonts.headingPreset === opt.value ? 'active' : ''}`}
                      onClick={() =>
                        setSettings({
                          ...settings,
                          fonts: { ...settings.fonts, headingPreset: opt.value },
                        })
                      }
                    >
                      <div className="appearance-font-option-head">
                        <span className="appearance-font-option-name">{opt.label}</span>
                        <span className="appearance-font-option-tag">{opt.tag}</span>
                      </div>
                      <div
                        className="appearance-font-sample"
                        style={{ fontFamily: opt.family, fontWeight: settings.fonts.headingWeight, fontSynthesis: 'weight style' }}
                      >
                        云函数和负载均衡 · MySQL 核心笔记
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {renderFontRole(
              'cjk',
              '中文字体 (CJK · 正文主体)',
              '每张卡片均已按对应字体实时渲染，点击即可选中并可在底部综合预览区查看混排效果',
              CJK_FONT_OPTIONS,
            )}
            {renderFontRole(
              'latin',
              '英文字体与数字 (Latin)',
              '优先渲染正文中的英文字母、标点与数字，与中文字体自动混排',
              LATIN_FONT_OPTIONS,
            )}
            {renderFontRole(
              'mono',
              '代码块等宽字体 (Monospace)',
              '用于 Markdown 行内代码、Expressive Code 代码块与终端输出',
              MONO_FONT_OPTIONS,
            )}
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">标题粗细、字号、行高与综合排版预览</h2>
            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>标题字重 (Heading Weight · 全濑体推荐 700 粗体)</label>
                <select
                  className="appearance-select"
                  value={settings.fonts.headingWeight}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      fonts: { ...settings.fonts, headingWeight: Number(e.target.value) },
                    })
                  }
                >
                  <option value={500}>适中 (500)</option>
                  <option value={600}>半粗 (600)</option>
                  <option value={700}>粗体 (700)</option>
                  <option value={800}>特粗 (800)</option>
                </select>
              </div>

              <div className="appearance-field">
                <label>
                  <span>首页文章卡片标题字号</span>
                  <span className="appearance-range-val">{settings.fonts.cardTitleSize} px</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={18}
                    max={28}
                    step={1}
                    value={settings.fonts.cardTitleSize}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        fonts: { ...settings.fonts, cardTitleSize: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>
                  <span>全站桌面基准字号</span>
                  <span className="appearance-range-val">{settings.fonts.baseFontSize} px</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={14}
                    max={19}
                    step={1}
                    value={settings.fonts.baseFontSize}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        fonts: { ...settings.fonts, baseFontSize: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>

              <div className="appearance-field">
                <label>
                  <span>文章正文行高</span>
                  <span className="appearance-range-val">{settings.fonts.articleLineHeight.toFixed(2)}</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={1.45}
                    max={2.15}
                    step={0.05}
                    value={settings.fonts.articleLineHeight}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        fonts: { ...settings.fonts, articleLineHeight: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>

              <div className="appearance-field">
                <label>
                  <span>代码块字号</span>
                  <span className="appearance-range-val">{settings.fonts.codeFontSize} px</span>
                </label>
                <div className="appearance-range-row">
                  <input
                    type="range"
                    min={12}
                    max={18}
                    step={1}
                    value={settings.fonts.codeFontSize}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        fonts: { ...settings.fonts, codeFontSize: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div
              className="appearance-font-preview"
              style={{
                fontFamily: resolvePreviewSansFamily(),
                fontSize: `${settings.fonts.baseFontSize}px`,
                lineHeight: settings.fonts.articleLineHeight,
                fontSynthesis: 'weight style',
              }}
            >
              <div
                style={{
                  fontFamily: resolvePreviewHeadingFamily(),
                  fontWeight: settings.fonts.headingWeight,
                  fontSize: `${settings.fonts.cardTitleSize}px`,
                  lineHeight: 1.35,
                  marginBottom: '0.5rem',
                  fontSynthesis: 'weight style',
                }}
              >
                云函数和负载均衡 · MySQL 知识点和命令
              </div>
              <p style={{ margin: 0 }}>
                这是一段中英文混排示例：Shirone 与 Eysnter 深度融合，支持 MySQL 实时保存与 SSR 立即生效，
                数字 0123456789 与 Material 3 Expressive 视觉层级保持清晰通透。
              </p>
              <pre
                style={{
                  fontSize: `${settings.fonts.codeFontSize}px`,
                  fontFamily: resolvePreviewMonoFamily(),
                }}
              >
                <code>{`const blog = { theme: "Shirone M3E", hue: ${settings.theme.hue}, liveReload: true };\nconsole.log("Hello, Eysnter Blog!");`}</code>
              </pre>
            </div>
          </section>

          {/* 文章目录与代码块配置 */}
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <ListTree size={18} />
              文章目录 (TOC) 个性化
            </h2>
            <TocFields settings={settings} setSettings={setSettings} />
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <FileCode2 size={18} />
              代码块高亮主题
            </h2>
            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>浅色模式代码块主题 (Expressive Code)</label>
                <select
                  className="appearance-select"
                  value={settings.article.codeLightTheme}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: { ...settings.article, codeLightTheme: e.target.value },
                    })
                  }
                >
                  {CODE_THEMES_LIGHT.map((th) => (
                    <option key={th} value={th}>
                      {th}
                    </option>
                  ))}
                </select>
              </div>
              <div className="appearance-field">
                <label>深色模式代码块主题 (Expressive Code)</label>
                <select
                  className="appearance-select"
                  value={settings.article.codeDarkTheme}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: { ...settings.article, codeDarkTheme: e.target.value },
                    })
                  }
                >
                  {CODE_THEMES_DARK.map((th) => (
                    <option key={th} value={th}>
                      {th}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <SwitchRow
              title="代码块显示行号"
              desc="关闭后隐藏代码块左侧行号槽，更适合极简窄屏阅读"
              checked={settings.article.showLineNumbers}
              onChange={(v) =>
                setSettings({ ...settings, article: { ...settings.article, showLineNumbers: v } })
              }
            />
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">文章详情页阅读增强</h2>
            <div className="appearance-grid-2">
              <SwitchRow
                title="显示「复制文章链接」分享按钮"
                checked={settings.article.shareEnable}
                onChange={(v) =>
                  setSettings({ ...settings, article: { ...settings.article, shareEnable: v } })
                }
              />
              <SwitchRow
                title="启用过时文章提醒条"
                desc="文章距上次更新超过设定天数时自动在顶部展示提示"
                checked={settings.article.lastUpdatedEnable}
                onChange={(v) =>
                  setSettings({ ...settings, article: { ...settings.article, lastUpdatedEnable: v } })
                }
              />
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>过时提醒触发天数</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  className="appearance-input"
                  value={settings.article.lastUpdatedMinDays}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: {
                        ...settings.article,
                        lastUpdatedMinDays: Math.max(1, Number(e.target.value) || 180),
                      },
                    })
                  }
                />
              </div>
              <div className="appearance-field">
                <label>相关推荐文章条数 (0-8)</label>
                <input
                  type="number"
                  min={0}
                  max={8}
                  className="appearance-input"
                  value={settings.article.relatedCount}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: {
                        ...settings.article,
                        relatedCount: Math.min(8, Math.max(0, Number(e.target.value) || 0)),
                      },
                    })
                  }
                />
              </div>
              <div className="appearance-field">
                <label>随便看看文章条数 (0-8)</label>
                <input
                  type="number"
                  min={0}
                  max={8}
                  className="appearance-input"
                  value={settings.article.randomCount}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: {
                        ...settings.article,
                        randomCount: Math.min(8, Math.max(0, Number(e.target.value) || 0)),
                      },
                    })
                  }
                />
              </div>
            </div>

            <SwitchRow
              title="启用文末文章探索卡片（相关推荐 / 随便看看）"
              checked={settings.article.discoveryEnable}
              onChange={(v) =>
                setSettings({ ...settings, article: { ...settings.article, discoveryEnable: v } })
              }
            />

            <SwitchRow
              title="显示文末版权声明卡片"
              checked={settings.article.licenseEnable}
              onChange={(v) =>
                setSettings({ ...settings, article: { ...settings.article, licenseEnable: v } })
              }
            />

            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>版权协议名称</label>
                <input
                  className="appearance-input"
                  value={settings.article.licenseName}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: { ...settings.article, licenseName: e.target.value },
                    })
                  }
                />
              </div>
              <div className="appearance-field">
                <label>版权协议详情链接</label>
                <input
                  className="appearance-input"
                  value={settings.article.licenseUrl}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: { ...settings.article, licenseUrl: e.target.value },
                    })
                  }
                />
              </div>
            </div>
          </section>
        </>
      )}

      {/* 5. 高级与配置（建站日期/交互/页脚/CSS + 缓存推送/导入导出/重置） */}
      {activeTab === 'manage' && (
        <>
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <Sliders size={18} />
              建站时间与桌面交互控件
            </h2>
            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>建站运行起始日期</label>
                <input
                  type="date"
                  className="appearance-input"
                  value={settings.extras.siteStartDate}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      extras: { ...settings.extras, siteStartDate: e.target.value },
                    })
                  }
                />
                <p className="appearance-hint">用于计算前台侧栏统计与站点仪表盘的运行天数</p>
              </div>
              <div className="appearance-field">
                <label>悬浮操作按钮 (FAB) 位置</label>
                <select
                  className="appearance-select"
                  value={settings.extras.fabAlign}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      extras: { ...settings.extras, fabAlign: e.target.value as 'end' | 'start' },
                    })
                  }
                >
                  <option value="end">右下角（默认）</option>
                  <option value="start">左下角</option>
                </select>
              </div>
              <div className="appearance-field">
                <label>悬浮操作按钮尺寸</label>
                <select
                  className="appearance-select"
                  value={settings.extras.fabSize}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      extras: { ...settings.extras, fabSize: e.target.value as 'small' | 'medium' },
                    })
                  }
                >
                  <option value="medium">标准尺寸 (Medium)</option>
                  <option value="small">精致小号 (Small)</option>
                </select>
              </div>
            </div>

            <SwitchRow
              title="启用右下角悬浮控制按钮 (FAB)"
              desc="包含返回顶部、返回首页与文章悬浮目录按钮"
              checked={settings.extras.fabEnable}
              onChange={(v) => setSettings({ ...settings, extras: { ...settings.extras, fabEnable: v } })}
            />

            <div className="appearance-field">
              <label>网页右键菜单行为</label>
              <div className="appearance-choice-grid">
                {RIGHT_CLICK_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-choice-card ${settings.extras.rightClickMode === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        extras: {
                          ...settings.extras,
                          rightClickMode: opt.value,
                          contextMenuEnable: opt.value === 'custom',
                        },
                      })
                    }
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <Sparkles size={18} />
              可爱鼠标光标样式（选择即应用到后台）
            </h2>
            <div className="appearance-cursor-grid">
              {CURSOR_PRESET_OPTIONS.map((opt) => { return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`appearance-cursor-card ${settings.extras.cursorPreset === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        extras: { ...settings.extras, cursorPreset: opt.value },
                      })
                    }
                  >
                    <div className="appearance-cursor-thumb">
                      {opt.preview ? (
                        <img src={opt.preview} alt={opt.label} style={settings.extras.cursorPreset === opt.value ? { width: settings.extras.cursorSize, height: settings.extras.cursorSize, objectFit: "contain" } : undefined} />
                      ) : opt.value === 'custom' && settings.extras.cursorCustomUrl ? (
                        <img src={settings.extras.cursorCustomUrl} alt="自定义光标" style={{ width: settings.extras.cursorSize, height: settings.extras.cursorSize, objectFit: "contain" }} />
                      ) : (
                        <span className="appearance-cursor-placeholder">
                          {opt.value === 'default' ? '↖' : '+'}
                        </span>
                      )}
                    </div>
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </button>
                );
              })}
            </div>

            <div className="appearance-field" style={{ marginTop: '1rem' }}>
              <label htmlFor="cursor-size-control">
                <span>光标大小</span>
                <span className="appearance-range-val">{settings.extras.cursorSize} px</span>
              </label>
              <div className="appearance-range-row">
                <input id="cursor-size-control" type="range" min={24} max={64} step={8}
                  value={settings.extras.cursorSize}
                  disabled={settings.extras.cursorPreset === 'default'}
                  onChange={(e) => setSettings((prev) => ({ ...prev, extras: { ...prev.extras, cursorSize: normalizeCursorSize(e.target.value) } }))}
                  aria-label="光标大小"/>
                <button type="button" className="wc-btn wc-btn-secondary" onClick={() => setSettings((prev) => ({ ...prev, extras: { ...prev.extras, cursorSize: 32 }}))}>恢复默认</button>
              </div>
              <small>调整时后台光标即时缩放；保存后前台使用同一尺寸。系统光标大小由操作系统控制，外链图片需支持跨域才能缩放。</small>
            </div>
            {settings.extras.cursorPreset === 'custom' && (
              <div className="appearance-field" style={{ marginTop: '0.25rem' }}>
                <label>自定义光标图片地址（推荐 48×48 或 64×64 透明 PNG）</label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    className="appearance-input"
                    style={{ flex: 1 }}
                    placeholder="填入图片 URL 或点击右侧上传透明 PNG..."
                    value={settings.extras.cursorCustomUrl}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        extras: { ...settings.extras, cursorCustomUrl: e.target.value },
                      })
                    }
                  />
                  <label className="wc-btn wc-btn-secondary" style={{ cursor: 'pointer', flexShrink: 0 }}>
                    {uploadingKey === 'cursor-custom' ? (
                      <Loader2 size={15} className="wc-spinner" />
                    ) : (
                      <Upload size={15} />
                    )}
                    上传光标图
                    <input
                      type="file"
                      accept="image/png,image/webp,image/svg+xml,.cur"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) {
                          void uploadAsset(f, 'banner', 'cursor-custom', (url) =>
                            setSettings((prev) => ({
                              ...prev,
                              extras: { ...prev.extras, cursorPreset: 'custom', cursorCustomUrl: url },
                            })),
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            )}
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <Sparkles size={18} />
              二次元看板娘 (Spine / Live2D)
            </h2>
            <div className="appearance-grid-2">
              <SwitchRow
                title="启用前台看板娘"
                desc="支持点击切换表情、互动对话气泡与一键收起唤醒"
                checked={settings.extras.mascot.enable}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      mascot: { ...settings.extras.mascot, enable: v },
                    },
                  })
                }
              />
              <SwitchRow
                title="移动端自动隐藏"
                desc="在手机等窄屏设备隐藏看板娘，避免遮挡正文阅读"
                checked={settings.extras.mascot.hideOnMobile}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      mascot: { ...settings.extras.mascot, hideOnMobile: v },
                    },
                  })
                }
              />
            </div>

            {settings.extras.mascot.enable && (
              <>
                <div className="appearance-field">
                  <label>选择看板娘角色模型</label>
                  <div className="appearance-choice-grid">
                    {MASCOT_MODEL_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`appearance-choice-card ${settings.extras.mascot.model === opt.value ? 'active' : ''}`}
                        onClick={() =>
                          setSettings({
                            ...settings,
                            extras: {
                              ...settings.extras,
                              mascot: { ...settings.extras.mascot, model: opt.value },
                            },
                          })
                        }
                      >
                        <strong>{opt.label}</strong>
                        <span>{opt.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="appearance-grid-3">
                  <div className="appearance-field">
                    <label>停靠位置</label>
                    <select
                      className="appearance-select"
                      value={settings.extras.mascot.position}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          extras: {
                            ...settings.extras,
                            mascot: {
                              ...settings.extras.mascot,
                              position: e.target.value as 'bottom-left' | 'bottom-right',
                            },
                          },
                        })
                      }
                    >
                      <option value="bottom-left">左下角（默认，不挡悬浮钮）</option>
                      <option value="bottom-right">右下角（自动避让返回顶部）</option>
                    </select>
                  </div>
                  <div className="appearance-field">
                    <label>显示尺寸</label>
                    <select
                      className="appearance-select"
                      value={settings.extras.mascot.size}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          extras: {
                            ...settings.extras,
                            mascot: {
                              ...settings.extras.mascot,
                              size: e.target.value as 'small' | 'medium' | 'large',
                            },
                          },
                        })
                      }
                    >
                      <option value="small">精致小号</option>
                      <option value="medium">标准适中（默认）</option>
                      <option value="large">大号醒目</option>
                    </select>
                  </div>
                  <div className="appearance-field">
                    <label>首句欢迎语</label>
                    <input
                      type="text"
                      className="appearance-input"
                      value={settings.extras.mascot.greeting}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          extras: {
                            ...settings.extras,
                            mascot: { ...settings.extras.mascot, greeting: e.target.value },
                          },
                        })
                      }
                      placeholder="你好呀！欢迎来到 Eysnter 的博客 ✨"
                    />
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">访客显示设置面板权限</h2>
            <p className="appearance-hint">
              控制前台右上角「显示设置」浮窗中允许访客自行调整的项目（访客修改仅保存在其个人浏览器本地）。
            </p>
            <div className="appearance-grid-2">
              <SwitchRow
                title="允许切换 9 宫格配色风格"
                checked={settings.extras.visitorPanel.colorStyle}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      visitorPanel: { ...settings.extras.visitorPanel, colorStyle: v },
                    },
                  })
                }
              />
              <SwitchRow
                title="允许切换 Color Spec (2021 / 2025)"
                checked={settings.extras.visitorPanel.colorSpec}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      visitorPanel: { ...settings.extras.visitorPanel, colorSpec: v },
                    },
                  })
                }
              />
              <SwitchRow
                title="允许切换纯色 / 横幅背景模式"
                checked={settings.extras.visitorPanel.wallpaperMode}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      visitorPanel: { ...settings.extras.visitorPanel, wallpaperMode: v },
                    },
                  })
                }
              />
              <SwitchRow
                title="允许切换列表 / 网格排版"
                checked={settings.extras.visitorPanel.layoutMode}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      visitorPanel: { ...settings.extras.visitorPanel, layoutMode: v },
                    },
                  })
                }
              />
              <SwitchRow
                title="允许切换背景纹理预设"
                checked={settings.extras.visitorPanel.texture}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      visitorPanel: { ...settings.extras.visitorPanel, texture: v },
                    },
                  })
                }
              />
              <SwitchRow
                title="允许开启「减少动效」开关"
                checked={settings.extras.visitorPanel.reduceMotion}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    extras: {
                      ...settings.extras,
                      visitorPanel: { ...settings.extras.visitorPanel, reduceMotion: v },
                    },
                  })
                }
              />
            </div>
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">自定义页脚与高级 CSS</h2>
            <div className="appearance-field">
              <label>页脚自定义附加 HTML（例如备案号、萌备链接、运行声明）</label>
              <textarea
                className="appearance-textarea code"
                placeholder={'例如：<a href="https://beian.miit.gov.cn/" target="_blank">鄂ICP备xxxxxxxx号</a>'}
                value={settings.extras.footerCustomHtml}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    extras: { ...settings.extras, footerCustomHtml: e.target.value },
                  })
                }
              />
            </div>

            <div className="appearance-field">
              <label>自定义全局 CSS（注入前台页面 &lt;head&gt;）</label>
              <textarea
                className="appearance-textarea code"
                style={{ minHeight: '130px' }}
                placeholder={'/* 示例：微调标题样式或局部配色 */\n:root {\n  /* --sidebar-width: 18rem; */\n}'}
                value={settings.extras.customCss}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    extras: { ...settings.extras, customCss: e.target.value },
                  })
                }
              />
            </div>
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <FolderCog size={18} />
              全局同步与备份恢复
            </h2>

            <div className="appearance-manage-card">
              <div className="appearance-manage-info">
                <strong>推送最新外观给老访客（v{settings.version}）</strong>
                <span>递增配置版本号，覆盖老访客浏览器缓存的旧主题。</span>
              </div>
              <button
                type="button"
                className="wc-btn wc-btn-primary"
                disabled={saving}
                onClick={handlePushToVisitors}
              >
                {saving ? <Loader2 size={15} className="wc-spinner" /> : <RefreshCw size={15} />}
                立即推送
              </button>
            </div>

            <div className="appearance-manage-card">
              <div className="appearance-manage-info">
                <strong>导出配置备份 (JSON)</strong>
                <span>将当前全部博客个性化配置导出为本地 JSON 文件。</span>
              </div>
              <button type="button" className="wc-btn wc-btn-secondary" onClick={handleExportJson}>
                <Download size={15} />
                导出 JSON
              </button>
            </div>

            <div className="appearance-manage-card">
              <div className="appearance-manage-info">
                <strong>导入配置恢复 (JSON)</strong>
                <span>选择备份的 JSON 文件一键恢复并写入数据库。</span>
              </div>
              <button
                type="button"
                className="wc-btn wc-btn-secondary"
                disabled={saving}
                onClick={() => importInputRef.current?.click()}
              >
                <Upload size={15} />
                选择文件导入
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleImportJson(f);
                }}
              />
            </div>
          </section>

          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title" style={{ color: '#dc2626' }}>
              <AlertTriangle size={18} />
              危险操作
            </h2>

            <div className="appearance-manage-card danger-zone">
              <div className="appearance-manage-info">
                <strong>重置全部博客外观</strong>
                <span>将全部博客外观板块恢复为出厂默认（不影响后台样式）。</span>
              </div>
              <button
                type="button"
                className="wc-btn wc-btn-danger-soft"
                disabled={saving}
                onClick={handleResetAllSections}
              >
                <RotateCcw size={15} />
                重置全部样式
              </button>
            </div>
          </section>

          <section className="wc-card appearance-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <h2 className="appearance-section-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                配置快照 (JSON)
              </h2>
              <button
                type="button"
                className="wc-btn wc-btn-secondary"
                onClick={() => setShowJsonSnapshot((v) => !v)}
              >
                {showJsonSnapshot ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                {showJsonSnapshot ? '收起 JSON' : '展开查看'}
              </button>
            </div>
            {showJsonSnapshot && (
              <pre className="appearance-json-box">{JSON.stringify(settings, null, 2)}</pre>
            )}
          </section>
        </>
      )}

      {/* 底部浮动未保存提醒条 */}
      {isDirty && (
        <div className="wc-floating-savebar" role="status" aria-live="polite">
          <span className="wc-floating-savebar-dot" />
          <span className="wc-floating-savebar-text">当前页面有未保存修改</span>
          <div className="wc-floating-savebar-actions">
            <button type="button" className="wc-btn wc-btn-secondary" onClick={handleDiscard}>
              <Undo2 size={14} /> 放弃
            </button>
            <button
              type="button"
              className="wc-btn wc-btn-primary"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? <Loader2 size={14} className="wc-spinner" /> : <Save size={14} />}
              {saving ? '保存中...' : '保存并生效'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
