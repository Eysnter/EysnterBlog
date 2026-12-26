import type { SidebarPage, SidebarWidget } from "@/types/sidebarConfig";
import {widgetType,canCopyWidget,normalizeIslandCenterItems,type IslandCenterItem} from "./island-center-layout";

export type PageWidgetScope =
	| "default"
	| "home"
	| "post"
	| "friends"
	| "circle"
	| "music"
	| "skills"
	| "dashboard";

export type UniversalWidgetId =
	| "profile"
	| "announcement"
	| "music"
	| "latest-moments"
	| "recent-comments"
	| "weather"
	| "quote"
	| "time-progress"
	| "greeting-card"
	| "categories"
	| "series"
	| "tags"
	| "stats"
	| "visit-stats"
	| "calendar"
	| "toc";

export type DedicatedWidgetId =
	| "chat-overview"
	| "friend-site-card"
	| "friend-rules"
	| "friend-stats"
	| "friend-rss-mini"
	| "friend-status"
	| "friend-tags"
	| "circle-stats"
	| "circle-sources"
	| "circle-rank"
	| "circle-unsub"
	| "music-overview"
	| "music-player"
	| "music-categories"
	| "music-playlists"
	| "music-recent"
	| "skill-summary"
	| "skill-levels"
	| "skill-learning"
	| "skill-categories"
	| "skill-projects"
	| "dash-status"
	| "dash-content"
	| "dash-today"
	| "dash-traffic"
	| "dash-activity"
	| "dash-popular"
	| "dash-sources"
	| "dash-devices"
	| "dash-browsers"
	| "dash-regions"
	| "dash-rhythm";

export type CustomWidgetId = `custom:${string}`;
export type PageWidgetId = `tags-copy-${string}` | `dash-rhythm-copy-${string}` | UniversalWidgetId | DedicatedWidgetId | CustomWidgetId | 'island-clock';
export function isCustomWidgetId(id: string): id is CustomWidgetId {
	return /^custom:[a-z0-9_-]{1,32}$/.test(id);
}
export function isAnalyticsRankWidget(id:string):boolean{return ["dash-popular","dash-sources","dash-devices","dash-browsers","dash-regions"].includes(id)}

export type WidgetCardBgMode = "default" | "color" | "gradient" | "image" | "inherit" | "transparent";
export type WidgetCardBgPosition = "right" | "center" | "cover" | "left";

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

export type WidgetSurfaceStyle = "default" | "glass" | "borderless" | "flat";
export type ChartTooltipMode = "docked" | "floating" | "corner" | "smart";

export interface WidgetVisibility {
	desktop?: boolean;
	tablet?: boolean;
	mobile?: boolean;
}

export interface CustomWidgetDef {
	id: CustomWidgetId;
	name: string;
	kind: "markdown" | "poster" | "links" | "countdown";
	content: string;
	imageUrl?: string;
	targetDate?: string;
	linkUrl?: string;
	linkText?: string;
}

export type IslandWidgetClockStyle='digital'|'analog'|'flip'|'lcd';
export interface PageWidgetItem {
	id: PageWidgetId;
	slot: "top" | "sticky";
	collapseAfter?: number;
	cardBg?: WidgetCardBg;
	visibility?: WidgetVisibility;
	customTitle?: string;
	defaultCollapsed?: boolean;
	surfaceStyle?: WidgetSurfaceStyle;
	chartTooltipMode?: ChartTooltipMode;
	clockStyle?: IslandWidgetClockStyle;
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

export function sanitizeWidgetVisibility(raw: unknown): WidgetVisibility | undefined {
	if (!raw || typeof raw !== "object") return undefined;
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
		if (!entry || typeof entry !== "object") continue;
		const obj = entry as Record<string, unknown>;
		const id = typeof obj.id === "string" ? obj.id.trim() : "";
		if (!isCustomWidgetId(id) || seen.has(id)) continue;
		seen.add(id);
		const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 40) : "";
		if (!name) continue;
		const kind =
			obj.kind === "poster" || obj.kind === "links" || obj.kind === "countdown"
				? obj.kind
				: "markdown";
		const content = typeof obj.content === "string" ? obj.content.slice(0, 4000) : "";
		const imageUrl =
			typeof obj.imageUrl === "string" && /^(?:https?:\/\/|\/)/i.test(obj.imageUrl.trim())
				? obj.imageUrl.trim().slice(0, 800)
				: "";
		const targetDate =
			typeof obj.targetDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.targetDate.trim())
				? obj.targetDate.trim()
				: "";
		const linkUrl =
			typeof obj.linkUrl === "string" && /^(?:https?:\/\/|\/)/i.test(obj.linkUrl.trim())
				? obj.linkUrl.trim().slice(0, 800)
				: "";
		const linkText = typeof obj.linkText === "string" ? obj.linkText.trim().slice(0, 40) : "";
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

