import React from "react";
import {
	ArchiveIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	BookmarkIcon,
	BookOpenIcon,
	CalendarDaysIcon,
	CameraIcon,
	CheckCircleIcon,
	ChevronDownIcon,
	ClockIcon,
	CloudSunIcon,
	CodeIcon,
	CoffeeIcon,
	CompassIcon,
	CopyIcon,
	FeatherIcon,
	FilmIcon,
	FishIcon,
	FlagIcon,
	FlowerIcon,
	FolderIcon,
	GiftIcon,
	GlobeIcon,
	GridIcon,
	HeadphonesIcon,
	HeartIcon,
	HomeIcon,
	InfoIcon,
	LeafIcon,
	LinkIcon,
	MapPinIcon,
	MenuIcon,
	MessageCircleIcon,
	MoonStarIcon,
	MusicIcon,
	NotebookIcon,
	PaletteIcon,
	PauseIcon,
	PinIcon,
	PlayIcon,
	PlaylistIcon,
	ReceiptIcon,
	ReplyIcon,
	RssIcon,
	SailboatIcon,
	SearchIcon,
	SendIcon,
	SkipBackIcon,
	SkipForwardIcon,
	SmileIcon,
	SparklesIcon,
	StarfishIcon,
	StarIcon,
	StickyNoteIcon,
	SunIcon,
	SunflowerIcon,
	TagIcon,
	TagsIcon,
	ThumbsUpIcon,
	TreeIcon,
	TrophyIcon,
	TvIcon,
	UsersIcon,
	VinylIcon,
	Volume2Icon,
	WalletIcon,
} from "naive-icons";

export type IslandIconName =
	| "home"
	| "archive"
	| "friends"
	| "circle"
	| "moments"
	| "anime"
	| "music"
	| "compass"
	| "albums"
	| "more"
	| "timeline"
	| "projects"
	| "guestbook"
	| "dashboard"
	| "changelog"
	| "bills"
	| "sponsors"
	| "skills"
	| "about"
	| "github"
	| "rss"
	| "search"
	| "sun"
	| "moon"
	| "palette"
	| "menu"
	| "chevron-down"
	| "pin"
	| "tag"
	| "tags"
	| "folder"
	| "clock"
	| "calendar"
	| "book"
	| "feather"
	| "sailboat"
	| "starfish"
	| "sunflower"
	| "coffee"
	| "leaf"
	| "fish"
	| "flower"
	| "tree"
	| "sticky-note"
	| "sparkle"
	| "star"
	| "heart"
	| "thumbs-up"
	| "comment"
	| "reply"
	| "send"
	| "link"
	| "copy"
	| "check"
	| "arrow-left"
	| "arrow-right"
	| "smile"
	| "bookmark"
	| "notebook"
	| "globe"
	| "cloud-sun"
	| "play"
	| "pause"
	| "skip-back"
	| "skip-forward"
	| "vinyl"
	| "volume"
	| "headphones"
	| "playlist"
	| "code"
	| "trophy"
	| "wallet"
	| "map-pin"
	| "film"
	| "flag";

const ICON_MAP: Record<IslandIconName, React.ComponentType<{ size?: number; className?: string }>> = {
	home: HomeIcon,
	archive: ArchiveIcon,
	friends: UsersIcon,
	circle: RssIcon,
	moments: NotebookIcon,
	anime: TvIcon,
	music: MusicIcon,
	compass: CompassIcon,
	albums: CameraIcon,
	more: GridIcon,
	timeline: ClockIcon,
	projects: CodeIcon,
	guestbook: MessageCircleIcon,
	dashboard: CompassIcon,
	changelog: FlagIcon,
	bills: WalletIcon,
	sponsors: GiftIcon,
	skills: TrophyIcon,
	about: InfoIcon,
	github: GlobeIcon,
	rss: RssIcon,
	search: SearchIcon,
	sun: SunIcon,
	moon: MoonStarIcon,
	palette: PaletteIcon,
	menu: MenuIcon,
	"chevron-down": ChevronDownIcon,
	pin: PinIcon,
	tag: TagIcon,
	tags: TagsIcon,
	folder: FolderIcon,
	clock: ClockIcon,
	calendar: CalendarDaysIcon,
	book: BookOpenIcon,
	feather: FeatherIcon,
	sailboat: SailboatIcon,
	starfish: StarfishIcon,
	sunflower: SunflowerIcon,
	coffee: CoffeeIcon,
	leaf: LeafIcon,
	fish: FishIcon,
	flower: FlowerIcon,
	tree: TreeIcon,
	"sticky-note": StickyNoteIcon,
	sparkle: SparklesIcon,
	star: StarIcon,
	heart: HeartIcon,
	"thumbs-up": ThumbsUpIcon,
	comment: MessageCircleIcon,
	reply: ReplyIcon,
	send: SendIcon,
	link: LinkIcon,
	copy: CopyIcon,
	check: CheckCircleIcon,
	"arrow-left": ArrowLeftIcon,
	"arrow-right": ArrowRightIcon,
	smile: SmileIcon,
	bookmark: BookmarkIcon,
	notebook: NotebookIcon,
	globe: GlobeIcon,
	"cloud-sun": CloudSunIcon,
	play: PlayIcon,
	pause: PauseIcon,
	"skip-back": SkipBackIcon,
	"skip-forward": SkipForwardIcon,
	vinyl: VinylIcon,
	volume: Volume2Icon,
	headphones: HeadphonesIcon,
	playlist: PlaylistIcon,
	code: CodeIcon,
	trophy: TrophyIcon,
	wallet: WalletIcon,
	"map-pin": MapPinIcon,
	film: FilmIcon,
	flag: FlagIcon,
};

export function resolveNavIconName(pageKey?: string, url?: string, name?: string): IslandIconName {
	const k = (pageKey || "").toLowerCase();
	if (k && k in ICON_MAP) return k as IslandIconName;
	const u = (url || "").toLowerCase();
	if (u === "/" || u === "") return "home";
	if (u.includes("/archive")) return "archive";
	if (u.includes("/friends")) return "friends";
	if (u.includes("/circle")) return "circle";
	if (u.includes("/moments")) return "moments";
	if (u.includes("/anime")) return "anime";
	if (u.includes("/music")) return "music";
	if (u.includes("/compass")) return "compass";
	if (u.includes("/albums")) return "albums";
	if (u.includes("/guestbook")) return "guestbook";
	if (u.includes("/dashboard")) return "dashboard";
	if (u.includes("/changelog")) return "changelog";
	if (u.includes("/bills")) return "bills";
	if (u.includes("/sponsors")) return "sponsors";
	if (u.includes("/skills")) return "skills";
	if (u.includes("/timeline")) return "timeline";
	if (u.includes("/projects")) return "projects";
	if (u.includes("/about")) return "about";
	if (u.includes("/rss") || u.includes("/atom")) return "rss";
	if (u.includes("github")) return "github";
	const n = (name || "").toLowerCase();
	if (n.includes("友")) return "friends";
	if (n.includes("动态") || n.includes("日记")) return "moments";
	if (n.includes("更多")) return "more";
	return "leaf";
}

export const IslandIcon: React.FC<{
	name: IslandIconName;
	size?: number;
	className?: string;
}> = ({ name, size = 18, className }) => {
	const Comp = ICON_MAP[name] || LeafIcon;
	return <Comp size={size} className={className} />;
};
