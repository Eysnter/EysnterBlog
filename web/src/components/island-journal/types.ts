import type { PageWidgetId, PageWidgetItem } from "@utils/page-widgets";

export interface IslandNavItem {
	name: string;
	url?: string;
	pageKey?: string;
	external?: boolean;
	children?: IslandNavItem[];
}

export interface IslandPostSummary {
	id: number;
	slug: string;
	url: string;
	title: string;
	description: string;
	published: string;
	updated?: string;
	category: string;
	tags: string[];
	pinned: boolean;
	image: string;
	words: number;
	views?: number;
}

export interface IslandProfileInfo {
	cardStyle?: import("@utils/appearance").ProfileCardStyle;
	siteName: string;
	bio: string;
	avatar: string;
	announcement: string;
	socialLinks: { name: string; url: string; icon: string }[];
	siteStartDate: string;
	greetingSignature?: string;
}

export interface IslandSiteStats {
	posts: number;
	words: number;
	tags: number;
	categories: number;
	days: number;
}

export interface IslandRecentComment {
	id: number;
	nickname: string;
	avatar?: string;
	content: string;
	page_key: string;
	page_title?: string;
	created_at: string;
}

export interface IslandMusicTrack {
	id: number | string;
	title: string;
	artist: string;
	album?: string;
	cover?: string;
	url: string;
	pageUrl?: string;
	duration?: number;
	category?: string;
	play_count?: number;
	is_favorite?: boolean;
	playlistTitle?: string;
}

export interface IslandMomentBrief {
	id: string | number;
	date: string;
	text: string;
}

export interface IslandSeriesItem {
	name: string;
	slug: string;
	count: number;
}

export interface IslandCustomWidget {
	id: string;
	name: string;
	kind: "markdown" | "poster" | "links" | "countdown";
	content: string;
	imageUrl?: string;
	targetDate?: string;
	linkUrl?: string;
	linkText?: string;
}

export type IslandWidgetPlacement = Omit<PageWidgetItem, "id"> & {
	id: PageWidgetId | "island-clock";
};

export interface IslandRankRow {
	name: string;
	count: number;
	href?: string;
}

export interface IslandDedicatedData {
	siteUrl: string;
	siteRss: string;
	friends?: {
		total: number;
		recommended: number;
		subscribed: number;
		healthy: number;
		tags: { name: string; count: number }[];
		recentArticles: { title: string; link: string; author: string; published: string; avatar?: string }[];
	};
	circle?: {
		totalArticles: number;
		subscribedFriends: number;
		recentWeekArticles: number;
		totalFriends: number;
		lastSyncAt?: string | null;
		sources: { id?: number; name: string; avatar?: string; count: number; latest?: string }[];
		unsubscribed: string[];
		dailyCounts?: { label: string; count: number }[];
	};
	music?: {
		playlistCount: number;
		trackCount: number;
		favoriteCount: number;
		totalDurationSec: number;
		categories: { name: string; count: number }[];
		playlists: { id: string; title: string; cover?: string; count: number }[];
		recentTracks: IslandMusicTrack[];
	};
	skills?: {
		total: number;
		totalDays: number;
		avgYears: string;
		projectCount: number;
		levels: { label: string; count: number; pct: number }[];
		categories: { name: string; count: number }[];
		topLearning: { id: number; name: string; days: number; level?: string }[];
		projects: { name: string; desc: string; url?: string }[];
	};
	analytics?: {
		isDemo?: boolean;
		hasReport?: boolean;
		stateKind?: "ready" | "demo" | "disabled" | "unavailable" | "preview";
		days?: number;
		online: number | null;
		todayPv: number;
		todayUv: number;
		yesterdayPv: number;
		yesterdayUv: number;
		rangePv: number;
		rangeUv: number;
		previousPv?: number;
		previousUv?: number;
		allTimePv: number;
		allTimeUv: number;
		averageDuration?: number;
		bounceRate?: number | null;
		geoAvailable?: boolean;
		diaryCount: number;
		albumCount: number;
		photoCount: number;
		trend?: { date: string; pageviews: number; visitors: number }[];
		activity?: { day: number; hour: number; count: number }[];
		contentActivity?: string[];
		popular: IslandRankRow[];
		sources: IslandRankRow[];
		devices: IslandRankRow[];
		browsers: IslandRankRow[];
		regions: IslandRankRow[];
		monthlyRhythm: { month: string; count: number }[];
		recentPosts: { title: string; url: string; published: string }[];
	};
}

export interface IslandSidebarData {
	language?: import("./island-locale").IslandLanguage;
	profile: IslandProfileInfo;
	stats: IslandSiteStats;
	categories: { name: string; count: number; url: string }[];
	tags: { name: string; count: number; url: string }[];
	series: IslandSeriesItem[];
	calendarEvents: { title: string; date: string; url: string }[];
	recentComments: IslandRecentComment[];
	latestMoments: IslandMomentBrief[];
	musicTracks: IslandMusicTrack[];
	customWidgets: IslandCustomWidget[];
	leftWidgets: IslandWidgetPlacement[];
	rightWidgets: IslandWidgetPlacement[];
	dedicated?: IslandDedicatedData;
	clockStyle?: import("@utils/appearance").IslandClockStyle;
	chartTooltipMode?: "docked" | "floating" | "corner" | "smart";
}