const SAFE_BG_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/;
const SAFE_BG_GRADIENT_KEY_RE = /^[a-z0-9-]{1,40}$/;
const SAFE_BG_GRADIENT_CSS_RE = /^(?:linear|radial)-gradient\([^;{}<>\\]{6,220}\)$/;

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
	const n = typeof raw === "number" ? raw : Number(raw);
	if (!Number.isFinite(n)) return fallback;
	return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeWidgetCardBg(raw: unknown): WidgetCardBg | undefined {
	if (!raw || typeof raw !== "object") return undefined;
	const obj = raw as Record<string, unknown>;
	const mode = obj.mode;
	if (mode === "default" && obj.enabled === false) return { mode, enabled:false };
  if (mode === "inherit" || mode === "transparent") return { mode, ...(obj.enabled===false?{enabled:false}:{}) };
  if (mode !== "color" && mode !== "gradient" && mode !== "image") return undefined;
	const out: WidgetCardBg = { mode, ...(obj.enabled===false?{enabled:false}:{}) };
	if (mode === "color") {
		const color = typeof obj.color === "string" ? obj.color.trim() : "";
		out.color = SAFE_BG_COLOR_RE.test(color) ? color : "#f8edf4";
		out.opacity = clampInt(obj.opacity, 15, 100, 92);
	} else if (mode === "gradient") {
		const gradient = typeof obj.gradient === "string" ? obj.gradient.trim() : "";
		const isSafeCss =
			SAFE_BG_GRADIENT_CSS_RE.test(gradient) && !/url\s*\(|expression|@import/i.test(gradient);
		out.gradient = SAFE_BG_GRADIENT_KEY_RE.test(gradient) || isSafeCss ? gradient : "sakura-mist";
		out.opacity = clampInt(obj.opacity, 15, 100, 95);
	} else {
		const url = typeof obj.imageUrl === "string" ? obj.imageUrl.trim() : "";
		if (
			url &&
			url.length <= 1000 &&
			!/[\u0000-\u001f"'\\)\n\r]/.test(url) &&
			/^(?:https?:\/\/|\/)/i.test(url)
		) {
			out.imageUrl = url;
		}
		out.imagePos =
			obj.imagePos === "center" || obj.imagePos === "cover" || (obj.imagePos === "right" || obj.imagePos === "left")
				? obj.imagePos
				: "right";
		out.veilStrength = clampInt(obj.veilStrength, 0, 95, 72);
		out.opacity = clampInt(obj.opacity, 20, 100, 88);
    if (typeof obj.imageX === "number") out.imageX = clampInt(obj.imageX,0,100,50);
    if (typeof obj.imageY === "number") out.imageY = clampInt(obj.imageY,0,100,50);
    if (typeof obj.scale === "number") out.scale = clampInt(obj.scale,100,200,100);
    if (typeof obj.blur === "number") out.blur = clampInt(obj.blur,0,16,0);
    if (obj.mobileHide === true) out.mobileHide = true;
	}
	return out;
}

export function cloneWidgetCardBg(bg?: WidgetCardBg): WidgetCardBg | undefined {
	return bg ? { ...bg } : undefined;
}

export interface PageWidgetLayout {
	left: PageWidgetItem[];
	right: PageWidgetItem[];
	center?: IslandCenterItem[];
	clockPlacementVersion?:1;
}

export type PageWidgetsConfig = Record<PageWidgetScope, PageWidgetLayout>;

export const UNIVERSAL_WIDGET_IDS: readonly UniversalWidgetId[] = [
	"profile",
	"announcement",
	"music",
	"latest-moments",
	"recent-comments",
	"weather",
	"quote",
	"time-progress",
	"greeting-card",
	"categories",
	"series",
	"tags",
	"stats",
	"visit-stats",
	"calendar",
	"toc",
];

export const PAGE_WIDGET_SCOPES: readonly PageWidgetScope[] = [
	"default",
	"home",
	"post",
	"friends",
	"circle",
	"music",
	"skills",
	"dashboard",
];

const DEDICATED_BY_SCOPE: Record<PageWidgetScope, readonly DedicatedWidgetId[]> = {
	default: [],
	home: [],
	post: [],
	friends: [
		"friend-site-card",
		"friend-rules",
		"friend-stats",
		"friend-rss-mini",
		"friend-status",
		"friend-tags",
	],
	circle: [
		"circle-stats",
		"circle-sources",
		"circle-rank",
		"circle-unsub",
	],
	music: [
		"music-overview",
		"music-player",
		"music-categories",
		"music-playlists",
		"music-recent",
	],
	skills: [
		"skill-summary",
		"skill-levels",
		"skill-learning",
		"skill-categories",
		"skill-projects",
	],
	dashboard: [
		"dash-status",
		"dash-content",
		"dash-today",
		"dash-traffic",
		"dash-activity",
		"dash-popular",
		"dash-sources",
		"dash-devices",
		"dash-browsers",
		"dash-regions",
		"dash-rhythm",
	],
};

export function isUniversalWidgetId(id: string): id is UniversalWidgetId {
	return (UNIVERSAL_WIDGET_IDS as readonly string[]).includes(id);
}

export function isWidgetAllowedOnScope(scope: PageWidgetScope, id: string, island=false): id is PageWidgetId {
	if(widgetType(id)!==id)return island;
	if(id==='island-clock')return island;
	if(id==="chat-overview")return true;
	if (id === "toc") return scope === "post";
	if (isCustomWidgetId(id)) return true;
	if (isUniversalWidgetId(id)) return true;
	return Object.values(DEDICATED_BY_SCOPE).some(ids => (ids as readonly string[]).includes(id));
}

export const DEFAULT_PAGE_WIDGETS: PageWidgetsConfig = {
	default: {
		left: [
			{ id: "profile", slot: "top" },
			{ id: "music", slot: "top" },
			{ id: "announcement", slot: "top" },
			{ id: "categories", slot: "sticky", collapseAfter: 5 },
			{ id: "series", slot: "sticky", collapseAfter: 5 },
			{ id: "tags", slot: "sticky", collapseAfter: 6 },
		],
		right: [
			{ id: "stats", slot: "top" },
			{ id: "calendar", slot: "top" },
		],
	},
	home: {
		left: [
			{ id: "profile", slot: "top" },
			{ id: "music", slot: "top" },
			{ id: "announcement", slot: "top" },
			{ id: "categories", slot: "sticky", collapseAfter: 5 },
			{ id: "series", slot: "sticky", collapseAfter: 5 },
			{ id: "tags", slot: "sticky", collapseAfter: 6 },
		],
		right: [
			{ id: "stats", slot: "top" },
			{ id: "calendar", slot: "top" },
		],
	},
	post: {
		left: [
			{ id: "profile", slot: "top" },
			{ id: "music", slot: "top" },
			{ id: "categories", slot: "sticky", collapseAfter: 5 },
			{ id: "series", slot: "sticky", collapseAfter: 5 },
			{ id: "tags", slot: "sticky", collapseAfter: 6 },
		],
		right: [
			{ id: "calendar", slot: "top" },
			{ id: "toc", slot: "sticky" },
		],
	},
	friends: {
		left: [
			{ id: "friend-site-card", slot: "top" },
			{ id: "friend-rules", slot: "top" },
			{ id: "friend-stats", slot: "top" },
		],
		right: [
			{ id: "friend-rss-mini", slot: "top" },
			{ id: "friend-status", slot: "top" },
			{ id: "friend-tags", slot: "top" },
		],
	},
	circle: {
		left: [
			{ id: "circle-stats", slot: "top" },
			{ id: "circle-sources", slot: "top" },
		],
		right: [
			{ id: "circle-rank", slot: "top" },
			{ id: "circle-unsub", slot: "top" },
		],
	},
	music: {
		left: [
			{ id: "profile", slot: "top" },
			{ id: "music-overview", slot: "top" },
		],
		right: [
			{ id: "music-player", slot: "top" },
			{ id: "music-categories", slot: "top" },
			{ id: "music-playlists", slot: "top" },
			{ id: "music-recent", slot: "top" },
		],
	},
	skills: {
		left: [
			{ id: "profile", slot: "top" },
			{ id: "skill-summary", slot: "top" },
			{ id: "skill-levels", slot: "top" },
		],
		right: [
			{ id: "skill-learning", slot: "top" },
			{ id: "skill-categories", slot: "top" },
			{ id: "skill-projects", slot: "top" },
		],
	},
	dashboard: {
		left: [],
		right: [
			{ id: "dash-devices", slot: "top", collapseAfter: 4 },
			{ id: "dash-browsers", slot: "top", collapseAfter: 4 },
			{ id: "dash-regions", slot: "top", collapseAfter: 5 },
			{ id: "dash-sources", slot: "top", collapseAfter: 4 },
			{ id: "dash-status", slot: "top" },
		],
	},
};

export const DEFAULT_ISLAND_PAGE_WIDGETS: PageWidgetsConfig = {
	default: {
		left: [
			{ id: "profile", slot: "top" },
			{ id: "announcement", slot: "top" },
			{ id: "categories", slot: "sticky", collapseAfter: 6 },
		],
		right: [
			{ id: "stats", slot: "top" },
			{ id: "calendar", slot: "top" },
			{ id: "tags", slot: "sticky", collapseAfter: 8 },
		],
	},
	home: {
		left: [
			{ id: "profile", slot: "top" },
			{ id: "announcement", slot: "top" },
			{ id: "music", slot: "top" },
			{ id: "categories", slot: "sticky", collapseAfter: 6 },
		],
		right: [
			{ id: "stats", slot: "top" },
			{ id: "calendar", slot: "top" },
			{ id: "latest-moments", slot: "top", collapseAfter: 3 },
			{ id: "tags", slot: "sticky", collapseAfter: 8 },
		],
	},
	post: {
		left: [
			{ id: "profile", slot: "top" },
			{ id: "categories", slot: "sticky", collapseAfter: 6 },
			{ id: "tags", slot: "sticky", collapseAfter: 8 },
		],
		right: [
			{ id: "toc", slot: "sticky" },
			{ id: "recent-comments", slot: "top", collapseAfter: 4 },
		],
	},
	friends: {
		left: [
			{ id: "friend-stats", slot: "top" },
			{ id: "friend-site-card", slot: "top" },
			{ id: "friend-tags", slot: "sticky" },
		],
		right: [
			{ id: "friend-rules", slot: "top" },
			{ id: "friend-status", slot: "top" },
			{ id: "friend-rss-mini", slot: "sticky" },
		],
	},
	circle: {
		left: [
			{ id: "circle-stats", slot: "top" },
			{ id: "circle-sources", slot: "sticky" },
		],
		right: [
			{ id: "circle-rank", slot: "top" },
			{ id: "circle-unsub", slot: "sticky" },
		],
	},
	music: {
		left: [
			{ id: "music-overview", slot: "top" },
			{ id: "music-playlists", slot: "sticky" },
		],
		right: [
			{ id: "music-categories", slot: "top" },
			{ id: "music-recent", slot: "sticky" },
		],
	},
	skills: {
		left: [
			{ id: "skill-summary", slot: "top" },
			{ id: "skill-levels", slot: "sticky" },
		],
		right: [
			{ id: "skill-categories", slot: "top" },
			{ id: "skill-learning", slot: "top" },
			{ id: "skill-projects", slot: "sticky" },
		],
	},
	dashboard: {
		left: [
			{ id: "dash-status", slot: "top" },
			{ id: "dash-today", slot: "top" },
			{ id: "dash-content", slot: "sticky" },
		],
		right: [
			{ id: "dash-traffic", slot: "top" },
			{ id: "dash-popular", slot: "top", collapseAfter: 5 },
			{ id: "dash-sources", slot: "sticky", collapseAfter: 4 },
		],
	},
};

export function normalizeIslandClockStyle(value:unknown):IslandWidgetClockStyle|undefined{return value==="digital"||value==="analog"||value==="flip"||value==="lcd"?value:undefined;}
type LegacyIslandClock={showHudClock?:unknown;clockStyle?:unknown};
function migrateIslandClock(layout:PageWidgetLayout,legacy:LegacyIslandClock={}):PageWidgetLayout{
 const fallback=layout.clockPlacementVersion===1?'digital' as const:normalizeIslandClockStyle(legacy.clockStyle)||"digital";
 const normalize=(items:PageWidgetItem[])=>items.map(item=>item.id==="island-clock"?{...item,clockStyle:normalizeIslandClockStyle(item.clockStyle)||fallback}:item);
 const left=normalize(layout.left),right=normalize(layout.right);
 if(layout.clockPlacementVersion!==1&&legacy.showHudClock!==false&&![...left,...right].some(x=>x.id==="island-clock"))right.unshift({id:"island-clock",slot:"top",clockStyle:fallback});
 return {...layout,left,right,clockPlacementVersion:1};
}
for(const scope of PAGE_WIDGET_SCOPES)DEFAULT_ISLAND_PAGE_WIDGETS[scope]=migrateIslandClock(DEFAULT_ISLAND_PAGE_WIDGETS[scope]);
export function mergeIslandPageWidgets(raw: unknown,legacy:LegacyIslandClock={}): PageWidgetsConfig {
	const base = clonePageWidgetsConfig(DEFAULT_ISLAND_PAGE_WIDGETS);
	for(const scope of PAGE_WIDGET_SCOPES){const layout=base[scope];base[scope]=migrateIslandClock({...layout,clockPlacementVersion:undefined,left:layout.left.filter(x=>x.id!=="island-clock"),right:layout.right.filter(x=>x.id!=="island-clock")},legacy);}
	if (!raw || typeof raw !== "object") return base;
	const src = raw as Record<string, unknown>;
	for (const scope of PAGE_WIDGET_SCOPES) {
		const entry = src[scope];
		if (!entry || typeof entry !== "object") continue;
		const obj = entry as Record<string, unknown>;
		if (!Array.isArray(obj.left) || !Array.isArray(obj.right)) continue;
		const seen = new Set<string>();
		base[scope] = migrateIslandClock({
			left: sanitizeColumn(scope, obj.left, seen,true),
			right: sanitizeColumn(scope, obj.right, seen,true),
			...(obj.clockPlacementVersion===1?{clockPlacementVersion:1 as const}:{}),
			...(Array.isArray(obj.center)?{center:normalizeIslandCenterItems(obj.center,scope,seen,(entry,id)=>{
				const sanitized=sanitizeColumn(scope,[{...entry,id:canCopyWidget(id)?id:"dash-activity"}],new Set(),true)[0];
				return {...sanitized,id,slot:entry.slot==="sticky"?"sticky":"top"};
			})}:{}),
		},legacy);
	}
	return base;
}

export function clonePageWidgetsConfig(src: PageWidgetsConfig = DEFAULT_PAGE_WIDGETS): PageWidgetsConfig {
	const cloneItem = (item: PageWidgetItem): PageWidgetItem => ({
		...item,
		...(item.cardBg ? { cardBg: cloneWidgetCardBg(item.cardBg) } : {}),
		...(item.visibility ? { visibility: { ...item.visibility } } : {}),
	});
	const out = {} as PageWidgetsConfig;
	for (const scope of PAGE_WIDGET_SCOPES) {
		out[scope] = {
			left: src[scope].left.map(cloneItem),
			right: src[scope].right.map(cloneItem),
			...(src[scope].clockPlacementVersion===1?{clockPlacementVersion:1 as const}:{}),
			...(src[scope].center?{center:src[scope].center.map(item=>({...item,...(item.cardBg?{cardBg:cloneWidgetCardBg(item.cardBg)}:{}),...(item.visibility?{visibility:{...item.visibility}}:{})}))}:{}),
		};
	}
	return out;
}

export interface LegacySidebarWidgetInput {
	type: SidebarWidget["type"];
	enable: boolean;
	column: "primary" | "secondary";
	slot: "top" | "sticky";
	showOnPost: boolean;
	collapseAfter?: number;
}

/** 从旧版 sidebar.widgets 平滑推导出 default/home/post 的页面组件布局 */
export function deriveRegularScopesFromLegacy(
	legacyWidgets: readonly LegacySidebarWidgetInput[],
	side: "left" | "right" = "left",
): Pick<PageWidgetsConfig, "default" | "home" | "post"> {
	const primaryKey = side === "right" ? "right" : "left";
	const secondaryKey = side === "right" ? "left" : "right";

	const build = (forPost: boolean): PageWidgetLayout => {
		const layout: PageWidgetLayout = { left: [], right: [] };
		for (const w of legacyWidgets) {
			if (!w.enable) continue;
			if (w.type === "toc" && !forPost) continue;
			if (forPost && !w.showOnPost) continue;
			const target = w.column === "secondary" ? secondaryKey : primaryKey;
			const item: PageWidgetItem = {
				id: w.type,
				slot: w.slot === "sticky" ? "sticky" : "top",
				...(typeof w.collapseAfter === "number" ? { collapseAfter: w.collapseAfter } : {}),
			};
			layout[target].push(item);
		}
		return layout;
	};

	const nonPost = build(false);
	return {
		default: {
			left: nonPost.left.map((i) => ({ ...i })),
			right: nonPost.right.map((i) => ({ ...i })),
		},
		home: {
			left: nonPost.left.map((i) => ({ ...i })),
			right: nonPost.right.map((i) => ({ ...i })),
		},
		post: build(true),
	};
}

function sanitizeColumn(
	scope: PageWidgetScope,
	raw: unknown,
	seen: Set<string>,
	island=false,
): PageWidgetItem[] {
	if (!Array.isArray(raw)) return [];
	const out: PageWidgetItem[] = [];
	for (const entry of raw) {
		if (!entry || typeof entry !== "object") continue;
		const obj = entry as Record<string, unknown>;
		const id = typeof obj.id === "string" ? obj.id.trim() : "";
		if (!id || seen.has(id) || !isWidgetAllowedOnScope(scope, id,island)) continue;
		seen.add(id);
		const slot = obj.slot === "sticky" ? "sticky" : "top";
		const item: PageWidgetItem = { id, slot };
		if(id==='island-clock'){const clockStyle=normalizeIslandClockStyle(obj.clockStyle);if(clockStyle)item.clockStyle=clockStyle;}
		if (
			((island && canCopyWidget(id)) || id === "categories" || id === "series" || id === "tags" || id === "latest-moments" || id === "recent-comments" || id === "friend-rss-mini" || isAnalyticsRankWidget(id)) &&
			typeof obj.collapseAfter === "number" &&
			Number.isFinite(obj.collapseAfter)
		) {
			item.collapseAfter = Math.max(1, Math.min(50, Math.round(obj.collapseAfter)));
		}
		const cardBg = sanitizeWidgetCardBg(obj.cardBg);
		if (cardBg) {
			item.cardBg = cardBg;
		}
		const visibility = sanitizeWidgetVisibility(obj.visibility);
		if (visibility) {
			item.visibility = visibility;
		}
		if (typeof obj.customTitle === "string" && obj.customTitle.trim()) {
			item.customTitle = obj.customTitle.trim().slice(0, 40);
		}
		if (obj.defaultCollapsed === true) {
			item.defaultCollapsed = true;
		}
		if (obj.surfaceStyle === "glass" || obj.surfaceStyle === "borderless" || obj.surfaceStyle === "flat") {
			item.surfaceStyle = obj.surfaceStyle;
		}
		if (
			obj.chartTooltipMode === "docked" ||
			obj.chartTooltipMode === "floating" ||
			obj.chartTooltipMode === "corner" ||
			obj.chartTooltipMode === "smart"
		) {
			item.chartTooltipMode = obj.chartTooltipMode;
		}
		Object.assign(item,widgetInstanceOptions(obj,id));
		out.push(item);
	}
	return out;
}

export function mergePageWidgets(
	rawPageWidgets: unknown,
	legacyWidgets: readonly LegacySidebarWidgetInput[],
	side: "left" | "right" = "left",
): PageWidgetsConfig {
	const fallback = clonePageWidgetsConfig(DEFAULT_PAGE_WIDGETS);
	const hasRaw = Boolean(rawPageWidgets && typeof rawPageWidgets === "object");
	if (!hasRaw) {
		const derived = deriveRegularScopesFromLegacy(legacyWidgets, side);
		fallback.default = derived.default;
		fallback.home = derived.home;
		fallback.post = derived.post;
		return fallback;
	}
	const src = rawPageWidgets as Record<string, unknown>;
	for (const scope of PAGE_WIDGET_SCOPES) {
		const rawScope = src[scope];
		if (!rawScope || typeof rawScope !== "object") {
			if (scope === "default" || scope === "home" || scope === "post") {
				const derived = deriveRegularScopesFromLegacy(legacyWidgets, side);
				fallback[scope] = derived[scope];
			}
			continue;
		}
		const obj = rawScope as Record<string, unknown>;
		const seen = new Set<string>();
		fallback[scope] = {
			left: sanitizeColumn(scope, obj.left, seen),
			right: sanitizeColumn(scope, obj.right, seen),
		};
	}
	return fallback;
}

export const REGULAR_DEFAULT_PAGES: readonly SidebarPage[] = [
	"notFound",
	"archive",
	"moments",
	"anime",
	"compass",
	"projects",
	"guestbook",
	"timeline",
	"albums",
	"changelog",
	"bills",
	"about",
	"categories",
	"tags",
	"series",
	"rss",
	"atom",
];

/** 根据页面布局返回当前三栏网格是否隐藏空侧栏的附加类名 */
export function wc3GridModifier(layout: PageWidgetLayout): string {
	const hasLeft = layout.left.length > 0;
	const hasRight = layout.right.length > 0;
	if (!hasLeft && !hasRight) return "wc3-no-left wc3-no-right";
	if (!hasLeft) return "wc3-no-left";
	if (!hasRight) return "wc3-no-right";
	return "";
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
export type RepeatedCenterCardId = 'home-post-card' | 'friends-card' | 'circle-article' | 'music-playlist-card';
export type CenterCardInstanceId = `${RepeatedCenterCardId}--${string}`;
export type CenterCardBaseKey = CenterCardId | CenterCardInstanceId;
export type CenterCardBackgroundKey = CenterCardBaseKey | `${CenterCardBaseKey}:dark`;
export type CenterCardBackgrounds = Partial<Record<CenterCardBackgroundKey, WidgetCardBg>>;
export function parseCenterCardInstanceId(value: string): {base:RepeatedCenterCardId; id:CenterCardInstanceId} | undefined {
  const m = /^(home-post-card|friends-card|circle-article|music-playlist-card)--[a-f0-9]{24}$/.exec(value);
  return m ? {base:m[1] as RepeatedCenterCardId,id:value as CenterCardInstanceId} : undefined;
}
export type CenterCardMinHeights=Partial<Record<CenterCardBaseKey,number>>;
export function sanitizeCenterCardMinHeights(raw:unknown):CenterCardMinHeights{
 const result:CenterCardMinHeights={};
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return result;
 for(const [key,value] of Object.entries(raw).slice(0,500)){
  if((CENTER_CARD_CATALOG.some(c=>c.id===key)||!!parseCenterCardInstanceId(key))&&typeof value==="number"&&Number.isFinite(value)&&value>0)result[key as CenterCardBaseKey]=Math.max(80,Math.min(1200,Math.round(value)));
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
  // Only fixed card families and 96-bit instance tokens may enter CSS selectors.
  // Bound persisted instance overrides independently of the tiny type registry.
  let count=0;
  for(const key of Object.keys(source)) {
    const instanceKey=key.endsWith(':dark') ? key.slice(0,-5) : key;
    if(!parseCenterCardInstanceId(instanceKey))continue;
    if(count>=500)break;
    const input=source[key] as WidgetCardBg|undefined;
    const bg=input?.mode==='default'?{mode:'default',...(input.enabled===false?{enabled:false}:{})} as WidgetCardBg:sanitizeWidgetCardBg(input);
    if(bg&&(bg.mode!=='image'||bg.imageUrl)){result[key as CenterCardBackgroundKey]=bg;count++}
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
