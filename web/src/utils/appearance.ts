import { sidebarConfig as defaultSidebarConfig } from "@/config/sidebarConfig";
import type { McSpec, McStyle } from "@utils/mc-types";
import { normalizePostListMode, type PostCardWidth, type PostListCoverSide, type PostListMode } from "@/types/postListConfig";
import type { SidebarColumn, SidebarConfig, SidebarPage, SidebarWidget } from "@/types/sidebarConfig";
import type { TexturePreset } from "@/types/textureConfig";
import {
	clonePageWidgetsConfig,
	DEFAULT_ISLAND_PAGE_WIDGETS,
	DEFAULT_PAGE_WIDGETS,
	mergeIslandPageWidgets,
	mergePageWidgets,
	isAnalyticsRankWidget,
	REGULAR_DEFAULT_PAGES,
	sanitizeCustomWidgets,
  sanitizeCenterCardBackgrounds, sanitizeCenterCardMinHeights, type CenterCardMinHeights,
  type CenterCardBackgrounds,
	type CustomWidgetDef,
	type PageWidgetItem,
	type PageWidgetLayout,
	type PageWidgetScope,
	type PageWidgetsConfig,
} from "@utils/page-widgets";
import { DEFAULT_ISLAND_ARTICLE_CARD_SETTINGS, normalizeIslandArticleCardSettings, type IslandArticleCardSettings } from "@/components/island-journal/island-article-card-settings";
export type { CustomWidgetDef, PageWidgetItem, PageWidgetLayout, PageWidgetScope, PageWidgetsConfig };

export type SiteThemeId = "shirone" | "island-journal";
export type IslandAccentId = "mint" | "peach" | "amber" | "matcha" | "lavender";
export type IslandPaperPattern = "dots" | "grid" | "grain" | "lined" | "cross" | "sprinkles" | "plain" | "starlight" | "cyber-dots" | "topography" | "geometric" | "sakura";
export type IslandColorStyle = "native" | "tonalSpot" | "vibrant" | "content" | "expressive" | "rainbow" | "fruitSalad" | "monochrome" | "neutral" | "fidelity";
export type IslandWallpaperStyle = "aemeath-hero" | "journal-hero" | "banner-waves" | "glass-overlay" | "none";
export type IslandCardPatternMode = "colorful" | "cream" | "dashed";
export type IslandCursorStyle = "system" | "island-default" | "island-raindrop";
export type IslandClockStyle = "digital" | "analog" | "flip" | "lcd";
export type IslandChartTooltipMode = "docked" | "floating" | "corner" | "smart";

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
	wallpaperNavPosition: "wallpaper" | "content";
	allowVisitorDisplaySettings: boolean;
	referencePackEnabled: boolean;
	homeCardStyle: "auto" | "rain-postcard" | "glass" | "journal" | "summer-letter";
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
  centerCardBackgrounds: CenterCardBackgrounds; centerCardMinHeights: CenterCardMinHeights;
  dashboardSections: DashboardSectionPref[];
	showHomeCarousel: boolean;
	collapseEmptySidebars: boolean;
	cursor: IslandCursorStyle;
	profileCardStyle: ProfileCardStyle;
	chartTooltipMode: IslandChartTooltipMode;
}

export type SiteSkinPreset = "default" | "sakura-story" | "starlight-neon" | "qinglan-scroll" | "sunset-amber" | "minimal-paper";
export type ParticleStyle = "sakura" | "stardust" | "snow" | "firefly";
export type ParticleDensity = "low" | "medium" | "high";
export type DashboardSectionId = "metrics" | "trend" | "rhythm" | "activity" | "donuts" | "map";

export interface DashboardSectionPref {
	id: DashboardSectionId;
	visible: boolean;
}

function normalizeThemeDashboardSections(raw:unknown):DashboardSectionPref[] {
	const allowed:DashboardSectionId[] = ["metrics","trend","rhythm","activity","donuts","map"];
	const seen=new Set<string>();
	const out:DashboardSectionPref[]=[];
	if(Array.isArray(raw))for(const item of raw){
		if(!item||typeof item!=="object")continue;
		const rec=item as Record<string,unknown>; const id=rec.id as DashboardSectionId;
		if(!allowed.includes(id)||seen.has(id))continue;
		seen.add(id);out.push({id,visible:rec.visible!==false});
	}
	for(const id of allowed)if(!seen.has(id))out.push({id,visible:true});
	return out;
}

export interface CalendarMilestone {
	month: number;
	day: number;
	label: string;
	emoji?: string;
}

export const DEFAULT_DASHBOARD_SECTIONS: DashboardSectionPref[] = [
	{ id: "metrics", visible: true },
	{ id: "trend", visible: true },
	{ id: "rhythm", visible: true },
	{ id: "activity", visible: true },
	{ id: "donuts", visible: true },
	{ id: "map", visible: true },
];

export type AppearanceMode = "light" | "dark" | "auto";
export type GlobalCoverDisplay = "follow" | "hide" | "show";
export type CardRadiusPreset = "sharp" | "standard" | "rounded" | "pill";
export type CardHoverStyle = "shirone" | "witchcat" | "glow" | "scale" | "none";
export type CoverStyle = "inset" | "full-height";
export type CoverHoverTrigger = "card" | "image-only" | "none";
export type CoverCategoryBadgeMode = "off" | "cover-only" | "all";
export type GlobalCardBorderHover = "none" | "subtle" | "vivid";
export type CardTextHoverStyle = "shirone" | "independent";
export type CardMetaStyle = "shirone" | "bottom-text" | "top-text";
export type BrandIconMode = "accent" | "avatar" | "custom" | "none";
export type ProfileCardStyle = "shirone" | "witchcat" | "reference" | "minimal";
export type TagChipStyle = "shirone" | "tinted" | "outlined";
export type TagSortMode = "shirone" | "alpha" | "smart-pack" | "count";
export type TocStyle = "tree" | "shirone";
export type TocBadgeStyle = "layered" | "number" | "dot" | "minimal";
export type TocDefaultExpand = "all" | "first" | "collapsed";
export type TocIndicatorMode = "merged" | "single";
export type BannerAnimation =
	| "ken-burns"
	| "zoom-in"
	| "zoom-out"
	| "pan-left"
	| "pan-right"
	| "none";

export interface AppearanceSocialLink {
	name: string;
	icon: string;
	url: string;
}

export interface AppearanceSidebarWidget {
	type: SidebarWidget["type"];
	enable: boolean;
	column: SidebarColumn;
	slot: "top" | "sticky";
	showOnPost: boolean;
	collapseAfter?: number;
}

