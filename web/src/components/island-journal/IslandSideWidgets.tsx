import React, { useEffect, useMemo, useRef, useState } from "react";
import {
	Avatar,
	Button,
	Calendar,
	Card,
	CountUp,
	NoData,
	Progress,
	Tag,
	Time,
	type CalendarColor,
	type CalendarEvent,
	type TagColor,
} from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { IslandCustomWidget, IslandMusicTrack, IslandSidebarData, IslandWidgetPlacement } from "./types";

const NOOK_TAG_COLORS: TagColor[] = [
	"app-teal",
	"app-pink",
	"app-yellow",
	"app-green",
	"app-blue",
	"app-orange",
	"purple",
	"warm-peach-pink",
	"brown",
];

const CALENDAR_COLORS: CalendarColor[] = ["teal", "amber", "coral", "green", "purple"];

const ISLAND_QUOTES = [
	{ text: "独学而无友，则孤陋而寡闻。", from: "《礼记·学记》" },
	{ text: "把每一件平凡的小事写进手账，日子就会发亮。", from: "海岛手账笔记" },
	{ text: "山高路远，但见风光无限；码字不止，自有回响。", from: "旅人随笔" },
	{ text: "保持热爱，奔赴下一场山海与晨雾。", from: "岛屿晴雨表" },
	{ text: "慢慢写，认真看，世界总会在纸页间温柔展开。", from: "手账序言" },
	{ text: "愿你在代码的逻辑里，也能听见海风与蝉鸣。", from: "Eysnter Island" },
];

export interface IslandHeading {
	depth: number;
	slug: string;
	text: string;
}

interface IslandSideWidgetsProps {
	side: "left" | "right";
	data: IslandSidebarData;
	headings?: IslandHeading[];
	isPostPage?: boolean;
	showHudClock?: boolean;
	collapseEmptySidebars?: boolean;
	isPreview?: boolean;
}

