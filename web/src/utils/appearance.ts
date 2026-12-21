import { sidebarConfig as defaultSidebarConfig } from "@/config/sidebarConfig";
import type { McSpec, McStyle } from "@utils/mc-types";
import type { PostCardWidth, PostListCoverSide, PostListMode } from "@/types/postListConfig";
import type { SidebarColumn, SidebarConfig, SidebarWidget } from "@/types/sidebarConfig";
import type { TexturePreset } from "@/types/textureConfig";

export type AppearanceMode = "light" | "dark" | "auto";
export type GlobalCoverDisplay = "follow" | "hide" | "show";
export type CardRadiusPreset = "sharp" | "standard" | "rounded" | "pill";
export type BannerAnimation =
	| "ken-burns"
	| "zoom-in"
	| "zoom-out"
	| "pan-left"
	| "pan-right"
	| "none";

export interface AppearanceSidebarWidget {
	type: SidebarWidget["type"];
	enable: boolean;
	column: SidebarColumn;
	slot: "top" | "sticky";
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
		wallpaperMode: "banner" | "none";
		textureEnable: boolean;
		texturePreset: TexturePreset;
		textureOpacity: number;
		textureMotion: boolean;
	};
	banner: {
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
		articleMaxWidth: number;
		topAppBarAlign: "left" | "center";
		progressStyle: "dual" | "single" | "none";
		pageSize: number;
		listMode: PostListMode;
		coverPosition: PostListCoverSide;
		cardWidth: PostCardWidth;
		globalCoverDisplay: GlobalCoverDisplay;
		cardRadius: CardRadiusPreset;
	};
	sidebar: {
		enable: boolean;
		arrangement: "single" | "dual";
		side: "left" | "right";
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
		fabAlign: "end" | "start";
		fabSize: "small" | "medium";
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

export const DEFAULT_APPEARANCE: AppearanceSettings = {
	version: 1,
	theme: {
		hue: 315,
		style: "tonalSpot",
		spec: "2025",
		defaultMode: "auto",
		fixedHue: false,
		wallpaperMode: "banner",
		textureEnable: true,
		texturePreset: "starlight",
		textureOpacity: 0.12,
		textureMotion: true,
	},
	banner: {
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
		articleMaxWidth: 820,
		topAppBarAlign: "center",
		progressStyle: "dual",
		pageSize: 8,
		listMode: "list",
		coverPosition: "right",
		cardWidth: "regular",
		globalCoverDisplay: "follow",
		cardRadius: "standard",
	},
	sidebar: {
		enable: true,
		arrangement: "dual",
		side: "left",
		widgets: [
			{ type: "profile", enable: true, column: "primary", slot: "top" },
			{ type: "music", enable: true, column: "primary", slot: "top" },
			{ type: "announcement", enable: true, column: "primary", slot: "top" },
			{ type: "categories", enable: true, column: "primary", slot: "sticky", collapseAfter: 5 },
			{ type: "series", enable: true, column: "primary", slot: "sticky", collapseAfter: 5 },
			{ type: "tags", enable: true, column: "primary", slot: "sticky", collapseAfter: 6 },
			{ type: "stats", enable: true, column: "secondary", slot: "top" },
			{ type: "calendar", enable: true, column: "secondary", slot: "top" },
			{ type: "toc", enable: true, column: "secondary", slot: "sticky" },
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
		baseFontSize: 16,
		articleLineHeight: 1.75,
		codeFontSize: 14,
	},
	article: {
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
	},
	extras: {
		siteStartDate: "2025-03-20",
		fabEnable: true,
		fabAlign: "end",
		fabSize: "medium",
		contextMenuEnable: true,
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
	},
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
	"profile", "music", "announcement", "categories", "series", "tags", "stats", "calendar", "toc",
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
	if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
	return "";
}

export function mergeAppearance(raw?: Record<string, unknown> | null): AppearanceSettings {
	const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown>>;
	const t = src.theme || {};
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
			collapseAfter:
				fallback.collapseAfter !== undefined
					? Math.round(clamp(w.collapseAfter, 2, 30, fallback.collapseAfter))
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
			wallpaperMode: t.wallpaperMode === "none" ? "none" : "banner",
			textureEnable: asBool(t.textureEnable, DEFAULT_APPEARANCE.theme.textureEnable),
			texturePreset: (VALID_TEXTURES.has(asStr(t.texturePreset))
				? asStr(t.texturePreset)
				: DEFAULT_APPEARANCE.theme.texturePreset) as TexturePreset,
			textureOpacity: Number(clamp(t.textureOpacity, 0.02, 0.4, DEFAULT_APPEARANCE.theme.textureOpacity).toFixed(2)),
			textureMotion: asBool(t.textureMotion, DEFAULT_APPEARANCE.theme.textureMotion),
		},
		banner: {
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
			pageWidthSingle: Math.round(clamp(l.pageWidthSingle, 68, 108, DEFAULT_APPEARANCE.layout.pageWidthSingle)),
			pageWidthDual: Math.round(clamp(l.pageWidthDual, 78, 120, DEFAULT_APPEARANCE.layout.pageWidthDual)),
			articleMaxWidth: Math.round(clamp(l.articleMaxWidth, 640, 1200, DEFAULT_APPEARANCE.layout.articleMaxWidth)),
			topAppBarAlign: l.topAppBarAlign === "left" ? "left" : "center",
			progressStyle: (["dual", "single", "none"].includes(asStr(l.progressStyle))
				? asStr(l.progressStyle)
				: DEFAULT_APPEARANCE.layout.progressStyle) as "dual" | "single" | "none",
			pageSize: Math.round(clamp(l.pageSize, 3, 30, DEFAULT_APPEARANCE.layout.pageSize)),
			listMode: l.listMode === "grid" ? "grid" : "list",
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
		},
		sidebar: {
			enable: asBool(s.enable, DEFAULT_APPEARANCE.sidebar.enable),
			arrangement: s.arrangement === "single" ? "single" : "dual",
			side: s.side === "right" ? "right" : "left",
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
			baseFontSize: Math.round(clamp(f.baseFontSize, 13, 20, DEFAULT_APPEARANCE.fonts.baseFontSize)),
			articleLineHeight: Number(clamp(f.articleLineHeight, 1.4, 2.2, DEFAULT_APPEARANCE.fonts.articleLineHeight).toFixed(2)),
			codeFontSize: Math.round(clamp(f.codeFontSize, 11, 18, DEFAULT_APPEARANCE.fonts.codeFontSize)),
		},
		article: {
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
		},
		extras: {
			siteStartDate: /^\d{4}-\d{2}-\d{2}$/.test(asStr(e.siteStartDate))
				? asStr(e.siteStartDate)
				: DEFAULT_APPEARANCE.extras.siteStartDate,
			fabEnable: asBool(e.fabEnable, DEFAULT_APPEARANCE.extras.fabEnable),
			fabAlign: e.fabAlign === "start" ? "start" : "end",
			fabSize: e.fabSize === "small" ? "small" : "medium",
			contextMenuEnable: asBool(e.contextMenuEnable, DEFAULT_APPEARANCE.extras.contextMenuEnable),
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
		},
	};
}

