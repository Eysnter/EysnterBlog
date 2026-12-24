import type { SidebarPage, SidebarWidget } from "@/types/sidebarConfig";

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
	| "weather"
	| "quote"
	| "categories"
	| "series"
	| "tags"
	| "stats"
	| "calendar"
	| "toc";

export type DedicatedWidgetId =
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
	| "dash-today";

export type PageWidgetId = UniversalWidgetId | DedicatedWidgetId;

export interface PageWidgetItem {
	id: PageWidgetId;
	slot: "top" | "sticky";
	collapseAfter?: number;
}

export interface PageWidgetLayout {
	left: PageWidgetItem[];
	right: PageWidgetItem[];
}

export type PageWidgetsConfig = Record<PageWidgetScope, PageWidgetLayout>;

export const UNIVERSAL_WIDGET_IDS: readonly UniversalWidgetId[] = [
	"profile",
	"announcement",
	"music",
	"latest-moments",
	"weather",
	"quote",
	"categories",
	"series",
	"tags",
	"stats",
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
	],
};

export function isUniversalWidgetId(id: string): id is UniversalWidgetId {
	return (UNIVERSAL_WIDGET_IDS as readonly string[]).includes(id);
}

export function isWidgetAllowedOnScope(scope: PageWidgetScope, id: string): id is PageWidgetId {
	if (id === "toc") return scope === "post";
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
		left: [
			{ id: "profile", slot: "top" },
			{ id: "dash-status", slot: "top" },
		],
		right: [
			{ id: "dash-content", slot: "top" },
			{ id: "dash-today", slot: "top" },
		],
	},
};

export function clonePageWidgetsConfig(src: PageWidgetsConfig = DEFAULT_PAGE_WIDGETS): PageWidgetsConfig {
	const out = {} as PageWidgetsConfig;
	for (const scope of PAGE_WIDGET_SCOPES) {
		out[scope] = {
			left: src[scope].left.map((item) => ({ ...item })),
			right: src[scope].right.map((item) => ({ ...item })),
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
): PageWidgetItem[] {
	if (!Array.isArray(raw)) return [];
	const out: PageWidgetItem[] = [];
	for (const entry of raw) {
		if (!entry || typeof entry !== "object") continue;
		const obj = entry as Record<string, unknown>;
		const id = typeof obj.id === "string" ? obj.id.trim() : "";
		if (!id || seen.has(id) || !isWidgetAllowedOnScope(scope, id)) continue;
		seen.add(id);
		const slot = obj.slot === "sticky" ? "sticky" : "top";
		const item: PageWidgetItem = { id, slot };
		if (
			(id === "categories" || id === "series" || id === "tags" || id === "latest-moments") &&
			typeof obj.collapseAfter === "number" &&
			Number.isFinite(obj.collapseAfter)
		) {
			item.collapseAfter = Math.max(1, Math.min(50, Math.round(obj.collapseAfter)));
		}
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
	"devices",
	"games",
	"timeline",
	"albums",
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