const MiniMusicWidget: React.FC<{ tracks: IslandMusicTrack[]; title?: string }> = ({ tracks, title }) => {
	const [index, setIndex] = useState(0);
	const [playing, setPlaying] = useState(false);
	const audioRef = useRef<HTMLAudioElement | null>(null);

	const current = tracks[index] || null;

	const togglePlay = () => {
		const el = audioRef.current;
		if (!el || !current?.url) return;
		if (playing) {
			el.pause();
			setPlaying(false);
		} else {
			el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
		}
	};

	const switchTrack = (dir: -1 | 1) => {
		if (tracks.length <= 1) return;
		const nextIdx = (index + dir + tracks.length) % tracks.length;
		setIndex(nextIdx);
		setPlaying(false);
		setTimeout(() => {
			const el = audioRef.current;
			if (el) {
				el.load();
				el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
			}
		}, 40);
	};

	return (
		<Card pattern="app-orange" className="ij-widget-card">
			<div className="ij-widget-head">
				<span className="ij-widget-head-title">
					<IslandIcon name="vinyl" size={18} />
					<span>{title || "海岛随身听"}</span>
				</span>
				<a href="/music/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
					音乐馆
				</a>
			</div>
			{!current ? (
				<NoData variant="simple" size="small" title="音乐馆暂无曲目" />
			) : (
				<div style={{ display: "grid", gap: 10 }}>
					<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
						<div
							style={{
								width: 48,
								height: 48,
								borderRadius: "50%",
								overflow: "hidden",
								border: "2.5px solid var(--ij-paper)",
								boxShadow: "var(--ij-shadow-card)",
								flexShrink: 0,
								background: "var(--ij-paper-deep)",
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								animation: playing ? "ij-spin 8s linear infinite" : "none",
							}}
						>
							{current.cover ? (
								<img
									src={current.cover}
									alt={current.title}
									referrerPolicy="no-referrer"
									style={{ width: "100%", height: "100%", objectFit: "cover" }}
								/>
							) : (
								<IslandIcon name="music" size={22} />
							)}
						</div>
						<div style={{ minWidth: 0, flex: 1 }}>
							<div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
								{current.title}
							</div>
							<div style={{ fontSize: 12, color: "var(--ij-ink-soft)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
								{current.artist || "未知歌手"}
							</div>
						</div>
					</div>
					<audio
						ref={audioRef}
						src={current.url}
						preload="none"
						onEnded={() => switchTrack(1)}
						onPause={() => setPlaying(false)}
						onPlay={() => setPlaying(true)}
					/>
					<div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
						<button type="button" className="ij-icon-pill" style={{ height: 32, minWidth: 32 }} onClick={() => switchTrack(-1)} aria-label="上一曲">
							<IslandIcon name="skip-back" size={15} />
						</button>
						<Button type="primary" size="small" onClick={togglePlay} icon={<IslandIcon name={playing ? "pause" : "play"} size={15} />}>
							{playing ? "暂停" : "播放"}
						</Button>
						<button type="button" className="ij-icon-pill" style={{ height: 32, minWidth: 32 }} onClick={() => switchTrack(1)} aria-label="下一曲">
							<IslandIcon name="skip-forward" size={15} />
						</button>
					</div>
				</div>
			)}
		</Card>
	);
};

const WeatherWidget: React.FC<{ title?: string }> = ({ title }) => {
	const [weather, setWeather] = useState<{ temp: string; desc: string; city: string } | null>(null);

	useEffect(() => {
		let cancelled = false;
		fetch("https://wttr.in/?format=j1", { signal: AbortSignal.timeout(3500) })
			.then((r) => (r.ok ? r.json() : null))
			.then((d) => {
				if (cancelled || !d?.current_condition?.[0]) return;
				const cur = d.current_condition[0];
				const area = d.nearest_area?.[0]?.areaName?.[0]?.value || "海岛晴空";
				setWeather({
					temp: `${cur.temp_C}°C`,
					desc: cur.lang_zh?.[0]?.value || cur.weatherDesc?.[0]?.value || "晴朗微风",
					city: area,
				});
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, []);

	return (
		<Card pattern="app-blue" className="ij-widget-card">
			<div className="ij-widget-head">
				<span className="ij-widget-head-title">
					<IslandIcon name="cloud-sun" size={18} />
					<span>{title || "岛屿晴雨表"}</span>
				</span>
				<Tag size="small" variant="soft" color="app-blue">
					{weather ? weather.city : "暖晴"}
				</Tag>
			</div>
			<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
				<div>
					<div style={{ fontSize: 24, fontWeight: 900, color: "var(--ij-ink-strong)", lineHeight: 1.2 }}>
						{weather ? weather.temp : "22°C"}
					</div>
					<div style={{ fontSize: 12.5, color: "var(--ij-ink-soft)", marginTop: 2 }}>
						{weather ? weather.desc : "微风轻拂 · 适宜写字看书"}
					</div>
				</div>
				<IslandIcon name="cloud-sun" size={38} />
			</div>
		</Card>
	);
};

const QuoteWidget: React.FC<{ title?: string }> = ({ title }) => {
	const [idx, setIdx] = useState(0);
	const current = ISLAND_QUOTES[idx % ISLAND_QUOTES.length];
	return (
		<Card type="dashed" className="ij-widget-card">
			<div className="ij-widget-head">
				<span className="ij-widget-head-title">
					<IslandIcon name="feather" size={17} />
					<span>{title || "今日一言"}</span>
				</span>
				<button
					type="button"
					onClick={() => setIdx((p) => (p + 1) % ISLAND_QUOTES.length)}
					style={{ border: "none", background: "transparent", cursor: "pointer", font: "inherit", fontSize: 12, color: "var(--ij-mint)", fontWeight: 800 }}
				>
					换一句
				</button>
			</div>
			<p style={{ margin: "0 0 8px", fontSize: 13.5, lineHeight: 1.7, color: "var(--ij-ink)" }}>
				“{current.text}”
			</p>
			<div style={{ textAlign: "right", fontSize: 11.5, color: "var(--ij-ink-soft)", fontWeight: 700 }}>
				— {current.from}
			</div>
		</Card>
	);
};

const TimeProgressWidget: React.FC<{ title?: string; mounted: boolean }> = ({ title, mounted }) => {
	const progress = useMemo(() => {
		if (!mounted) return { day: 50, week: 50, month: 50, year: 50 };
		const now = new Date();
		const dayPct = Math.round(((now.getHours() * 60 + now.getMinutes()) / 1440) * 100);
		const dow = (now.getDay() + 6) % 7;
		const weekPct = Math.round(((dow + now.getHours() / 24) / 7) * 100);
		const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
		const monthPct = Math.round((now.getDate() / daysInMonth) * 100);
		const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
		const endOfYear = new Date(now.getFullYear() + 1, 0, 1).getTime();
		const yearPct = Math.round(((now.getTime() - startOfYear) / (endOfYear - startOfYear)) * 100);
		return { day: dayPct, week: weekPct, month: monthPct, year: yearPct };
	}, [mounted]);

	return (
		<Card pattern="app-yellow" className="ij-widget-card">
			<div className="ij-widget-head">
				<span className="ij-widget-head-title">
					<IslandIcon name="clock" size={18} />
					<span>{title || "时光沙漏进度"}</span>
				</span>
			</div>
			<div style={{ display: "grid", gap: 9 }}>
				{[
					{ label: "今日已过", pct: progress.day, tone: "mint" as const },
					{ label: "本周进度", pct: progress.week, tone: "yellow" as const },
					{ label: "本月进度", pct: progress.month, tone: "pink" as const },
					{ label: "今年进度", pct: progress.year, tone: "green" as const },
				].map((row) => (
					<div key={row.label} style={{ display: "grid", gap: 3 }}>
						<div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, fontWeight: 700, color: "var(--ij-ink-soft)" }}>
							<span>{row.label}</span>
							<span>{row.pct}%</span>
						</div>
						<Progress percent={row.pct} size="small" tone={row.tone} showInfo={false} />
					</div>
				))}
			</div>
		</Card>
	);
};

const CustomWidgetCard: React.FC<{ def: IslandCustomWidget; customTitle?: string; mounted: boolean }> = ({
	def,
	customTitle,
	mounted,
}) => {
	const daysLeft = useMemo(() => {
		if (!mounted || def.kind !== "countdown" || !def.targetDate) return null;
		const diff = Date.parse(`${def.targetDate}T00:00:00`) - Date.now();
		if (!Number.isFinite(diff)) return null;
		return Math.ceil(diff / 86400000);
	}, [mounted, def]);

	return (
		<Card pattern="default" className="ij-widget-card">
			<div className="ij-widget-head">
				<span className="ij-widget-head-title">
					<IslandIcon name="sparkle" size={17} />
					<span>{customTitle || def.name}</span>
				</span>
			</div>
			{def.kind === "poster" && def.imageUrl && (
				<div className="ij-polaroid" style={{ marginBottom: 10 }}>
					<img
						src={def.imageUrl}
						alt={def.name}
						referrerPolicy="no-referrer"
						style={{ width: "100%", borderRadius: 10, display: "block" }}
					/>
				</div>
			)}
			{def.kind === "countdown" && daysLeft !== null && (
				<div style={{ textAlign: "center", marginBottom: 8 }}>
					<CountUp end={Math.abs(daysLeft)} isCounting={true} duration={1} variant="island" size="middle" suffix="天" />
					<div className="ij-stat-label">
						{daysLeft >= 0 ? `距离 ${def.targetDate}` : `已过 ${def.targetDate}`}
					</div>
				</div>
			)}
			{def.content && (
				<div style={{ fontSize: 13, lineHeight: 1.7, color: "var(--ij-ink)", whiteSpace: "pre-line" }}>
					{def.content}
				</div>
			)}
			{def.linkUrl && (
				<div style={{ marginTop: 10 }}>
					<a href={def.linkUrl} target="_blank" rel="noopener noreferrer">
						<Button size="small" type="default">
							{def.linkText || "前往查看"}
						</Button>
					</a>
				</div>
			)}
		</Card>
	);
};

export const IslandSideWidgets: React.FC<IslandSideWidgetsProps> = ({
	side,
	data,
	headings = [],
	isPostPage = false,
	showHudClock = true,
	collapseEmptySidebars = false,
	isPreview = false,
}) => {
	const [selectedDate, setSelectedDate] = useState<string>("");
	const [mounted, setMounted] = useState(false);
	const [activeSlug, setActiveSlug] = useState<string>(headings[0]?.slug || "");

	useEffect(() => {
		setMounted(true);
	}, []);

	useEffect(() => {
		if (!isPostPage || headings.length === 0) return;
		const targets = headings
			.filter((h) => h.depth >= 1 && h.depth <= 3)
			.map((h) => document.getElementById(h.slug))
			.filter((el): el is HTMLElement => Boolean(el));
		if (targets.length === 0) return;

		const observer = new IntersectionObserver(
			(entries) => {
				const visible = entries
					.filter((e) => e.isIntersecting)
					.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
				if (visible.length > 0 && visible[0].target.id) {
					setActiveSlug(visible[0].target.id);
				}
			},
			{ rootMargin: "-90px 0px -65% 0px", threshold: [0, 1] },
		);
		targets.forEach((el) => observer.observe(el));
		return () => observer.disconnect();
	}, [isPostPage, headings]);

	const calendarEvents = useMemo<CalendarEvent[]>(() => {
		return data.calendarEvents.map((ev, idx) => ({
			title: ev.title,
			start: ev.date,
			color: CALENDAR_COLORS[idx % CALENDAR_COLORS.length],
			showTime: false,
		}));
	}, [data.calendarEvents]);

	const postsOnSelectedDate = useMemo(() => {
		if (!selectedDate) return [];
		return data.calendarEvents.filter((ev) => ev.date === selectedDate);
	}, [selectedDate, data.calendarEvents]);

	const customMap = useMemo(() => {
		const m = new Map<string, IslandCustomWidget>();
		for (const cw of data.customWidgets || []) m.set(cw.id, cw);
		return m;
	}, [data.customWidgets]);

	const configuredList: IslandWidgetPlacement[] = side === "left" ? data.leftWidgets : data.rightWidgets;

	// Build final deduplicated render list respecting Admin page widgets while keeping Island defaults rich
	const renderList = useMemo<IslandWidgetPlacement[]>(() => {
		const seen = new Set<string>();
		const out: IslandWidgetPlacement[] = [];
		const pushUnique = (item: IslandWidgetPlacement) => {
			if (seen.has(item.id)) return;
			seen.add(item.id);
			out.push(item);
		};

		if (side === "right" && isPostPage && headings.length > 0) {
			pushUnique({ id: "toc", slot: "sticky" });
		}
		if (side === "right" && showHudClock) {
			pushUnique({ id: "island-clock", slot: "top" });
		}

		for (const item of configuredList || []) {
			// Skip page-specific dedicated widgets that live inside the main Island views
			if (
				item.id.startsWith("friend-") ||
				item.id.startsWith("circle-") ||
				item.id.startsWith("music-") ||
				item.id.startsWith("skill-") ||
				item.id.startsWith("dash-")
			) {
				continue;
			}
			pushUnique(item);
		}

		// Graceful defaults if a column was left empty (unless Admin chose to collapse empty sidebars)
		if (!collapseEmptySidebars && out.length === 0 && side === "left") {
			pushUnique({ id: "profile" });
			if (data.profile.announcement) pushUnique({ id: "announcement" });
			if (data.categories.length > 0) pushUnique({ id: "categories" });
		}
		if (!collapseEmptySidebars && out.length <= (showHudClock ? 1 : 0) && side === "right") {
			pushUnique({ id: "stats" });
			if (!isPostPage) pushUnique({ id: "calendar" });
			if (data.tags.length > 0) pushUnique({ id: "tags" });
		}
		return out;
	}, [configuredList, side, isPostPage, headings.length, showHudClock, collapseEmptySidebars, data.profile.announcement, data.categories.length, data.tags.length]);

	const renderWidget = (w: IslandWidgetPlacement) => {
		const id = w.id;
		const title = w.customTitle;

		if (id.startsWith("custom:")) {
			const def = customMap.get(id);
			if (!def) return null;
			return <CustomWidgetCard key={id} def={def} customTitle={title} mounted={mounted} />;
		}

		switch (id) {
			case "profile":
				return (
					<div key={id} className="ij-tape-wrap">
						<span className="ij-washi-tape" aria-hidden="true" />
						<Card pattern="default" className="ij-widget-card">
							<div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", paddingTop: 6 }}>
								<div
									className="ij-polaroid"
									style={{ width: 98, height: 98, padding: 6, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}
								>
									<Avatar size={82} src={data.profile.avatar || undefined} alt={data.profile.siteName}>
										{data.profile.siteName.slice(0, 1)}
									</Avatar>
								</div>
								<div style={{ fontSize: 17, fontWeight: 800, color: "var(--ij-ink-strong)", marginBottom: 4 }}>
									{data.profile.siteName}
								</div>
								<p style={{ margin: "0 0 12px", fontSize: 12.5, color: "var(--ij-ink-soft)", lineHeight: 1.6 }}>
									{data.profile.bio}
								</p>
								<div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
									<Tag size="small" variant="soft" color="app-teal">
										{data.stats.posts} 篇手账
									</Tag>
									<Tag size="small" variant="soft" color="app-yellow">
										运行 {data.stats.days} 天
									</Tag>
								</div>
								{data.profile.socialLinks.length > 0 && (
									<div className="ij-social-row">
										{data.profile.socialLinks.slice(0, 4).map((s) => (
											<a
												key={s.name + s.url}
												href={s.url}
												target="_blank"
												rel="noopener noreferrer"
												className="ij-social-btn"
											>
												{s.name}
											</a>
										))}
									</div>
								)}
							</div>
						</Card>
					</div>
				);

			case "announcement":
				if (!data.profile.announcement) return null;
				return (
					<div key={id} className="ij-tape-wrap">
						<span className="ij-washi-tape ij-washi-tape--amber" aria-hidden="true" />
						<Card type="dashed" className="ij-widget-card">
							<div className="ij-widget-head">
								<span className="ij-widget-head-title">
									<IslandIcon name="sticky-note" size={18} />
									<span>{title || "海岛公告贴士"}</span>
								</span>
							</div>
							<div style={{ fontSize: 13, lineHeight: 1.75, color: "var(--ij-ink)", whiteSpace: "pre-line" }}>
								{data.profile.announcement}
							</div>
						</Card>
					</div>
				);

			case "music":
				return <MiniMusicWidget key={id} tracks={data.musicTracks || []} title={title} />;

			case "weather":
				return <WeatherWidget key={id} title={title} />;

			case "quote":
				return <QuoteWidget key={id} title={title} />;

			case "time-progress":
				return <TimeProgressWidget key={id} title={title} mounted={mounted} />;

			case "greeting-card": {
				const hour = mounted ? new Date().getHours() : 12;
				const greet =
					hour < 6 ? "夜深了，早点休息" : hour < 12 ? "早安，海风正轻" : hour < 18 ? "午安，喝杯热茶" : "晚安，岛屿灯火已亮";
				return (
					<Card key={id} pattern="app-pink" className="ij-widget-card">
						<div className="ij-widget-head">
							<span className="ij-widget-head-title">
								<IslandIcon name="sunflower" size={18} />
								<span>{title || greet}</span>
							</span>
						</div>
						<p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, color: "var(--ij-ink)" }}>
							{data.profile.greetingSignature || data.profile.bio}
						</p>
					</Card>
				);
			}

			case "island-clock":
				return (
					<Card key={id} pattern="app-teal" className="ij-widget-card">
						<div className="ij-widget-head" style={{ marginBottom: 8 }}>
							<span className="ij-widget-head-title">
								<IslandIcon name="clock" size={18} />
								<span>岛屿时刻</span>
							</span>
							<Tag size="small" variant="soft" color="app-teal">
								LIVE
							</Tag>
						</div>
						<div style={{ display: "flex", justifyContent: "center", minHeight: 112, alignItems: "center" }}>
							{mounted ? (
								<Time variant="game" locale="zh-cn" />
							) : isPreview ? (
								<div style={{ textAlign: "center", display: "grid", gap: 4 }}>
									<div style={{ fontSize: 28, fontWeight: 900, color: "var(--ij-ink-strong)", letterSpacing: "0.04em" }}>14:30</div>
									<div style={{ fontSize: 12, fontWeight: 700, color: "var(--ij-ink-soft)" }}>海岛实时手账时刻</div>
								</div>
							) : (
								<span style={{ fontSize: 13, color: "var(--ij-ink-soft)" }}>岛屿报时同步中...</span>
							)}
						</div>
					</Card>
				);

			case "toc":
				if (!isPostPage || headings.length === 0) return null;
				return (
					<div key={id} className="ij-tape-wrap">
						<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
						<Card pattern="app-yellow" className="ij-widget-card">
							<div className="ij-widget-head">
								<span className="ij-widget-head-title">
									<IslandIcon name="bookmark" size={18} />
									<span>{title || "本文目录索引"}</span>
								</span>
							</div>
							<nav aria-label="文章目录" style={{ display: "grid", gap: 4, maxHeight: 300, overflowY: "auto" }}>
								{headings
									.filter((h) => h.depth >= 1 && h.depth <= 3)
									.map((h) => (
										<a
											key={h.slug}
											href={`#${h.slug}`}
											className={`ij-toc-link${activeSlug === h.slug ? " is-active" : ""}`}
											style={{
												paddingLeft: `${(h.depth - 1) * 12 + 10}px`,
												fontSize: h.depth === 2 ? 13 : 12.2,
												fontWeight: activeSlug === h.slug ? 800 : h.depth <= 2 ? 700 : 600,
											}}
										>
											{h.text.replace(/#+\s*$/, "").trim()}
										</a>
									))}
							</nav>
						</Card>
					</div>
				);

			case "categories":
				if (data.categories.length === 0) return null;
				return (
					<Card key={id} pattern="app-green" className="ij-widget-card">
						<div className="ij-widget-head">
							<span className="ij-widget-head-title">
								<IslandIcon name="folder" size={18} />
								<span>{title || "手账分类夹"}</span>
							</span>
							<a href="/categories/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
								全部
							</a>
						</div>
						<div className="ij-cat-list">
							{data.categories.slice(0, w.collapseAfter || 7).map((cat) => (
								<a key={cat.name} href={cat.url} className="ij-cat-item">
									<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
										{cat.name}
									</span>
									<Tag size="small" variant="soft" color="app-green">
										{cat.count}
									</Tag>
								</a>
							))}
						</div>
					</Card>
				);

			case "series":
				if (!data.series || data.series.length === 0) return null;
				return (
					<Card key={id} pattern="purple" className="ij-widget-card">
						<div className="ij-widget-head">
							<span className="ij-widget-head-title">
								<IslandIcon name="book" size={18} />
								<span>{title || "专栏合集"}</span>
							</span>
							<a href="/series/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
								全部
							</a>
						</div>
						<div className="ij-cat-list">
							{data.series.slice(0, w.collapseAfter || 5).map((s) => (
								<a key={s.slug} href={`/series/${s.slug}/`} className="ij-cat-item">
									<span>{s.name}</span>
									<Tag size="small" variant="soft" color="purple">
										{s.count}
									</Tag>
								</a>
							))}
						</div>
					</Card>
				);

			case "tags":
				if (data.tags.length === 0) return null;
				return (
					<Card key={id} pattern="app-pink" className="ij-widget-card">
						<div className="ij-widget-head">
							<span className="ij-widget-head-title">
								<IslandIcon name="tags" size={18} />
								<span>{title || "贴纸标签墙"}</span>
							</span>
							<a href="/tags/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
								全部
							</a>
						</div>
						<div className="ij-tag-cloud">
							{data.tags.slice(0, Math.max(12, (w.collapseAfter || 6) * 2)).map((tag, idx) => (
								<a key={tag.name} href={tag.url}>
									<Tag size="small" variant="soft" color={NOOK_TAG_COLORS[idx % NOOK_TAG_COLORS.length]}>
										#{tag.name} ({tag.count})
									</Tag>
								</a>
							))}
						</div>
					</Card>
				);

			case "stats":
			case "visit-stats":
				return (
					<Card key={id} pattern="app-yellow" className="ij-widget-card">
						<div className="ij-widget-head">
							<span className="ij-widget-head-title">
								<IslandIcon name="sunflower" size={18} />
								<span>{title || "海岛日志统计"}</span>
							</span>
							<a href="/dashboard/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
								仪表盘
							</a>
						</div>
						<div className="ij-stat-grid">
							<div className="ij-stat-tile">
								<CountUp end={data.stats.posts} isCounting={true} duration={1.1} variant="island" size="small" />
								<div className="ij-stat-label">公开文章</div>
							</div>
							<div className="ij-stat-tile">
								<CountUp end={data.stats.days} isCounting={true} duration={1.2} variant="island" size="small" />
								<div className="ij-stat-label">航行天数</div>
							</div>
							<div className="ij-stat-tile">
								<CountUp
									end={Math.max(1, Math.round(data.stats.words / 1000))}
									isCounting={true}
									duration={1.3}
									variant="island"
									size="small"
									suffix="k"
								/>
								<div className="ij-stat-label">累计字数</div>
							</div>
							<div className="ij-stat-tile">
								<CountUp end={data.stats.tags} isCounting={true} duration={1.1} variant="island" size="small" />
								<div className="ij-stat-label">手账标签</div>
							</div>
						</div>
					</Card>
				);

			case "calendar":
				return (
					<Card key={id} pattern="default" className="ij-widget-card ij-compact-calendar">
						<div className="ij-widget-head">
							<span className="ij-widget-head-title">
								<IslandIcon name="calendar" size={18} />
								<span>{title || "创作日历"}</span>
							</span>
						</div>
						{mounted ? (
							<Calendar
								events={calendarEvents}
								showEventTime={false}
								onChange={(date) => setSelectedDate(date)}
								aria-label="博客创作日历"
							/>
						) : isPreview ? (
							<div style={{ display: "grid", gap: 6, padding: "8px 4px", fontSize: 12.5, color: "var(--ij-ink-soft)" }}>
								<div style={{ fontWeight: 800, color: "var(--ij-ink-strong)" }}>近期创作记录 ({data.calendarEvents.length} 篇)</div>
								{data.calendarEvents.slice(0, 3).map((ev) => (
									<div key={ev.url} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
										<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ev.title}</span>
										<span style={{ flexShrink: 0 }}>{ev.date}</span>
									</div>
								))}
							</div>
						) : (
							<div style={{ minHeight: 220 }} />
						)}
						{selectedDate && (
							<div style={{ marginTop: 10, paddingTop: 10, borderTop: "1.5px dashed var(--ij-border)", fontSize: 12 }}>
								<div style={{ fontWeight: 800, marginBottom: 4, color: "var(--ij-ink-strong)" }}>
									{selectedDate} 的记录
								</div>
								{postsOnSelectedDate.length === 0 ? (
									<div style={{ color: "var(--ij-ink-soft)" }}>这一天没有发布文章，适合写点新日记。</div>
								) : (
									<div style={{ display: "grid", gap: 4 }}>
										{postsOnSelectedDate.map((p) => (
											<a key={p.url} href={p.url} style={{ color: "var(--ij-mint)", fontWeight: 700, textDecoration: "underline" }}>
												{p.title}
											</a>
										))}
									</div>
								)}
							</div>
						)}
					</Card>
				);

			case "latest-moments":
				return (
					<Card key={id} pattern="app-pink" className="ij-widget-card">
						<div className="ij-widget-head">
							<span className="ij-widget-head-title">
								<IslandIcon name="notebook" size={18} />
								<span>{title || "最新岛屿日记"}</span>
							</span>
							<a href="/moments/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
								全部
							</a>
						</div>
						{data.latestMoments.length === 0 ? (
							<NoData variant="simple" size="small" title="暂无日记" />
						) : (
							<div style={{ display: "grid", gap: 8 }}>
								{data.latestMoments.slice(0, 3).map((m) => (
									<a
										key={m.id}
										href="/moments/"
										style={{
											display: "grid",
											gap: 3,
											padding: "8px 10px",
											borderRadius: 14,
											background: "color-mix(in srgb, var(--ij-paper) 82%, transparent)",
											border: "1px solid var(--ij-border)",
										}}
									>
										<span style={{ fontSize: 11, fontWeight: 700, color: "var(--ij-mint)" }}>{m.date}</span>
										<span style={{ fontSize: 12.5, color: "var(--ij-ink)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
											{m.text}
										</span>
									</a>
								))}
							</div>
						)}
					</Card>
				);

			case "recent-comments":
				return (
					<Card key={id} pattern="app-blue" className="ij-widget-card">
						<div className="ij-widget-head">
							<span className="ij-widget-head-title">
								<IslandIcon name="comment" size={18} />
								<span>{title || "岛民近来留言"}</span>
							</span>
							<a href="/guestbook/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
								留言板
							</a>
						</div>
						{data.recentComments.length === 0 ? (
							<NoData variant="simple" size="small" title="还没有新留言" />
						) : (
							<div style={{ display: "grid", gap: 8 }}>
								{data.recentComments.slice(0, 4).map((c) => {
									const cleanKey = c.page_key.replace(/^post:/, "");
									const href = c.page_key === "guestbook" ? "/guestbook/" : `/posts/${cleanKey}/#island-comments`;
									return (
										<a
											key={c.id}
											href={href}
											style={{
												display: "grid",
												gap: 3,
												padding: "8px 10px",
												borderRadius: 14,
												background: "color-mix(in srgb, var(--ij-paper) 82%, transparent)",
												border: "1px solid var(--ij-border)",
											}}
										>
											<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
												<strong style={{ fontSize: 12.5, color: "var(--ij-ink-strong)" }}>{c.nickname}</strong>
												<span style={{ fontSize: 11, color: "var(--ij-ink-soft)" }}>{(c.created_at || "").slice(0, 10)}</span>
											</div>
											<span style={{ fontSize: 12, color: "var(--ij-ink-soft)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
												{c.content}
											</span>
										</a>
									);
								})}
							</div>
						)}
					</Card>
				);

			default:
				return null;
		}
	};

	const topWidgets = useMemo(() => renderList.filter((w) => w.slot !== "sticky"), [renderList]);
	const stickyWidgets = useMemo(() => renderList.filter((w) => w.slot === "sticky"), [renderList]);

	return (
		<>
			{topWidgets.length > 0 && <div className="ij-col-flow">{topWidgets.map((w) => renderWidget(w))}</div>}
			{stickyWidgets.length > 0 && <div className="ij-col-sticky">{stickyWidgets.map((w) => renderWidget(w))}</div>}
		</>
	);
};
