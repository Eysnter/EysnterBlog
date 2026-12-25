import React, { useEffect, useRef, useState } from "react";
import { Avatar, Button, Card, CountUp, NoData, Progress, Tag, type TagColor } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import {
	DeltaBadge,
	ISLAND_COOL_PALETTE,
	ISLAND_PALETTE,
	ISLAND_WARM_PALETTE,
	IslandActivityHeatmap,
	IslandChartBox,
	IslandChinaMap,
	IslandColorLegend,
	IslandQuietEmpty,
	IslandRhythmHeatmap,
	MiniSparkline,
	formatCompactNum,
} from "./IslandDataVisuals";
import type { IslandRankRow, IslandSidebarData, IslandWidgetPlacement } from "./types";

const TAG_PALETTE: TagColor[] = ["app-teal", "app-pink", "app-yellow", "app-green", "app-blue", "app-orange", "purple", "brown"];
const BAR_TONES = ["mint", "yellow", "pink", "green"] as const;

function StatNum({ value, suffix, isPreview }: { value: number; suffix?: string; isPreview?: boolean }) {
	if (isPreview) {
		return (
			<strong style={{ fontSize: 19, fontWeight: 900, color: "var(--ij-ink-strong)", fontVariantNumeric: "tabular-nums" }}>
				{value.toLocaleString("zh-CN")}
				{suffix || ""}
			</strong>
		);
	}
	return <CountUp end={value} isCounting={true} duration={1} variant="island" size="small" suffix={suffix} thousandsSeparator="," />;
}

function RankedBarList({
	rows,
	limit = 5,
	emptyText = "暂无统计数据",
}: {
	rows: IslandRankRow[];
	limit?: number;
	emptyText?: string;
}) {
	const items = rows.slice(0, Math.max(1, limit));
	if (items.length === 0) {
		return <NoData variant="simple" size="small" title={emptyText} />;
	}
	const max = Math.max(1, ...items.map((r) => r.count));
	return (
		<div className="ij-rank-bars">
			{items.map((row, idx) => {
				const pct = Math.max(8, Math.round((row.count / max) * 100));
				return (
					<div key={row.name + idx} className="ij-rank-bars__row">
						<div className="ij-rank-bars__top">
							<span className="ij-rank-bars__name-wrap">
								<span className={`ij-rank-badge ${idx < 3 ? `is-top-${idx + 1}` : ""}`}>
									{String(idx + 1).padStart(2, "0")}
								</span>
								{row.href ? (
									<a href={row.href} className="ij-rank-bars__name">
										{row.name}
									</a>
								) : (
									<span className="ij-rank-bars__name">{row.name}</span>
								)}
							</span>
							<span className="ij-rank-bars__val">{row.count.toLocaleString("zh-CN")}</span>
						</div>
						<Progress percent={pct} size="small" tone={BAR_TONES[idx % BAR_TONES.length]} showInfo={false} />
					</div>
				);
			})}
		</div>
	);
}

