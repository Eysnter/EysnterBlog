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

export interface IslandWidgetPlacement {
	id: string;
	slot?: "top" | "sticky";
	customTitle?: string;
	collapseAfter?: number;
}

export interface IslandSidebarData {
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
}