/** 基于后台侧栏个性化配置生成完整的运行时 SidebarConfig（保留各组件的 pages 展示规则） */
export function buildLiveSidebarConfig(appearance: AppearanceSettings): SidebarConfig {
	const defaultByType = new Map<SidebarWidget["type"], SidebarWidget>();
	for (const comp of defaultSidebarConfig.components) {
		defaultByType.set(comp.type, comp);
	}
	const components: SidebarWidget[] = appearance.sidebar.widgets.map((w) => {
		const base = defaultByType.get(w.type);
		const next: Record<string, unknown> = {
			...(base ? { ...base } : { type: w.type }),
			type: w.type,
			enable: w.enable,
			column: w.column,
			slot: w.slot,
		};
		if (w.collapseAfter !== undefined && ["categories", "series", "tags"].includes(w.type)) {
			next.collapseAfter = w.collapseAfter;
		}
		return next as unknown as SidebarWidget;
	});

	return {
		enable: appearance.sidebar.enable,
		arrangement: appearance.sidebar.arrangement,
		side: appearance.sidebar.side,
		components,
	};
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
			weight: "100 900",
		},
	},
	hanalei: {
		family: '"Hanalei Local"',
		localFace: {
			family: "Hanalei Local",
			url: "/fonts/Hanalei.woff2",
			format: "woff2",
			weight: "100 900",
		},
	},
	"zcool-kuaile": {
		family: '"ZCOOL KuaiLe"',
		stylesheet: "https://fonts.loli.net/css2?family=ZCOOL+KuaiLe&display=swap",
	},
	"misans-normal": {
		family: '"MiSans"',
		stylesheet: "https://unpkg.com/misans@4.1.0/lib/Normal/MiSans-Normal.min.css",
	},
	"misans-regular": {
		family: '"MiSans"',
		stylesheet: "https://unpkg.com/misans@4.1.0/lib/Normal/MiSans-Regular.min.css",
	},
	"misans-semibold": {
		family: '"MiSans"',
		stylesheet: "https://unpkg.com/misans@4.1.0/lib/Normal/MiSans-Semibold.min.css",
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
			weight: "100 900",
		},
	},
	"975maru-sc": {
		family: '"975Maru SC"',
		stylesheet: "https://fontsapi.zeoseven.com/184/main/result.css",
	},
	"misans-regular": {
		family: '"MiSans"',
		stylesheet: "https://unpkg.com/misans@4.1.0/lib/Normal/MiSans-Regular.min.css",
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

/** 生成前台 SSR 注入的个性化 CSS（字体、字号、圆角、正文宽度、代码行号、动效与自定义 CSS） */
export function buildAppearanceCss(a: AppearanceSettings): string {
	const blocks: string[] = [];
	const rootVars: string[] = [];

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
		blocks.push(`html, body { font-family: var(--m3e-font-sans) !important; }`);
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

	// 5. 文章正文阅读宽度、行高、代码字号
	blocks.push(
		`.post-card article { max-width: var(--appearance-article-max-width); margin-inline: auto; }\n` +
		`.custom-md { line-height: var(--appearance-article-line-height); }\n` +
		`.expressive-code pre, .expressive-code code, .custom-md pre code { font-size: var(--appearance-code-font-size) !important; }`,
	);

	// 6. 代码块行号开关
	if (!a.article.showLineNumbers) {
		blocks.push(`.expressive-code .gutter { display: none !important; }`);
	}

	// 7. 背景纹理静止开关
	if (!a.theme.textureMotion) {
		blocks.push(`#m3e-texture-canvas, #m3e-texture-canvas::before, #m3e-texture-canvas::after { animation: none !important; }`);
	}

	// 8. 自定义 CSS（已消毒）
	const safeCss = sanitizeCustomCss(a.extras.customCss);
	if (safeCss) {
		blocks.push(`/* Admin Custom CSS */\n${safeCss}`);
	}

	return blocks.join("\n");
}