export interface AppearanceSettings {
	version: number;
	theme: {
		hue: number;
		style: McStyle;
		spec: McSpec;
		defaultMode: AppearanceMode;
		fixedHue: boolean;
		wallpaperMode: "banner" | "fullscreen" | "overlay" | "none";
		fullscreenLayout: "classic" | "hero";
		overlayOpacity: number;
		overlayBlur: number;
		overlayCardOpacity: number;
		fullscreenBlurRampEnable: boolean;
		textureEnable: boolean;
		texturePreset: TexturePreset;
		textureOpacity: number;
		textureMotion: boolean;
		skinPreset: SiteSkinPreset;
		siteTheme: SiteThemeId;
		allowVisitorSiteThemeSwitch: boolean;
		siteThemeVersion: number;
	};
	island: IslandThemeSettings;
	banner: {
		innerBannerMode: "auto" | "original" | "compact" | "hidden";
		desktopImages: string[];
		mobileImages: string[];
		position: "top" | "center" | "bottom";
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
		carouselAnimation: BannerAnimation;
	};
	layout: {
		pageWidthSingle: number;
		pageWidthDual: number;
		sidebarWidth: number;
		articleMaxWidth: number;
		topAppBarAlign: "left" | "center";
		progressStyle: "dual" | "single" | "none";
		pageSize: number;
		listMode: PostListMode;
		coverPosition: PostListCoverSide;
		cardWidth: PostCardWidth;
		globalCoverDisplay: GlobalCoverDisplay;
		cardRadius: CardRadiusPreset;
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
    centerCardBackgrounds: CenterCardBackgrounds; centerCardMinHeights: CenterCardMinHeights;
	};
	sidebar: {
		enable: boolean;
		arrangement: "single" | "dual";
		side: "left" | "right";
		profileCardStyle: ProfileCardStyle;
		tagChipStyle: TagChipStyle;
		tagSortMode: TagSortMode;
		announcementClosable: boolean;
		socialLinks: AppearanceSocialLink[];
		widgets: AppearanceSidebarWidget[];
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
		entranceMotion: "float" | "none";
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
		fabAlign: "end" | "start";
		fabSize: "small" | "medium";
		contextMenuEnable: boolean;
		rightClickMode: "custom" | "block" | "native";
		cursorPreset:
			| "default"
			| "doll-classic"
			| "doll-angel"
			| "doll-sakura"
			| "chunyun"
			| "custom";
		cursorCustomUrl: string;
		cursorSize: number;
		mascot: {
			enable: boolean;
			model: "langcore";
			position: "bottom-left" | "bottom-right";
			size: "small" | "medium" | "large";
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
			style: ParticleStyle;
			density: ParticleDensity;
		};
		calendarMilestones: CalendarMilestone[];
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
}

const DEFAULT_ISLAND_FONTS: AppearanceSettings["fonts"]={
 cjkPreset:"default",cjkCustomName:"",cjkCustomUrl:"",
 latinPreset:"default",latinCustomName:"",latinCustomUrl:"",
 monoPreset:"default",monoCustomName:"",monoCustomUrl:"",
 headingPreset:"inherit",headingWeight:800,cardTitleSize:17.5,baseFontSize:15.5,articleLineHeight:1.85,codeFontSize:14,
};
export const DEFAULT_APPEARANCE: AppearanceSettings = {
	version: 1,
	theme: {
		hue: 315,
		style: "tonalSpot",
		spec: "2025",
		defaultMode: "auto",
		fixedHue: false,
		wallpaperMode: "banner",
		fullscreenLayout: "classic",
		overlayOpacity: 0.8,
		overlayBlur: 10,
		overlayCardOpacity: 0.6,
		fullscreenBlurRampEnable: true,
		textureEnable: true,
		texturePreset: "starlight",
		textureOpacity: 0.12,
		textureMotion: true,
		skinPreset: "default",
		siteTheme: "shirone",
		allowVisitorSiteThemeSwitch: true,
		siteThemeVersion: 1,
	},
	island: {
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
    accent: "mint",
		paperPattern: "dots",
		colorStyle:"native",
		textureOpacity:0.12,
		textureMotion:true,
		wallpaperStyle: "aemeath-hero",
		wallpaperNavPosition: "wallpaper",
		allowVisitorDisplaySettings: true,
		referencePackEnabled: true,
		homeCardStyle: "auto",
		wallpaperWaves: true,
		wallpaperStickers: true,
		wallpaperScrollZoom: true,
		wallpaperDim: 0.24,
		wallpaperGlassBlur: 12,
		wallpaperGlassOpacity: 0.82,
		cardPatternMode: "colorful",
		showWashiTape: true,
		showTornEdge: true,
		showHighlighter: true,
		showHudClock: true,
		clockStyle: "digital",
  fonts: {...DEFAULT_ISLAND_FONTS},
  centerCardBackgrounds: {}, centerCardMinHeights:{},
  dashboardSections: DEFAULT_DASHBOARD_SECTIONS.map(s=>({...s})),
		showHomeCarousel: true,
		collapseEmptySidebars: false,
		cursor: "island-default",
		profileCardStyle: "witchcat",
		chartTooltipMode: "docked",
	},
	banner: {
		innerBannerMode: "auto",
		desktopImages: [],
		mobileImages: [],
		position: "center",
		dimEnable: true,
		dimOpacity: 0.24,
		wavesEnable: true,
		homeTextEnable: true,
		homeTitle: "",
		homeSubtitles: [],
		typewriterEnable: true,
		typewriterSpeed: 100,
		carouselEnable: true,
		carouselInterval: 6000,
		carouselAnimation: "ken-burns",
	},
	layout: {
		pageWidthSingle: 85,
		pageWidthDual: 96,
		sidebarWidth: 17.5,
		articleMaxWidth: 820,
		topAppBarAlign: "center",
		progressStyle: "dual",
		pageSize: 8,
		listMode: "list",
		coverPosition: "right",
		cardWidth: "regular",
		globalCoverDisplay: "follow",
		cardRadius: "standard",
		cardHoverStyle: "shirone",
		coverStyle: "inset",
		coverHoverTrigger: "card",
		showCoverCategoryBadge: false,
		coverCategoryBadgeMode: "off",
		globalCardBorderHover: "none",
		cardTextHoverStyle: "independent",
		cardMetaStyle: "shirone",
		showTitleAccentBar: true,
		brandIconMode: "accent",
		brandCustomIcon: "",
		showCategoryBar: true,
		mobileMainFirst: true,
		dashboardDemoData: false,
		centerCardBackgrounds: {}, centerCardMinHeights:{},
    dashboardSections: DEFAULT_DASHBOARD_SECTIONS.map((s) => ({ ...s })),
	},
	sidebar: {
		enable: true,
		arrangement: "dual",
		side: "left",
		profileCardStyle: "shirone",
		tagChipStyle: "shirone",
		tagSortMode: "shirone",
		announcementClosable: false,
		socialLinks: [
			{ name: "Bilibili", icon: "fa7-brands:bilibili", url: "https://space.bilibili.com" },
			{ name: "Pixiv", icon: "fa7-brands:pixiv", url: "https://www.pixiv.net" },
			{ name: "GitHub", icon: "fa7-brands:github", url: "https://github.com/Eysnter" },
			{ name: "Twitter", icon: "fa7-brands:twitter", url: "https://x.com" },
		],
		widgets: [
			{ type: "profile", enable: true, column: "primary", slot: "top", showOnPost: true },
			{ type: "music", enable: true, column: "primary", slot: "top", showOnPost: true },
			{ type: "announcement", enable: true, column: "primary", slot: "top", showOnPost: false },
			{ type: "categories", enable: true, column: "primary", slot: "sticky", showOnPost: true, collapseAfter: 5 },
			{ type: "series", enable: true, column: "primary", slot: "sticky", showOnPost: true, collapseAfter: 5 },
			{ type: "tags", enable: true, column: "primary", slot: "sticky", showOnPost: true, collapseAfter: 6 },
			{ type: "stats", enable: true, column: "secondary", slot: "top", showOnPost: false },
			{ type: "calendar", enable: true, column: "secondary", slot: "top", showOnPost: true },
			{ type: "toc", enable: true, column: "secondary", slot: "sticky", showOnPost: true },
		],
	},
	fonts: {
		cjkPreset: "default",
		cjkCustomName: "",
		cjkCustomUrl: "",
		latinPreset: "default",
		latinCustomName: "",
		latinCustomUrl: "",
		monoPreset: "default",
		monoCustomName: "",
		monoCustomUrl: "",
		headingPreset: "inherit",
		headingWeight: 600,
		cardTitleSize: 22,
		baseFontSize: 16,
		articleLineHeight: 1.75,
		codeFontSize: 14,
	},
	article: {
		entranceMotion: "float",
		codeLightTheme: "github-light",
		codeDarkTheme: "github-dark",
		showLineNumbers: true,
		lastUpdatedEnable: true,
		lastUpdatedMinDays: 180,
		discoveryEnable: true,
		relatedCount: 4,
		randomCount: 4,
		shareEnable: true,
		licenseEnable: true,
		licenseName: "CC BY-NC-SA 4.0",
		licenseUrl: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
		tocStyle: "tree",
		tocDepth: 4,
		tocBadgeStyle: "layered",
		tocDefaultExpand: "all",
		tocIndicatorMode: "merged",
		tocAutoExpand: true,
		tocShowToolbar: true,
	},
	extras: {
		siteStartDate: "2025-03-20",
		fabEnable: true,
		fabAlign: "end",
		fabSize: "medium",
		contextMenuEnable: true,
		rightClickMode: "custom",
		cursorPreset: "chunyun",
		cursorCustomUrl: "",
		cursorSize: 32,
		mascot: {
			enable: true,
			model: "langcore",
			position: "bottom-left",
			size: "medium",
			hideOnMobile: true,
			greeting: "你好呀！欢迎来到 Eysnter 的博客 ✨",
		},
		footerCustomHtml: "",
		visitorPanel: {
			colorStyle: true,
			colorSpec: true,
			wallpaperMode: true,
			layoutMode: true,
			reduceMotion: true,
			texture: true,
		},
		customCss: "",
		particles: {
			enable: true,
			style: "sakura",
			density: "low",
		},
		calendarMilestones: [
			{ month: 3, day: 20, label: "博客建站纪念日", emoji: "🎂" },
		],
		greetingSignature: "",
		comments: {
			enable: true,
			requireModeration: false,
			guestbookWelcome: "欢迎来到 Eysnter 的星光留言板！无论路过打卡、交流技术、推荐好歌，还是想交换友链，都可以留下一句脚印 ✨",
			blockedKeywords: "",
		},
	},
	customWidgets: [],
	pageWidgets: clonePageWidgetsConfig(DEFAULT_PAGE_WIDGETS),
	islandPageWidgets: clonePageWidgetsConfig(DEFAULT_ISLAND_PAGE_WIDGETS),
};

const VALID_STYLES = new Set<string>([
	"tonalSpot", "vibrant", "content", "expressive", "rainbow",
	"fruitSalad", "monochrome", "neutral", "fidelity",
]);
const VALID_SPECS = new Set<string>(["2021", "2025"]);
const VALID_TEXTURES = new Set<string>([
	"none", "starlight", "cyber-dots", "topography", "geometric", "sakura",
]);
const VALID_WIDGET_TYPES = new Set<string>([
	"profile", "music", "announcement", "categories", "series", "tags", "stats", "visit-stats", "calendar", "toc",
]);

function clamp(v: unknown, min: number, max: number, fallback: number): number {
	const n = typeof v === "number" ? v : Number(v);
	if (!Number.isFinite(n)) return fallback;
	return Math.min(max, Math.max(min, n));
}

function asBool(v: unknown, fallback: boolean): boolean {
	return typeof v === "boolean" ? v : fallback;
}

function asStr(v: unknown, fallback = ""): string {
	return typeof v === "string" ? v : fallback;
}

function asStrArray(v: unknown): string[] {
	if (!Array.isArray(v)) return [];
	return v.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((s) => s.trim());
}

/** 将后台 OSS 代理路径改写为前台公开 /media/assets/... 路径 */
export function rewritePublicAssetUrl(url: string): string {
	const trimmed = (url || "").trim();
	if (!trimmed) return "";
	const marker = "/api/v1/proxy/oss/";
	const idx = trimmed.indexOf(marker);
	if (idx >= 0) {
		const key = trimmed.slice(idx + marker.length).replace(/^\/+/, "");
		if (key.startsWith("site_images/")) {
			return `/media/assets/${key}/`;
		}
	}
	if (/^(https?:\/\/|\/\/|\/)/i.test(trimmed)) return trimmed;
	return "";
}

export function mergeAppearance(raw?: Record<string, unknown> | null): AppearanceSettings {
	const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown>>;
	const t = src.theme || {};
	const isl = src.island || {};
	const b = src.banner || {};
	const l = src.layout || {};
	const s = src.sidebar || {};
	const f = src.fonts || {};
	const a = src.article || {};
	const e = src.extras || {};
	const vp = (e.visitorPanel && typeof e.visitorPanel === "object"
		? e.visitorPanel
		: {}) as Record<string, unknown>;

	const rawWidgets = Array.isArray(s.widgets) ? s.widgets : [];
	const seenTypes = new Set<string>();
	const mergedWidgets: AppearanceSidebarWidget[] = [];
	for (const item of rawWidgets) {
		if (!item || typeof item !== "object") continue;
		const w = item as Record<string, unknown>;
		const type = asStr(w.type);
		if (!VALID_WIDGET_TYPES.has(type) || seenTypes.has(type)) continue;
		seenTypes.add(type);
		const fallback = DEFAULT_APPEARANCE.sidebar.widgets.find((d) => d.type === type)!;
		mergedWidgets.push({
			type: type as SidebarWidget["type"],
			enable: asBool(w.enable, fallback.enable),
			column: w.column === "secondary" ? "secondary" : "primary",
			slot: w.slot === "sticky" ? "sticky" : "top",
			showOnPost: asBool(w.showOnPost, fallback.showOnPost),
			collapseAfter:
				fallback.collapseAfter !== undefined
					? Math.round(clamp(w.collapseAfter, 2, 60, fallback.collapseAfter))
					: undefined,
		});
	}
	for (const def of DEFAULT_APPEARANCE.sidebar.widgets) {
		if (!seenTypes.has(def.type)) mergedWidgets.push({ ...def });
	}

	return {
		version: Math.max(1, Math.round(clamp((raw as Record<string, unknown> | null)?.version, 1, 999999, 1))),
		theme: {
			hue: Math.round(clamp(t.hue, 0, 360, DEFAULT_APPEARANCE.theme.hue)),
			style: (VALID_STYLES.has(asStr(t.style)) ? asStr(t.style) : DEFAULT_APPEARANCE.theme.style) as McStyle,
			spec: (VALID_SPECS.has(asStr(t.spec)) ? asStr(t.spec) : DEFAULT_APPEARANCE.theme.spec) as McSpec,
			defaultMode: (["light", "dark", "auto"].includes(asStr(t.defaultMode))
				? asStr(t.defaultMode)
				: DEFAULT_APPEARANCE.theme.defaultMode) as AppearanceMode,
			fixedHue: asBool(t.fixedHue, DEFAULT_APPEARANCE.theme.fixedHue),
			wallpaperMode: t.wallpaperMode === "none" || t.wallpaperMode === "fullscreen" || t.wallpaperMode === "overlay" ? t.wallpaperMode : "banner",
			fullscreenLayout: t.fullscreenLayout === "hero" ? "hero" : "classic",
			overlayOpacity: clamp(t.overlayOpacity ?? 0.8, 0, 1, 0.8),
			overlayBlur: clamp(t.overlayBlur ?? 10, 0, 20, 10),
			overlayCardOpacity: clamp(t.overlayCardOpacity ?? 0.6, 0, 1, 0.6),
			fullscreenBlurRampEnable: asBool(t.fullscreenBlurRampEnable, true),
			textureEnable: asBool(t.textureEnable, DEFAULT_APPEARANCE.theme.textureEnable),
			texturePreset: (VALID_TEXTURES.has(asStr(t.texturePreset))
				? asStr(t.texturePreset)
				: DEFAULT_APPEARANCE.theme.texturePreset) as TexturePreset,
			textureOpacity: Number(clamp(t.textureOpacity, 0.02, 0.4, DEFAULT_APPEARANCE.theme.textureOpacity).toFixed(2)),
			textureMotion: asBool(t.textureMotion, DEFAULT_APPEARANCE.theme.textureMotion),
			skinPreset: ([
				"default",
				"sakura-story",
				"starlight-neon",
				"qinglan-scroll",
				"sunset-amber",
				"minimal-paper",
			].includes(asStr(t.skinPreset))
				? asStr(t.skinPreset)
				: "default") as SiteSkinPreset,
			siteTheme: (asStr(t.siteTheme) === "island-journal" ? "island-journal" : "shirone") as SiteThemeId,
			allowVisitorSiteThemeSwitch: asBool(t.allowVisitorSiteThemeSwitch, DEFAULT_APPEARANCE.theme.allowVisitorSiteThemeSwitch),
			siteThemeVersion: Math.max(1, Math.round(clamp(t.siteThemeVersion, 1, 999999, 1))),
		},
		island: {
			      pageWidthSingle: Math.round(clamp(isl.pageWidthSingle ?? 1120, 840, 1680, 1120)),
      pageWidthDual: Math.round(clamp(isl.pageWidthDual ?? 1360, 1080, 1920, 1360)),
      pageWidthSolo: Math.round(clamp(isl.pageWidthSolo ?? 960, 640, 1440, 960)),
      sidebarLeftWidth: Math.round(clamp(isl.sidebarLeftWidth ?? 268, 200, 360, 268)),
      sidebarRightWidth: Math.round(clamp(isl.sidebarRightWidth ?? 276, 200, 360, 276)),
      articleMaxWidth: Number(isl.articleMaxWidth) > 0 ? Math.round(clamp(isl.articleMaxWidth, 400, 1400, 820)) : 0,
      columnGap: Math.round(clamp(isl.columnGap ?? 22, 8, 40, 22)),
      pageSize: Math.round(clamp(isl.pageSize ?? l.pageSize ?? 8, 1, 30, 8)),
      ...normalizeIslandArticleCardSettings(isl),
      listMode: isl.listMode === "list" || isl.listMode === "list-right" ? isl.listMode : "grid",
      globalCoverDisplay: (isl.globalCoverDisplay ?? l.globalCoverDisplay) === "hide" ? "hide" : (isl.globalCoverDisplay ?? l.globalCoverDisplay) === "show" ? "show" : "follow",
      showCategoryBar: asBool(isl.showCategoryBar, asBool(l.showCategoryBar, true)),
      mobileMainFirst: asBool(isl.mobileMainFirst,true),
      mobileCompactHero: asBool(isl.mobileCompactHero,false),
      excludeFeatured: asBool(isl.excludeFeatured,false),
      innerWallpaperMode: isl.innerWallpaperMode==="none"||isl.innerWallpaperMode==="overlay"?isl.innerWallpaperMode:"follow",
      sidebarEnable: asBool(isl.sidebarEnable, asBool(s.enable, true)),
      sidebarArrangement: (isl.sidebarArrangement ?? s.arrangement) === "single" ? "single" : "dual",
      sidebarSide: (isl.sidebarSide ?? s.side) === "right" ? "right" : "left",
    accent: (["mint", "peach", "amber", "matcha", "lavender"].includes(asStr(isl.accent))
				? asStr(isl.accent)
				: DEFAULT_APPEARANCE.island.accent) as IslandAccentId,
			paperPattern: (["dots", "grid", "grain", "lined", "cross", "sprinkles", "plain","starlight","cyber-dots","topography","geometric","sakura"].includes(asStr(isl.paperPattern))
				? asStr(isl.paperPattern)
				: DEFAULT_APPEARANCE.island.paperPattern) as IslandPaperPattern,
			colorStyle: (VALID_STYLES.has(asStr(isl.colorStyle))?asStr(isl.colorStyle):"native") as IslandColorStyle,
			textureOpacity: clamp(isl.textureOpacity,0,0.35,0.12),
			textureMotion: asBool(isl.textureMotion,true),
			wallpaperStyle: (["aemeath-hero", "journal-hero", "banner-waves", "glass-overlay", "none"].includes(asStr(isl.wallpaperStyle))
				? asStr(isl.wallpaperStyle)
				: DEFAULT_APPEARANCE.island.wallpaperStyle) as IslandWallpaperStyle,
			wallpaperNavPosition: isl.wallpaperNavPosition === "content" ? "content" : "wallpaper",
			allowVisitorDisplaySettings: asBool(isl.allowVisitorDisplaySettings,true),
			referencePackEnabled: asBool(isl.referencePackEnabled,true),
			homeCardStyle: isl.homeCardStyle==="rain-postcard"||isl.homeCardStyle==="glass"||isl.homeCardStyle==="journal"||isl.homeCardStyle==="summer-letter"?isl.homeCardStyle:"auto",
			wallpaperWaves: asBool(isl.wallpaperWaves, DEFAULT_APPEARANCE.island.wallpaperWaves),
			wallpaperStickers: asBool(isl.wallpaperStickers, DEFAULT_APPEARANCE.island.wallpaperStickers),
			wallpaperScrollZoom: asBool(isl.wallpaperScrollZoom, DEFAULT_APPEARANCE.island.wallpaperScrollZoom),
			wallpaperDim: clamp(isl.wallpaperDim, 0, 0.72, DEFAULT_APPEARANCE.island.wallpaperDim),
			wallpaperGlassBlur: Math.round(clamp(isl.wallpaperGlassBlur, 0, 28, DEFAULT_APPEARANCE.island.wallpaperGlassBlur)),
			wallpaperGlassOpacity: clamp(isl.wallpaperGlassOpacity, 0.35, 0.96, DEFAULT_APPEARANCE.island.wallpaperGlassOpacity),
			cardPatternMode: (["colorful", "cream", "dashed"].includes(asStr(isl.cardPatternMode))
				? asStr(isl.cardPatternMode)
				: DEFAULT_APPEARANCE.island.cardPatternMode) as IslandCardPatternMode,
			showWashiTape: asBool(isl.showWashiTape, DEFAULT_APPEARANCE.island.showWashiTape),
			showTornEdge: asBool(isl.showTornEdge, DEFAULT_APPEARANCE.island.showTornEdge),
			showHighlighter: asBool(isl.showHighlighter, DEFAULT_APPEARANCE.island.showHighlighter),
			showHudClock: asBool(isl.showHudClock, DEFAULT_APPEARANCE.island.showHudClock),
			clockStyle: (["digital","analog","flip","lcd"].includes(asStr(isl.clockStyle)) ? asStr(isl.clockStyle) : "digital") as IslandClockStyle,
			showHomeCarousel: asBool(isl.showHomeCarousel, DEFAULT_APPEARANCE.island.showHomeCarousel),
      fonts: normalizeIslandFonts(isl.fonts, f),
      centerCardBackgrounds: sanitizeCenterCardBackgrounds(isl.centerCardBackgrounds ?? l.centerCardBackgrounds),
      centerCardMinHeights:sanitizeCenterCardMinHeights(isl.centerCardMinHeights),
      dashboardSections: normalizeThemeDashboardSections(isl.dashboardSections ?? l.dashboardSections),
			collapseEmptySidebars: asBool(isl.collapseEmptySidebars, DEFAULT_APPEARANCE.island.collapseEmptySidebars),
			cursor: (["system", "island-default", "island-raindrop"].includes(asStr(isl.cursor))
				? asStr(isl.cursor)
				: DEFAULT_APPEARANCE.island.cursor) as IslandCursorStyle,
			profileCardStyle: (["shirone", "reference", "witchcat", "minimal"].includes(asStr(isl.profileCardStyle)) ? asStr(isl.profileCardStyle) : DEFAULT_APPEARANCE.island.profileCardStyle) as ProfileCardStyle,
			chartTooltipMode: (["docked", "floating", "corner", "smart"].includes(asStr(isl.chartTooltipMode))
				? asStr(isl.chartTooltipMode)
				: DEFAULT_APPEARANCE.island.chartTooltipMode) as IslandChartTooltipMode,
		},
		banner: {
			innerBannerMode: b.innerBannerMode==="original"||b.innerBannerMode==="compact"||b.innerBannerMode==="hidden"?b.innerBannerMode:"auto",
			desktopImages: asStrArray(b.desktopImages).map(rewritePublicAssetUrl).filter(Boolean),
			mobileImages: asStrArray(b.mobileImages).map(rewritePublicAssetUrl).filter(Boolean),
			position: (["top", "center", "bottom"].includes(asStr(b.position))
				? asStr(b.position)
				: DEFAULT_APPEARANCE.banner.position) as "top" | "center" | "bottom",
			dimEnable: asBool(b.dimEnable, DEFAULT_APPEARANCE.banner.dimEnable),
			dimOpacity: Number(clamp(b.dimOpacity, 0, 0.85, DEFAULT_APPEARANCE.banner.dimOpacity).toFixed(2)),
			wavesEnable: asBool(b.wavesEnable, DEFAULT_APPEARANCE.banner.wavesEnable),
			homeTextEnable: asBool(b.homeTextEnable, DEFAULT_APPEARANCE.banner.homeTextEnable),
			homeTitle: asStr(b.homeTitle, "").trim(),
			homeSubtitles: asStrArray(b.homeSubtitles),
			typewriterEnable: asBool(b.typewriterEnable, DEFAULT_APPEARANCE.banner.typewriterEnable),
			typewriterSpeed: Math.round(clamp(b.typewriterSpeed, 30, 400, DEFAULT_APPEARANCE.banner.typewriterSpeed)),
			carouselEnable: asBool(b.carouselEnable, DEFAULT_APPEARANCE.banner.carouselEnable),
			carouselInterval: Math.round(clamp(b.carouselInterval, 3000, 30000, DEFAULT_APPEARANCE.banner.carouselInterval)),
			carouselAnimation: (["ken-burns", "zoom-in", "zoom-out", "pan-left", "pan-right", "none"].includes(asStr(b.carouselAnimation))
				? asStr(b.carouselAnimation)
				: DEFAULT_APPEARANCE.banner.carouselAnimation) as BannerAnimation,
		},
		layout: {
			pageWidthSingle: Math.round(clamp(l.pageWidthSingle, 60, 120, DEFAULT_APPEARANCE.layout.pageWidthSingle)),
			pageWidthDual: Math.round(clamp(l.pageWidthDual, 72, 136, DEFAULT_APPEARANCE.layout.pageWidthDual)),
			sidebarWidth: Number(clamp(l.sidebarWidth, 13.5, 22, DEFAULT_APPEARANCE.layout.sidebarWidth).toFixed(1)),
			articleMaxWidth: Math.round(clamp(l.articleMaxWidth, 560, 1400, DEFAULT_APPEARANCE.layout.articleMaxWidth)),
			topAppBarAlign: l.topAppBarAlign === "left" ? "left" : "center",
			progressStyle: (["dual", "single", "none"].includes(asStr(l.progressStyle))
				? asStr(l.progressStyle)
				: DEFAULT_APPEARANCE.layout.progressStyle) as "dual" | "single" | "none",
			pageSize: Math.round(clamp(l.pageSize, 3, 30, DEFAULT_APPEARANCE.layout.pageSize)),
			listMode: normalizePostListMode(l.listMode) ?? "list",
			coverPosition: l.coverPosition === "left" ? "left" : "right",
			cardWidth: (["compact", "regular", "relaxed"].includes(asStr(l.cardWidth))
				? asStr(l.cardWidth)
				: DEFAULT_APPEARANCE.layout.cardWidth) as PostCardWidth,
			globalCoverDisplay: (["follow", "hide", "show"].includes(asStr(l.globalCoverDisplay))
				? asStr(l.globalCoverDisplay)
				: DEFAULT_APPEARANCE.layout.globalCoverDisplay) as GlobalCoverDisplay,
			cardRadius: (["sharp", "standard", "rounded", "pill"].includes(asStr(l.cardRadius))
				? asStr(l.cardRadius)
				: DEFAULT_APPEARANCE.layout.cardRadius) as CardRadiusPreset,
			cardHoverStyle: (["shirone", "witchcat", "glow", "scale", "none"].includes(asStr(l.cardHoverStyle))
				? asStr(l.cardHoverStyle)
				: DEFAULT_APPEARANCE.layout.cardHoverStyle) as CardHoverStyle,
			coverStyle: l.coverStyle === "full-height" ? "full-height" : "inset",
			coverHoverTrigger: (["card", "image-only", "none"].includes(asStr(l.coverHoverTrigger))
				? asStr(l.coverHoverTrigger)
				: DEFAULT_APPEARANCE.layout.coverHoverTrigger) as CoverHoverTrigger,
			coverCategoryBadgeMode: (() => {
				const mode = asStr(l.coverCategoryBadgeMode);
				if (mode === "off" || mode === "cover-only" || mode === "all") return mode as CoverCategoryBadgeMode;
				return asBool(l.showCoverCategoryBadge, false) ? "cover-only" : "off";
			})(),
			showCoverCategoryBadge: (() => {
				const mode = asStr(l.coverCategoryBadgeMode);
				if (mode === "off") return false;
				if (mode === "cover-only" || mode === "all") return true;
				return asBool(l.showCoverCategoryBadge, DEFAULT_APPEARANCE.layout.showCoverCategoryBadge);
			})(),
			globalCardBorderHover: (["none", "subtle", "vivid"].includes(asStr(l.globalCardBorderHover))
				? asStr(l.globalCardBorderHover)
				: DEFAULT_APPEARANCE.layout.globalCardBorderHover) as GlobalCardBorderHover,
			cardTextHoverStyle: (l.cardTextHoverStyle === "shirone" || l.cardTextHoverStyle === "independent"
				? l.cardTextHoverStyle
				: DEFAULT_APPEARANCE.layout.cardTextHoverStyle) as CardTextHoverStyle,
			cardMetaStyle: (["shirone", "bottom-text", "top-text"].includes(asStr(l.cardMetaStyle))
				? asStr(l.cardMetaStyle)
				: DEFAULT_APPEARANCE.layout.cardMetaStyle) as CardMetaStyle,
			showTitleAccentBar: asBool(l.showTitleAccentBar, DEFAULT_APPEARANCE.layout.showTitleAccentBar),
			brandIconMode: (["accent", "avatar", "custom", "none"].includes(asStr(l.brandIconMode))
				? asStr(l.brandIconMode)
				: DEFAULT_APPEARANCE.layout.brandIconMode) as BrandIconMode,
			brandCustomIcon: rewritePublicAssetUrl(asStr(l.brandCustomIcon, "")),
			showCategoryBar: asBool(l.showCategoryBar, true),
			mobileMainFirst: asBool(l.mobileMainFirst,true),
			dashboardDemoData: asBool(l.dashboardDemoData, false),
      centerCardBackgrounds: sanitizeCenterCardBackgrounds(l.centerCardBackgrounds),
      centerCardMinHeights:sanitizeCenterCardMinHeights(l.centerCardMinHeights),
      dashboardSections: (() => {
				const allowed: DashboardSectionId[] = ["metrics", "trend", "rhythm", "activity", "donuts", "map"];
				const out: DashboardSectionPref[] = [];
				const seen = new Set<string>();
				if (Array.isArray(l.dashboardSections)) {
					for (const entry of l.dashboardSections) {
						if (!entry || typeof entry !== "object") continue;
						const rec = entry as Record<string, unknown>;
						const id = asStr(rec.id) as DashboardSectionId;
						if (!allowed.includes(id) || seen.has(id)) continue;
						seen.add(id);
						out.push({ id, visible: rec.visible !== false });
					}
				}
				for (const id of allowed) {
					if (!seen.has(id)) out.push({ id, visible: true });
				}
				return out;
			})(),
		},
		sidebar: {
			enable: asBool(s.enable, DEFAULT_APPEARANCE.sidebar.enable),
			arrangement: s.arrangement === "single" ? "single" : "dual",
			side: s.side === "right" ? "right" : "left",
			profileCardStyle: (["shirone", "witchcat", "reference", "minimal"].includes(asStr(s.profileCardStyle))
				? asStr(s.profileCardStyle)
				: DEFAULT_APPEARANCE.sidebar.profileCardStyle) as ProfileCardStyle,
			tagChipStyle: (["shirone", "tinted", "outlined"].includes(asStr(s.tagChipStyle))
				? asStr(s.tagChipStyle)
				: DEFAULT_APPEARANCE.sidebar.tagChipStyle) as TagChipStyle,
			tagSortMode: (["shirone", "alpha", "smart-pack", "count"].includes(asStr(s.tagSortMode))
				? asStr(s.tagSortMode)
				: DEFAULT_APPEARANCE.sidebar.tagSortMode) as TagSortMode,
			announcementClosable: asBool(s.announcementClosable, DEFAULT_APPEARANCE.sidebar.announcementClosable),
			socialLinks: (() => {
				if (!Array.isArray(s.socialLinks)) return DEFAULT_APPEARANCE.sidebar.socialLinks.map((x) => ({ ...x }));
				const cleaned = s.socialLinks
					.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
					.map((item) => ({
						name: asStr(item.name, "").trim() || "Link",
						icon: asStr(item.icon, "").trim() || "fa7-brands:github",
						url: asStr(item.url, "").trim(),
					}))
					.filter((item) => item.url.length > 0 && /^(https?:\/\/|mailto:|\/)/i.test(item.url));
				return cleaned;
			})(),
			widgets: mergedWidgets,
		},
		fonts: {
			cjkPreset: asStr(f.cjkPreset, "default"),
			cjkCustomName: asStr(f.cjkCustomName, "").trim(),
			cjkCustomUrl: rewritePublicAssetUrl(asStr(f.cjkCustomUrl, "")),
			latinPreset: asStr(f.latinPreset, "default"),
			latinCustomName: asStr(f.latinCustomName, "").trim(),
			latinCustomUrl: rewritePublicAssetUrl(asStr(f.latinCustomUrl, "")),
			monoPreset: asStr(f.monoPreset, "default"),
			monoCustomName: asStr(f.monoCustomName, "").trim(),
			monoCustomUrl: rewritePublicAssetUrl(asStr(f.monoCustomUrl, "")),
			headingPreset: asStr(f.headingPreset, "inherit") || "inherit",
			headingWeight: [500, 600, 700, 800].includes(Number(f.headingWeight))
				? Number(f.headingWeight)
				: DEFAULT_APPEARANCE.fonts.headingWeight,
			cardTitleSize: Math.round(clamp(f.cardTitleSize, 18, 28, DEFAULT_APPEARANCE.fonts.cardTitleSize)),
			baseFontSize: Math.round(clamp(f.baseFontSize, 13, 20, DEFAULT_APPEARANCE.fonts.baseFontSize)),
			articleLineHeight: Number(clamp(f.articleLineHeight, 1.4, 2.2, DEFAULT_APPEARANCE.fonts.articleLineHeight).toFixed(2)),
			codeFontSize: Math.round(clamp(f.codeFontSize, 11, 18, DEFAULT_APPEARANCE.fonts.codeFontSize)),
		},
		article: {
			entranceMotion: a.entranceMotion === "none" ? "none" : "float",
			codeLightTheme: asStr(a.codeLightTheme, DEFAULT_APPEARANCE.article.codeLightTheme) || "github-light",
			codeDarkTheme: asStr(a.codeDarkTheme, DEFAULT_APPEARANCE.article.codeDarkTheme) || "github-dark",
			showLineNumbers: asBool(a.showLineNumbers, DEFAULT_APPEARANCE.article.showLineNumbers),
			lastUpdatedEnable: asBool(a.lastUpdatedEnable, DEFAULT_APPEARANCE.article.lastUpdatedEnable),
			lastUpdatedMinDays: Math.round(clamp(a.lastUpdatedMinDays, 1, 3650, DEFAULT_APPEARANCE.article.lastUpdatedMinDays)),
			discoveryEnable: asBool(a.discoveryEnable, DEFAULT_APPEARANCE.article.discoveryEnable),
			relatedCount: Math.round(clamp(a.relatedCount, 0, 8, DEFAULT_APPEARANCE.article.relatedCount)),
			randomCount: Math.round(clamp(a.randomCount, 0, 8, DEFAULT_APPEARANCE.article.randomCount)),
			shareEnable: asBool(a.shareEnable, DEFAULT_APPEARANCE.article.shareEnable),
			licenseEnable: asBool(a.licenseEnable, DEFAULT_APPEARANCE.article.licenseEnable),
			licenseName: asStr(a.licenseName, DEFAULT_APPEARANCE.article.licenseName).trim() || DEFAULT_APPEARANCE.article.licenseName,
			licenseUrl: asStr(a.licenseUrl, DEFAULT_APPEARANCE.article.licenseUrl).trim() || DEFAULT_APPEARANCE.article.licenseUrl,
			tocStyle: (a.tocStyle === "shirone" || a.tocStyle === "tree"
				? a.tocStyle
				: DEFAULT_APPEARANCE.article.tocStyle) as TocStyle,
			tocDepth: Math.round(clamp(a.tocDepth, 2, 6, DEFAULT_APPEARANCE.article.tocDepth)),
			tocBadgeStyle: (["layered", "number", "dot", "minimal"].includes(asStr(a.tocBadgeStyle))
				? asStr(a.tocBadgeStyle)
				: DEFAULT_APPEARANCE.article.tocBadgeStyle) as TocBadgeStyle,
			tocDefaultExpand: (["all", "first", "collapsed"].includes(asStr(a.tocDefaultExpand))
				? asStr(a.tocDefaultExpand)
				: DEFAULT_APPEARANCE.article.tocDefaultExpand) as TocDefaultExpand,
			tocIndicatorMode: (a.tocIndicatorMode === "single" || a.tocIndicatorMode === "merged"
				? a.tocIndicatorMode
				: DEFAULT_APPEARANCE.article.tocIndicatorMode) as TocIndicatorMode,
			tocAutoExpand: asBool(a.tocAutoExpand, DEFAULT_APPEARANCE.article.tocAutoExpand),
			tocShowToolbar: asBool(a.tocShowToolbar, DEFAULT_APPEARANCE.article.tocShowToolbar),
		},
		extras: {
			siteStartDate: /^\d{4}-\d{2}-\d{2}$/.test(asStr(e.siteStartDate))
				? asStr(e.siteStartDate)
				: DEFAULT_APPEARANCE.extras.siteStartDate,
			fabEnable: asBool(e.fabEnable, DEFAULT_APPEARANCE.extras.fabEnable),
			fabAlign: e.fabAlign === "start" ? "start" : "end",
			fabSize: e.fabSize === "small" ? "small" : "medium",
			contextMenuEnable: asBool(e.contextMenuEnable, DEFAULT_APPEARANCE.extras.contextMenuEnable),
			rightClickMode: (e.rightClickMode === "custom" ||
			e.rightClickMode === "block" ||
			e.rightClickMode === "native"
				? e.rightClickMode
				: typeof e.contextMenuEnable === "boolean" && !e.contextMenuEnable
					? "block"
					: DEFAULT_APPEARANCE.extras.rightClickMode) as "custom" | "block" | "native",
			cursorPreset: ([
				"default",
				"doll-classic",
				"doll-angel",
				"doll-sakura",
				"chunyun",
				"custom",
			].includes(asStr(e.cursorPreset))
				? asStr(e.cursorPreset)
				: DEFAULT_APPEARANCE.extras.cursorPreset) as AppearanceSettings["extras"]["cursorPreset"],
			cursorCustomUrl: rewritePublicAssetUrl(asStr(e.cursorCustomUrl, "")),
			cursorSize: Math.round(clamp(e.cursorSize ?? 32, 24, 64, 32) / 8) * 8,
			mascot: (() => {
				const m =
					e.mascot && typeof e.mascot === "object"
						? (e.mascot as Record<string, unknown>)
						: {};
				return {
					enable: asBool(m.enable, DEFAULT_APPEARANCE.extras.mascot.enable),
					model: "langcore" as const,
					position: (m.position === "bottom-right" ? "bottom-right" : "bottom-left") as
						| "bottom-left"
						| "bottom-right",
					size: (m.size === "small" || m.size === "large" ? m.size : "medium") as
						| "small"
						| "medium"
						| "large",
					hideOnMobile: asBool(m.hideOnMobile, DEFAULT_APPEARANCE.extras.mascot.hideOnMobile),
					greeting:
						asStr(m.greeting, DEFAULT_APPEARANCE.extras.mascot.greeting).trim() ||
						DEFAULT_APPEARANCE.extras.mascot.greeting,
				};
			})(),
			footerCustomHtml: asStr(e.footerCustomHtml, ""),
			visitorPanel: {
				colorStyle: asBool(vp.colorStyle, true),
				colorSpec: asBool(vp.colorSpec, true),
				wallpaperMode: asBool(vp.wallpaperMode, true),
				layoutMode: asBool(vp.layoutMode, true),
				reduceMotion: asBool(vp.reduceMotion, true),
				texture: asBool(vp.texture, true),
			},
			customCss: asStr(e.customCss, ""),
			particles: (() => {
				const p = e.particles && typeof e.particles === "object" ? (e.particles as Record<string, unknown>) : {};
				return {
					enable: asBool(p.enable, DEFAULT_APPEARANCE.extras.particles.enable),
					style: (["sakura", "stardust", "snow", "firefly"].includes(asStr(p.style))
						? asStr(p.style)
						: "sakura") as ParticleStyle,
					density: (["low", "medium", "high"].includes(asStr(p.density))
						? asStr(p.density)
						: "low") as ParticleDensity,
				};
			})(),
			calendarMilestones: (() => {
				if (!Array.isArray(e.calendarMilestones)) {
					return DEFAULT_APPEARANCE.extras.calendarMilestones.map((m) => ({ ...m }));
				}
				const out: CalendarMilestone[] = [];
				for (const entry of e.calendarMilestones.slice(0, 20)) {
					if (!entry || typeof entry !== "object") continue;
					const rec = entry as Record<string, unknown>;
					const month = Math.round(clamp(rec.month, 1, 12, 0));
					const day = Math.round(clamp(rec.day, 1, 31, 0));
					const label = asStr(rec.label, "").trim().slice(0, 32);
					const emoji = asStr(rec.emoji, "✨").trim().slice(0, 6);
					if (month >= 1 && day >= 1 && label) {
						out.push({ month, day, label, ...(emoji ? { emoji } : {}) });
					}
				}
				return out;
			})(),
			greetingSignature: asStr(e.greetingSignature, "").trim().slice(0, 140),
			comments: (() => {
				const c = e.comments && typeof e.comments === "object" ? (e.comments as Record<string, unknown>) : {};
				return {
					enable: asBool(c.enable, DEFAULT_APPEARANCE.extras.comments.enable),
					requireModeration: asBool(c.requireModeration, DEFAULT_APPEARANCE.extras.comments.requireModeration),
					guestbookWelcome:
						asStr(c.guestbookWelcome, DEFAULT_APPEARANCE.extras.comments.guestbookWelcome).trim() ||
						DEFAULT_APPEARANCE.extras.comments.guestbookWelcome,
					blockedKeywords: asStr(c.blockedKeywords, "").trim().slice(0, 1000),
				};
			})(),
		},
		customWidgets: sanitizeCustomWidgets((raw as Record<string, unknown> | null)?.customWidgets),
		pageWidgets: mergePageWidgets(
			(raw as Record<string, unknown> | null)?.pageWidgets,
			mergedWidgets,
			s.side === "right" ? "right" : "left",
		),
		islandPageWidgets: mergeIslandPageWidgets(
			(raw as Record<string, unknown> | null)?.islandPageWidgets,isl,
		),
	};
}

export function resolveIslandPageWidgets(
	appearance: AppearanceSettings,
	scope: PageWidgetScope,
): PageWidgetLayout {
	return appearance.islandPageWidgets?.[scope] || DEFAULT_ISLAND_PAGE_WIDGETS[scope] || DEFAULT_ISLAND_PAGE_WIDGETS.default;
}

/** 基于 pageWidgets（home / post / default）生成完整的运行时 SidebarConfig，支持 Swup 无刷新切换不同页面的独立左右组件布局 */
export function buildLiveSidebarConfig(appearance: AppearanceSettings): SidebarConfig {
	const defaultByType = new Map<string, SidebarWidget>();
	for (const comp of defaultSidebarConfig.components) {
		defaultByType.set(comp.type, comp);
	}

	const side = appearance.sidebar.side;
	const colFor = (physical: "left" | "right"): SidebarColumn => {
		if (side === "right") {
			return physical === "right" ? "primary" : "secondary";
		}
		return physical === "left" ? "primary" : "secondary";
	};

	const scopeSpecs: { scope: "home" | "post" | "default"; pages: SidebarPage[] }[] = [
		{ scope: "home", pages: ["home"] },
		{ scope: "post", pages: ["post"] },
		{ scope: "default", pages: [...REGULAR_DEFAULT_PAGES] },
	];

	const emitted: { key: string; widget: SidebarWidget; pages: SidebarPage[] }[] = [];
	const byKey = new Map<string, { key: string; widget: SidebarWidget; pages: SidebarPage[] }>();

	for (const { scope, pages } of scopeSpecs) {
		const layout = appearance.pageWidgets?.[scope] || DEFAULT_PAGE_WIDGETS[scope];
		for (const physical of ["left", "right"] as const) {
			const column = colFor(physical);
			const items = layout[physical] || [];
			items.forEach((item, idx) => {
				if (item.id==="island-clock"||item.id === "toc" && scope !== "post") return;
				const base = defaultByType.get(item.id);
				const collapseVal =
					item.id === "categories" ||
					item.id === "series" ||
					item.id === "tags" ||
					item.id === "latest-moments" ||
					item.id === "recent-comments" || item.id === "friend-rss-mini" ||
					isAnalyticsRankWidget(item.id)
						? (item.collapseAfter ?? (base as { collapseAfter?: number } | undefined)?.collapseAfter)
						: undefined;
				const optSig = JSON.stringify([
					item.cardBg || "",
					item.visibility || "",
					item.customTitle || "",
					item.defaultCollapsed || false,
					item.surfaceStyle || "",
					item.minHeight || "", item.recentStyle || "", item.recentMode || "",
				]);
				const key = `${item.id}|${column}|${item.slot}|${collapseVal ?? ""}|${idx}|${optSig}`;
				const existing = byKey.get(key);
				if (existing) {
					for (const p of pages) {
						if (!existing.pages.includes(p)) existing.pages.push(p);
					}
					return;
				}
				const next: Record<string, unknown> = {
					...(base ? { ...base } : { type: item.id }),
					type: item.id,
					enable: true,
					column,
					slot: item.slot,
					pages: [...pages],
				};
				if (typeof collapseVal === "number") {
					next.collapseAfter = collapseVal;
				}
				if (item.cardBg) {
					next.cardBg = { ...item.cardBg };
				}
				if (item.visibility) {
					next.visibility = { ...item.visibility };
				}
				if (item.customTitle) {
					next.customTitle = item.customTitle;
				}
				if (item.defaultCollapsed) {
					next.defaultCollapsed = true;
				}
				if (item.surfaceStyle && item.surfaceStyle !== "default") {
					next.surfaceStyle = item.surfaceStyle;
				}
				if (item.minHeight) next.minHeight=item.minHeight;
				if (item.recentStyle) next.recentStyle=item.recentStyle;
				if (item.recentMode) next.recentMode=item.recentMode;
				const record = { key, widget: next as unknown as SidebarWidget, pages: [...pages] };
				byKey.set(key, record);
				emitted.push(record);
			});
		}
	}

	const components: SidebarWidget[] = emitted.map(({ widget, pages }) => ({
		...widget,
		pages,
	}));

	return {
		enable: appearance.sidebar.enable,
		arrangement: appearance.sidebar.arrangement,
		side: appearance.sidebar.side,
		components,
	};
}

export function resolvePageWidgets(
	appearance: AppearanceSettings,
	scope: PageWidgetScope,
): PageWidgetLayout {
	return appearance.pageWidgets?.[scope] || DEFAULT_PAGE_WIDGETS[scope];
}

interface LocalFontFaceSpec {
	family: string;
	url: string;
	format: string;
	weight?: string;
}

interface FontPresetSpec {
	family: string;
	stylesheet?: string;
	localFace?: LocalFontFaceSpec;
}

const CJK_PRESETS: Record<string, FontPresetSpec> = {
	default: { family: "" },
	"cjkfonts-allseto": {
		family: '"cjkFonts Allseto Local", "cjkFonts 全瀨體"',
		stylesheet: "https://fontsapi.zeoseven.com/200/main/result.css",
		localFace: {
			family: "cjkFonts Allseto Local",
			url: "/fonts/cjkFonts-allseto-v1-11.woff2",
			format: "woff2",
			weight: "400",
		},
	},
	"975maru-sc": {
		family: '"975Maru SC"',
		stylesheet: "https://fontsapi.zeoseven.com/184/main/result.css",
	},
	"zen-maru-gothic": {
		family: '"Zen Maru Gothic Local"',
		localFace: {
			family: "Zen Maru Gothic Local",
			url: "/fonts/ZenMaruGothic-Medium.ttf",
			format: "truetype",
			weight: "500",
		},
	},
	hanalei: {
		family: '"Hanalei Local"',
		localFace: {
			family: "Hanalei Local",
			url: "/fonts/Hanalei.woff2",
			format: "woff2",
			weight: "400",
		},
	},
	"zcool-kuaile": {
		family: '"ZCOOL KuaiLe"',
		stylesheet: "https://fonts.loli.net/css2?family=ZCOOL+KuaiLe&display=swap",
	},
	"moon-stars-kai": {
		family: '"MoonStarsKaiT Bold", "MoonStarsKai"',
		stylesheet: "https://cn-font.claude-code-best.win/packages/moon-stars-kai/dist/MoonStarsKaiT-Bold/result.css",
	},
	"lxgw-wenkai": {
		family: '"LXGW WenKai Screen", "LXGW WenKai"',
		stylesheet: "https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.min.css",
	},
	"noto-sans-sc": {
		family: '"Noto Sans SC"',
		stylesheet: "https://fonts.loli.net/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap",
	},
	"noto-serif-sc": {
		family: '"Noto Serif SC"',
		stylesheet: "https://fonts.loli.net/css2?family=Noto+Serif+SC:wght@400;600;700&display=swap",
	},
	system: {
		family: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif',
	},
};

const LATIN_PRESETS: Record<string, FontPresetSpec> = {
	default: { family: "" },
	"cjkfonts-allseto": {
		family: '"cjkFonts Allseto Local", "cjkFonts 全瀨體"',
		stylesheet: "https://fontsapi.zeoseven.com/200/main/result.css",
		localFace: {
			family: "cjkFonts Allseto Local",
			url: "/fonts/cjkFonts-allseto-v1-11.woff2",
			format: "woff2",
			weight: "400",
		},
	},
	inter: {
		family: '"Inter"',
		stylesheet: "https://fonts.loli.net/css2?family=Inter:wght@400;500;600;700&display=swap",
	},
	"zen-maru-gothic": {
		family: '"Zen Maru Gothic Local"',
		localFace: {
			family: "Zen Maru Gothic Local",
			url: "/fonts/ZenMaruGothic-Medium.ttf",
			format: "truetype",
			weight: "500",
		},
	},
	"975maru-sc": {
		family: '"975Maru SC"',
		stylesheet: "https://fontsapi.zeoseven.com/184/main/result.css",
	},
	outfit: {
		family: '"Outfit"',
		stylesheet: "https://fonts.loli.net/css2?family=Outfit:wght@400;500;600;700&display=swap",
	},
	"plus-jakarta-sans": {
		family: '"Plus Jakarta Sans"',
		stylesheet: "https://fonts.loli.net/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
	},
	system: {
		family: 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
	},
};

const MONO_PRESETS: Record<string, FontPresetSpec> = {
	default: { family: "" },
	"jetbrains-mono": {
		family: '"JetBrains Mono"',
		stylesheet: "https://fonts.loli.net/css2?family=JetBrains+Mono:wght@400;500;600&display=swap",
	},
	"fira-code": {
		family: '"Fira Code"',
		stylesheet: "https://fonts.loli.net/css2?family=Fira+Code:wght@400;500;600&display=swap",
	},
	system: {
		family: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
	},
};

export function getExternalFontLinks(fonts: AppearanceSettings["fonts"]): string[] {
	const links = new Set<string>();
	const addIf = (presetMap: Record<string, FontPresetSpec>, key: string) => {
		const spec = presetMap[key];
		if (spec?.stylesheet) links.add(spec.stylesheet);
	};
	if (fonts.cjkPreset !== "custom") addIf(CJK_PRESETS, fonts.cjkPreset);
	if (fonts.latinPreset !== "custom") addIf(LATIN_PRESETS, fonts.latinPreset);
	if (fonts.monoPreset !== "custom") addIf(MONO_PRESETS, fonts.monoPreset);
	if (fonts.headingPreset && fonts.headingPreset !== "inherit" && fonts.headingPreset !== "default") {
		addIf(CJK_PRESETS, fonts.headingPreset);
	}
	return Array.from(links);
}

function safeCssFontName(name: string, fallback: string): string {
	const cleaned = name.replace(/["'\\;\n\r{}]/g, "").trim();
	return cleaned || fallback;
}

function safeCssUrl(url: string): string {
	const cleaned = url.replace(/["'\\)\n\r]/g, "").trim();
	return /^(https?:\/\/|\/)/i.test(cleaned) ? cleaned : "";
}

function detectFontFormat(url: string): string {
	const lower = url.toLowerCase();
	if (lower.includes(".woff2")) return ' format("woff2")';
	if (lower.includes(".woff")) return ' format("woff")';
	if (lower.includes(".otf")) return ' format("opentype")';
	if (lower.includes(".ttf")) return ' format("truetype")';
	return "";
}

export function sanitizeCustomCss(css: string): string {
	return (css || "")
		.replace(/<\/style/gi, "")
		.replace(/<script\b[\s\S]*?<\/script>/gi, "")
		.replace(/expression\s*\(/gi, "")
		.replace(/javascript\s*:/gi, "")
		.trim();
}

export function sanitizeFooterHtml(html: string): string {
	let out = (html || "").trim();
	if (!out) return "";
	out = out.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
	out = out.replace(/<\/?(?:iframe|object|embed|applet|base|form|input|textarea|button|style|link|meta)\b[^>]*>/gi, "");
	out = out.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
	out = out.replace(/(\b(?:href|src)\s*=\s*["'])\s*javascript:[^"']*(["'])/gi, "$1#$2");
	return out.trim();
}

const RADIUS_SCALES: Record<CardRadiusPreset, { s: string; m: string; l: string; xl: string }> = {
	sharp: { s: "4px", m: "6px", l: "8px", xl: "12px" },
	standard: { s: "8px", m: "12px", l: "16px", xl: "28px" },
	rounded: { s: "10px", m: "16px", l: "22px", xl: "32px" },
	pill: { s: "12px", m: "20px", l: "28px", xl: "36px" },
};

/** 专用于海岛手账风（Style 2）的字体与字号透传 CSS，与样式一完全隔离 */
function normalizeIslandFonts(raw:unknown,legacy:Record<string,unknown>):AppearanceSettings["fonts"] {
	const independent=raw!==null&&typeof raw==="object"&&!Array.isArray(raw);
	const f=(independent?raw:legacy) as Record<string,unknown>;
	const defaults=DEFAULT_ISLAND_FONTS;
	const str=(k:string,def="")=>asStr(f[k],def);
	return {
		cjkPreset:str("cjkPreset","default"),cjkCustomName:str("cjkCustomName"),cjkCustomUrl:rewritePublicAssetUrl(str("cjkCustomUrl")),
		latinPreset:str("latinPreset","default"),latinCustomName:str("latinCustomName"),latinCustomUrl:rewritePublicAssetUrl(str("latinCustomUrl")),
		monoPreset:str("monoPreset","default"),monoCustomName:str("monoCustomName"),monoCustomUrl:rewritePublicAssetUrl(str("monoCustomUrl")),
		headingPreset:str("headingPreset","inherit")||"inherit",
		headingWeight:independent&&[500,600,700,800,900].includes(Number(f.headingWeight))?Number(f.headingWeight):defaults.headingWeight,
		cardTitleSize:independent?Number(clamp(f.cardTitleSize,14,28,defaults.cardTitleSize).toFixed(1)):defaults.cardTitleSize,
		baseFontSize:independent?Number(clamp(f.baseFontSize,12,22,defaults.baseFontSize).toFixed(1)):defaults.baseFontSize,
		articleLineHeight:independent||f.articleLineHeight!==1.75?Number(clamp(f.articleLineHeight,1.35,2.3,defaults.articleLineHeight).toFixed(2)):defaults.articleLineHeight,
		codeFontSize:Math.round(clamp(f.codeFontSize,11,20,defaults.codeFontSize))
	};
}
export function buildIslandTypographyCss(fonts: AppearanceSettings["fonts"]): string {
	const fontFaces: string[] = [];
	const seen = new Set<string>();
	const addLocal = (lf?: LocalFontFaceSpec) => {
		if (!lf || seen.has(lf.family)) return;
		seen.add(lf.family);
		const w = lf.weight ? `font-weight:${lf.weight};` : "";
		fontFaces.push(`@font-face{font-family:"${lf.family}";src:url("${lf.url}") format("${lf.format}");${w}font-display:swap;}`);
	};

	const sansParts: string[] = [];
	if (fonts.latinPreset === "custom" && fonts.latinCustomUrl) {
		const u = safeCssUrl(fonts.latinCustomUrl);
		if (u) {
			const name = safeCssFontName(fonts.latinCustomName, "CustomLatinFont");
			fontFaces.push(`@font-face{font-family:"${name}";src:url("${u}")${detectFontFormat(u)};font-display:swap;}`);
			sansParts.push(`"${name}"`);
		}
	} else if (fonts.latinPreset !== "default" && LATIN_PRESETS[fonts.latinPreset]?.family) {
		const spec = LATIN_PRESETS[fonts.latinPreset];
		addLocal(spec.localFace);
		sansParts.push(spec.family);
	}

	if (fonts.cjkPreset === "custom" && fonts.cjkCustomUrl) {
		const u = safeCssUrl(fonts.cjkCustomUrl);
		if (u) {
			const name = safeCssFontName(fonts.cjkCustomName, "CustomCJKFont");
			fontFaces.push(`@font-face{font-family:"${name}";src:url("${u}")${detectFontFormat(u)};font-display:swap;}`);
			sansParts.push(`"${name}"`);
		}
	} else if (fonts.cjkPreset !== "default" && CJK_PRESETS[fonts.cjkPreset]?.family) {
		const spec = CJK_PRESETS[fonts.cjkPreset];
		addLocal(spec.localFace);
		sansParts.push(spec.family);
	}

	let monoFamily = "";
	if (fonts.monoPreset === "custom" && fonts.monoCustomUrl) {
		const u = safeCssUrl(fonts.monoCustomUrl);
		if (u) {
			const name = safeCssFontName(fonts.monoCustomName, "CustomMonoFont");
			fontFaces.push(`@font-face{font-family:"${name}";src:url("${u}")${detectFontFormat(u)};font-display:swap;}`);
			monoFamily = `"${name}", "JetBrains Mono", ui-monospace, monospace`;
		}
	} else if (fonts.monoPreset !== "default" && MONO_PRESETS[fonts.monoPreset]?.family) {
		const spec = MONO_PRESETS[fonts.monoPreset];
		addLocal(spec.localFace);
		monoFamily = `${spec.family}, "JetBrains Mono", ui-monospace, monospace`;
	}

	let headingFamily = "";
	if (fonts.headingPreset && fonts.headingPreset !== "inherit" && fonts.headingPreset !== "default") {
		const hSpec = CJK_PRESETS[fonts.headingPreset];
		if (hSpec?.family) {
			addLocal(hSpec.localFace);
			headingFamily = `${hSpec.family}, Nunito, "Noto Sans SC", sans-serif`;
		}
	}

	const rules: string[] = [...fontFaces];
	if (sansParts.length > 0) {
		const fullSans = `${sansParts.join(", ")}, Nunito, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;
		rules.push(`html[data-site-theme="island-journal"], html[data-site-theme="island-journal"] body.ij-body { font-family: ${fullSans}; }`);
	}
	if (headingFamily) {
		rules.push(`html[data-site-theme="island-journal"] h1, html[data-site-theme="island-journal"] h2, html[data-site-theme="island-journal"] h3, html[data-site-theme="island-journal"] .ij-welcome-title { font-family: ${headingFamily}; }`);
	}
	if (monoFamily) {
		rules.push(`html[data-site-theme="island-journal"] { --m3e-font-mono-family: ${monoFamily}; } html[data-site-theme="island-journal"] code, html[data-site-theme="island-journal"] pre { font-family: ${monoFamily}; }`);
	}
	rules.push('html[data-site-theme="island-journal"] .ij-prose { font-size:'+fonts.baseFontSize+'px;line-height:'+fonts.articleLineHeight+'; }');
	rules.push('html[data-site-theme="island-journal"] .ij-post-title {font-size:'+fonts.cardTitleSize+'px; }');
	rules.push('html[data-site-theme="island-journal"] .ij-prose :is(h1,h2,h3,h4,h5,h6),html[data-site-theme="island-journal"] .ij-post-title {font-weight:'+fonts.headingWeight+'; }');
	if (fonts.codeFontSize && fonts.codeFontSize !== 14) {
		rules.push(`html[data-site-theme="island-journal"] .ij-prose code, html[data-site-theme="island-journal"] .ij-prose pre { font-size: ${fonts.codeFontSize}px; }`);
	}
	return rules.join("\n");
}

/** 生成前台 SSR 注入的个性化 CSS（页宽、侧栏宽度、字体、字号、圆角、正文宽度、卡片悬停动画、代码行号、动效与自定义 CSS） */
export function buildAppearanceCss(a: AppearanceSettings, resolvedPageWidth?: string): string {
	const blocks: string[] = [];
	const rootVars: string[] = [];

	if (resolvedPageWidth) {
		rootVars.push(`--page-width: ${resolvedPageWidth};`);
	}
	rootVars.push(`--sidebar-width: ${a.layout.sidebarWidth}rem;`);

	// 1. 字体角色：本地内置字体 / 自定义上传字体 @font-face / 在线预设
	const fontFaces: string[] = [];
	const seenLocalFaces = new Set<string>();
	const addLocalFace = (lf?: LocalFontFaceSpec) => {
		if (!lf || seenLocalFaces.has(lf.family)) return;
		seenLocalFaces.add(lf.family);
		const weightDecl = lf.weight ? `font-weight:${lf.weight};` : "";
		fontFaces.push(
			`@font-face{font-family:"${lf.family}";src:url("${lf.url}") format("${lf.format}");${weightDecl}font-display:swap;}`,
		);
	};

	let overrideCjk = false;
	let overrideLatin = false;
	let overrideMono = false;
	let headingFamilyValue = "";

	if (a.fonts.headingPreset && a.fonts.headingPreset !== "inherit" && a.fonts.headingPreset !== "default") {
		const hSpec = CJK_PRESETS[a.fonts.headingPreset];
		if (hSpec?.family) {
			addLocalFace(hSpec.localFace);
			headingFamilyValue = `${hSpec.family}, var(--m3e-font-sans)`;
			rootVars.push(`--appearance-font-heading: ${headingFamilyValue};`);
		}
	}

	if (a.fonts.cjkPreset === "custom" && a.fonts.cjkCustomUrl) {
		const url = safeCssUrl(a.fonts.cjkCustomUrl);
		if (url) {
			const name = safeCssFontName(a.fonts.cjkCustomName, "CustomCJKFont");
			fontFaces.push(
				`@font-face{font-family:"${name}";src:url("${url}")${detectFontFormat(url)};font-display:swap;}`,
			);
			rootVars.push(`--font-cjk: "${name}";`);
			overrideCjk = true;
		}
	} else if (a.fonts.cjkPreset !== "default" && CJK_PRESETS[a.fonts.cjkPreset]?.family) {
		const spec = CJK_PRESETS[a.fonts.cjkPreset];
		addLocalFace(spec.localFace);
		rootVars.push(`--font-cjk: ${spec.family};`);
		overrideCjk = true;
	}

	if (a.fonts.latinPreset === "custom" && a.fonts.latinCustomUrl) {
		const url = safeCssUrl(a.fonts.latinCustomUrl);
		if (url) {
			const name = safeCssFontName(a.fonts.latinCustomName, "CustomLatinFont");
			fontFaces.push(
				`@font-face{font-family:"${name}";src:url("${url}")${detectFontFormat(url)};font-display:swap;}`,
			);
			rootVars.push(`--font-body: "${name}";`);
			overrideLatin = true;
		}
	} else if (a.fonts.latinPreset !== "default" && LATIN_PRESETS[a.fonts.latinPreset]?.family) {
		const spec = LATIN_PRESETS[a.fonts.latinPreset];
		addLocalFace(spec.localFace);
		rootVars.push(`--font-body: ${spec.family};`);
		overrideLatin = true;
	}

	if (a.fonts.monoPreset === "custom" && a.fonts.monoCustomUrl) {
		const url = safeCssUrl(a.fonts.monoCustomUrl);
		if (url) {
			const name = safeCssFontName(a.fonts.monoCustomName, "CustomMonoFont");
			fontFaces.push(
				`@font-face{font-family:"${name}";src:url("${url}")${detectFontFormat(url)};font-display:swap;}`,
			);
			rootVars.push(`--font-mono: "${name}", var(--m3e-font-mono-fallback);`);
			rootVars.push(`--m3e-font-mono-family: "${name}", var(--m3e-font-mono-fallback);`);
			overrideMono = true;
		}
	} else if (a.fonts.monoPreset !== "default" && MONO_PRESETS[a.fonts.monoPreset]?.family) {
		const spec = MONO_PRESETS[a.fonts.monoPreset];
		addLocalFace(spec.localFace);
		rootVars.push(`--font-mono: ${spec.family}, var(--m3e-font-mono-fallback);`);
		rootVars.push(`--m3e-font-mono-family: ${spec.family}, var(--m3e-font-mono-fallback);`);
		overrideMono = true;
	}

	if (overrideCjk || overrideLatin) {
		// 若英文选了 system-ui（含中文字形）且中文选了自定义字体，将 --font-cjk 放前面避免系统字体抢占中文
		const sansOrder =
			a.fonts.latinPreset === "system" && overrideCjk
				? `var(--font-cjk), var(--font-body)`
				: `var(--font-body), var(--font-cjk)`;
		rootVars.push(
			`--m3e-font-sans: ${sansOrder}, var(--font-body-fallback), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji";`,
			`--font-sans: var(--m3e-font-sans);`,
		);
	}

	if (fontFaces.length) blocks.push(fontFaces.join("\n"));

	// 2. 圆角预设
	if (a.layout.cardRadius !== "standard") {
		const r = RADIUS_SCALES[a.layout.cardRadius];
		rootVars.push(
			`--shape-corner-s: ${r.s};`,
			`--shape-corner-m: ${r.m};`,
			`--shape-corner-l: ${r.l};`,
			`--shape-corner-xl: ${r.xl};`,
			`--radius-large: ${r.l};`,
		);
	}

	// 3. 排版参数
	rootVars.push(`--appearance-article-max-width: ${a.layout.articleMaxWidth}px;`);
	rootVars.push(`--appearance-article-line-height: ${a.fonts.articleLineHeight};`);
	rootVars.push(`--appearance-code-font-size: ${a.fonts.codeFontSize}px;`);

	if (rootVars.length) {
		// 使用 :root:root 保证高于 Astro <Font> 输出的 :root 声明
		blocks.push(`:root:root {\n  ${rootVars.join("\n  ")}\n}`);
	}
	if (overrideCjk || overrideLatin) {
		blocks.push(`html, body { font-family: var(--m3e-font-sans) !important; font-synthesis: weight style; }`);
	} else {
		blocks.push(`html, body { font-synthesis: weight style; }`);
	}
	if (headingFamilyValue) {
		blocks.push(
			`h1, h2, h3, h4, .m3-blog-postcard__title, .widget-layout__header, .m3-widget__title, .m3-profile__name, .post-title { font-family: var(--appearance-font-heading) !important; font-synthesis: weight style; }`,
		);
	}
	if (a.fonts.headingWeight !== 600 || a.fonts.cardTitleSize !== 22) {
		blocks.push(
			`.m3-blog-postcard__title { font-weight: ${a.fonts.headingWeight} !important; font-size: ${a.fonts.cardTitleSize}px !important; line-height: 1.35 !important; font-synthesis: weight style; }\n` +
			`h1, h2, h3, .post-title { font-weight: ${a.fonts.headingWeight}; font-synthesis: weight style; }`,
		);
	}
	if (!a.layout.showTitleAccentBar) {
		blocks.push(`.m3-blog-postcard__title .m3-accent-bar { display: none !important; }`);
	}
	if (!a.layout.showCategoryBar) {
		blocks.push(`.m3-catbar { display: none !important; }`);
	}
	if (overrideMono) {
		blocks.push(`pre, code, kbd, samp, .expressive-code, .expressive-code * { font-family: var(--m3e-font-mono-family) !important; }`);
	}

	// 4. 全局基准字号（桌面端覆盖 html md:text-[16px]）
	if (a.fonts.baseFontSize !== 16) {
		const mobileSize = Math.max(13, a.fonts.baseFontSize - 2);
		blocks.push(
			`html { font-size: ${mobileSize}px !important; }\n@media (min-width: 768px) { html { font-size: ${a.fonts.baseFontSize}px !important; } }`,
		);
	}

	// 5. 文章正文阅读宽度、行高、代码字号、卡片圆角与悬停动画
	blocks.push(
		`.post-card article { max-width: var(--appearance-article-max-width); margin-inline: auto; }\n` +
		`.custom-md { line-height: var(--appearance-article-line-height); }\n` +
		`.expressive-code pre, .expressive-code code, .custom-md pre code { font-size: var(--appearance-code-font-size) !important; }`,
	);

	if (a.layout.cardRadius !== "standard") {
		blocks.push(
			`.m3-blog-postcard, .m3-card, .wc3-card, .post-card, .card-base { border-radius: var(--shape-corner-l) !important; }`,
		);
	}

	// 5.1 文章卡片悬停动画模式（Shirone / WitchCat / 柔光 / 缩放 / 静止）
	if (a.layout.cardHoverStyle === "witchcat") {
		blocks.push(
			`.m3-blog-postcard { box-shadow: 0 6px 20px -10px rgba(15, 23, 42, 0.14); transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.3s ease !important; }\n` +
			`.m3-blog-postcard:hover { transform: translateY(-4px); box-shadow: 0 18px 34px -14px rgba(15, 23, 42, 0.22); }\n` +
			`.m3-blog-postcard__cover img { transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1); }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__cover img { transform: scale(1.06); }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__enter { background: var(--primary-container); color: var(--on-primary-container); }`,
		);
	} else if (a.layout.cardHoverStyle === "glow") {
		blocks.push(
			`.m3-blog-postcard { border: 2px solid color-mix(in srgb, var(--outline-variant) 35%, transparent); transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.28s ease, border-color 0.28s ease !important; }\n` +
			`.m3-blog-postcard:hover { transform: translateY(-4px); border-color: var(--primary) !important; box-shadow: 0 12px 26px -10px color-mix(in srgb, var(--primary) 36%, transparent) !important; }\n` +
			`.m3-blog-postcard__cover img { transition: transform 0.4s ease; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__cover img { transform: scale(1.04); }`,
		);
	} else if (a.layout.cardHoverStyle === "scale") {
		blocks.push(
			`.m3-blog-postcard { transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.26s ease !important; }\n` +
			`.m3-blog-postcard:hover { transform: scale(1.015); box-shadow: 0 16px 32px -14px rgba(15, 23, 42, 0.2); }`,
		);
	} else if (a.layout.cardHoverStyle === "none") {
		blocks.push(
			`.m3-blog-postcard, .m3-blog-postcard:hover { transform: none !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__arrow { transform: none !important; }`,
		);
	}

	// 5.2 封面布局形态（全高贴边封面：桌面端上下及边缘零留白，由卡片外圆角裁剪；网格/移动端顶部通栏贴边）
	if (a.layout.coverStyle === "full-height") {
		blocks.push(
			`@media (min-width: 768px) {\n` +
			`  .m3e-post-list--list .m3-blog-postcard__cover { top: 0 !important; right: 0 !important; bottom: 0 !important; width: 30% !important; border-radius: 0 !important; }\n` +
			`  .m3e-post-list--list.m3e-post-list--cover-left .m3-blog-postcard__cover { left: 0 !important; right: auto !important; }\n` +
			`  .m3e-post-list--list .m3-blog-postcard--cover .m3-blog-postcard__body { padding-right: calc(30% + 1.5rem) !important; }\n` +
			`  .m3e-post-list--list.m3e-post-list--cover-left .m3-blog-postcard--cover .m3-blog-postcard__body { padding-right: 1.5rem !important; padding-left: calc(30% + 1.5rem) !important; }\n` +
			`}\n` +
			`.m3e-post-list--grid .m3-blog-postcard__cover { margin: 0 !important; border-radius: 0 !important; }\n` +
			`@media (max-width: 767px) { .m3-blog-postcard__cover { margin: 0 !important; border-radius: 0 !important; } }`,
		);
	}

	// 5.3 封面图片悬停触发方式（仅移入图片触发 / 整卡触发 / 封面静止）
	if (a.layout.coverHoverTrigger === "image-only") {
		blocks.push(
			`.m3-blog-postcard__cover img { transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1) !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__cover img { transform: none !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__cover-mask { background: transparent !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__cover-arrow { opacity: 0 !important; transform: scale(0.5) !important; }\n` +
			`.m3-blog-postcard .m3-blog-postcard__cover:hover img { transform: scale(1.1) !important; }\n` +
			`.m3-blog-postcard .m3-blog-postcard__cover:hover .m3-blog-postcard__cover-mask { background: color-mix(in srgb, #000 30%, transparent) !important; }\n` +
			`.m3-blog-postcard .m3-blog-postcard__cover:hover .m3-blog-postcard__cover-arrow { opacity: 1 !important; transform: scale(1) !important; }`,
		);
	} else if (a.layout.coverHoverTrigger === "none") {
		blocks.push(
			`.m3-blog-postcard:hover .m3-blog-postcard__cover img, .m3-blog-postcard .m3-blog-postcard__cover:hover img { transform: none !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__cover-mask, .m3-blog-postcard .m3-blog-postcard__cover:hover .m3-blog-postcard__cover-mask { background: transparent !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__cover-arrow, .m3-blog-postcard .m3-blog-postcard__cover:hover .m3-blog-postcard__cover-arrow { opacity: 0 !important; transform: scale(0.5) !important; }`,
		);
	}

	// 5.4 全站任意卡片悬停高亮边框（纯整数边框宽度：四边绝对均匀、完整包裹全高封面且绝不被父容器裁切、悬停零位移抖动）
	if (a.layout.globalCardBorderHover === "subtle") {
		blocks.push(
			`.m3-blog-postcard, .m3-card, .post-card, .card-base, .wc3-card, .m3-catbar { border: 1px solid color-mix(in srgb, var(--outline-variant) 52%, transparent) !important; transition: border-color 0.22s ease, box-shadow 0.22s ease, transform 0.26s ease !important; }\n` +
			`.m3-blog-postcard:hover, .m3-card:hover, .post-card:hover, .card-base:hover, .wc3-card:hover, .m3-catbar:hover { border-color: var(--primary) !important; box-shadow: 0 2px 10px -2px color-mix(in srgb, var(--primary) 26%, transparent) !important; }`,
		);
	} else if (a.layout.globalCardBorderHover === "vivid") {
		blocks.push(
			`.m3-blog-postcard, .m3-card, .post-card, .card-base, .wc3-card, .m3-catbar { border: 2px solid color-mix(in srgb, var(--outline-variant) 40%, transparent) !important; transition: border-color 0.22s ease, box-shadow 0.22s ease, transform 0.26s ease !important; }\n` +
			`.m3-blog-postcard:hover, .m3-card:hover, .post-card:hover, .card-base:hover, .wc3-card:hover, .m3-catbar:hover { border-color: var(--primary) !important; box-shadow: 0 4px 16px -4px color-mix(in srgb, var(--primary) 32%, transparent) !important; }`,
		);
	}

	// 5.5 文章标题与摘要悬停动态效果
	// - independent（默认·参考站同款）：鼠标仅指在卡片上时，标题和描述保持默认深色不亮且箭头隐藏；只有鼠标放到标题或描述本身时才各自独立高亮并平滑右移动画
	// - shirone：悬停整张卡片时标题联动变色，同时悬停描述也有轻柔高亮动效
	if (a.layout.cardTextHoverStyle === "independent") {
		blocks.push(
			`.m3-blog-postcard__title { width: fit-content; max-width: 100%; transition: color 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1) !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__title { color: var(--on-surface) !important; transform: none !important; }\n` +
			`.m3-blog-postcard .m3-blog-postcard__title:hover { color: var(--primary) !important; transform: translateX(4px) !important; }\n` +
			`.m3-blog-postcard__arrow { opacity: 0 !important; transform: translateX(-0.45rem) !important; transition: opacity 0.22s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1) !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__arrow { opacity: 0 !important; transform: translateX(-0.45rem) !important; }\n` +
			`.m3-blog-postcard .m3-blog-postcard__title:hover .m3-blog-postcard__arrow { opacity: 1 !important; transform: translateX(0.2rem) !important; }\n` +
			`.m3-blog-postcard__desc { cursor: pointer; transition: color 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1) !important; }\n` +
			`.m3-blog-postcard:hover .m3-blog-postcard__desc { color: var(--on-surface-variant) !important; transform: none !important; }\n` +
			`.m3-blog-postcard .m3-blog-postcard__desc:hover { color: var(--primary) !important; transform: translateX(4px) !important; }`,
		);
	} else {
		blocks.push(
			`.m3-blog-postcard__title { width: fit-content; max-width: 100%; transition: color 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1) !important; }\n` +
			`.m3-blog-postcard .m3-blog-postcard__title:hover { transform: translateX(3px) !important; }\n` +
			`.m3-blog-postcard__desc { cursor: pointer; transition: color 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1) !important; }\n` +
			`.m3-blog-postcard__desc:hover { color: var(--primary) !important; transform: translateX(3px) !important; }`,
		);
	}

	// 5.6 侧栏标签云与文章卡片标签风格（参考站柔和主题色方圆角 h-8 px-3 rounded-lg / 细描边方圆角）
	if (a.sidebar.tagChipStyle === "tinted") {
		blocks.push(
			`.m3-blog-taglist { gap: 0.5rem !important; }\n` +
			`.m3-blog-taglist .m3-chip { height: 2rem !important; padding: 0 0.75rem !important; border-radius: 0.5rem !important; background: color-mix(in srgb, var(--primary) 13%, transparent) !important; color: var(--primary) !important; font-size: 0.875rem !important; font-weight: 500 !important; border: none !important; transition: background-color 0.2s ease, color 0.2s ease, transform 0.2s ease !important; }\n` +
			`.m3-blog-taglist .m3-chip:hover { background: var(--primary) !important; color: var(--on-primary) !important; transform: translateY(-1px); }\n` +
			`.m3-blog-tagbadge { border-radius: 0.45rem !important; padding: 0 0.58rem !important; height: 1.55rem !important; background: color-mix(in srgb, var(--primary) 13%, transparent) !important; color: var(--primary) !important; transition: background-color 0.2s ease, color 0.2s ease, transform 0.2s ease !important; }\n` +
			`.m3-blog-tagbadge:hover { background: var(--primary) !important; color: var(--on-primary) !important; }`,
		);
	} else if (a.sidebar.tagChipStyle === "outlined") {
		blocks.push(
			`.m3-blog-taglist { gap: 0.45rem !important; }\n` +
			`.m3-blog-taglist .m3-chip { height: 1.9rem !important; padding: 0 0.72rem !important; border-radius: 0.5rem !important; background: transparent !important; color: var(--primary) !important; border: 1px solid color-mix(in srgb, var(--primary) 38%, transparent) !important; font-size: 0.82rem !important; font-weight: 500 !important; transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.2s ease !important; }\n` +
			`.m3-blog-taglist .m3-chip:hover { background: color-mix(in srgb, var(--primary) 14%, transparent) !important; border-color: var(--primary) !important; transform: translateY(-1px); }\n` +
			`.m3-blog-tagbadge { border-radius: 0.45rem !important; padding: 0 0.58rem !important; height: 1.55rem !important; background: transparent !important; color: var(--primary) !important; border: 1px solid color-mix(in srgb, var(--primary) 36%, transparent) !important; }\n` +
			`.m3-blog-tagbadge:hover { background: color-mix(in srgb, var(--primary) 14%, transparent) !important; border-color: var(--primary) !important; }`,
		);
	}

	// 6. 代码块行号开关
	if (!a.article.showLineNumbers) {
		blocks.push(`.expressive-code .gutter { display: none !important; }`);
	}

	// 7. 背景纹理静止开关
	if (!a.theme.textureMotion) {
		blocks.push(`#m3e-texture-canvas, #m3e-texture-canvas::before, #m3e-texture-canvas::after { animation: none !important; }`);
	}

	// 7.5 光标由共享原生光标播放器按配置加载，尺寸与热点同步。

	// 8. 自定义 CSS（已消毒）
	const safeCss = sanitizeCustomCss(a.extras.customCss);
	if (safeCss) {
		blocks.push(`/* Admin Custom CSS */\n${safeCss}`);
	}

	return blocks.join("\n");
}
