import { resetArticleScope } from '../utils/articleScopeReset';
import { publicBlogHref } from '../utils/publicBlogNavigation';
import {FontPreviewCard} from '../components/FontPreviewCard';
import {IslandClockStyleControls} from '../components/IslandClockStyleControls';
import { InspectorDefaultsProvider, InspectorDefault, useInspectorDefaults, WidgetCollapseDefault, defaultWidgetCount } from '../components/InspectorDefaults';
import {AppearanceDraftGuard,useAppearanceConfirmation} from '../components/AppearanceSafeguard';
import {useAppearanceHistory,equalAppearanceValue} from '../utils/useAppearanceHistory';
import {HistoryButtons,useHistoryShortcuts,useInputEditGroup} from '../components/AppearanceHistoryTools';

import { DEFAULT_ISLAND_ARTICLE_CARD_SETTINGS, normalizeIslandArticleCardSettings, type IslandArticleCardSettings } from "../utils/islandArticleCardSettings";
import StudioContextControls from '../components/StudioContextControls';
import {IslandLayoutControls,IslandFeedControls,IslandArticleWidthControl} from '../components/IslandLayoutControls';
import {IslandTypographyControls} from '../components/IslandTypographyControls';
import { useEffect, useRef, useState, type SetStateAction } from 'react';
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
  MoreHorizontal,
} from 'lucide-react';
import { getAuthToken } from '../config/api';
import { useToast } from '../components/useToast';
import {studioLocalAsset, type StudioGroup} from '../components/StudioSettingsGroups';
import {createPortal} from 'react-dom';
import PageWidgetsManager from '../components/PageWidgetsManager';
import { SiteSkinPresetSection, IslandThemeSettingsSection, CreativeAtmosphereSection } from '../components/AppearanceSkinAndEffects';
import type { DashboardSectionPref } from '../components/WidgetStudioExtras';
import {StyleChoices} from '../components/StyleChoices';
import AppearanceLivePreview from '../components/AppearanceLivePreview';
import QuickPersonalization from '../components/QuickPersonalization';
import {ArticleStyleSample} from '../components/StyleThumbnail';
import {
  DEFAULT_ISLAND_PAGE_WIDGETS,
  DEFAULT_PAGE_WIDGETS,
  clonePageWidgets,
  normalizeAdminIslandPageWidgets,
  normalizeAdminPageWidgets,
  sanitizeCustomWidgets,
  sanitizeCenterCardBackgrounds, sanitizeCenterCardMinHeights, type CenterCardMinHeights,
  sanitizeCardBgPresets,
  applyCenterCardBackgroundChange,
  clearSideBackgrounds,
  findDuplicateSideBackgrounds,
  type CenterCardBackgrounds,
  type CardBgPreset,
  resolveWidgetCatalogEntry,
  type CustomWidgetDef,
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

export type IslandAccentId = 'mint' | 'peach' | 'amber' | 'matcha' | 'lavender';
export type IslandPaperPattern = 'dots' | 'grid' | 'grain' | 'lined' | 'cross' | 'sprinkles' | 'plain' | 'starlight' | 'cyber-dots' | 'topography' | 'geometric' | 'sakura';
export type IslandColorStyle = 'native' | 'tonalSpot' | 'vibrant' | 'content' | 'expressive' | 'rainbow' | 'fruitSalad' | 'monochrome' | 'neutral' | 'fidelity';
export type IslandWallpaperStyle = 'aemeath-hero' | 'journal-hero' | 'banner-waves' | 'glass-overlay' | 'none';
export type IslandCardPatternMode = 'colorful' | 'cream' | 'dashed';
export type IslandCursorStyle = 'system' | 'island-default' | 'island-raindrop';
export type IslandClockStyle = "digital" | "analog" | "flip" | "lcd";
export type IslandChartTooltipMode = 'docked' | 'floating' | 'corner' | 'smart';

export interface IslandThemeSettings extends IslandArticleCardSettings {
  pageWidthSingle: number;
  pageWidthDual: number;
  pageWidthSolo: number;
  sidebarLeftWidth: number;
  sidebarRightWidth: number;
  articleMaxWidth: number;
  columnGap: number;
  pageSize: number;
  listMode: "grid" | "list" | "list-right";
  globalCoverDisplay: "follow" | "hide" | "show";
  showCategoryBar: boolean;
  mobileMainFirst: boolean;
  mobileCompactHero: boolean;
  excludeFeatured: boolean;
  innerWallpaperMode: "follow" | "none" | "overlay";
  sidebarEnable: boolean;
  sidebarArrangement: "single" | "dual";
  sidebarSide: "left" | "right";
  accent: IslandAccentId;
  paperPattern: IslandPaperPattern;
  colorStyle: IslandColorStyle;
  textureOpacity: number;
  textureMotion: boolean;
  wallpaperStyle: IslandWallpaperStyle;
  wallpaperNavPosition: 'wallpaper' | 'content';
  allowVisitorDisplaySettings: boolean;
  referencePackEnabled: boolean;
  homeCardStyle: 'auto' | 'rain-postcard' | 'glass' | 'journal' | 'summer-letter';
  wallpaperWaves: boolean;
  wallpaperStickers: boolean;
  wallpaperScrollZoom: boolean;
  wallpaperDim: number;
  wallpaperGlassBlur: number;
  wallpaperGlassOpacity: number;
  cardPatternMode: IslandCardPatternMode;
  showWashiTape: boolean;
  showTornEdge: boolean;
  showHighlighter: boolean;
  showHudClock: boolean;
  clockStyle: IslandClockStyle;
  fonts: AppearanceSettings["fonts"];
  centerCardBackgrounds: CenterCardBackgrounds;
  centerCardMinHeights: CenterCardMinHeights;
  cardBgPresets: CardBgPreset[];
  dashboardSections: DashboardSectionPref[];
  showHomeCarousel: boolean;
  collapseEmptySidebars: boolean;
  cursor: IslandCursorStyle;
  profileCardStyle: ProfileCardStyle;
  chartTooltipMode: IslandChartTooltipMode;
}

const DEFAULT_ISLAND_FONTS: AppearanceSettings["fonts"]={
 cjkPreset:"default",cjkCustomName:"",cjkCustomUrl:"",
 latinPreset:"default",latinCustomName:"",latinCustomUrl:"",
 monoPreset:"default",monoCustomName:"",monoCustomUrl:"",
 headingPreset:"inherit",headingWeight:800,cardTitleSize:17.5,baseFontSize:15.5,articleLineHeight:1.85,codeFontSize:14,
};
export function restoreIslandDecorDefaults(current:IslandThemeSettings):IslandThemeSettings{
 const keys=['accent','paperPattern','colorStyle','textureOpacity','textureMotion','wallpaperStyle','wallpaperNavPosition','allowVisitorDisplaySettings','referencePackEnabled','homeCardStyle','wallpaperWaves','wallpaperStickers','wallpaperScrollZoom','wallpaperDim','wallpaperGlassBlur','wallpaperGlassOpacity','cardPatternMode','showWashiTape','showTornEdge','showHighlighter','showHomeCarousel','collapseEmptySidebars','cursor','chartTooltipMode'] as const;
 return {...current,...Object.fromEntries(keys.map(k=>[k,DEFAULT_ISLAND_SETTINGS[k]]))};
}
export const DEFAULT_ISLAND_SETTINGS: IslandThemeSettings = {
    pageWidthSingle: 1120,
    pageWidthDual: 1360,
    pageWidthSolo: 960,
    sidebarLeftWidth: 268,
    sidebarRightWidth: 276,
    articleMaxWidth: 0,
    columnGap: 22,
    pageSize: 8,
    ...DEFAULT_ISLAND_ARTICLE_CARD_SETTINGS,
    listMode: "grid",
    globalCoverDisplay: "follow",
    showCategoryBar: true,
    mobileMainFirst: true,
    mobileCompactHero: false,
    excludeFeatured: false,
    innerWallpaperMode: "follow",
    sidebarEnable: true,
    sidebarArrangement: "dual",
    sidebarSide: "left",
  accent: 'mint',
  paperPattern: 'dots',
  colorStyle:'native',
  textureOpacity:0.12,
  textureMotion:true,
  wallpaperStyle: 'aemeath-hero',
  wallpaperNavPosition: 'wallpaper',
  allowVisitorDisplaySettings: true,
  referencePackEnabled: true,
  homeCardStyle: 'auto',
  wallpaperWaves: true,
  wallpaperStickers: true,
  wallpaperScrollZoom: true,
  wallpaperDim: 0.24,
  wallpaperGlassBlur: 12,
  wallpaperGlassOpacity: 0.82,
  cardPatternMode: 'colorful',
  showWashiTape: true,
  showTornEdge: true,
  showHighlighter: true,
  showHudClock: true,
  clockStyle: "digital",
  fonts: {...DEFAULT_ISLAND_FONTS},
  centerCardBackgrounds: {}, centerCardMinHeights:{},
  cardBgPresets: [],
  dashboardSections: [
    {id:'metrics',visible:true},{id:'trend',visible:true},{id:'rhythm',visible:true},
    {id:'activity',visible:true},{id:'donuts',visible:true},{id:'map',visible:true},
  ],
  showHomeCarousel: true,
  collapseEmptySidebars: false,
  cursor: 'island-default',
  profileCardStyle: 'witchcat',
  chartTooltipMode: 'docked',
};

export interface AppearanceSettings {
  version: number;
  theme: {
    hue: number;
    style: string;
    spec: '2021' | '2025';
    defaultMode: 'light' | 'dark' | 'auto';
    fixedHue: boolean;
    wallpaperMode: 'banner' | 'fullscreen' | 'overlay' | 'none';
    fullscreenLayout: 'classic' | 'hero';
    overlayOpacity: number;
    overlayBlur: number;
    overlayCardOpacity: number;
    fullscreenBlurRampEnable: boolean;
    textureEnable: boolean;
    texturePreset: 'none' | 'starlight' | 'cyber-dots' | 'topography' | 'geometric' | 'sakura';
    textureOpacity: number;
    textureMotion: boolean;
    skinPreset: 'default' | 'sakura-story' | 'starlight-neon' | 'qinglan-scroll' | 'sunset-amber' | 'minimal-paper';
    siteTheme?: 'shirone' | 'island-journal';
    allowVisitorSiteThemeSwitch?: boolean;
    siteThemeVersion?: number;
  };
  island: IslandThemeSettings;
  banner: {
    innerBannerMode: "auto" | "original" | "compact" | "hidden";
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
    showCategoryBar: boolean;
    mobileMainFirst: boolean;
    dashboardDemoData: boolean;
    dashboardSections: DashboardSectionPref[];
  centerCardBackgrounds: CenterCardBackgrounds;
  centerCardMinHeights: CenterCardMinHeights;
  cardBgPresets: CardBgPreset[];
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
    particles: {
      enable: boolean;
      style: 'sakura' | 'stardust' | 'snow' | 'firefly';
      density: 'low' | 'medium' | 'high';
    };
    calendarMilestones: Array<{ month: number; day: number; label: string; emoji?: string }>;
    greetingSignature: string;
    comments: {
      enable: boolean;
      requireModeration: boolean;
      guestbookWelcome: string;
      blockedKeywords: string;
    };
  };
  customWidgets: CustomWidgetDef[];
  pageWidgets: PageWidgetsConfig;
  islandPageWidgets: PageWidgetsConfig;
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
    fullscreenLayout: 'classic',
    overlayOpacity: 0.8,
    overlayBlur: 10,
    overlayCardOpacity: 0.6,
    fullscreenBlurRampEnable: true,
    textureEnable: true,
    texturePreset: 'starlight',
    textureOpacity: 0.12,
    textureMotion: true,
    skinPreset: 'default',
    siteTheme: 'shirone',
    allowVisitorSiteThemeSwitch: true,
    siteThemeVersion: 1,
  },
  island: { ...DEFAULT_ISLAND_SETTINGS },
  banner: {
    innerBannerMode: "auto",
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
    showCategoryBar: true,
    mobileMainFirst: true,
    dashboardDemoData: false,
    centerCardBackgrounds: {}, centerCardMinHeights:{},
    cardBgPresets: [],
    dashboardSections: [
      { id: 'metrics', visible: true },
      { id: 'trend', visible: true },
      { id: 'rhythm', visible: true },
      { id: 'activity', visible: true },
      { id: 'donuts', visible: true },
      { id: 'map', visible: true },
    ],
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
    particles: {
      enable: true,
      style: 'sakura',
      density: 'low',
    },
    calendarMilestones: [{ month: 3, day: 20, label: '博客建站纪念日', emoji: '🎂' }],
    greetingSignature: '',
    comments: {
      enable: true,
      requireModeration: false,
      guestbookWelcome: '欢迎来到 Eysnter 的星光留言板！无论路过打卡、交流技术还是交换友链，都欢迎留下你的脚印 ✨',
      blockedKeywords: '',
    },
  },
  customWidgets: [],
  pageWidgets: clonePageWidgets(DEFAULT_PAGE_WIDGETS),
  islandPageWidgets: clonePageWidgets(DEFAULT_ISLAND_PAGE_WIDGETS),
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

const ISLAND_PROFILE_CARD_STYLE_OPTIONS: { value: ProfileCardStyle; label: string; desc: string }[] = [
  { value: 'shirone', label: '标准大图卡', desc: '手账相框、方形大头像和社交贴纸' },
  { value: 'reference', label: '统计大图卡', desc: '宽幅手账相框和文章、标签、运行天数' },
  { value: 'witchcat', label: '圆形头像卡', desc: '原海岛圆头像、文章与运行徽章' },
  { value: 'minimal', label: '极简横向卡', desc: '圆头像左侧、简介右侧、社交贴纸下方' },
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
    island: {
      ...DEFAULT_ISLAND_SETTINGS,
      // Preserve values already used by Island in existing installations.
      ...(s.layout?.pageSize!==undefined?{pageSize:s.layout.pageSize}:{}),
      ...(s.layout?.globalCoverDisplay!==undefined?{globalCoverDisplay:s.layout.globalCoverDisplay}:{}),
      ...(s.layout?.showCategoryBar!==undefined?{showCategoryBar:s.layout.showCategoryBar}:{}),
      ...(s.sidebar?.enable!==undefined?{sidebarEnable:s.sidebar.enable}:{}),
      ...(s.sidebar?.arrangement!==undefined?{sidebarArrangement:s.sidebar.arrangement}:{}),
      ...(s.sidebar?.side!==undefined?{sidebarSide:s.sidebar.side}:{}),
      ...(s.island||{}),
      ...normalizeIslandArticleCardSettings(s.island),
      fonts: s.island?.fonts
        ? {...DEFAULT_ISLAND_FONTS,...s.island.fonts}
        : {...DEFAULT_ISLAND_FONTS,...s.fonts,baseFontSize:15.5,cardTitleSize:17.5,headingWeight:800,articleLineHeight:s.fonts?.articleLineHeight!==undefined&&s.fonts.articleLineHeight!==1.75?s.fonts.articleLineHeight:1.85},
      centerCardBackgrounds: sanitizeCenterCardBackgrounds(s.island?.centerCardBackgrounds ?? s.layout?.centerCardBackgrounds),
      centerCardMinHeights:sanitizeCenterCardMinHeights(s.island?.centerCardMinHeights),
      cardBgPresets: sanitizeCardBgPresets(s.island?.cardBgPresets ?? s.layout?.cardBgPresets),
      dashboardSections: Array.isArray(s.island?.dashboardSections) && s.island!.dashboardSections.length ? s.island!.dashboardSections : Array.isArray(s.layout?.dashboardSections) && s.layout!.dashboardSections.length ? s.layout!.dashboardSections.map(x=>({...x})) : DEFAULT_ISLAND_SETTINGS.dashboardSections.map(x=>({...x})) },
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
      listMode: ["grid", "grid-2", "grid-3"].includes(String(s.layout?.listMode)) ? "grid" : "list",
      coverCategoryBadgeMode:
        s.layout?.coverCategoryBadgeMode === 'off' ||
        s.layout?.coverCategoryBadgeMode === 'cover-only' ||
        s.layout?.coverCategoryBadgeMode === 'all'
          ? s.layout.coverCategoryBadgeMode
          : s.layout?.showCoverCategoryBadge
            ? 'cover-only'
            : 'off',
      showCategoryBar: typeof s.layout?.showCategoryBar === 'boolean' ? s.layout.showCategoryBar : true,
      dashboardDemoData: s.layout?.dashboardDemoData === true,
      centerCardBackgrounds: sanitizeCenterCardBackgrounds(s.layout?.centerCardBackgrounds),
      centerCardMinHeights:sanitizeCenterCardMinHeights(s.layout?.centerCardMinHeights),
        cardBgPresets: sanitizeCardBgPresets(s.layout?.cardBgPresets),
        dashboardSections: Array.isArray(s.layout?.dashboardSections) && s.layout!.dashboardSections.length > 0
        ? s.layout!.dashboardSections
        : DEFAULT_SETTINGS.layout.dashboardSections.map((x) => ({ ...x })),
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
      particles: {
        ...DEFAULT_SETTINGS.extras.particles,
        ...(s.extras?.particles || {}),
      },
      calendarMilestones: Array.isArray(s.extras?.calendarMilestones)
        ? s.extras!.calendarMilestones
        : DEFAULT_SETTINGS.extras.calendarMilestones.map((m) => ({ ...m })),
      greetingSignature: typeof s.extras?.greetingSignature === 'string' ? s.extras.greetingSignature : '',
      comments: {
        ...DEFAULT_SETTINGS.extras.comments,
        ...(s.extras?.comments || {}),
      },
    },
    customWidgets: sanitizeCustomWidgets(s.customWidgets),
    pageWidgets: normalizeAdminPageWidgets(
      s.pageWidgets,
      fullWidgets,
      s.sidebar?.side === 'right' ? 'right' : 'left',
    ),
    islandPageWidgets: normalizeAdminIslandPageWidgets(s.islandPageWidgets,s.island),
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


type SiteThemeId = "shirone" | "island-journal";
type WidgetTarget = { id: PageWidgetId; col: 'left' | 'right'; scope: PageWidgetScope; theme?: SiteThemeId };
function TocFields({settings,setSettings}: {settings: AppearanceSettings; setSettings: React.Dispatch<React.SetStateAction<AppearanceSettings>>}) {
  return <>
            <div className="appearance-field">
              <label>目录风格模式（同步作用于侧栏目录与移动端悬浮目录）</label>
              <StyleChoices kind="toc" label="目录风格模式" options={TOC_STYLE_OPTIONS} value={settings.article.tocStyle} onChange={v=>setSettings(p=>({...p,article:{...p.article,tocStyle:v}}))}/><InspectorDefault path="article.tocStyle" label="目录风格模式" choices={TOC_STYLE_OPTIONS}/>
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
                <InspectorDefault path="article.tocDepth" label="最大提取标题层级" unit=" 级"/><p className="appearance-hint">从文章最浅标题起计算显示层数（推荐 4 级，长文档可开至 6 级）</p>
              </div>

              <div className="appearance-field">
                <label>徽标 / 编号样式</label>
                <StyleChoices kind="toc-badge" label="徽标 / 编号样式" options={TOC_BADGE_STYLE_OPTIONS} value={settings.article.tocBadgeStyle} onChange={v=>setSettings(p=>({...p,article:{...p.article,tocBadgeStyle:v}}))}/><InspectorDefault path="article.tocBadgeStyle" label="徽标 / 编号样式" choices={TOC_BADGE_STYLE_OPTIONS}/>
              </div>
            </div>

            {settings.article.tocStyle === 'tree' && (
              <>
                <div className="appearance-field">
                  <label>折叠树初始展开策略</label><InspectorDefault path="article.tocDefaultExpand" label="折叠树初始展开策略" choices={TOC_EXPAND_OPTIONS}/>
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
                  <StyleChoices kind="toc-indicator" label="当前阅读高亮指示器模式" options={TOC_INDICATOR_OPTIONS} value={settings.article.tocIndicatorMode} onChange={v=>setSettings(p=>({...p,article:{...p.article,tocIndicatorMode:v}}))}/><InspectorDefault path="article.tocIndicatorMode" label="当前阅读高亮指示器模式" choices={TOC_INDICATOR_OPTIONS}/>
                </div>

                <div className="appearance-grid-2">
                  <div><SwitchRow
                    title="滚动进入折叠章节时自动展开父级"
                    desc="配合「默认全部收起」体验极佳：阅读到哪个章节就自动展开对应分支"
                    checked={settings.article.tocAutoExpand}
                    onChange={(v) =>
                      setSettings({ ...settings, article: { ...settings.article, tocAutoExpand: v } })
                    }
                  /><InspectorDefault path="article.tocAutoExpand" label="自动展开父级"/></div>
                  <div><SwitchRow
                    title="显示顶部阅读进度与展开/折叠工具栏"
                    desc="展示文章实时阅读进度百分比，并提供一键全部展开 / 全部折叠按钮"
                    checked={settings.article.tocShowToolbar}
                    onChange={(v) =>
                      setSettings({ ...settings, article: { ...settings.article, tocShowToolbar: v } })
                    }
                  /><InspectorDefault path="article.tocShowToolbar" label="阅读进度及工具栏"/></div>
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

function ProfileCardStyleFields({settings,setSettings,theme,compact=false}:{settings:AppearanceSettings;setSettings:React.Dispatch<React.SetStateAction<AppearanceSettings>>;theme:SiteThemeId;compact?:boolean}) {
  const island=theme==='island-journal';
  const options=island?ISLAND_PROFILE_CARD_STYLE_OPTIONS:PROFILE_CARD_STYLE_OPTIONS;
  return <><StyleChoices compact={compact} kind={island?'island-profile':'profile'} label={island?'海岛资料卡样式':'侧边栏个人资料卡样式'} options={options} value={island?settings.island.profileCardStyle:settings.sidebar.profileCardStyle} onChange={v=>setSettings(p=>island?({...p,island:{...p.island,profileCardStyle:v}}):({...p,sidebar:{...p.sidebar,profileCardStyle:v}}))}/><InspectorDefault path={island?'island.profileCardStyle':'sidebar.profileCardStyle'} label="资料卡样式" choices={options}/></>;
}

function WidgetSettingsDialog({target,initial,onApply,onClose}: {
  target: WidgetTarget; initial: AppearanceSettings; onApply: (s: AppearanceSettings) => void; onClose: () => void;
}) {
  const [settings,setSettings] = useState(initial);
  const parentDefaults=useInspectorDefaults();
  const ref = useRef<HTMLDialogElement>(null);
  const {scope,col,id} = target;
  const theme=target.theme??settings.theme.siteTheme??'shirone';
  const island=theme==='island-journal',widgetKey=island?'islandPageWidgets':'pageWidgets';
  const meta = resolveWidgetCatalogEntry(id);
  const selected = settings[widgetKey][scope][col].find(w => w.id === id);
  const [count,setCount] = useState(String(selected?.collapseAfter ?? defaultWidgetCount(scope,id,theme) ?? meta.defaultCollapseAfter ?? 5));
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
    const scoped = settings[widgetKey][scope];
    const next = !meta.collapsible ? settings : {...settings, [widgetKey]:{...settings[widgetKey],
      [scope]:{...scoped,[col]:scoped[col].map(w=>w.id===id?{...w,collapseAfter:n}:w)}}};
    onApply(next);
  }
  return <InspectorDefaultsProvider factory={DEFAULT_SETTINGS} current={settings} saved={parentDefaults?.saved??initial} setSettings={setSettings} confirm={parentDefaults?.confirm}><dialog ref={ref} className="widget-settings-dialog" aria-labelledby="widget-settings-title" onCancel={e=>{e.preventDefault();onClose();}}>
    <header><h2 id="widget-settings-title">{meta.name}设置</h2><button type="button" autoFocus aria-label="关闭设置" className="pwm-mini-btn" onClick={onClose}>×</button></header>
    <div className="widget-settings-body">
      {island&&id==='island-clock'&&selected&&<IslandClockStyleControls value={selected.clockStyle??'digital'} onChange={clockStyle=>setSettings(prev=>({...prev,islandPageWidgets:{...prev.islandPageWidgets,[scope]:{...prev.islandPageWidgets[scope],[col]:prev.islandPageWidgets[scope][col].map(item=>item.id===id?{...item,clockStyle}:item)}}}))}/>}
      {meta.collapsible && <label className="appearance-field">本页默认展示项数
        <input className="appearance-input" type="number" min={1} max={50} value={count} onChange={e=>setCount(e.target.value)} />
        <small>仅影响当前页面的这个组件，范围 1–50。</small></label>}{meta.collapsible&&<WidgetCollapseDefault scope={scope} id={id} theme={theme} current={n} onReset={()=>setCount(String(defaultWidgetCount(scope,id,theme)??5))}/> }
      {(island?id==='profile':['profile','tags','announcement','toc'].includes(id)) && <p className="appearance-hint">{island?'海岛资料卡样式独立设置。社交链接为两主题共用。':'样式作用于使用该组件的所有页面。'}</p>}
      {id==='profile' && <>            <div className="appearance-field">
              <label>侧边栏个人资料卡样式</label>
              <ProfileCardStyleFields settings={settings} setSettings={setSettings} theme={target.theme??settings.theme.siteTheme??"shirone"}/>
            </div>
            <div className="appearance-field">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <label style={{ margin: 0 }}>资料卡社交图标与链接</label><InspectorDefault path="sidebar.socialLinks" label="资料卡社交图标与链接"/>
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
      {!island && id==='tags' && <>            <div className="appearance-field">
              <label>侧栏与文章卡片标签风格</label>
              <StyleChoices kind="tag-chip" label="侧栏与文章卡片标签风格" options={TAG_CHIP_STYLE_OPTIONS} value={settings.sidebar.tagChipStyle} onChange={v=>setSettings(p=>({...p,sidebar:{...p.sidebar,tagChipStyle:v}}))}/><InspectorDefault path="sidebar.tagChipStyle" label="侧栏与文章卡片标签风格" choices={TAG_CHIP_STYLE_OPTIONS}/>
            </div>

            <div className="appearance-field">
              <label>侧栏标签云排序规则</label><InspectorDefault path="sidebar.tagSortMode" label="标签排序" choices={TAG_SORT_MODE_OPTIONS}/>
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
      {!island && id==='announcement' && <>            <SwitchRow
              title="允许访客手动关闭公告卡片"
              desc="关闭后隐藏右上角 × 按钮，防止误触关闭"
              checked={settings.sidebar.announcementClosable}
              onChange={(v) =>
                setSettings({
                  ...settings,
                  sidebar: { ...settings.sidebar, announcementClosable: v },
                })
              }
            /><InspectorDefault path="sidebar.announcementClosable" label="公告关闭按钮"/></>}
      {!island && id==='toc' && <TocFields settings={settings} setSettings={setSettings}/>}
    </div>
    <footer><small>应用后，点击「保存配置」才会更新博客。</small><button className="wc-btn wc-btn-secondary" type="button" onClick={onClose}>取消</button><button type="button" className="wc-btn wc-btn-primary" disabled={!valid} onClick={apply}>应用</button></footer>
  </dialog></InspectorDefaultsProvider>;
}

type ThemeScopeKind = 'shared' | 'shirone' | 'island';
type ThemeScopeFilter = 'all' | ThemeScopeKind;

const THEME_SCOPE_BADGE: Record<ThemeScopeKind, { label: string; bg: string; color: string }> = {
  shared: { label: '双主题共用', bg: 'rgba(16, 185, 129, 0.12)', color: '#0f766e' },
  shirone: { label: '仅样式一 · 清新风', bg: 'rgba(119, 81, 180, 0.12)', color: '#6b42b0' },
  island: { label: '仅样式二 · 海岛手账风', bg: 'rgba(245, 158, 11, 0.15)', color: '#a16207' },
};

function ScopeBlock({
  scope,
  filter,
  children,
}: {
  scope: ThemeScopeKind;
  filter: ThemeScopeFilter;
  children: React.ReactNode;
}) {
  if (filter !== 'all' && filter !== scope) return null;
  const meta = THEME_SCOPE_BADGE[scope];
  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '2px 10px',
            borderRadius: 999,
            fontSize: 11.5,
            fontWeight: 700,
            background: meta.bg,
            color: meta.color,
          }}
        >
          {meta.label}
        </span>
      </div>
      {children}
    </div>
  );
}

type AppearanceDraft={settings:AppearanceSettings;desktopUrlInput:string;mobileUrlInput:string};
const draftOf=(settings:AppearanceSettings):AppearanceDraft=>({settings,desktopUrlInput:'',mobileUrlInput:''});
export default function Appearance() {
  const [widgetTarget,setWidgetTarget] = useState<WidgetTarget|null>(null);
  const [themeScopeFilter, setThemeScopeFilter] = useState<ThemeScopeFilter>('all');
  const [searchParams,setSearchParams] = useSearchParams();
  const activeTab: TabKey = resolveTabKey(searchParams.get('tab'));
  // On a phone, keep primary actions beside the title instead of wrapping
  // every desktop action to a new row. There is still one shared draft.
  const [compactWidgetHeader,setCompactWidgetHeader]=useState(()=>window.matchMedia('(max-width:680px)').matches);
  const compactHeaderMenu=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const q=window.matchMedia('(max-width:680px)'),read=()=>setCompactWidgetHeader(q.matches);
    q.addEventListener('change',read);
    const close=(e:PointerEvent)=>{const menu=compactHeaderMenu.current;if(menu?.open&&e.target instanceof Node&&!menu.contains(e.target)&&!document.querySelector('dialog[open],[aria-modal="true"]'))menu.open=false;};
    const key=(e:KeyboardEvent)=>{const menu=compactHeaderMenu.current;if(e.key==='Escape'&&menu?.open&&!document.querySelector('dialog[open],[aria-modal="true"]')){e.preventDefault();menu.open=false;menu.querySelector('summary')?.focus()}};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);
    return()=>{q.removeEventListener('change',read);document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key)}
  },[]);


  const history=useAppearanceHistory<AppearanceDraft>(draftOf(DEFAULT_SETTINGS),{limit:60,groupWindowMs:800});
  const {settings,desktopUrlInput,mobileUrlInput}=history.value;
  const requestedTheme=searchParams.get('theme');
  const quickTheme:SiteThemeId=requestedTheme==='shirone'||requestedTheme==='island-journal'?requestedTheme:(settings.theme.siteTheme==='island-journal'?'island-journal':'shirone');
  const isQuickTab=activeTab==='theme'||activeTab==='layout';
  const chooseQuickTheme=(theme:SiteThemeId)=>setSearchParams(p=>{const next=new URLSearchParams(p);next.set('theme',theme);return next;},{replace:true});
  const savedSnapshot=history.baseline.settings;
  const latestDraft=useRef(history.value);latestDraft.current=history.value;
  const inputGroup=useInputEditGroup(history.breakGroup);
  const mutate=(fn:(old:AppearanceDraft)=>AppearanceDraft)=>{
    const key=inputGroup.active.current;
    if(key)history.setGroupedValue(fn,key);else history.setValue(fn);
  };
  const setSettings=(next:SetStateAction<AppearanceSettings>)=>mutate(old=>({...old,settings:typeof next==='function'?next(old.settings):next}));
  const setDesktopUrlInput=(v:string)=>mutate(old=>({...old,desktopUrlInput:v}));
  const setMobileUrlInput=(v:string)=>mutate(old=>({...old,mobileUrlInput:v}));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const requestPending=useRef(false),loadId=useRef(0);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [showJsonSnapshot, setShowJsonSnapshot] = useState(false);

  const importInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const confirmation=useAppearanceConfirmation();
  const isDirty=history.dirty;
  const historyControls={undo:history.undo,redo:history.redo,canUndo:history.canUndo,canRedo:history.canRedo,busy:saving||loading};
  useHistoryShortcuts(historyControls);
  const handleDiscard = async () => {
    if(!isDirty||saving||!await confirmation.request({title:'放弃未保存的修改？',message:'将恢复上次保存的外观，并清空本次草稿的撤销历史。',confirmText:'放弃修改',cancelText:'继续编辑',danger:true}))return;
    history.replaceBaseline(history.baseline);
    toast.info('已放弃未保存修改');
  };

  useEffect(() => {
    loadAppearance();
  }, []);

  useEffect(() => {
    if (!loading) void previewAdminCursor(settings.extras);
  }, [loading, settings.extras.cursorPreset, settings.extras.cursorSize, settings.extras.cursorCustomUrl]);

  // Only selected external fonts and local faces are necessary for the live sample.
  useEffect(() => {
    const studioMode = activeTab === 'widgets';
    if (activeTab !== 'article' && !studioMode) return;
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

    const selectedFonts=[settings.fonts, settings.island.fonts];
    const selectedOptions=selectedFonts.flatMap(fonts=>[
      CJK_FONT_OPTIONS.find(o=>o.value===fonts.cjkPreset),
      CJK_FONT_OPTIONS.find(o=>o.value===fonts.headingPreset),
      LATIN_FONT_OPTIONS.find(o=>o.value===fonts.latinPreset),
      MONO_FONT_OPTIONS.find(o=>o.value===fonts.monoPreset),
    ]).filter(Boolean);
    for (const opt of ALL_FONT_OPTIONS) {
      if (opt.stylesheet && !studioMode && selectedOptions.includes(opt)) linksToLoad.add(opt.stylesheet);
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
      if (preset === 'custom' && url.trim() && (!studioMode || studioLocalAsset(url))) {
        rules.push(`@font-face{font-family:"${CSS.escape(name)}";src:url("${CSS.escape(url.trim())}");font-display:swap;}`);
      }
    }
    if (!studioMode) {
      linksToLoad.add('/fonts/island-wenkai/lxgwwenkaiscreen.css');
      for (const role of ['cjk','latin','mono'] as const) {
        const f=settings.island.fonts;
        if(f[`${role}Preset`]==='custom'&&f[`${role}CustomUrl`]?.trim()) {
          rules.push(`@font-face{font-family:"IslandPreviewCustom${role}";src:url("${CSS.escape(f[`${role}CustomUrl`].trim())}");font-display:swap;}`);
        }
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
    settings.fonts.headingPreset,
    settings.island.fonts,
  ]);

  const loadAppearance = async () => {
    const id=++loadId.current;setLoading(true);
    try {
      const res = await axios.get('/api/v1/site-config/appearance', authConfig());
      const merged = mergeWithDefaults(res.data?.settings ?? res.data?.appearance_settings);
      if(id===loadId.current)history.replaceBaseline(draftOf(merged));
    } catch (err) {
      console.error('加载博客个性化配置失败:', err);
      toast.error('加载个性化配置失败，已显示默认值');
    } finally {
      if(id===loadId.current)setLoading(false);
    }
  };

  const persistSettings = async (
    nextSettings: AppearanceSettings,
    options?: { resetVisitorCache?: boolean; successMessage?: string; pushSavedOnly?:boolean },
  ) => {
    if(requestPending.current)return;
    const submitted=history.value;requestPending.current=true;setSaving(true);
    try {
      // A stale tab must not silently replace another admin's newer configuration.
      const current=await axios.get('/api/v1/site-config/appearance',authConfig());
      const remote=mergeWithDefaults(current.data?.settings??current.data?.appearance_settings);
      if(!equalAppearanceValue({...remote,adminUi:undefined},{...savedSnapshot,adminUi:undefined})){
        if(options?.pushSavedOnly){toast.info('服务器外观已改变，请刷新后推送最新版本');return;}
        const overwrite=await confirmation.request({title:'服务器上的外观已更新',message:'其他窗口保存了修改。继续将用提交时的草稿覆盖服务器版本；取消会保留你的草稿。',confirmText:'覆盖并保存',cancelText:'保留草稿',danger:true});
        if(!overwrite)return;
      }
      const res = await axios.put(
        '/api/v1/site-config/appearance',
        {
          settings: nextSettings,
          reset_visitor_cache: Boolean(options?.resetVisitorCache),
          preserve_admin_ui: true,
        },
        authConfig(),
      );
      const saved = mergeWithDefaults(res.data?.settings ?? res.data?.appearance_settings ?? nextSettings);
      history.acceptSave(submitted,draftOf(saved));
      toast.success(latestDraft.current!==submitted?'已保存提交时的版本；后续修改仍在草稿中':options?.successMessage || '配置已保存，刷新前台立即生效');
    } catch (err) {
      console.error('保存个性化配置失败:', err);
      toast.error('保存失败，请检查后端服务状态');
    } finally {
      requestPending.current=false;setSaving(false);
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
    history.setValue(d=>({...d,desktopUrlInput:'',settings:{...d.settings,banner:{...d.settings.banner,desktopImages:[...d.settings.banner.desktopImages,...urls]}}}));
    toast.success(`已添加 ${urls.length} 张桌面端轮播壁纸，点击「保存配置」后立即生效`);
  };

  const appendMobileBannerUrls = () => {
    const urls = parseBannerUrls(mobileUrlInput);
    if (urls.length === 0) {
      toast.error('请输入以 http://、https:// 或 / 开头的有效壁纸图片链接');
      return;
    }
    history.setValue(d=>({...d,mobileUrlInput:'',settings:{...d.settings,banner:{...d.settings.banner,mobileImages:[...d.settings.banner.mobileImages,...urls]}}}));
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
    if((desktopUrlInput.trim()&&!pendingDesktop.length)||(mobileUrlInput.trim()&&!pendingMobile.length)){toast.error('请先修正或清空待添加的壁纸链接');return;}

    // 若修改了受浏览器 localStorage 缓存影响的主题/布局项，自动递增版本号确保刷新前台立即看到变化
    const visitorCachedChanged =
      nextSettings.theme.hue !== savedSnapshot.theme.hue ||
      nextSettings.theme.style !== savedSnapshot.theme.style ||
      nextSettings.theme.spec !== savedSnapshot.theme.spec ||
      nextSettings.theme.defaultMode !== savedSnapshot.theme.defaultMode ||
      nextSettings.theme.wallpaperMode !== savedSnapshot.theme.wallpaperMode ||
      nextSettings.theme.fullscreenLayout !== savedSnapshot.theme.fullscreenLayout ||
      nextSettings.theme.overlayOpacity !== savedSnapshot.theme.overlayOpacity ||
      nextSettings.theme.overlayBlur !== savedSnapshot.theme.overlayBlur ||
      nextSettings.theme.overlayCardOpacity !== savedSnapshot.theme.overlayCardOpacity ||
      nextSettings.theme.fullscreenBlurRampEnable !== savedSnapshot.theme.fullscreenBlurRampEnable ||
      nextSettings.theme.texturePreset !== savedSnapshot.theme.texturePreset ||
      nextSettings.theme.textureOpacity !== savedSnapshot.theme.textureOpacity ||
      nextSettings.layout.listMode !== savedSnapshot.layout.listMode;

    void persistSettings(nextSettings, {
      resetVisitorCache: visitorCachedChanged,
      successMessage: `「${SECTION_META[activeTab].title}」已保存，刷新前台立即生效`,
    });
  };

  /** 仅恢复当前板块默认（不影响其它板块配置） */
  const handleResetCurrentSection = async () => {
    if (activeTab === 'widgets') return; // Scoped page layout reset is owned by PageWidgetsManager.
    const articleScopeLabel = activeTab === 'article'
      ? { all: '全部配置', shared: '双主题共用', shirone: '仅 清新风', island: '仅海岛手账' }[themeScopeFilter]
      : '';
    const title = (isQuickTab?(quickTheme==='island-journal'?'海岛 · ':'原版 · '):'')+SECTION_META[activeTab].title
      +(articleScopeLabel ? '（'+articleScopeLabel+'）' : '');
    if (!await confirmation.request({title:'恢复板块默认设置？',message:`只会修改「${title}」草稿，其他主题作用域及板块保持不变。你可以撤销，保存后才会生效。`,confirmText:'恢复默认'})) {
      return;
    }
    let next: AppearanceSettings = settings;
    if (activeTab === 'theme') {
      next = quickTheme==='island-journal'
        ?{...settings,island:restoreIslandDecorDefaults(settings.island)}
        :{...settings,theme:{...DEFAULT_SETTINGS.theme,siteTheme:settings.theme.siteTheme,siteThemeVersion:settings.theme.siteThemeVersion,allowVisitorSiteThemeSwitch:settings.theme.allowVisitorSiteThemeSwitch,defaultMode:settings.theme.defaultMode}};
    } else if (activeTab === 'layout') {
      if(quickTheme==='island-journal'){
        const keys=['pageWidthSingle','pageWidthDual','pageWidthSolo','sidebarLeftWidth','sidebarRightWidth','articleMaxWidth','columnGap','pageSize','listMode','globalCoverDisplay','showCategoryBar','sidebarEnable','sidebarArrangement','sidebarSide'] as const;
        next={...settings,island:{...settings.island,...Object.fromEntries(keys.map(key=>[key,DEFAULT_ISLAND_SETTINGS[key]]))}};
      }else next = {
        ...settings,
        layout: { ...DEFAULT_SETTINGS.layout,centerCardBackgrounds:settings.layout.centerCardBackgrounds,centerCardMinHeights:settings.layout.centerCardMinHeights,cardBgPresets:settings.layout.cardBgPresets,dashboardSections:settings.layout.dashboardSections },
        sidebar: {
          ...settings.sidebar, enable: DEFAULT_SETTINGS.sidebar.enable, arrangement: DEFAULT_SETTINGS.sidebar.arrangement, side: DEFAULT_SETTINGS.sidebar.side,
        },
      };
    } else if (activeTab === 'article') {
      next = resetArticleScope(settings, DEFAULT_SETTINGS, themeScopeFilter);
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
    if(!await confirmation.request({title:'恢复全部外观默认设置？',message:'仅修改外观草稿，不影响后台样式。你可以撤销，保存后才会影响访客。',confirmText:'恢复全部默认',danger:true}))return;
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
    history.setValue(draftOf(fresh));toast.info('已恢复默认草稿，可撤销；保存后才会生效');
  };

  const handlePushToVisitors = async () => {
    if(isDirty){toast.info('草稿尚未保存，请先保存配置再推送');return;}
    await persistSettings(savedSnapshot, {
      resetVisitorCache: true,pushSavedOnly:true,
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
      if(!await confirmation.request({title:'用备份替换外观草稿？',message:'可以撤销，保存配置后才会生效。',confirmText:'导入草稿'}))return;
      history.setValue(draftOf(merged));toast.success('已导入外观草稿，可以撤销；尚未写入数据库');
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
    options: FontOptionItem[], embedded=false,
  ) => {
    const presetKey = `${role}Preset` as const;
    const nameKey = `${role}CustomName` as const;
    const urlKey = `${role}CustomUrl` as const;
    const currentPreset = settings.fonts[presetKey];
    const currentName = settings.fonts[nameKey];
    const currentUrl = settings.fonts[urlKey];
    const selectedOption=options.find(o=>o.value===currentPreset)??options[0];
    const fallbackFamily=role==="mono"?"ui-monospace, monospace":"system-ui, sans-serif";
    const selectedFamily=currentPreset==="custom"?(currentUrl&&(activeTab!=="widgets"||studioLocalAsset(currentUrl))?CSS.escape(currentName||({cjk:"PreviewCustomCJK",latin:"PreviewCustomLatin",mono:"PreviewCustomMono"}[role]))+", "+fallbackFamily:fallbackFamily):selectedOption.family;

    return (
      <div className={embedded?"ws-font-role-section":"appearance-font-card"} key={role} style={embedded?{display:"flex",flexDirection:"column",gap:4}:undefined}>
        {!embedded&&<div className="appearance-field">
          <label>{title}</label>
          {!embedded&&<p className="appearance-hint">{desc}</p>}
        </div>}

        {embedded?<div className="ws-font-role">
<label className="ws-field ws-ctx-choice"><span>{title}</span><select aria-label={title} value={currentPreset} onChange={e=>setSettings(p=>({...p,fonts:{...p.fonts,[presetKey]:e.target.value}}))}>{options.map(opt=><option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label>
<div className="appearance-font-sample" data-selected-font-sample={role} style={{fontFamily:selectedFamily,fontSize:role==="mono"?"0.84rem":"0.96rem",overflowWrap:"anywhere",minHeight:0,padding:"6px 8px"}}>{currentPreset==="custom"?options[0].sample:selectedOption.sample}</div>
{(activeTab==="widgets"&&((currentPreset==="custom"&&currentUrl&&!studioLocalAsset(currentUrl))||(!selectedOption.localUrl&&selectedOption.stylesheet)))&&<small>外部字体不联网加载；使用本机可用字形预览。</small>}</div>:<div className="appearance-font-grid">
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
        </div>}
          {embedded&&<InspectorDefault path={"fonts."+presetKey} label={title} choices={options}/>}

        {currentPreset === 'custom' && (
          <div className="appearance-grid-2">
            <div className="appearance-field">
              <label>自定义字体族名称</label>
              <input
                className="appearance-input"
                placeholder="例如：MyCustomFont"
                aria-label={title+" 自定义字体族名称"} value={currentName}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    fonts: { ...settings.fonts, [nameKey]: e.target.value },
                  })
                }
              />
            {embedded&&<InspectorDefault path={"fonts."+nameKey} label={title+" 自定义字体族"}/>}</div>
            <div className="appearance-field">
              <label>字体文件 URL 或本地上传 (.woff2 / .woff / .ttf / .otf)</label>
              <div className="appearance-image-add">
                <input
                  className="appearance-input"
                  style={{ flex: 1 }}
                  placeholder="https://... 或点击右侧上传字体"
                  aria-label={title+" 字体文件 URL"} value={currentUrl}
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
            {embedded&&<InspectorDefault path={"fonts."+urlKey} label={title+" 字体文件 URL"}/>}</div>
          </div>
        )}
      </div>
    );
  };

  const islandPreviewFamily=(role:'cjk'|'latin'|'mono'|'heading')=>{
    const fonts=settings.island.fonts;
    const body='"LXGW WenKai Screen", "Microsoft YaHei", sans-serif';
    const fallback=role==='mono'?'ui-monospace, SFMono-Regular, Consolas, monospace':body;
    const value=fonts[`${role}Preset`];
    if(value==='default'||value==='inherit')return fallback;
    if(value==='custom'&&role!=='heading'){
      const url=fonts[`${role}CustomUrl`], name=`IslandPreviewCustom${role}`;
      if(url&&activeTab!=='widgets') return CSS.escape(name)+', '+fallback;
      return fallback;
    }
    const options=role==='latin'?LATIN_FONT_OPTIONS:role==='mono'?MONO_FONT_OPTIONS:CJK_FONT_OPTIONS;
    return options.find(opt=>opt.value===value)?.family||fallback;
  };
  const islandSans=()=>{
    const named=(family:string)=>family.split(',').filter(x=>!/^(system-ui|ui-sans-serif|sans-serif|serif|inherit|monospace)$/i.test(x.trim())).join(',');
    return [settings.island.fonts.latinPreset!=='default'?named(islandPreviewFamily('latin')):'',settings.island.fonts.cjkPreset!=='default'?named(islandPreviewFamily('cjk')):'','"LXGW WenKai Screen"','"Microsoft YaHei"','system-ui','sans-serif'].filter(Boolean).join(', ');
  };
  const previewFonts=(island=false)=>island?<FontPreviewCard theme="island-journal" fonts={settings.island.fonts} sansFamily={islandSans()} headingFamily={settings.island.fonts.headingPreset==='inherit'?islandSans():islandPreviewFamily('heading')} monoFamily={islandPreviewFamily('mono')}/>:<FontPreviewCard fonts={settings.fonts} sansFamily={resolvePreviewSansFamily()} headingFamily={resolvePreviewHeadingFamily()} monoFamily={resolvePreviewMonoFamily()}/>;
  // The advanced tabs and inspector render the exact same controls, including setters and normalization.
  function renderGroup(group:StudioGroup,embedded=false,palettePreview?:{primary?:string;ink?:string;muted?:string;soft?:string;surface?:string;page?:string}){
    if(embedded&&group==='palette')return <div className="ws-palette-compact">
      <div className="ws-ctx-range">
        <div><label htmlFor="studio-theme-hue">主题色相</label><output htmlFor="studio-theme-hue">{settings.theme.hue}°</output></div>
        <input id="studio-theme-hue" className="appearance-hue-slider" style={{background:"linear-gradient(to right, #df4d4d, #e1c44f, #69be78, #4cb8d0, #8670ce, #dd6fbd, #df4d4d)"}} type="range" min={0} max={360} step={1} value={settings.theme.hue} onChange={e=>setSettings(p=>({...p,theme:{...p.theme,hue:Number(e.target.value)}}))}/>
        <InspectorDefault path="theme.hue" label="主题色相" unit="°"/>
      </div>
      <label className="ws-field ws-ctx-choice"><span>配色方案</span><select aria-label="配色方案" value={settings.theme.style} onChange={e=>setSettings(p=>({...p,theme:{...p.theme,style:e.target.value as AppearanceSettings['theme']['style']}}))}>{M3_STYLES.map(opt=><option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label>
      <InspectorDefault path="theme.style" label="配色方案" choices={M3_STYLES}/>
      {palettePreview?.primary&&<div className="ws-palette-strip" role="img" aria-label="当前实际主题配色预览" style={{display:'flex',height:22,overflow:'hidden',borderRadius:6,border:'1px solid var(--border-color,#ddd)'}}>
        {([['主色',palettePreview.primary],['主色容器',palettePreview.soft],['表面',palettePreview.surface],['页面',palettePreview.page],['辅助文字',palettePreview.muted],['正文文字',palettePreview.ink]] as const).filter(([,color])=>!!color).map(([label,color])=><span key={label} title={label+': '+color} style={{flex:1,backgroundColor:color}}/>)}
      </div>}
      <label className="ws-field ws-ctx-choice"><span>默认明暗</span><select aria-label="默认明暗" value={settings.theme.defaultMode} onChange={e=>setSettings(p=>({...p,theme:{...p.theme,defaultMode:e.target.value as AppearanceSettings['theme']['defaultMode']}}))}><option value="auto">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option></select></label>
      <InspectorDefault path="theme.defaultMode" label="默认明暗" choices={[{value:'auto',label:'跟随系统'},{value:'light',label:'浅色'},{value:'dark',label:'深色'}]}/>
      <details className="ws-ctx-details">
        <summary>高级配色</summary>
        <small>{M3_STYLES.find(opt=>opt.value===settings.theme.style)?.desc}</small>
        <label className="ws-field ws-ctx-choice"><span>预设颜色</span><select aria-label="预设颜色" value={HUE_PRESETS.some(p=>p.hue===settings.theme.hue)?String(settings.theme.hue):'custom'} onChange={e=>{if(e.target.value!=='custom')setSettings(p=>({...p,theme:{...p.theme,hue:Number(e.target.value)}}))}}><option value="custom" disabled>自定义色相</option>{HUE_PRESETS.map(p=><option key={p.hue} value={p.hue}>{p.label} ({p.hue}°)</option>)}</select></label>
        <label className="ws-field ws-ctx-choice"><span>Color Spec 调色规范</span><select aria-label="Color Spec 调色规范" value={settings.theme.spec} onChange={e=>setSettings(p=>({...p,theme:{...p.theme,spec:e.target.value as '2021'|'2025'}}))}><option value="2025">2025 · M3 Expressive</option><option value="2021">2021 · 经典 MD3</option></select></label>
        <InspectorDefault path="theme.spec" label="Color Spec 调色规范" choices={[{value:'2025',label:'2025 · M3 Expressive'},{value:'2021',label:'2021 · 经典 MD3'}]}/>
        <SwitchRow title="锁定访客调色板按钮" desc="隐藏访客的调色盘，统一使用站长设定。" checked={settings.theme.fixedHue} onChange={v=>setSettings(p=>({...p,theme:{...p.theme,fixedHue:v}}))}/>
        <InspectorDefault path="theme.fixedHue" label="锁定访客调色板按钮"/>
      </details>
    </div>;
    const wallpaperModeField = () => (<div className="appearance-field">
                <label>默认页面背景模式</label>
                <select aria-label={"默认页面背景模式"}
                  className="appearance-select"
                  value={settings.theme.wallpaperMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      theme: {
                        ...settings.theme,
                        wallpaperMode: e.target.value as 'banner' | 'fullscreen' | 'overlay' | 'none',
                      },
                    })
                  }
                >
                  <option value="banner">横幅壁纸</option>
                  <option value="fullscreen">全屏壁纸</option>
                  <option value="overlay">覆盖透明</option>
                  <option value="none">纯色背景</option>
                </select>
              
              {embedded&&<InspectorDefault path="theme.wallpaperMode" label={"默认页面背景模式"} choices={[{"value":"banner","label":"横幅壁纸"},{"value":"fullscreen","label":"全屏壁纸"},{"value":"overlay","label":"覆盖透明"},{"value":"none","label":"纯色背景"}]}/>}
              </div>);
    const wallpaperOptions = () => (<> {settings.theme.wallpaperMode==='fullscreen'&&<div className="appearance-field"><label>全屏布局</label><select aria-label="全屏布局" className="appearance-select" value={settings.theme.fullscreenLayout} onChange={e=>setSettings(p=>({...p,theme:{...p.theme,fullscreenLayout:e.target.value as 'classic'|'hero'}}))}><option value="classic">经典 · 文档流全屏</option><option value="hero">首屏 · 固定全屏</option></select><p className="appearance-hint">经典壁纸随正文滚动，首屏固定壁纸在内容下层。</p>
              {embedded&&<InspectorDefault path="theme.fullscreenLayout" label={"全屏布局"} choices={[{"value":"classic","label":"经典 · 文档流全屏"},{"value":"hero","label":"首屏 · 固定全屏"}]}/>}
              </div>}
{settings.theme.wallpaperMode==='overlay'||settings.theme.wallpaperMode==='fullscreen'&&settings.theme.fullscreenLayout==='hero'?<>
                {settings.theme.wallpaperMode==='overlay'&&<div className="appearance-field"><label>壁纸透明度 <span className="appearance-range-val">{Math.round(settings.theme.overlayOpacity*100)}%</span></label><input aria-label="壁纸透明度" type="range" min={0} max={1} step={.05} value={settings.theme.overlayOpacity} onChange={e=>setSettings(p=>({...p,theme:{...p.theme,overlayOpacity:Number(e.target.value)}}))}/>
              {embedded&&<InspectorDefault path="theme.overlayOpacity" label={"壁纸透明度"} unit="%" scale={100}/>}
              </div>}
                <div className="appearance-field"><label>背景模糊度 <span className="appearance-range-val">{settings.theme.overlayBlur}px</span></label><input aria-label="背景模糊度" type="range" min={0} max={20} step={1} value={settings.theme.overlayBlur} onChange={e=>setSettings(p=>({...p,theme:{...p.theme,overlayBlur:Number(e.target.value)}}))}/>
              {embedded&&<InspectorDefault path="theme.overlayBlur" label={"背景模糊度"} unit=" px"/>}
              </div>
                <div className="appearance-field"><label>卡片透明度 <span className="appearance-range-val">{Math.round(settings.theme.overlayCardOpacity*100)}%</span></label><input aria-label="卡片透明度" type="range" min={0} max={1} step={.05} value={settings.theme.overlayCardOpacity} onChange={e=>setSettings(p=>({...p,theme:{...p.theme,overlayCardOpacity:Number(e.target.value)}}))}/>
              {embedded&&<InspectorDefault path="theme.overlayCardOpacity" label={"卡片透明度"} unit="%" scale={100}/>}
              </div>
                {settings.theme.wallpaperMode==='fullscreen'&&<div style={embedded?undefined:{display:"contents"}}><SwitchRow title="滚动时壁纸渐进模糊" checked={settings.theme.fullscreenBlurRampEnable} onChange={v=>setSettings(p=>({...p,theme:{...p.theme,fullscreenBlurRampEnable:v}}))}/>{embedded&&<InspectorDefault path="theme.fullscreenBlurRampEnable" label={"滚动时壁纸渐进模糊"}/>}</div>}
              </>:null} </>);
    switch(group){
    case 'palette': return (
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
                  <input aria-label={"主题色相"}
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
            
              {embedded&&<InspectorDefault path="theme.hue" label={"主题种子色相 (HCT Hue)"} unit="°"/>}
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
            
              {embedded&&<InspectorDefault path="theme.style" label={"调色板风格"} choices={M3_STYLES}/>}
              </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>Color Spec 调色规范</label>
                <select aria-label={"Color Spec 调色规范"}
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
              
              {embedded&&<InspectorDefault path="theme.spec" label={"Color Spec 调色规范"} choices={[{"value":"2025","label":"2025 (M3 Expressive 推荐)"},{"value":"2021","label":"2021 (经典 MD3)"}]}/>}
              </div>
              {!isQuickTab&&<div className="appearance-field">
                <label>默认明暗模式（双主题共用）</label>
                <select aria-label={"默认明暗模式"}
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
              
              {embedded&&<InspectorDefault path="theme.defaultMode" label={"默认明暗模式"} choices={[{"value":"auto","label":"跟随系统 (Auto)"},{"value":"light","label":"浅色模式 (Light)"},{"value":"dark","label":"深色模式 (Dark)"}]}/>}
              </div>}
              {!embedded&&wallpaperModeField()}
            </div>

            {!embedded&&wallpaperOptions()}
              
<div style={embedded?undefined:{display:"contents"}}><SwitchRow
              title="锁定访客调色板按钮"
              desc="开启后将隐藏前台右上角的调色盘图标，所有访客统一使用站长设定的主题外观"
              checked={settings.theme.fixedHue}
              onChange={(v) => setSettings({ ...settings, theme: { ...settings.theme, fixedHue: v } })}
            />{embedded&&<InspectorDefault path="theme.fixedHue" label={"锁定访客调色板按钮"}/>}</div>
          </section>
    );
    case "wallpaper": return <section className="wc-card appearance-section"><h2 className="appearance-section-title">页面背景模式</h2>{wallpaperModeField()}{wallpaperOptions()}</section>;

    case 'texture': return (
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">页面背景纹理</h2>
            <div className="appearance-grid-2">
              <div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="启用背景纹理层"
                desc="在页面底色上叠加极轻量的 HCT 自适应纹理"
                checked={settings.theme.textureEnable}
                onChange={(v) =>
                  setSettings({ ...settings, theme: { ...settings.theme, textureEnable: v } })
                }
              />{embedded&&<InspectorDefault path="theme.textureEnable" label={"启用背景纹理层"}/>}</div>
              <div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="允许纹理微动效"
                desc="关闭后背景纹理完全静止，降低 GPU 占用"
                checked={settings.theme.textureMotion}
                onChange={(v) =>
                  setSettings({ ...settings, theme: { ...settings.theme, textureMotion: v } })
                }
              />{embedded&&<InspectorDefault path="theme.textureMotion" label={"允许纹理微动效"}/>}</div>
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
            
              {embedded&&<InspectorDefault path="theme.texturePreset" label={"默认纹理预设"} choices={TEXTURE_PRESETS}/>}
              </div>

            <div className="appearance-field">
              <label>
                <span>纹理透明度</span>
                <span className="appearance-range-val">{Math.round(settings.theme.textureOpacity * 100)}%</span>
              </label>
              <div className="appearance-range-row">
                <input aria-label={"纹理透明度"}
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
            
              {embedded&&<InspectorDefault path="theme.textureOpacity" label={"纹理透明度"} unit="%" scale={100}/>}
              </div>
          </section>
    );
    case 'banner': return (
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
                    {(!embedded || studioLocalAsset(img)) && <img src={img} alt="" className="appearance-image-thumb" referrerPolicy="no-referrer" /> }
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
            
              {embedded&&<InspectorDefault path="banner.desktopImages" label={"桌面端壁纸列表"}/>}
              </div>

            <div className="appearance-field">
              <label>移动端壁纸列表（&lt; 1024px 首页）</label>
              <div className="appearance-image-list">
                {settings.banner.mobileImages.map((img, idx) => (
                  <div className="appearance-image-item" key={`${img}-${idx}`}>
                    {(!embedded || studioLocalAsset(img)) && <img src={img} alt="" className="appearance-image-thumb" referrerPolicy="no-referrer" /> }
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
            
              {embedded&&<InspectorDefault path="banner.mobileImages" label={"移动端壁纸列表"}/>}
              </div>

            <div className="appearance-grid-3">
              {(!embedded||settings.theme.wallpaperMode==="banner")&&<div className="appearance-field">
                <label>裁切焦点 (object-position)</label>
                <select aria-label={"裁切焦点 (object-position)"}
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
              
              {embedded&&<InspectorDefault path="banner.position" label={"裁切焦点 (object-position)"} choices={[{"value":"top","label":"顶部对齐 (top)"},{"value":"center","label":"居中裁切 (center)"},{"value":"bottom","label":"底部对齐 (bottom)"}]}/>}
              </div>}
              {(!embedded||settings.theme.wallpaperMode!=="overlay")&&<div className="appearance-field">
                <label>
                  <span>暗化遮罩浓度</span>
                  <span className="appearance-range-val">{Math.round(settings.banner.dimOpacity * 100)}%</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"暗化遮罩浓度"}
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
              
              {embedded&&<InspectorDefault path="banner.dimOpacity" label={"暗化遮罩浓度"} unit="%" scale={100}/>}
              </div>}
              <div className="appearance-field">
                <label>轮播运镜动效</label>
                <select aria-label={"轮播运镜动效"}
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
              
              {embedded&&<InspectorDefault path="banner.carouselAnimation" label={"轮播运镜动效"} choices={[{"value":"ken-burns","label":"Ken Burns 电影运镜"},{"value":"zoom-in","label":"缓慢推进 (Zoom In)"},{"value":"zoom-out","label":"缓慢拉远 (Zoom Out)"},{"value":"pan-left","label":"向左平移 (Pan Left)"},{"value":"pan-right","label":"向右平移 (Pan Right)"},{"value":"none","label":"静态无运镜"}]}/>}
              </div>
            </div>

            <div className="appearance-grid-2">
              {(!embedded||settings.theme.wallpaperMode!=="overlay")&&<div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="启用暗化遮罩层"
                desc="提升 Banner 上白色标题与导航栏的可读性"
                checked={settings.banner.dimEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, dimEnable: v } })}
              />{embedded&&<InspectorDefault path="banner.dimEnable" label={"启用暗化遮罩层"}/>}</div>}
              {(!embedded||settings.theme.wallpaperMode==="banner"||(settings.theme.wallpaperMode==="fullscreen"&&settings.theme.fullscreenLayout==="classic"))&&<div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="底部水波纹过渡"
                desc="在 Banner 下边缘渲染与页面背景衔接的波浪动效"
                checked={settings.banner.wavesEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, wavesEnable: v } })}
              />{embedded&&<InspectorDefault path="banner.wavesEnable" label={"底部水波纹过渡"}/>}</div>}
              {(!embedded||settings.theme.wallpaperMode!=="overlay")&&<div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="显示首页 Banner 居中标题"
                checked={settings.banner.homeTextEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, homeTextEnable: v } })}
              />{embedded&&<InspectorDefault path="banner.homeTextEnable" label={"显示首页 Banner 居中标题"}/>}</div>}
              {(!embedded||settings.theme.wallpaperMode!=="overlay")&&<div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="副标题打字机动画"
                checked={settings.banner.typewriterEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, typewriterEnable: v } })}
              />{embedded&&<InspectorDefault path="banner.typewriterEnable" label={"副标题打字机动画"}/>}</div>}
              <div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="多图自动轮播"
                checked={settings.banner.carouselEnable}
                onChange={(v) => setSettings({ ...settings, banner: { ...settings.banner, carouselEnable: v } })}
              />{embedded&&<InspectorDefault path="banner.carouselEnable" label={"多图自动轮播"}/>}</div>
              <div className="appearance-field">
                <label>
                  <span>轮播切换间隔</span>
                  <span className="appearance-range-val">{(settings.banner.carouselInterval / 1000).toFixed(1)} 秒</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"轮播切换间隔"}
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
              
              {embedded&&<InspectorDefault path="banner.carouselInterval" label={"轮播切换间隔"} unit=" 秒" scale={0.001}/>}
              </div>
            </div>

            <div className="appearance-grid-2">
              {(!embedded||settings.theme.wallpaperMode!=="overlay")&&<div className="appearance-field">
                <label>首页 Banner 主标题（留空则自动使用网站名称）</label>
                <input aria-label={"首页 Banner 主标题（留空则自动使用网站名称）"}
                  className="appearance-input"
                  placeholder="例如：Eysnter Blog"
                  value={settings.banner.homeTitle}
                  onChange={(e) =>
                    setSettings({ ...settings, banner: { ...settings.banner, homeTitle: e.target.value } })
                  }
                />
              
              {embedded&&<InspectorDefault path="banner.homeTitle" label={"首页 Banner 主标题（留空则自动使用网站名称）"}/>}
              </div>}
              {(!embedded||settings.theme.wallpaperMode!=="overlay")&&<div className="appearance-field">
                <label>首页 Banner 副标题（每行一句，留空则跟随个性签名）</label>
                <textarea aria-label={"首页 Banner 副标题（每行一句，留空则跟随个性签名）"}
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
              
              {embedded&&<InspectorDefault path="banner.homeSubtitles" label={"首页 Banner 副标题（每行一句，留空则跟随个性签名）"}/>}
              </div>}
            </div>
          </section>
    );
    case 'geometry': return (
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
                  <input aria-label={"单侧栏页面最大宽度"}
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
              
              {embedded&&<InspectorDefault path="layout.pageWidthSingle" label={"单侧栏页框总宽度"} unit=" rem"/>}
              </div>

              <div className="appearance-field">
                <label>
                  <span>双侧栏页框总宽度</span>
                  <span className="appearance-range-val">{settings.layout.pageWidthDual} rem</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"双侧栏页面最大宽度"}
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
              
              {embedded&&<InspectorDefault path="layout.pageWidthDual" label={"双侧栏页框总宽度"} unit=" rem"/>}
              </div>

              <div className="appearance-field">
                <label>
                  <span>侧边栏列宽</span>
                  <span className="appearance-range-val">{settings.layout.sidebarWidth.toFixed(1)} rem</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"侧栏宽度"}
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
              
              {embedded&&<InspectorDefault path="layout.sidebarWidth" label={"侧边栏列宽"} unit=" rem"/>}
              </div>

              {!embedded&&<div className="appearance-field">
                <label>
                  <span>文章正文最大阅读宽度</span>
                  <span className="appearance-range-val">{settings.layout.articleMaxWidth} px</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"文章正文最大宽度"}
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
              
              {embedded&&<InspectorDefault path="layout.articleMaxWidth" label={"文章正文最大阅读宽度"} unit=" px"/>}
              </div>}
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>顶部导航栏菜单对齐</label>
                <select aria-label={"顶部导航栏菜单对齐"}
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
              
              {embedded&&<InspectorDefault path="layout.topAppBarAlign" label={"顶部导航栏菜单对齐"} choices={[{"value":"center","label":"居中对齐 (Center)"},{"value":"left","label":"紧靠标题左对齐 (Left)"}]}/>}
              </div>

              <div className="appearance-field">
                <label>页面切换进度条样式</label>
                <select aria-label={"页面切换进度条样式"}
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
              
              {embedded&&<InspectorDefault path="layout.progressStyle" label={"页面切换进度条样式"} choices={[{"value":"dual","label":"双向扫描双线 (Dual)"},{"value":"single","label":"单向扫描单线 (Single)"},{"value":"none","label":"关闭进度条"}]}/>}
              </div>

              <div className="appearance-field">
                <label>全站卡片圆角风格</label>
                <select aria-label={"卡片圆角"}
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
              
              {embedded&&<InspectorDefault path="layout.cardRadius" label={"全站卡片圆角风格"} choices={[{"value":"sharp","label":"利落微圆角 (8px)"},{"value":"standard","label":"标准圆角 (16px · 默认)"},{"value":"rounded","label":"柔和圆润 (22px)"},{"value":"pill","label":"大圆角胶囊 (28px)"}]}/>}
              </div>
            </div>

            <div className="appearance-field">
              <label>顶部导航栏标题图标（站点名称左侧）</label>
              <StyleChoices kind="brand" label="顶部导航栏标题图标" options={BRAND_ICON_MODE_OPTIONS} value={settings.layout.brandIconMode} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,brandIconMode:v}}))}/>
              {settings.layout.brandIconMode === 'custom' && (
                <div className="appearance-image-add" style={{ marginTop: '0.5rem', alignItems: 'center' }}>
                  {settings.layout.brandCustomIcon && (!embedded || studioLocalAsset(settings.layout.brandCustomIcon)) && (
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
                  <input aria-label={"顶部导航栏标题图标（站点名称左侧）"}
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
            
              {embedded&&<InspectorDefault path="layout.brandIconMode" label={"顶部导航栏标题图标"} choices={BRAND_ICON_MODE_OPTIONS}/>}
              {embedded&&<InspectorDefault path="layout.brandCustomIcon" label={"自定义顶栏图标 URL"}/>}
              </div>
          </section>
    );
    case 'cardDetails': return (
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <Sparkles size={18} />
              全站卡片边框高亮与文章卡片悬停交互
            </h2>
            <div className="appearance-field">
              <label>全站任意卡片悬停高亮边框（文章卡 + 侧栏资料/公告/统计/日历/标签/音乐等全部卡片）</label>
              <StyleChoices kind="border-hover" label="卡片悬停高亮边框" options={GLOBAL_CARD_BORDER_OPTIONS} value={settings.layout.globalCardBorderHover} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,globalCardBorderHover:v}}))}/>
            
              {embedded&&<InspectorDefault path="layout.globalCardBorderHover" label={"卡片悬停高亮边框"} choices={GLOBAL_CARD_BORDER_OPTIONS}/>}
              </div>

            <div className="appearance-field">
              <label>文章标题与描述摘要悬停交互</label>
              <StyleChoices kind="text-hover" label="文章标题与描述悬停交互" options={CARD_TEXT_HOVER_OPTIONS} value={settings.layout.cardTextHoverStyle} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,cardTextHoverStyle:v}}))}/>
            
              {embedded&&<InspectorDefault path="layout.cardTextHoverStyle" label={"文章标题与描述悬停交互"} choices={CARD_TEXT_HOVER_OPTIONS}/>}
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
            
              {embedded&&<InspectorDefault path="layout.cardHoverStyle" label={"文章卡片悬停动效"} choices={CARD_HOVER_STYLES}/>}
              </div>

            <div style={embedded?undefined:{display:"contents"}}><SwitchRow
              title="显示标题左侧装饰竖线"
              desc="关闭后呈现极简大标题样式"
              checked={settings.layout.showTitleAccentBar}
              onChange={(v) =>
                setSettings({
                  ...settings,
                  layout: { ...settings.layout, showTitleAccentBar: v },
                })
              }
            />{embedded&&<InspectorDefault path="layout.showTitleAccentBar" label={"显示标题左侧装饰竖线"}/>}</div>
          </section>
    );
    case 'feed': return (
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">首页文章列表与封面排版</h2>
            <figure className="sc-current" data-article-style-sample><figcaption>当前文章卡 · 示例预览</figcaption><ArticleStyleSample cover={settings.layout.coverStyle} side={settings.layout.coverPosition} meta={settings.layout.cardMetaStyle} badge={settings.layout.coverCategoryBadgeMode} list={settings.layout.listMode} coverDisplay={settings.layout.globalCoverDisplay} cardWidth={settings.layout.cardWidth}/></figure>
            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>
                  <span>首页每页展示文章数</span>
                  <span className="appearance-range-val">{settings.layout.pageSize} 篇</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"首页每页展示文章数"}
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
              
              {embedded&&<InspectorDefault path="layout.pageSize" label={"首页每页展示文章数"} unit=" 篇"/>}
              </div>

              <div className="appearance-field">
                <label>全局文章封面显示策略</label>
                <select aria-label={"全局文章封面显示策略"}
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
              
              {embedded&&<InspectorDefault path="layout.globalCoverDisplay" label={"全局文章封面显示策略"} choices={[{"value":"follow","label":"跟随每篇文章各自的封面开关"},{"value":"hide","label":"全局隐藏所有文章封面"},{"value":"show","label":"全局强制显示有封面图的文章"}]}/>}
              </div>
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>默认列表形态</label>
                <StyleChoices kind="post-list" label="默认列表形态" options={[{"value":"list","label":"经典纵向列表 (List)"},{"value":"grid","label":"瀑布流多列卡片网格 (Grid)"}] as const} value={settings.layout.listMode} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,listMode:v}}))}/>
              
              {embedded&&<InspectorDefault path="layout.listMode" label={"默认列表形态"} choices={[{"value":"list","label":"经典纵向列表 (List)"},{"value":"grid","label":"瀑布流多列卡片网格 (Grid)"}] as const}/>}
              </div>

              <div className="appearance-field">
                <label>列表模式封面图位置</label>
                <StyleChoices kind="cover-position" label="列表模式封面图位置" options={[{"value":"right","label":"封面在右侧（默认）"},{"value":"left","label":"封面在左侧"}] as const} value={settings.layout.coverPosition} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,coverPosition:v}}))}/>
              
              {embedded&&<InspectorDefault path="layout.coverPosition" label={"列表模式封面图位置"} choices={[{"value":"right","label":"封面在右侧（默认）"},{"value":"left","label":"封面在左侧"}] as const}/>}
              </div>

              <div className="appearance-field">
                <label>网格模式单卡最小宽度</label>
                <StyleChoices kind="card-width" label="网格模式单卡最小宽度" options={[{"value":"compact","label":"紧凑密排 (20rem)"},{"value":"regular","label":"标准卡片 (24rem · 推荐)"},{"value":"relaxed","label":"宽松大卡 (28rem)"}] as const} value={settings.layout.cardWidth} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,cardWidth:v}}))}/>
              
              {embedded&&<InspectorDefault path="layout.cardWidth" label={"网格模式单卡最小宽度"} choices={[{"value":"compact","label":"紧凑密排 (20rem)"},{"value":"regular","label":"标准卡片 (24rem · 推荐)"},{"value":"relaxed","label":"宽松大卡 (28rem)"}] as const}/>}
              </div>
            </div>

            <div className="appearance-field">
              <label>文章封面布局形态</label>
              <StyleChoices kind="cover" label="文章封面布局形态" options={COVER_STYLE_OPTIONS} value={settings.layout.coverStyle} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,coverStyle:v}}))}/>
            
              {embedded&&<InspectorDefault path="layout.coverStyle" label={"文章封面布局形态"} choices={COVER_STYLE_OPTIONS}/>}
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
            
              {embedded&&<InspectorDefault path="layout.coverHoverTrigger" label={"封面图片悬停触发方式"} choices={COVER_HOVER_TRIGGER_OPTIONS}/>}
              </div>

            <div className="appearance-field">
              <label>文章卡片日期、分类与字数样式</label>
              <StyleChoices kind="meta" label="文章卡片日期、分类与字数样式" options={CARD_META_STYLE_OPTIONS} value={settings.layout.cardMetaStyle} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,cardMetaStyle:v}}))}/>
            
              {embedded&&<InspectorDefault path="layout.cardMetaStyle" label={"文章卡片日期、分类与字数样式"} choices={CARD_META_STYLE_OPTIONS}/>}
              </div>

            <div className="appearance-field">
              <label>文章卡片右上角分类小徽章显示范围</label>
              <StyleChoices kind="cover-badge" label="分类小徽章显示范围" options={COVER_BADGE_MODE_OPTIONS} value={settings.layout.coverCategoryBadgeMode} onChange={v=>setSettings(p=>({...p,layout:{...p.layout,coverCategoryBadgeMode:v,showCoverCategoryBadge:v!=='off'}}))}/>
            
              {embedded&&<InspectorDefault path="layout.coverCategoryBadgeMode" label={"分类小徽章显示范围"} choices={COVER_BADGE_MODE_OPTIONS}/>}
              </div>
          </section>
    );
    case 'sides': return (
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
              <div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="启用博客侧边栏"
                desc="关闭后正文将占满整行宽度"
                checked={settings.sidebar.enable}
                onChange={(v) => setSettings({ ...settings, sidebar: { ...settings.sidebar, enable: v } })}
              />{embedded&&<InspectorDefault path="sidebar.enable" label={"启用博客侧边栏"}/>}</div>
              <div className="appearance-field">
                <label>侧栏编排模式</label>
                <StyleChoices kind="sidebar-layout" label="侧栏编排模式" options={[{"value":"dual","label":"双侧栏三列布局"},{"value":"single","label":"单侧栏紧凑布局"}] as const} value={settings.sidebar.arrangement} onChange={v=>setSettings(p=>({...p,sidebar:{...p.sidebar,arrangement:v}}))}/>
              
              {embedded&&<InspectorDefault path="sidebar.arrangement" label={"侧栏编排模式"} choices={[{"value":"dual","label":"双侧栏三列布局"},{"value":"single","label":"单侧栏紧凑布局"}] as const}/>}
              </div>
              <div className="appearance-field">
                <label>单栏时侧栏位置</label>
                <StyleChoices kind="sidebar-side" label="单栏时侧栏位置" options={[{"value":"left","label":"位于左侧"},{"value":"right","label":"位于右侧"}] as const} value={settings.sidebar.side} onChange={v=>setSettings(p=>({...p,sidebar:{...p.sidebar,side:v}}))}/>
              
              {embedded&&<InspectorDefault path="sidebar.side" label={"单栏时侧栏位置"} choices={[{"value":"left","label":"位于左侧"},{"value":"right","label":"位于右侧"}] as const}/>}
              </div>
            </div>
          </section>
    );
    case 'entry': return (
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
          
              {embedded&&<InspectorDefault path="article.entranceMotion" label={"文章定位动画"} choices={[{value:"float",label:"浮幕入场"},{value:"none",label:"无动画"}]}/>}
              </section>
    );
    case 'families': return (
          <section className="wc-card appearance-section">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <h2 className="appearance-section-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                <Type size={18} />
                字体选择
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
                  toast.info('已应用推荐字体组合，请预览后保存');
                }}
              >
                <Sparkles size={15} />
                推荐组合：手写标题 + 圆体
              </button>
            </div>
            <div className={embedded?undefined:'appearance-font-workbench'}><div className={embedded?undefined:'appearance-font-controls'}>
            <div className={embedded?"ws-font-role-section":"appearance-font-card"}>
              <div className="appearance-field">
{<div className="ws-font-role"><label className="ws-field ws-ctx-choice"><span>独立标题字体</span><select aria-label="独立标题字体" value={settings.fonts.headingPreset} onChange={e=>setSettings(p=>({...p,fonts:{...p.fonts,headingPreset:e.target.value}}))}><option value="inherit">跟随中文字体（默认）</option>{CJK_FONT_OPTIONS.filter(o=>o.value!=="custom"&&o.value!=="default").map(opt=><option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label><div className="appearance-font-sample" data-selected-font-sample="heading" style={{fontFamily:settings.fonts.headingPreset==="inherit"?resolvePreviewSansFamily():CJK_FONT_OPTIONS.find(o=>o.value===settings.fonts.headingPreset)?.family??resolvePreviewSansFamily(),fontWeight:settings.fonts.headingWeight,fontSynthesis:"weight style",overflowWrap:"anywhere",minHeight:0,padding:"6px 8px"}}>在平凡日子里寻找一点快乐</div></div>}
              {<InspectorDefault path="fonts.headingPreset" label={"独立标题字体"} choices={[{value:"inherit",label:"跟随中文字体（默认）"},...CJK_FONT_OPTIONS]}/>}
              </div>
            </div>

            {renderFontRole(
              'cjk',
              '中文正文字体',
              '用于中文正文。',
              CJK_FONT_OPTIONS, true,
            )}
            {renderFontRole(
              'latin',
              '英文与数字字体',
              '用于英文、标点和数字。',
              LATIN_FONT_OPTIONS, true,
            )}
            {renderFontRole(
              'mono',
              '代码字体',
              '用于行内代码与代码块。',
              MONO_FONT_OPTIONS, true,
            )}
            {!embedded&&renderGroup('typeScale',true)}</div>{!embedded&&previewFonts()}</div>
          </section>
    );
    case 'typeScale': return (
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">字号与行高</h2>
            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>标题字重</label>
                <select aria-label={"标题字重"}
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
              
              {embedded&&<InspectorDefault path="fonts.headingWeight" label={"标题字重"}/>}
              </div>

              <div className="appearance-field">
                <label>
                  <span>首页文章卡片标题字号</span>
                  <span className="appearance-range-val">{settings.fonts.cardTitleSize} px</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"首页文章卡片标题字号"}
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
              
              {embedded&&<InspectorDefault path="fonts.cardTitleSize" label={"首页文章卡片标题字号"} unit=" px"/>}
              </div>
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>
                  <span>全站桌面基准字号</span>
                  <span className="appearance-range-val">{settings.fonts.baseFontSize} px</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"全站桌面基准字号"}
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
              
              {embedded&&<InspectorDefault path="fonts.baseFontSize" label={"全站桌面基准字号"} unit=" px"/>}
              </div>

              <div className="appearance-field">
                <label>
                  <span>文章正文行高</span>
                  <span className="appearance-range-val">{settings.fonts.articleLineHeight.toFixed(2)}</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"文章正文行高"}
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
              
              {embedded&&<InspectorDefault path="fonts.articleLineHeight" label={"文章正文行高"}/>}
              </div>

              <div className="appearance-field">
                <label>
                  <span>代码块字号</span>
                  <span className="appearance-range-val">{settings.fonts.codeFontSize} px</span>
                </label>
                <div className="appearance-range-row">
                  <input aria-label={"代码块字号"}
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
              
              {embedded&&<InspectorDefault path="fonts.codeFontSize" label={"代码块字号"} unit=" px"/>}
              </div>
            </div>

            {!embedded&&previewFonts()}
          </section>
    );
    case 'contents': return (
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <ListTree size={18} />
              文章目录 (TOC) 个性化
            </h2>
            <TocFields settings={settings} setSettings={setSettings} />
          </section>
    );
    case 'code': return (
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">
              <FileCode2 size={18} />
              代码块高亮主题
            </h2>
            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>浅色模式代码块主题 (Expressive Code)</label>
                <select aria-label={"浅色模式代码块主题 (Expressive Code)"}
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
              
              {embedded&&<InspectorDefault path="article.codeLightTheme" label={"浅色模式代码块主题 (Expressive Code)"}/>}
              </div>
              <div className="appearance-field">
                <label>深色模式代码块主题 (Expressive Code)</label>
                <select aria-label={"深色模式代码块主题 (Expressive Code)"}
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
              
              {embedded&&<InspectorDefault path="article.codeDarkTheme" label={"深色模式代码块主题 (Expressive Code)"}/>}
              </div>
            </div>
            <div style={embedded?undefined:{display:"contents"}}><SwitchRow
              title="代码块显示行号"
              desc="关闭后隐藏代码块左侧行号槽，更适合极简窄屏阅读"
              checked={settings.article.showLineNumbers}
              onChange={(v) =>
                setSettings({ ...settings, article: { ...settings.article, showLineNumbers: v } })
              }
            />{embedded&&<InspectorDefault path="article.showLineNumbers" label={"代码块显示行号"}/>}</div>
          </section>
    );
    case 'reading': return (
          <section className="wc-card appearance-section">
            <h2 className="appearance-section-title">文章详情页阅读增强</h2>
            <div className="appearance-grid-2">
              <div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="显示「复制文章链接」分享按钮"
                checked={settings.article.shareEnable}
                onChange={(v) =>
                  setSettings({ ...settings, article: { ...settings.article, shareEnable: v } })
                }
              />{embedded&&<InspectorDefault path="article.shareEnable" label={"显示「复制文章链接」分享按钮"}/>}</div>
              <div style={embedded?undefined:{display:"contents"}}><SwitchRow
                title="启用过时文章提醒条"
                desc="文章距上次更新超过设定天数时自动在顶部展示提示"
                checked={settings.article.lastUpdatedEnable}
                onChange={(v) =>
                  setSettings({ ...settings, article: { ...settings.article, lastUpdatedEnable: v } })
                }
              />{embedded&&<InspectorDefault path="article.lastUpdatedEnable" label={"启用过时文章提醒条"}/>}</div>
            </div>

            <div className="appearance-grid-3">
              <div className="appearance-field">
                <label>过时提醒触发天数</label>
                <input aria-label={"过时提醒触发天数"}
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
              
              {embedded&&<InspectorDefault path="article.lastUpdatedMinDays" label={"过时提醒触发天数"} unit=" 天"/>}
              </div>
              <div className="appearance-field">
                <label>相关推荐文章条数 (0-8)</label>
                <input aria-label={"相关推荐文章条数 (0-8)"}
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
              
              {embedded&&<InspectorDefault path="article.relatedCount" label={"相关推荐文章条数 (0-8)"} unit=" 条"/>}
              </div>
              <div className="appearance-field">
                <label>随便看看文章条数 (0-8)</label>
                <input aria-label={"随便看看文章条数 (0-8)"}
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
              
              {embedded&&<InspectorDefault path="article.randomCount" label={"随便看看文章条数 (0-8)"} unit=" 条"/>}
              </div>
            </div>

            <div style={embedded?undefined:{display:"contents"}}><SwitchRow
              title="启用文末文章探索卡片（相关推荐 / 随便看看）"
              checked={settings.article.discoveryEnable}
              onChange={(v) =>
                setSettings({ ...settings, article: { ...settings.article, discoveryEnable: v } })
              }
            />{embedded&&<InspectorDefault path="article.discoveryEnable" label={"启用文末文章探索卡片（相关推荐 / 随便看看）"}/>}</div>

            <div style={embedded?undefined:{display:"contents"}}><SwitchRow
              title="显示文末版权声明卡片"
              checked={settings.article.licenseEnable}
              onChange={(v) =>
                setSettings({ ...settings, article: { ...settings.article, licenseEnable: v } })
              }
            />{embedded&&<InspectorDefault path="article.licenseEnable" label={"显示文末版权声明卡片"}/>}</div>

            <div className="appearance-grid-2">
              <div className="appearance-field">
                <label>版权协议名称</label>
                <input aria-label={"版权协议名称"}
                  className="appearance-input"
                  value={settings.article.licenseName}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: { ...settings.article, licenseName: e.target.value },
                    })
                  }
                />
              
              {embedded&&<InspectorDefault path="article.licenseName" label={"版权协议名称"}/>}
              </div>
              <div className="appearance-field">
                <label>版权协议详情链接</label>
                <input aria-label={"版权协议详情链接"}
                  className="appearance-input"
                  value={settings.article.licenseUrl}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      article: { ...settings.article, licenseUrl: e.target.value },
                    })
                  }
                />
              
              {embedded&&<InspectorDefault path="article.licenseUrl" label={"版权协议详情链接"}/>}
              </div>
            </div>
          </section>
    );
  }}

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
    <InspectorDefaultsProvider factory={DEFAULT_SETTINGS} current={settings} saved={savedSnapshot} confirm={confirmation.request} setSettings={(next) => history.setValue(old=>({...old,settings:typeof next==='function'?next(old.settings):next}))}>
    <div className={'wc-page appearance-page'+(activeTab==='widgets'?' appearance-widget-page':'')} {...inputGroup.events} data-undo-depth={history.undoDepth} data-redo-depth={history.redoDepth}>
      {confirmation.dialog}<AppearanceDraftGuard dirty={isDirty&&!loading} busy={saving||Boolean(uploadingKey)}/>
      <header className={'wc-page-header'+(activeTab==='widgets'?' appearance-widget-header':'')}>
        <div className="wc-page-heading">
          <span className="wc-accent-bar" />
          <div>
            <h1 className="wc-page-title">
              {activeTab==='widgets'?'页面组件':currentMeta.title}
              {activeTab!=='widgets'&&<span className="appearance-ver-pill">v{settings.version}</span>}
            </h1>
            {activeTab!=='widgets'&&<p className="wc-page-subtitle">{currentMeta.subtitle}</p>}
          </div>
        </div>

        {activeTab==='widgets'&&compactWidgetHeader?<div className="wc-page-actions appearance-widget-compact-actions">
          <span className={'appearance-widget-status'+(isDirty?' dirty':'')} role="status" aria-live="polite" title={isDirty?'有未保存修改':'已保存'}>{isDirty?'未保存':'已保存'}</span>
          <button type="button" className="wc-btn wc-btn-primary" onClick={handleSave} disabled={saving}>{saving?<Loader2 size={15} className="wc-spinner"/>:<Save size={15}/>}<span>{saving?'保存中...':'保存配置'}</span></button>
          <details className="appearance-widget-more" ref={compactHeaderMenu}>
            <summary aria-label="更多外观操作" title="更多外观操作"><MoreHorizontal size={20}/></summary>
            <div className="appearance-widget-more-popup">
              <HistoryButtons {...historyControls}/>
              {isDirty&&<button type="button" className="wc-btn wc-btn-secondary" onClick={()=>{if(compactHeaderMenu.current)compactHeaderMenu.current.open=false;void handleDiscard()}} disabled={saving}><Undo2 size={14}/> 放弃修改</button>}
              <AppearanceLivePreview settings={settings} triggerLabel="实站预览"/>
              <a href={publicBlogHref()} target="_blank" rel="noopener noreferrer" className="wc-btn wc-btn-secondary" title="打开已保存的博客前台"><ExternalLink size={14}/> 查看前台</a>
            </div>
          </details>
        </div>:<div className="wc-page-actions">
          <HistoryButtons {...historyControls}/>
          {activeTab==='widgets' ? (
            <>
              <span className={'appearance-widget-status'+(isDirty?' dirty':'')} role="status" aria-live="polite">
                {isDirty?'有未保存修改':'已保存'}
              </span>
              {isDirty&&<button type="button" className="wc-btn wc-btn-secondary" onClick={handleDiscard} disabled={saving}><Undo2 size={14}/> 放弃</button>}
              <a href={publicBlogHref()} target="_blank" rel="noopener noreferrer" className="wc-btn wc-btn-secondary" title="打开已保存的博客前台"><ExternalLink size={14}/> 查看前台</a>
            </>
          ) : (
            <button type="button" className="wc-btn wc-btn-secondary" onClick={handleResetCurrentSection}
              title="仅重置当前板块，不影响其它设置"><RotateCcw size={15}/> 恢复本板块默认</button>
          )}
          {!isQuickTab&&<AppearanceLivePreview settings={settings} triggerLabel={activeTab==='widgets'?'实站预览':'实时预览'}/>}
          {activeTab!=='widgets'&&(
            <a href={publicBlogHref()} target="_blank" rel="noopener noreferrer"
              className="wc-btn wc-btn-secondary" style={{textDecoration:'none'}}>
              <ExternalLink size={15}/> 查看已保存前台
            </a>
          )}

          <button type="button" className="wc-btn wc-btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 size={15} className="wc-spinner" /> : <Save size={15} />}
            {saving ? '保存中...' : '保存配置'}
          </button>
        </div>}
      </header>

      {!isQuickTab&&activeTab !== 'widgets' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            padding: '10px 14px',
            borderRadius: 14,
            border: '1px solid var(--hairline, #e6e1ee)',
            background: 'var(--bg-primary, #fff)',
            marginBottom: 14,
          }}
        >
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            当前默认风格：
            <strong style={{ color: 'var(--text-primary)', marginLeft: 4 }}>
              {settings.theme.siteTheme === 'island-journal' ? '样式二 · 海岛手账风' : '样式一 · 清新风'}
            </strong>
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="按主题作用域筛选配置">
            {([
              ['all', '全部配置'],
              ['shared', '双主题共用'],
              ['shirone', '仅样式一 清新风'],
              ['island', '仅样式二 海岛风'],
            ] as const).map(([val, label]) => {
              const active = themeScopeFilter === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setThemeScopeFilter(val)}
                  style={{
                    border: active ? '1.5px solid var(--primary-600, #7751b4)' : '1px solid var(--hairline, #e2dce9)',
                    background: active ? 'color-mix(in srgb, var(--primary-600, #7751b4) 10%, var(--bg-primary, #fff))' : 'var(--bg-secondary, #f8f7fb)',
                    color: active ? 'var(--primary-600, #7751b4)' : 'var(--text-secondary)',
                    borderRadius: 999,
                    padding: '4px 11px',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isQuickTab&&<QuickPersonalization settings={settings} setSettings={setSettings} theme={quickTheme} tab={activeTab as 'theme'|'layout'} onThemeChange={chooseQuickTheme}
        details={activeTab==='theme'
          ?quickTheme==='island-journal'?<IslandThemeSettingsSection settings={settings} setSettings={setSettings}/>:<>{renderGroup('palette')}{renderGroup('texture')}</>
          :quickTheme==='island-journal'?<><IslandLayoutControls settings={settings} setSettings={setSettings}/><IslandFeedControls settings={settings} setSettings={setSettings}/><IslandArticleWidthControl settings={settings} setSettings={setSettings}/></>:<>{renderGroup('geometry')}{renderGroup('cardDetails')}{renderGroup('feed')}{renderGroup('sides')}</>}
        sharedDetails={activeTab==='theme'?<><SiteSkinPresetSection section="shared" settings={settings} setSettings={setSettings}/>{renderGroup('banner')}<SiteSkinPresetSection section="presets" settings={settings} setSettings={setSettings}/></>:undefined}/>}
            {/* 3. 页面组件管理（按页面独立编排左右栏组件 + 二级组件库添加弹窗） */}
      {activeTab === 'widgets' && (
        <section className="appearance-widget-shell">
          <PageWidgetsManager key={requestedTheme||'default'} initialTheme={requestedTheme==='island-journal'||requestedTheme==='shirone'?requestedTheme:undefined}
            fullscreenActions={<><span role="status">{isDirty?'未保存草稿':'已保存'}</span><HistoryButtons {...historyControls}/>{isDirty&&<button type="button" onClick={handleDiscard} disabled={saving}>放弃</button>}<button type="button" onClick={handleSave} disabled={saving||!isDirty}>保存配置</button></>}
            onConfigure={(id,scope,col,theme)=>setWidgetTarget({id,scope,col,theme})}
            value={settings.pageWidgets}
            islandValue={settings.islandPageWidgets}
            onIslandChange={(nextIslandPageWidgets) =>
              setSettings((prev) => ({
                ...prev,
                islandPageWidgets: nextIslandPageWidgets,
              }))
            }
            customWidgets={settings.customWidgets}
            onCustomWidgetsChange={(nextCustom) =>
              setSettings((prev) => ({ ...prev, customWidgets: nextCustom }))
            }
            centerConfig={{
              showCategoryBar: settings.layout.showCategoryBar,
              dashboardSections: settings.layout.dashboardSections,
              backgrounds:settings.layout.centerCardBackgrounds,
              heights:settings.layout.centerCardMinHeights,
              onChangeHeight:(id,height)=>setSettings(prev=>({...prev,layout:{...prev.layout,centerCardMinHeights:sanitizeCenterCardMinHeights({...prev.layout.centerCardMinHeights,[id]:height})}})),
              presets:settings.layout.cardBgPresets,
              onPresets:(v)=>setSettings(prev=>({...prev,layout:{...prev.layout,cardBgPresets:sanitizeCardBgPresets(v)}})),
              onChangeCenterBg:async(key,bg,target)=>{
                if(target&&!await confirmation.request({title:'批量应用中央卡片背景？',message:target==='page'?'将修改当前页面所有主栏卡片的通用背景，保留每篇文章独立配置与左右栏。':'将修改所有页面主栏卡片的通用背景，保留每篇文章独立配置与左右栏。',confirmText:'确认应用主栏',cancelText:'取消'}))return;
                setSettings(prev=>({...prev,layout:{...prev.layout,centerCardBackgrounds:applyCenterCardBackgroundChange(prev.layout.centerCardBackgrounds,key,bg,target)}}));
              },
              onRepairSideBg:async(scope)=>{
                const ids=findDuplicateSideBackgrounds(settings.pageWidgets[scope],settings.layout.centerCardBackgrounds,scope);
                if(!ids.length)return;
                if(!await confirmation.request({title:'清除重复的左右栏背景？',message:'将恢复 '+ids.length+' 张与主栏完全相同的左右栏卡片背景为默认值；保留位置、内容、其他自定义背景及主栏设置。',confirmText:'仅清理重复背景',cancelText:'取消'}))return;
                setSettings(prev=>({...prev,pageWidgets:{...prev.pageWidgets,[scope]:clearSideBackgrounds(prev.pageWidgets[scope],findDuplicateSideBackgrounds(prev.pageWidgets[scope],prev.layout.centerCardBackgrounds,scope))}}));
              },
              onChangeCategoryBar: (v) =>
                setSettings((prev) => ({ ...prev, layout: { ...prev.layout, showCategoryBar: v } })),
              onChangeDashboardSections: (v) =>
                setSettings((prev) => ({ ...prev, layout: { ...prev.layout, dashboardSections: v } })),
            }}
            islandCenterConfig={{
              showCategoryBar: settings.island.showCategoryBar,
              dashboardSections: settings.island.dashboardSections,
              backgrounds: settings.island.centerCardBackgrounds,
              heights:settings.island.centerCardMinHeights,
              onChangeHeight:(id,height)=>setSettings(prev=>({...prev,island:{...prev.island,centerCardMinHeights:sanitizeCenterCardMinHeights({...prev.island.centerCardMinHeights,[id]:height})}})),
              presets: settings.island.cardBgPresets,
              onPresets: (v)=>setSettings(prev=>({...prev,island:{...prev.island,cardBgPresets:sanitizeCardBgPresets(v)}})),
              onChangeCenterBg: async(key,bg,target)=>{
                if(target&&!await confirmation.request({title:'应用海岛主栏背景？',message:target==='page'?'修改海岛本页主栏通用背景，保留单卡与左右栏。':'修改海岛所有主栏通用背景，不影响 清新风。',confirmText:'应用',cancelText:'取消'}))return;
                setSettings(prev=>({...prev,island:{...prev.island,centerCardBackgrounds:applyCenterCardBackgroundChange(prev.island.centerCardBackgrounds,key,bg,target)}}));
              },
              onRepairSideBg: async(scope)=>{
                const ids=findDuplicateSideBackgrounds(settings.islandPageWidgets[scope],settings.island.centerCardBackgrounds,scope);
                if(!ids.length)return;
                if(!await confirmation.request({title:'清除海岛重复背景？',message:'仅清理 '+ids.length+' 张与主栏重复的左右栏背景。',confirmText:'清理',cancelText:'取消'}))return;
                setSettings(prev=>({...prev,islandPageWidgets:{...prev.islandPageWidgets,[scope]:clearSideBackgrounds(prev.islandPageWidgets[scope],findDuplicateSideBackgrounds(prev.islandPageWidgets[scope],prev.island.centerCardBackgrounds,scope))}}));
              },
              onChangeCategoryBar: v=>setSettings(prev=>({...prev,island:{...prev.island,showCategoryBar:v}})),
              onChangeDashboardSections: v=>setSettings(prev=>({...prev,island:{...prev.island,dashboardSections:v}})),
            }}
            appearance={{
              theme:settings.theme,island:settings.island,banner:settings.banner,fonts:settings.fonts,layout:settings.layout,
              sidebar:{side:settings.sidebar.side,enable:settings.sidebar.enable,arrangement:settings.sidebar.arrangement,
                profileCardStyle:settings.sidebar.profileCardStyle,tagChipStyle:settings.sidebar.tagChipStyle,tagSortMode:settings.sidebar.tagSortMode,
                announcementClosable:settings.sidebar.announcementClosable,socialLinks:settings.sidebar.socialLinks.map(({icon,name})=>({icon,name}))},
              article:{...settings.article,licenseUrl:undefined},
            }}
            island={settings.island}
            onChangeIsland={(nextIsland) =>
              setSettings((prev) => ({ ...prev, island: nextIsland }))
            }
            renderContext={(context,scope,palettePreview,theme)=><StudioContextControls theme={theme} context={context} scope={scope} settings={settings} setSettings={setSettings}
              options={{cjk:CJK_FONT_OPTIONS,latin:LATIN_FONT_OPTIONS,style:M3_STYLES,texture:TEXTURE_PRESETS}}
              renderGroup={group=>renderGroup(group,true,palettePreview)}/>}
            renderQuick={(id,theme)=>{
              const shared=(label:string,control:React.ReactNode)=><><h5>跨页共享</h5><label className="ws-field">{label}{control}</label></>;
              if(id==='profile')return <><h5>{theme==='island-journal'?'海岛主题 · 跨页共享':'原版主题 · 跨页共享'}</h5><div className="ws-field"><span>资料卡样式</span><ProfileCardStyleFields compact settings={settings} setSettings={setSettings} theme={theme}/></div></>;
              if(theme==='island-journal')return null;
              if(id==='tags')return <><h5>跨页共享</h5><div className="ws-field"><span>标签外观</span><StyleChoices compact kind="tag-chip" label="侧栏与文章卡片标签风格" options={TAG_CHIP_STYLE_OPTIONS} value={settings.sidebar.tagChipStyle} onChange={v=>setSettings(p=>({...p,sidebar:{...p.sidebar,tagChipStyle:v}}))}/><InspectorDefault path="sidebar.tagChipStyle" label="标签外观" choices={TAG_CHIP_STYLE_OPTIONS}/></div><label className="ws-field">标签排序<select value={settings.sidebar.tagSortMode} onChange={e=>setSettings(p=>({...p,sidebar:{...p.sidebar,tagSortMode:e.target.value as TagSortMode}}))}>{TAG_SORT_MODE_OPTIONS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label><InspectorDefault path="sidebar.tagSortMode" label="标签排序" choices={TAG_SORT_MODE_OPTIONS}/></>;
              if(id==='announcement')return <>{shared('公告关闭按钮',<select value={settings.sidebar.announcementClosable?'show':'hide'} onChange={e=>setSettings(p=>({...p,sidebar:{...p.sidebar,announcementClosable:e.target.value==='show'}}))}><option value="show">允许访客关闭</option><option value="hide">不允许关闭</option></select>)}<InspectorDefault path="sidebar.announcementClosable" label="公告关闭按钮"/></>;
              if(id==='toc')return <><h5>跨页共享</h5><div className="ws-field"><span>目录样式</span><StyleChoices compact kind="toc" label="目录风格模式" options={TOC_STYLE_OPTIONS} value={settings.article.tocStyle} onChange={v=>setSettings(p=>({...p,article:{...p.article,tocStyle:v}}))}/><InspectorDefault path="article.tocStyle" label="目录样式" choices={TOC_STYLE_OPTIONS}/></div></>;
              return null;
            }}
            onChange={(nextPageWidgets) =>
              setSettings((prev) => ({
                ...prev,
                pageWidgets: nextPageWidgets,
              }))
            }
            onNotify={(msg) => toast.info(msg)}
          />
          {widgetTarget && createPortal(<WidgetSettingsDialog target={widgetTarget} initial={settings} onClose={()=>setWidgetTarget(null)} onApply={s=>{setSettings(s);setWidgetTarget(null);}}/>, document.fullscreenElement || document.body)}
        </section>
      )}

      {/* 4. 字体与文章（字体排版 + 文章目录 TOC + 代码块 + 版权推荐） */}
      {activeTab === 'article' && (
        <>
          <ScopeBlock scope="shirone" filter={themeScopeFilter}>{renderGroup('entry')}</ScopeBlock>
          <ScopeBlock scope="shirone" filter={themeScopeFilter}>{renderGroup('families')}</ScopeBlock>

          <ScopeBlock scope="island" filter={themeScopeFilter}><section className="wc-card appearance-section"><h2 className="appearance-section-title">海岛字体与阅读排版</h2><div className="appearance-font-workbench"><div className="appearance-font-controls"><IslandTypographyControls settings={settings} setSettings={setSettings} context="theme" options={{cjk:CJK_FONT_OPTIONS,latin:LATIN_FONT_OPTIONS}}/><IslandTypographyControls settings={settings} setSettings={setSettings} context="article" scope="home"/><IslandTypographyControls settings={settings} setSettings={setSettings} context="article" scope="post"/></div>{previewFonts(true)}</div></section></ScopeBlock>
          <ScopeBlock scope="shirone" filter={themeScopeFilter}>{renderGroup('contents')}</ScopeBlock>
          <ScopeBlock scope="shared" filter={themeScopeFilter}>{renderGroup('code')}</ScopeBlock>
          <ScopeBlock scope="shared" filter={themeScopeFilter}>{renderGroup('reading')}</ScopeBlock>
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
              清新风 与后台光标（海岛主题独立配置）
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

          <CreativeAtmosphereSection settings={settings} setSettings={setSettings} />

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
                title="允许切换四种壁纸模式"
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
                disabled={saving||isDirty}
                title={isDirty?'请先保存配置':'推送已保存版本'}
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
                <span>将备份载入当前草稿；可先预览和撤销，保存后生效。</span>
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
                <span>恢复当前外观草稿，可撤销；点击保存后才写入，不影响后台样式。</span>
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
      {isDirty && activeTab!=='widgets' && (
        <div className="wc-floating-savebar" role="status" aria-live="polite">
          <span className="wc-floating-savebar-dot" />
          <span className="wc-floating-savebar-text">当前页面有未保存修改</span>
          <div className="wc-floating-savebar-actions">
            <button type="button" className="wc-btn wc-btn-secondary" onClick={handleDiscard} disabled={saving}>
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
    </InspectorDefaultsProvider>
  );
}