const FriendSiteCardWidget: React.FC<{ data: IslandSidebarData; title?: string }> = ({ data, title }) => {
	const [fmt, setFmt] = useState<"text" | "yaml" | "json">("text");
	const [copied, setCopied] = useState(false);
	const siteUrl = data.dedicated?.siteUrl || "/";
	const siteRss = data.dedicated?.siteRss || "/rss.xml";
	const avatar = data.profile.avatar || "";

	const snippet =
		fmt === "yaml"
			? `name: ${data.profile.siteName}\nurl: ${siteUrl}\navatar: ${avatar}\ndesc: ${data.profile.bio}\nrss: ${siteRss}`
			: fmt === "json"
				? JSON.stringify({ name: data.profile.siteName, url: siteUrl, avatar, desc: data.profile.bio, rss: siteRss }, null, 2)
				: `站点名称：${data.profile.siteName}\n站点链接：${siteUrl}\n站点头像：${avatar}\n站点简介：${data.profile.bio}\nRSS 订阅：${siteRss}`;

	const copyInfo = () => {
		navigator.clipboard
			?.writeText(snippet)
			.then(() => {
				setCopied(true);
				setTimeout(() => setCopied(false), 1800);
			})
			.catch(() => {});
	};

	return (
		<div className="ij-tape-wrap">
			<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
			<Card pattern="app-yellow" className="ij-widget-card ij-has-sticker">
				<img className="ij-corner-sticker" src="/images/island-stickers/friends-buddies.webp" alt="" loading="lazy" aria-hidden="true" />
				<div className="ij-widget-head">
					<span className="ij-widget-head-title">
						<IslandIcon name="friends" size={18} />
						<span>{title || "本站友链名片"}</span>
					</span>
				</div>
				<div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
					<Avatar size={42} src={avatar || undefined} alt={data.profile.siteName}>
						{data.profile.siteName.slice(0, 1)}
					</Avatar>
					<div style={{ minWidth: 0 }}>
						<div style={{ fontSize: 14, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
							{data.profile.siteName}
						</div>
						<div style={{ fontSize: 11.5, color: "var(--ij-ink-soft)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
							{data.profile.bio}
						</div>
					</div>
				</div>
				<div style={{ display: "flex", gap: 5, marginBottom: 8 }}>
					{(["text", "yaml", "json"] as const).map((k) => (
						<Tag
							key={k}
							size="small"
							variant={fmt === k ? "solid" : "soft"}
							color={fmt === k ? "app-teal" : "brown"}
							onClick={() => setFmt(k)}
						>
							{k === "text" ? "文本" : k.toUpperCase()}
						</Tag>
					))}
				</div>
				<pre
					style={{
						margin: "0 0 10px",
						padding: "8px 10px",
						borderRadius: 12,
						background: "var(--ij-paper)",
						border: "1px dashed var(--ij-border-strong)",
						fontSize: 11,
						lineHeight: 1.55,
						overflowX: "auto",
						color: "var(--ij-ink)",
					}}
				>
					{snippet}
				</pre>
				<Button size="small" type="primary" onClick={copyInfo} icon={<IslandIcon name={copied ? "check" : "copy"} size={14} />}>
					{copied ? "已复制友链信息" : "一键复制名片"}
				</Button>
			</Card>
		</div>
	);
};

const MusicPlayerWidget: React.FC<{ data: IslandSidebarData; title?: string; isPreview?: boolean }> = ({
	data,
	title,
	isPreview,
}) => {
	const tracks = data.musicTracks || [];
	const [index, setIndex] = useState(0);
	const [playing, setPlaying] = useState(false);
	const [progress, setProgress] = useState(0);
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const current = tracks[index] || tracks[0];

	useEffect(() => {
		const el = audioRef.current;
		if (!el) return;
		const onTime = () => {
			if (el.duration && Number.isFinite(el.duration)) {
				setProgress(Math.round((el.currentTime / el.duration) * 100));
			}
		};
		const onEnd = () => {
			if (tracks.length > 1) setIndex((i) => (i + 1) % tracks.length);
			else setPlaying(false);
		};
		el.addEventListener("timeupdate", onTime);
		el.addEventListener("ended", onEnd);
		return () => {
			el.removeEventListener("timeupdate", onTime);
			el.removeEventListener("ended", onEnd);
		};
	}, [tracks.length]);

	const togglePlay = () => {
		if (isPreview || !current?.url) return;
		const el = audioRef.current;
		if (!el) return;
		if (playing) {
			el.pause();
			setPlaying(false);
		} else {
			el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
		}
	};

	const switchTrack = (delta: number) => {
		if (tracks.length <= 1) return;
		setIndex((i) => (i + delta + tracks.length) % tracks.length);
		setProgress(0);
		setPlaying(false);
	};

	return (
		<Card pattern="app-pink" className="ij-widget-card">
			<div className="ij-widget-head">
				<span className="ij-widget-head-title">
					<IslandIcon name="music" size={18} />
					<span>{title || "海岛唱片机"}</span>
				</span>
				<a href="/music/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
					音乐馆
				</a>
			</div>
			{!current ? (
				<NoData variant="simple" size="small" title="暂无曲目" />
			) : (
				<div style={{ display: "grid", gap: 10 }}>
					{!isPreview && current.url && <audio ref={audioRef} src={current.url} preload="none" />}
					<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
						<div className={`ij-vinyl-disc ${playing ? "is-spinning" : ""}`}>
							{current.cover ? (
								<img src={current.cover} alt={current.title} />
							) : (
								<IslandIcon name="music" size={20} />
							)}
						</div>
						<div style={{ minWidth: 0, flex: 1 }}>
							<div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
								{current.title}
							</div>
							<div style={{ fontSize: 11.5, color: "var(--ij-ink-soft)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
								{current.artist}
							</div>
							{current.playlistTitle && (
								<div style={{ marginTop: 3 }}>
									<Tag size="small" variant="soft" color="app-pink">
										{current.playlistTitle}
									</Tag>
								</div>
							)}
						</div>
					</div>
					<Progress percent={progress} size="small" tone="pink" showInfo={false} />
					<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
						<Button size="small" type="default" onClick={() => switchTrack(-1)}>
							上一首
						</Button>
						<Button size="small" type="primary" onClick={togglePlay}>
							{playing ? "暂停" : "播放"}
						</Button>
						<Button size="small" type="default" onClick={() => switchTrack(1)}>
							下一首
						</Button>
					</div>
				</div>
			)}
		</Card>
	);
};

export function renderIslandDedicatedWidget(
	w: IslandWidgetPlacement,
	data: IslandSidebarData,
	isPreview = false,
): React.ReactNode | undefined {
	const id = w.id;
	const title = w.customTitle;
	const ded = data.dedicated;
	const friends = ded?.friends;
	const circle = ded?.circle;
	const music = ded?.music;
	const skills = ded?.skills;
	const analytics = ded?.analytics;

	switch (id) {
		/* ================= 1. 友人账 6 卡 ================= */
		case "friend-site-card":
			return <FriendSiteCardWidget key={id} data={data} title={title} />;

		case "friend-rules":
			return (
				<Card key={id} type="dashed" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="sticky-note" size={18} />
							<span>{title || "登岛换链须知"}</span>
						</span>
					</div>
					<ol className="ij-rule-steps">
						<li><span>01</span>原创内容为主，保持正常可访问与 HTTPS。</li>
						<li><span>02</span>先添加本站友链再提交申请，审核通过后自动收录。</li>
						<li><span>03</span>附带 RSS 地址将自动同步至「朋友圈」聚合流。</li>
					</ol>
					<div style={{ marginTop: 10 }}>
						<a href="/friends/">
							<Button size="small" type="default" icon={<IslandIcon name="friends" size={14} />}>
								前往友人账申请
							</Button>
						</a>
					</div>
				</Card>
			);

		case "friend-stats": {
			const total = friends?.total ?? 0;
			const subPct = total > 0 ? Math.round(((friends?.subscribed ?? 0) / total) * 100) : 0;
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="friends" size={18} />
							<span>{title || "友人账概览"}</span>
						</span>
						<Tag size="small" variant="soft" color="app-teal">
							{total} 位友人
						</Tag>
					</div>
					<IslandChartBox
						type="arcbar"
						compact
						isPreview={isPreview}
						height={180}
						legend={false}
						max={100}
						valueFormatter={(v) => `${Math.round(v)}%`}
						series={[{ name: "RSS 订阅覆盖", data: [{ name: "RSS 订阅率", value: subPct, color: "#19c8b9" }] }]}
					/>
					<div className="ij-strip-trio">
						<div className="ij-strip-trio__item">
							<strong>{friends?.recommended ?? 0}</strong>
							<span>推荐</span>
						</div>
						<div className="ij-strip-trio__item">
							<strong>{friends?.subscribed ?? 0}</strong>
							<span>已订阅</span>
						</div>
						<div className="ij-strip-trio__item">
							<strong>{friends?.healthy ?? 0}</strong>
							<span>状态良好</span>
						</div>
					</div>
				</Card>
			);
		}

		case "friend-rss-mini":
			return (
				<Card key={id} pattern="app-green" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="rss" size={18} />
							<span>{title || "友圈最新动态"}</span>
						</span>
						<a href="/circle/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
							朋友圈
						</a>
					</div>
					{!friends || friends.recentArticles.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无友圈更新" />
					) : (
						<div className="ij-timeline-mini">
							{friends.recentArticles.slice(0, 4).map((a, idx) => (
								<a key={a.link + idx} href={a.link} target="_blank" rel="noopener noreferrer" className="ij-timeline-mini__item">
									<span className="ij-timeline-mini__dot" />
									<div className="ij-timeline-mini__body">
										<div className="ij-timeline-mini__title">{a.title}</div>
										<div className="ij-timeline-mini__meta">
											<span>{a.author}</span>
											<span>{a.published}</span>
										</div>
									</div>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		case "friend-status": {
			const total = friends?.total ?? 0;
			const healthy = friends?.healthy ?? 0;
			const ratio = total > 0 ? Math.round((healthy / total) * 100) : 100;
			return (
				<Card key={id} pattern="app-blue" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="compass" size={18} />
							<span>{title || "友链连通健康度"}</span>
						</span>
						<Tag size="small" variant="solid" color="app-green">
							{ratio}%
						</Tag>
					</div>
					<IslandChartBox
						type="gauge"
						compact
						isPreview={isPreview}
						height={180}
						legend={false}
						max={100}
						valueFormatter={(v) => `${Math.round(v)}%`}
						series={[{ name: "健康度", data: [{ name: "连通率", value: ratio, color: "#19c8b9" }] }]}
					/>
					<div className="ij-metric-ribbon">
						<span>正常连通 <strong>{healthy}/{total}</strong></span>
						<span>已接入 RSS <strong>{friends?.subscribed ?? 0}</strong></span>
					</div>
				</Card>
			);
		}

		case "friend-tags":
			return (
				<Card key={id} pattern="app-pink" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="tag" size={18} />
							<span>{title || "友链分类标签"}</span>
						</span>
					</div>
					{!friends || friends.tags.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无友链标签" />
					) : (
						<div className="ij-tag-cloud">
							{friends.tags.slice(0, 14).map((t, idx) => (
								<a key={t.name} href="/friends/">
									<Tag size="small" variant="soft" color={TAG_PALETTE[idx % TAG_PALETTE.length]}>
										#{t.name} · {t.count}
									</Tag>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		/* ================= 2. 朋友圈 4 卡 ================= */
		case "circle-stats": {
			const bars = circle?.dailyCounts || [];
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card ij-has-sticker">
					<img className="ij-corner-sticker" src="/images/island-stickers/voyage-balloon.webp" alt="" loading="lazy" aria-hidden="true" />
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="rss" size={18} />
							<span>{title || "友圈脉搏统计"}</span>
						</span>
						<Tag size="small" variant="soft" color="app-green">
							近 7 日 +{circle?.recentWeekArticles ?? 0}
						</Tag>
					</div>
					<div className="ij-strip-trio" style={{ marginBottom: 8 }}>
						<div className="ij-strip-trio__item">
							<strong>{circle?.totalArticles ?? 0}</strong>
							<span>收录文章</span>
						</div>
						<div className="ij-strip-trio__item">
							<strong>{circle?.subscribedFriends ?? 0}</strong>
							<span>活跃源</span>
						</div>
						<div className="ij-strip-trio__item">
							<strong>{circle?.totalFriends ?? 0}</strong>
							<span>友链数</span>
						</div>
					</div>
					{bars.length > 0 && (
						<IslandChartBox
							type="column"
							compact
							isPreview={isPreview}
							height={180}
							legend={false}
							categories={bars.map((b) => b.label)}
							series={[{ name: "友圈更新", data: bars.map((b) => b.count), color: "#19c8b9" }]}
						/>
					)}
				</Card>
			);
		}

		case "circle-sources":
			return (
				<Card key={id} pattern="app-green" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="friends" size={18} />
							<span>{title || "按好友筛选"}</span>
						</span>
					</div>
					{!circle || circle.sources.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无订阅源" />
					) : (
						<div style={{ display: "grid", gap: 7 }}>
							{circle.sources.slice(0, w.collapseAfter || 6).map((s) => (
								<a key={s.name} href="/circle/" className="ij-cat-item">
									<span style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 0 }}>
										<Avatar size={22} src={s.avatar || undefined} alt={s.name}>
											{s.name.slice(0, 1)}
										</Avatar>
										<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
									</span>
									<Tag size="small" variant="soft" color="app-teal">
										{s.count}
									</Tag>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		case "circle-rank":
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="trophy" size={18} />
							<span>{title || "近期活跃博主"}</span>
						</span>
					</div>
					<RankedBarList
						rows={(circle?.sources || []).map((s) => ({ name: s.name, count: s.count, href: "/circle/" }))}
						limit={w.collapseAfter || 5}
						emptyText="暂无活跃排行"
					/>
				</Card>
			);

		case "circle-unsub":
			return (
				<Card key={id} type="dashed" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="rss" size={18} />
							<span>{title || "待探测 RSS 友链"}</span>
						</span>
					</div>
					<p style={{ margin: "0 0 8px", fontSize: 12, lineHeight: 1.6, color: "var(--ij-ink-soft)" }}>
						系统会自动探测友链的 <code>rss.xml / atom.xml / feed.xml</code> 并聚合至朋友圈。
					</p>
					{circle && circle.unsubscribed.length > 0 ? (
						<div className="ij-tag-cloud">
							{circle.unsubscribed.slice(0, 8).map((name) => (
								<Tag key={name} size="small" variant="soft" color="brown">
									{name}
								</Tag>
							))}
						</div>
					) : (
						<Tag size="small" variant="soft" color="app-green">
							全部启用友链均已接入 RSS ✓
						</Tag>
					)}
				</Card>
			);

		/* ================= 3. 音乐馆 5 卡 ================= */
		case "music-overview": {
			const mins = Math.round((music?.totalDurationSec ?? 0) / 60);
			const topCats = (music?.categories || []).slice(0, 4);
			return (
				<Card key={id} pattern="app-pink" className="ij-widget-card ij-has-sticker">
					<img className="ij-corner-sticker" src="/images/island-stickers/music-hedgehog.webp" alt="" loading="lazy" aria-hidden="true" />
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="music" size={18} />
							<span>{title || "音乐馆馆藏"}</span>
						</span>
						<Tag size="small" variant="soft" color="app-pink">
							{mins} 分钟
						</Tag>
					</div>
					<div className="ij-strip-trio" style={{ marginBottom: topCats.length ? 8 : 0 }}>
						<div className="ij-strip-trio__item">
							<strong>{music?.trackCount ?? 0}</strong>
							<span>总曲目</span>
						</div>
						<div className="ij-strip-trio__item">
							<strong>{music?.playlistCount ?? 0}</strong>
							<span>歌单</span>
						</div>
						<div className="ij-strip-trio__item">
							<strong>{music?.favoriteCount ?? 0}</strong>
							<span>红心收藏</span>
						</div>
					</div>
					{topCats.length > 0 && (
						<IslandChartBox
							type="bar"
							compact
							isPreview={isPreview}
							height={180}
							legend={false}
							colors={ISLAND_WARM_PALETTE}
							categories={topCats.map((c) => c.name)}
							series={[{ name: "曲目数", data: topCats.map((c) => c.count), color: "#f472b6" }]}
						/>
					)}
				</Card>
			);
		}

		case "music-player":
			return <MusicPlayerWidget key={id} data={data} title={title} isPreview={isPreview} />;

		case "music-categories": {
			const cats = (music?.categories || []).slice(0, 6);
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="tag" size={18} />
							<span>{title || "曲风分布"}</span>
						</span>
					</div>
					{cats.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无曲风分类" />
					) : (
						<>
							<IslandChartBox
								type="ring"
								compact
								isPreview={isPreview}
								height={185}
								legend={false}
								colors={ISLAND_WARM_PALETTE}
								series={[{ name: "曲风", data: cats.map((c) => ({ name: c.name, value: c.count })) }]}
							/>
							<IslandColorLegend rows={cats} palette={ISLAND_WARM_PALETTE} limit={5} showCount />
						</>
					)}
				</Card>
			);
		}

		case "music-playlists":
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="folder" size={18} />
							<span>{title || "精选歌单"}</span>
						</span>
					</div>
					{!music || music.playlists.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无歌单" />
					) : (
						<div style={{ display: "grid", gap: 7 }}>
							{music.playlists.slice(0, 5).map((pl) => (
								<a key={pl.id} href="/music/" className="ij-cat-item">
									<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pl.title}</span>
									<Tag size="small" variant="soft" color="app-teal">
										{pl.count} 首
									</Tag>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		case "music-recent":
			return (
				<Card key={id} pattern="app-blue" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="star" size={18} />
							<span>{title || "常听热曲榜"}</span>
						</span>
					</div>
					{!music || music.recentTracks.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无播放记录" />
					) : (
						<div style={{ display: "grid", gap: 7 }}>
							{music.recentTracks.slice(0, 5).map((t, idx) => (
								<a key={String(t.id) + idx} href="/music/" className="ij-track-row">
									<span className={`ij-rank-badge ${idx < 3 ? `is-top-${idx + 1}` : ""}`}>
										{String(idx + 1).padStart(2, "0")}
									</span>
									<div style={{ minWidth: 0, flex: 1 }}>
										<div style={{ fontSize: 12.5, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
											{t.title}
										</div>
										<div style={{ fontSize: 11, color: "var(--ij-ink-soft)" }}>{t.artist}</div>
									</div>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		/* ================= 4. 技能树 5 卡 ================= */
		case "skill-summary":
			return (
				<Card key={id} pattern="app-green" className="ij-widget-card ij-has-sticker">
					<img className="ij-corner-sticker" src="/images/island-stickers/skills-coding.webp" alt="" loading="lazy" aria-hidden="true" />
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="skills" size={18} />
							<span>{title || "技能树总览"}</span>
						</span>
						<Tag size="small" variant="solid" color="app-green">
							平均 {skills?.avgYears ?? "0.0"} 年
						</Tag>
					</div>
					<IslandChartBox
						type="column"
						compact
						isPreview={isPreview}
						height={180}
						legend={false}
						categories={["技能项", "领域", "项目"]}
						series={[
							{
								name: "数量",
								data: [
									{ name: "技能项", value: skills?.total ?? 0, color: "#19c8b9" },
									{ name: "领域", value: skills?.categories.length ?? 0, color: "#f59e0b" },
									{ name: "项目", value: skills?.projectCount ?? 0, color: "#f472b6" },
								],
							},
						]}
					/>
					<div className="ij-metric-ribbon">
						<span>累计深耕 <strong>{(skills?.totalDays ?? 0).toLocaleString("zh-CN")}</strong> 天</span>
						<a href="/skills/">完整技能树 →</a>
					</div>
				</Card>
			);

		case "skill-levels": {
			const levels = skills?.levels || [];
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="trophy" size={18} />
							<span>{title || "熟练度雷达"}</span>
						</span>
					</div>
					{levels.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无技能分布" />
					) : (
						<>
							<IslandChartBox
								type={levels.length >= 3 ? "radar" : "bar"}
								compact
								isPreview={isPreview}
								height={190}
								legend={false}
								categories={levels.map((l) => l.label)}
								series={[{ name: "技能项", data: levels.map((l) => l.count), color: "#f59e0b" }]}
							/>
							<IslandColorLegend
								rows={levels.map((l) => ({ name: l.label, count: l.count }))}
								palette={ISLAND_WARM_PALETTE}
								showCount
							/>
						</>
					)}
				</Card>
			);
		}

		case "skill-learning":
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="clock" size={18} />
							<span>{title || "长期深耕技能"}</span>
						</span>
					</div>
					{!skills || skills.topLearning.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无学习记录" />
					) : (
						<RankedBarList
							rows={skills.topLearning.slice(0, 5).map((sk) => ({
								name: sk.name,
								count: sk.days,
								href: `/skills/${sk.id}/`,
							}))}
							limit={5}
						/>
					)}
				</Card>
			);

		case "skill-categories": {
			const cats = skills?.categories || [];
			return (
				<Card key={id} pattern="app-pink" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="folder" size={18} />
							<span>{title || "技术领域玫瑰图"}</span>
						</span>
					</div>
					{cats.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无技能分类" />
					) : (
						<>
							<IslandChartBox
								type="rose"
								compact
								isPreview={isPreview}
								height={190}
								legend={false}
								colors={ISLAND_PALETTE}
								series={[{ name: "技术领域", data: cats.slice(0, 6).map((c) => ({ name: c.name, value: c.count })) }]}
							/>
							<div className="ij-tag-cloud" style={{ marginTop: 8 }}>
								{cats.map((c, idx) => (
									<a key={c.name} href="/skills/">
										<Tag size="small" variant="soft" color={TAG_PALETTE[idx % TAG_PALETTE.length]}>
											{c.name} ({c.count})
										</Tag>
									</a>
								))}
							</div>
						</>
					)}
				</Card>
			);
		}

		case "skill-projects":
			return (
				<Card key={id} pattern="default" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="projects" size={18} />
							<span>{title || "代表项目集"}</span>
						</span>
						<a href="/projects/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
							全部
						</a>
					</div>
					{!skills || skills.projects.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无展示项目" />
					) : (
						<div style={{ display: "grid", gap: 8 }}>
							{skills.projects.slice(0, 4).map((p, idx) => (
								<a key={p.name + idx} href={p.url || "/projects/"} className="ij-proj-mini">
									<span className="ij-proj-mini__title">{p.name}</span>
									{p.desc && <span className="ij-proj-mini__desc">{p.desc}</span>}
								</a>
							))}
						</div>
					)}
				</Card>
			);

		/* ================= 5. 仪表盘 & 全站数据分析 12 卡（全面图表化、拒绝千篇一律） ================= */
		case "visit-stats": {
			const hasReport = Boolean(analytics?.hasReport);
			const recentTrend = (analytics?.trend || []).slice(-10);
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="dashboard" size={18} />
							<span>{title || "海岛访问脉搏"}</span>
						</span>
						<a href="/dashboard/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
							观测站 →
						</a>
					</div>
					{!hasReport ? (
						<div className="ij-analytics-quiet">
							<IslandIcon name="compass" size={20} />
							<div>
								<strong>匿名统计待开启</strong>
								<span>开启公开统计后展示实时访客曲线</span>
							</div>
						</div>
					) : (
						<div className="ij-pulse-card">
							<div className="ij-pulse-hero">
								<div>
									<span className="ij-pulse-kicker">ALL-TIME PV</span>
									<div className="ij-pulse-big">
										<StatNum value={analytics?.allTimePv ?? 0} isPreview={isPreview} />
									</div>
								</div>
								<div style={{ textAlign: "right" }}>
									<span className="ij-pulse-kicker">TODAY</span>
									<div className="ij-pulse-sub">
										<strong>+{analytics?.todayPv ?? 0}</strong>
										<DeltaBadge current={analytics?.todayPv ?? 0} previous={analytics?.yesterdayPv} />
									</div>
								</div>
							</div>
							{recentTrend.length >= 2 && (
								<MiniSparkline
									values={recentTrend.map((r) => r.pageviews)}
									secondary={recentTrend.map((r) => r.visitors)}
									color="#19c8b9"
									secondaryColor="#f59e0b"
									height={56}
								/>
							)}
							<div className="ij-metric-ribbon">
								<span>累计访客 <strong>{formatCompactNum(analytics?.allTimeUv ?? 0)}</strong></span>
								<span>今日访客 <strong>{analytics?.todayUv ?? 0}</strong></span>
							</div>
						</div>
					)}
				</Card>
			);
		}

		case "dash-status": {
			const healthScore = analytics?.online !== null && analytics?.online !== undefined ? 100 : 98;
			return (
				<Card key={id} pattern="app-green" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="compass" size={18} />
							<span>{title || "海岛航行仪表"}</span>
						</span>
						<Tag size="small" variant="solid" color="app-green">
							运行正常
						</Tag>
					</div>
					<IslandChartBox
						type="gauge"
						compact
						isPreview={isPreview}
						height={180}
						legend={false}
						max={100}
						valueFormatter={(v) => `${Math.round(v)}%`}
						series={[{ name: "健康度", data: [{ name: "稳定运行", value: healthScore, color: "#19c8b9" }] }]}
					/>
					<div className="ij-strip-trio">
						<div className="ij-strip-trio__item">
							<strong>{data.stats.days}</strong>
							<span>航行天数</span>
						</div>
						<div className="ij-strip-trio__item">
							<strong>{analytics?.online ?? 1}</strong>
							<span>当前在线</span>
						</div>
						<div className="ij-strip-trio__item">
							<strong>{data.stats.posts}</strong>
							<span>公开文章</span>
						</div>
					</div>
				</Card>
			);
		}

		case "dash-content": {
			const contentData = [
				{ name: "文章", value: data.stats.posts, color: "#19c8b9" },
				{ name: "日记", value: analytics?.diaryCount ?? data.latestMoments.length, color: "#f59e0b" },
				{ name: "相册", value: analytics?.albumCount ?? 0, color: "#f472b6" },
				{ name: "照片", value: analytics?.photoCount ?? 0, color: "#60a5fa" },
			];
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card ij-has-sticker">
					<img className="ij-corner-sticker" src="/images/island-stickers/writing-book.webp" alt="" loading="lazy" aria-hidden="true" />
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="book" size={18} />
							<span>{title || "创作内容山峰"}</span>
						</span>
						<Tag size="small" variant="soft" color="app-yellow">
							{formatCompactNum(data.stats.words)} 字
						</Tag>
					</div>
					<IslandChartBox
						type="mount"
						smooth={true}
						compact
						isPreview={isPreview}
						height={185}
						legend={false}
						categories={contentData.map((d) => d.name)}
						series={[{ name: "内容数量", data: contentData }]}
					/>
					<div className="ij-metric-ribbon">
						<span>文章 <strong>{contentData[0].value}</strong> · 日记 <strong>{contentData[1].value}</strong></span>
						<span>相册 <strong>{contentData[2].value}</strong> · 照片 <strong>{contentData[3].value}</strong></span>
					</div>
				</Card>
			);
		}

		case "dash-today": {
			const hasReport = Boolean(analytics?.hasReport);
			const weekTrend = (analytics?.trend || []).slice(-7);
			return (
				<Card key={id} pattern="app-orange" className="ij-widget-card ij-has-sticker">
					<img className="ij-corner-sticker" src="/images/island-stickers/coffee-welcome.webp" alt="" loading="lazy" aria-hidden="true" />
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="sun" size={18} />
							<span>{title || "今日实时脉冲"}</span>
						</span>
						{analytics?.isDemo ? (
							<Tag size="small" variant="soft" color="app-orange">示例</Tag>
						) : (
							<Tag size="small" variant="soft" color="app-orange">今日</Tag>
						)}
					</div>
					{!hasReport ? (
						<div className="ij-analytics-quiet">
							<IslandIcon name="sun" size={20} />
							<div>
								<strong>今日脉冲待接入</strong>
								<span>开启公开访问统计后实时更新</span>
							</div>
						</div>
					) : (
						<div className="ij-pulse-card">
							<div className="ij-pulse-pair">
								<div className="ij-pulse-col">
									<span className="ij-pulse-kicker">今日浏览 PV</span>
									<div className="ij-pulse-num">
										<StatNum value={analytics?.todayPv ?? 0} isPreview={isPreview} />
									</div>
									<DeltaBadge current={analytics?.todayPv ?? 0} previous={analytics?.yesterdayPv} label="较昨日" />
								</div>
								<div className="ij-pulse-col">
									<span className="ij-pulse-kicker">今日访客 UV</span>
									<div className="ij-pulse-num">
										<StatNum value={analytics?.todayUv ?? 0} isPreview={isPreview} />
									</div>
									<DeltaBadge current={analytics?.todayUv ?? 0} previous={analytics?.yesterdayUv} label="较昨日" />
								</div>
							</div>
							{weekTrend.length >= 2 && (
								<>
									<MiniSparkline
										values={weekTrend.map((t) => t.pageviews)}
										secondary={weekTrend.map((t) => t.visitors)}
										color="#e59266"
										secondaryColor="#19c8b9"
										height={54}
									/>
									<div className="ij-metric-ribbon">
										<span>近 7 日双线趋势</span>
										<span>昨日 {analytics?.yesterdayPv ?? 0} PV / {analytics?.yesterdayUv ?? 0} UV</span>
									</div>
								</>
							)}
						</div>
					)}
				</Card>
			);
		}

		case "dash-traffic": {
			const hasReport = Boolean(analytics?.hasReport);
			const seriesTrend = (analytics?.trend || []).slice(-14);
			return (
				<Card key={id} pattern="app-blue" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="dashboard" size={18} />
							<span>{title || "访问趋势曲线"}</span>
						</span>
						<DeltaBadge current={analytics?.rangePv ?? 0} previous={analytics?.previousPv} />
					</div>
					{!hasReport || seriesTrend.length === 0 ? (
						<div className="ij-analytics-quiet">
							<IslandIcon name="dashboard" size={20} />
							<div>
								<strong>暂无周期趋势</strong>
								<span>等待公开访问统计生成走势曲线</span>
							</div>
						</div>
					) : (
						<>
							<IslandChartBox
								type="area"
								smooth={true}
								compact
								isPreview={isPreview}
								height={188}
								legend={false}
								showAxes={true}
								categories={seriesTrend.map((r) => r.date.slice(5))}
								series={[
									{ name: "浏览量", data: seriesTrend.map((r) => r.pageviews), color: "#19c8b9" },
									{ name: "访客数", data: seriesTrend.map((r) => r.visitors), color: "#f59e0b" },
								]}
							/>
							<div className="ij-metric-ribbon">
								<span>近 {analytics?.days ?? 30} 日 <strong>{formatCompactNum(analytics?.rangePv ?? 0)}</strong> PV</span>
								<span>访客 <strong>{formatCompactNum(analytics?.rangeUv ?? 0)}</strong> UV</span>
							</div>
						</>
					)}
				</Card>
			);
		}

		case "dash-activity":
			return (
				<Card key={id} pattern="default" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="timeline" size={18} />
							<span>{title || "访客活跃热力"}</span>
						</span>
						<Tag size="small" variant="soft" color="app-teal">
							7×24h
						</Tag>
					</div>
					<IslandActivityHeatmap
						activity={analytics?.activity || []}
						todayVisitors={analytics?.todayUv ?? 0}
						days={analytics?.days ?? 30}
						compact
					/>
				</Card>
			);

		case "dash-popular":
			return (
				<Card key={id} pattern="app-pink" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="star" size={18} />
							<span>{title || "大家在看什么"}</span>
						</span>
					</div>
					<RankedBarList rows={analytics?.popular || []} limit={w.collapseAfter || 5} emptyText="暂无热门记录" />
				</Card>
			);

		case "dash-sources": {
			const rows = (analytics?.sources || []).filter((r) => r.count > 0).slice(0, w.collapseAfter || 5);
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="globe" size={18} />
							<span>{title || "流量来源分布"}</span>
						</span>
					</div>
					{rows.length === 0 ? (
						<IslandQuietEmpty title="暂无来源记录" sticker="/images/island-stickers/voyage-balloon.webp" />
					) : (
						<>
							<IslandChartBox
								type="pie"
								compact
								isPreview={isPreview}
								height={186}
								legend={false}
								colors={ISLAND_COOL_PALETTE}
								series={[{ name: "流量来源", data: rows.map((r) => ({ name: r.name, value: r.count })) }]}
							/>
							<IslandColorLegend rows={rows} palette={ISLAND_COOL_PALETTE} limit={5} />
						</>
					)}
				</Card>
			);
		}

		case "dash-devices": {
			const rows = (analytics?.devices || []).filter((r) => r.count > 0).slice(0, w.collapseAfter || 5);
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="more" size={18} />
							<span>{title || "访客设备分布"}</span>
						</span>
					</div>
					{rows.length === 0 ? (
						<IslandQuietEmpty title="暂无设备记录" sticker="/images/island-stickers/skills-coding.webp" />
					) : (
						<>
							<IslandChartBox
								type="ring"
								compact
								isPreview={isPreview}
								height={186}
								legend={false}
								colors={ISLAND_PALETTE}
								series={[{ name: "访问设备", data: rows.map((r) => ({ name: r.name, value: r.count })) }]}
							/>
							<IslandColorLegend rows={rows} palette={ISLAND_PALETTE} limit={4} />
						</>
					)}
				</Card>
			);
		}

		case "dash-browsers": {
			const rows = (analytics?.browsers || []).filter((r) => r.count > 0).slice(0, w.collapseAfter || 5);
			return (
				<Card key={id} pattern="app-blue" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="compass" size={18} />
							<span>{title || "浏览器偏好"}</span>
						</span>
					</div>
					{rows.length === 0 ? (
						<IslandQuietEmpty title="暂无浏览器记录" sticker="/images/island-stickers/writing-book.webp" />
					) : (
						<>
							<IslandChartBox
								type="rose"
								compact
								isPreview={isPreview}
								height={186}
								legend={false}
								colors={ISLAND_WARM_PALETTE}
								series={[{ name: "浏览器", data: rows.map((r) => ({ name: r.name, value: r.count })) }]}
							/>
							<IslandColorLegend rows={rows} palette={ISLAND_WARM_PALETTE} limit={5} />
						</>
					)}
				</Card>
			);
		}

		case "dash-regions":
			return (
				<Card key={id} pattern="app-green" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="map-pin" size={18} />
							<span>{title || "访客地域地图"}</span>
						</span>
					</div>
					<IslandChinaMap
						items={analytics?.regions || []}
						geoAvailable={analytics?.geoAvailable ?? true}
						days={analytics?.days ?? 30}
						limit={w.collapseAfter || 5}
						compact
					/>
				</Card>
			);

		case "dash-rhythm":
			return (
				<Card key={id} pattern="app-orange" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="feather" size={18} />
							<span>{title || "海岛创作节奏"}</span>
						</span>
					</div>
					<IslandRhythmHeatmap
						timestamps={analytics?.contentActivity || []}
						articleCount={data.stats.posts}
						diaryCount={analytics?.diaryCount ?? data.latestMoments.length}
						compact
					/>
				</Card>
			);

		default:
			return undefined;
	}
}
