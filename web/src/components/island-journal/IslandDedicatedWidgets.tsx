import React, { useState } from "react";
import { Avatar, Button, Card, CountUp, NoData, Progress, Tag, type TagColor } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { IslandRankRow, IslandSidebarData, IslandWidgetPlacement } from "./types";

const TAG_PALETTE: TagColor[] = ["app-teal", "app-pink", "app-yellow", "app-green", "app-blue", "app-orange", "purple", "brown"];
const BAR_TONES = ["mint", "yellow", "pink", "green"] as const;

function StatNum({ value, suffix, isPreview }: { value: number; suffix?: string; isPreview?: boolean }) {
	if (isPreview) {
		return <strong style={{ fontSize: 19, fontWeight: 900, color: "var(--ij-ink-strong)" }}>{value}{suffix || ""}</strong>;
	}
	return <CountUp end={value} isCounting={true} duration={1} variant="island" size="small" suffix={suffix} />;
}

function RankBarList({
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
		<div style={{ display: "grid", gap: 9 }}>
			{items.map((row, idx) => {
				const pct = Math.max(6, Math.round((row.count / max) * 100));
				const labelEl = row.href ? (
					<a
						href={row.href}
						style={{
							color: "var(--ij-ink-strong)",
							fontWeight: 700,
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
						}}
					>
						{row.name}
					</a>
				) : (
					<span style={{ color: "var(--ij-ink-strong)", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
						{row.name}
					</span>
				);
				return (
					<div key={row.name + idx} style={{ display: "grid", gap: 3 }}>
						<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12 }}>
							<span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
								<span
									style={{
										width: 18,
										height: 18,
										borderRadius: 6,
										background: idx < 3 ? "var(--ij-mint-soft)" : "var(--ij-paper-deep)",
										color: idx < 3 ? "var(--ij-mint)" : "var(--ij-ink-soft)",
										display: "inline-flex",
										alignItems: "center",
										justifyContent: "center",
										fontSize: 10.5,
										fontWeight: 800,
										flexShrink: 0,
									}}
								>
									{idx + 1}
								</span>
								{labelEl}
							</span>
							<span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--ij-ink-soft)", fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
								{row.count}
							</span>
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
		navigator.clipboard?.writeText(snippet).then(() => {
			setCopied(true);
			setTimeout(() => setCopied(false), 1800);
		}).catch(() => {});
	};

	return (
		<div className="ij-tape-wrap">
			<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
			<Card pattern="app-yellow" className="ij-widget-card">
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
					<ul style={{ margin: 0, paddingLeft: 16, display: "grid", gap: 6, fontSize: 12.5, lineHeight: 1.65, color: "var(--ij-ink)" }}>
						<li>原创内容为主，保持正常可访问与 HTTPS。</li>
						<li>先添加本站友链再提交申请，审核通过后自动收录。</li>
						<li>提供 RSS 地址可同步进入本站「朋友圈」动态流。</li>
					</ul>
					<div style={{ marginTop: 10 }}>
						<a href="/friends/">
							<Button size="small" type="default" icon={<IslandIcon name="friends" size={14} />}>
								前往友人账申请
							</Button>
						</a>
					</div>
				</Card>
			);

		case "friend-stats":
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="friends" size={18} />
							<span>{title || "友人账统计"}</span>
						</span>
					</div>
					<div className="ij-stat-grid">
						<div className="ij-stat-tile">
							<StatNum value={friends?.total ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">全部友链</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={friends?.recommended ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">站长推荐</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={friends?.subscribed ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">RSS 订阅</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={friends?.tags.length ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">友链标签</div>
						</div>
					</div>
				</Card>
			);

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
						<NoData variant="simple" size="small" title="暂无友圈动态" />
					) : (
						<div style={{ display: "grid", gap: 8 }}>
							{friends.recentArticles.slice(0, 4).map((a, idx) => (
								<a
									key={a.link + idx}
									href={a.link}
									target="_blank"
									rel="noopener noreferrer"
									style={{
										display: "grid",
										gap: 3,
										padding: "8px 10px",
										borderRadius: 12,
										background: "color-mix(in srgb, var(--ij-paper) 84%, transparent)",
										border: "1px solid var(--ij-border)",
									}}
								>
									<span style={{ fontSize: 12.5, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
										{a.title}
									</span>
									<span style={{ fontSize: 11, color: "var(--ij-ink-soft)" }}>
										{a.author} · {a.published}
									</span>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		case "friend-status": {
			const total = Math.max(1, friends?.total ?? 0);
			const healthy = friends?.healthy ?? 0;
			const sub = friends?.subscribed ?? 0;
			const healthyPct = friends?.total ? Math.round((healthy / total) * 100) : 100;
			const rssPct = friends?.total ? Math.round((sub / total) * 100) : 0;
			return (
				<Card key={id} pattern="app-blue" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="check" size={18} />
							<span>{title || "友链巡检状态"}</span>
						</span>
						<Tag size="small" variant="soft" color="app-green">
							在线
						</Tag>
					</div>
					<div style={{ display: "grid", gap: 10 }}>
						<div style={{ display: "grid", gap: 4 }}>
							<div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: "var(--ij-ink-soft)" }}>
								<span>状态健康友链</span>
								<span>{healthy}/{friends?.total ?? 0}</span>
							</div>
							<Progress percent={healthyPct} size="small" tone="green" showInfo={false} />
						</div>
						<div style={{ display: "grid", gap: 4 }}>
							<div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: "var(--ij-ink-soft)" }}>
								<span>RSS 订阅覆盖率</span>
								<span>{rssPct}%</span>
							</div>
							<Progress percent={rssPct} size="small" tone="mint" showInfo={false} />
						</div>
					</div>
				</Card>
			);
		}

		case "friend-tags":
			return (
				<Card key={id} pattern="app-pink" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="tags" size={18} />
							<span>{title || "友链兴趣标签"}</span>
						</span>
					</div>
					{!friends || friends.tags.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无标签" />
					) : (
						<div className="ij-tag-cloud">
							{friends.tags.slice(0, 14).map((t, idx) => (
								<a key={t.name} href="/friends/">
									<Tag size="small" variant="soft" color={TAG_PALETTE[idx % TAG_PALETTE.length]}>
										#{t.name} ({t.count})
									</Tag>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		/* ================= 2. 朋友圈 4 卡 ================= */
		case "circle-stats":
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="circle" size={18} />
							<span>{title || "友圈数据概览"}</span>
						</span>
						<Tag size="small" variant="soft" color="app-teal">
							LIVE
						</Tag>
					</div>
					<div className="ij-stat-grid">
						<div className="ij-stat-tile">
							<StatNum value={circle?.totalArticles ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">收录文章</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={circle?.subscribedFriends ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">订阅友链</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={circle?.recentWeekArticles ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">近 7 日更新</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={circle?.totalFriends ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">友人总数</div>
						</div>
					</div>
				</Card>
			);

		case "circle-sources":
			return (
				<Card key={id} pattern="default" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="friends" size={18} />
							<span>{title || "订阅源列表"}</span>
						</span>
					</div>
					{!circle || circle.sources.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无订阅博主" />
					) : (
						<div className="ij-cat-list">
							{circle.sources.slice(0, 8).map((s) => (
								<a key={s.name} href="/circle/" className="ij-cat-item">
									<span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
										<Avatar size={24} src={s.avatar || undefined} alt={s.name}>
											{s.name.slice(0, 1)}
										</Avatar>
										<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
									</span>
									<Tag size="small" variant="soft" color="app-teal">
										{s.count} 篇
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
					{!circle || circle.sources.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无榜单数据" />
					) : (
						<div style={{ display: "grid", gap: 8 }}>
							{circle.sources
								.slice()
								.sort((a, b) => b.count - a.count)
								.slice(0, 5)
								.map((s, idx) => (
									<div
										key={s.name}
										style={{
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											gap: 8,
											padding: "7px 10px",
											borderRadius: 12,
											background: "color-mix(in srgb, var(--ij-paper) 84%, transparent)",
											border: "1px solid var(--ij-border)",
										}}
									>
										<div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
											<Tag size="small" variant="solid" color={idx === 0 ? "app-yellow" : idx === 1 ? "app-teal" : "app-orange"}>
												{idx + 1}
											</Tag>
											<div style={{ minWidth: 0 }}>
												<div style={{ fontSize: 12.5, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
													{s.name}
												</div>
												{s.latest && <div style={{ fontSize: 10.5, color: "var(--ij-ink-soft)" }}>更新 {s.latest}</div>}
											</div>
										</div>
										<span style={{ fontSize: 12, fontWeight: 800, color: "var(--ij-mint)", flexShrink: 0 }}>{s.count} 篇</span>
									</div>
								))}
						</div>
					)}
				</Card>
			);

		case "circle-unsub":
			return (
				<Card key={id} type="dashed" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="rss" size={18} />
							<span>{title || "RSS 收录说明"}</span>
						</span>
					</div>
					<p style={{ margin: "0 0 10px", fontSize: 12.5, lineHeight: 1.68, color: "var(--ij-ink-soft)" }}>
						朋友圈会自动探测已启用友链的 rss.xml / atom.xml / feed.xml，并定时聚合更新最新博文。
					</p>
					{circle && circle.unsubscribed.length > 0 && (
						<div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 10 }}>
							{circle.unsubscribed.slice(0, 6).map((name) => (
								<Tag key={name} size="small" variant="soft" color="brown">
									{name}
								</Tag>
							))}
						</div>
					)}
					<a href="/friends/">
						<Button size="small" type="primary" icon={<IslandIcon name="friends" size={14} />}>
							提交博客加入友圈
						</Button>
					</a>
				</Card>
			);

		/* ================= 3. 音乐馆 5 卡 ================= */
		case "music-overview":
			return (
				<Card key={id} pattern="app-orange" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="music" size={18} />
							<span>{title || "音乐馆藏概览"}</span>
						</span>
					</div>
					<div className="ij-stat-grid">
						<div className="ij-stat-tile">
							<StatNum value={music?.playlistCount ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">精选歌单</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={music?.trackCount ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">收录曲目</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={music?.favoriteCount ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">红心收藏</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={Math.max(1, Math.round((music?.totalDurationSec ?? 0) / 60))} suffix="m" isPreview={isPreview} />
							<div className="ij-stat-label">曲库时长</div>
						</div>
					</div>
				</Card>
			);

		case "music-player": {
			const track = music?.recentTracks?.[0] || data.musicTracks?.[0] || null;
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="vinyl" size={18} />
							<span>{title || "黑胶唱片角"}</span>
						</span>
						<a href="/music/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
							完整播放
						</a>
					</div>
					{!track ? (
						<NoData variant="simple" size="small" title="暂无曲目" />
					) : (
						<div style={{ display: "flex", alignItems: "center", gap: 12 }}>
							<div
								style={{
									width: 54,
									height: 54,
									borderRadius: "50%",
									overflow: "hidden",
									border: "3px solid var(--ij-ink-strong)",
									flexShrink: 0,
									background: "var(--ij-paper-deep)",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
								}}
							>
								{track.cover ? (
									<img src={track.cover} alt={track.title} referrerPolicy="no-referrer" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
								) : (
									<IslandIcon name="vinyl" size={24} />
								)}
							</div>
							<div style={{ minWidth: 0, flex: 1 }}>
								<div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
									{track.title}
								</div>
								<div style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>{track.artist}</div>
								{track.playlistTitle && (
									<div style={{ marginTop: 4 }}>
										<Tag size="small" variant="soft" color="app-orange">
											{track.playlistTitle}
										</Tag>
									</div>
								)}
							</div>
						</div>
					)}
				</Card>
			);
		}

		case "music-categories":
			return (
				<Card key={id} pattern="app-pink" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="tags" size={18} />
							<span>{title || "曲风分类标签"}</span>
						</span>
					</div>
					{!music || music.categories.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无流派标签" />
					) : (
						<div className="ij-tag-cloud">
							{music.categories.slice(0, 12).map((c, idx) => (
								<a key={c.name} href="/music/">
									<Tag size="small" variant="soft" color={TAG_PALETTE[idx % TAG_PALETTE.length]}>
										{c.name} ({c.count})
									</Tag>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		case "music-playlists":
			return (
				<Card key={id} pattern="default" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="playlist" size={18} />
							<span>{title || "精选歌单"}</span>
						</span>
					</div>
					{!music || music.playlists.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无歌单" />
					) : (
						<div className="ij-cat-list">
							{music.playlists.slice(0, 6).map((pl) => (
								<a key={pl.id} href="/music/" className="ij-cat-item">
									<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pl.title}</span>
									<Tag size="small" variant="soft" color="app-orange">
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
							<IslandIcon name="headphones" size={18} />
							<span>{title || "近期热播曲目"}</span>
						</span>
					</div>
					{!music || music.recentTracks.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无播放记录" />
					) : (
						<div style={{ display: "grid", gap: 7 }}>
							{music.recentTracks.slice(0, 5).map((t, idx) => (
								<a
									key={String(t.id) + idx}
									href="/music/"
									style={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										gap: 8,
										padding: "6px 9px",
										borderRadius: 12,
										background: "color-mix(in srgb, var(--ij-paper) 84%, transparent)",
										border: "1px solid var(--ij-border)",
									}}
								>
									<div style={{ minWidth: 0 }}>
										<div style={{ fontSize: 12.5, fontWeight: 800, color: "var(--ij-ink-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
											{t.title}
										</div>
										<div style={{ fontSize: 11, color: "var(--ij-ink-soft)" }}>{t.artist}</div>
									</div>
									<Tag size="small" variant="soft" color="app-blue">
										#{idx + 1}
									</Tag>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		/* ================= 4. 技能树 5 卡 ================= */
		case "skill-summary":
			return (
				<Card key={id} pattern="app-green" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="skills" size={18} />
							<span>{title || "技能树总览"}</span>
						</span>
					</div>
					<div className="ij-stat-grid">
						<div className="ij-stat-tile">
							<StatNum value={skills?.total ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">掌握技能</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={skills?.categories.length ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">技术领域</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={skills?.projectCount ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">实战项目</div>
						</div>
						<div className="ij-stat-tile">
							<span style={{ fontSize: 18, fontWeight: 900, color: "var(--ij-ink-strong)" }}>{skills?.avgYears ?? "0.0"}y</span>
							<div className="ij-stat-label">平均积累</div>
						</div>
					</div>
				</Card>
			);

		case "skill-levels":
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="trophy" size={18} />
							<span>{title || "熟练度分布"}</span>
						</span>
					</div>
					{!skills || skills.levels.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无技能分布" />
					) : (
						<div style={{ display: "grid", gap: 9 }}>
							{skills.levels.map((lv, idx) => (
								<div key={lv.label} style={{ display: "grid", gap: 3 }}>
									<div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: "var(--ij-ink-soft)" }}>
										<span>{lv.label}</span>
										<span>{lv.count} 项 ({lv.pct}%)</span>
									</div>
									<Progress percent={lv.pct} size="small" tone={BAR_TONES[idx % BAR_TONES.length]} showInfo={false} />
								</div>
							))}
						</div>
					)}
				</Card>
			);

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
						<div style={{ display: "grid", gap: 8 }}>
							{skills.topLearning.slice(0, 5).map((sk) => (
								<a key={sk.id} href={`/skills/${sk.id}/`} className="ij-cat-item">
									<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sk.name}</span>
									<Tag size="small" variant="soft" color="app-teal">
										{sk.days} 天
									</Tag>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		case "skill-categories":
			return (
				<Card key={id} pattern="app-pink" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="folder" size={18} />
							<span>{title || "技能领域分类"}</span>
						</span>
					</div>
					{!skills || skills.categories.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无技能分类" />
					) : (
						<div className="ij-tag-cloud">
							{skills.categories.map((c, idx) => (
								<a key={c.name} href="/skills/">
									<Tag size="small" variant="soft" color={TAG_PALETTE[idx % TAG_PALETTE.length]}>
										{c.name} ({c.count})
									</Tag>
								</a>
							))}
						</div>
					)}
				</Card>
			);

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
								<a
									key={p.name + idx}
									href={p.url || "/projects/"}
									style={{
										display: "grid",
										gap: 3,
										padding: "8px 10px",
										borderRadius: 12,
										background: "var(--ij-paper-warm)",
										border: "1px solid var(--ij-border)",
									}}
								>
									<span style={{ fontSize: 12.5, fontWeight: 800, color: "var(--ij-ink-strong)" }}>{p.name}</span>
									{p.desc && (
										<span style={{ fontSize: 11.5, color: "var(--ij-ink-soft)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
											{p.desc}
										</span>
									)}
								</a>
							))}
						</div>
					)}
				</Card>
			);

		/* ================= 5. 仪表盘 & 全站数据分析 11 卡 + visit-stats ================= */
		case "visit-stats":
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="dashboard" size={18} />
							<span>{title || "海岛访问统计"}</span>
						</span>
						<a href="/dashboard/" style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
							仪表盘
						</a>
					</div>
					<div className="ij-stat-grid">
						<div className="ij-stat-tile">
							<StatNum value={analytics?.todayPv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">今日浏览</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.todayUv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">今日访客</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.allTimePv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">累计浏览</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.allTimeUv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">累计访客</div>
						</div>
					</div>
				</Card>
			);

		case "dash-status":
			return (
				<Card key={id} pattern="app-green" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="compass" size={18} />
							<span>{title || "海岛运行状态"}</span>
						</span>
						<Tag size="small" variant="solid" color="app-green">
							在线
						</Tag>
					</div>
					<div style={{ display: "grid", gap: 8, fontSize: 12.5 }}>
						<div className="ij-cat-item">
							<span>安全航行</span>
							<strong>{data.stats.days} 天</strong>
						</div>
						<div className="ij-cat-item">
							<span>当前在线</span>
							<strong>{analytics?.online ?? 1} 人</strong>
						</div>
						<div className="ij-cat-item">
							<span>公开文章</span>
							<strong>{data.stats.posts} 篇</strong>
						</div>
					</div>
				</Card>
			);

		case "dash-content":
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="book" size={18} />
							<span>{title || "创作内容构成"}</span>
						</span>
					</div>
					<div className="ij-stat-grid">
						<div className="ij-stat-tile">
							<StatNum value={data.stats.posts} isPreview={isPreview} />
							<div className="ij-stat-label">文章</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.diaryCount ?? data.latestMoments.length} isPreview={isPreview} />
							<div className="ij-stat-label">日记</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.albumCount ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">相册</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.photoCount ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">照片</div>
						</div>
					</div>
				</Card>
			);

		case "dash-today":
			return (
				<Card key={id} pattern="app-orange" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="sun" size={18} />
							<span>{title || "今日实时脉冲"}</span>
						</span>
						{analytics?.isDemo && (
							<Tag size="small" variant="soft" color="app-orange">
								预览
							</Tag>
						)}
					</div>
					<div className="ij-stat-grid">
						<div className="ij-stat-tile">
							<StatNum value={analytics?.todayPv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">今日 PV</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.todayUv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">今日 UV</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.yesterdayPv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">昨日 PV</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.yesterdayUv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">昨日 UV</div>
						</div>
					</div>
				</Card>
			);

		case "dash-traffic":
			return (
				<Card key={id} pattern="app-blue" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="dashboard" size={18} />
							<span>{title || "30 日访问流量"}</span>
						</span>
					</div>
					<div className="ij-stat-grid">
						<div className="ij-stat-tile">
							<StatNum value={analytics?.rangePv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">近 30 日 PV</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.rangeUv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">近 30 日 UV</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.allTimePv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">历史总 PV</div>
						</div>
						<div className="ij-stat-tile">
							<StatNum value={analytics?.allTimeUv ?? 0} isPreview={isPreview} />
							<div className="ij-stat-label">历史总 UV</div>
						</div>
					</div>
				</Card>
			);

		case "dash-activity":
			return (
				<Card key={id} pattern="default" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="timeline" size={18} />
							<span>{title || "近期创作动态"}</span>
						</span>
					</div>
					{!analytics || analytics.recentPosts.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无近期文章" />
					) : (
						<div style={{ display: "grid", gap: 7 }}>
							{analytics.recentPosts.slice(0, 5).map((p) => (
								<a key={p.url} href={p.url} className="ij-cat-item">
									<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title}</span>
									<span style={{ fontSize: 11, color: "var(--ij-ink-soft)", flexShrink: 0 }}>{p.published}</span>
								</a>
							))}
						</div>
					)}
				</Card>
			);

		case "dash-popular":
			return (
				<Card key={id} pattern="app-pink" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="star" size={18} />
							<span>{title || "热门内容排行"}</span>
						</span>
					</div>
					<RankBarList rows={analytics?.popular || []} limit={w.collapseAfter || 5} emptyText="暂无热门记录" />
				</Card>
			);

		case "dash-sources":
			return (
				<Card key={id} pattern="app-teal" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="globe" size={18} />
							<span>{title || "访客来源分布"}</span>
						</span>
					</div>
					<RankBarList rows={analytics?.sources || []} limit={w.collapseAfter || 5} emptyText="暂无来源记录" />
				</Card>
			);

		case "dash-devices":
			return (
				<Card key={id} pattern="app-yellow" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="more" size={18} />
							<span>{title || "访问设备占比"}</span>
						</span>
					</div>
					<RankBarList rows={analytics?.devices || []} limit={w.collapseAfter || 4} emptyText="暂无设备记录" />
				</Card>
			);

		case "dash-browsers":
			return (
				<Card key={id} pattern="app-blue" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="compass" size={18} />
							<span>{title || "浏览器分布"}</span>
						</span>
					</div>
					<RankBarList rows={analytics?.browsers || []} limit={w.collapseAfter || 5} emptyText="暂无浏览器记录" />
				</Card>
			);

		case "dash-regions":
			return (
				<Card key={id} pattern="app-green" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="map-pin" size={18} />
							<span>{title || "访客地区排行"}</span>
						</span>
					</div>
					<RankBarList rows={analytics?.regions || []} limit={w.collapseAfter || 5} emptyText="暂无地区数据" />
				</Card>
			);

		case "dash-rhythm": {
			const bars = analytics?.monthlyRhythm || [];
			const maxVal = Math.max(1, ...bars.map((b) => b.count));
			return (
				<Card key={id} pattern="app-orange" className="ij-widget-card">
					<div className="ij-widget-head">
						<span className="ij-widget-head-title">
							<IslandIcon name="feather" size={18} />
							<span>{title || "月度写作节奏"}</span>
						</span>
					</div>
					{bars.length === 0 ? (
						<NoData variant="simple" size="small" title="暂无月度记录" />
					) : (
						<div style={{ display: "grid", gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`, gap: 8, alignItems: "end", height: 96, paddingTop: 10 }}>
							{bars.map((b) => {
								const h = Math.max(12, Math.round((b.count / maxVal) * 62));
								return (
									<div key={b.month} style={{ display: "grid", justifyItems: "center", gap: 4 }}>
										<span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--ij-ink-soft)" }}>{b.count}</span>
										<div style={{ width: "100%", maxWidth: 22, height: h, borderRadius: "8px 8px 4px 4px", background: "linear-gradient(180deg, var(--ij-mint), var(--ij-amber))" }} />
										<span style={{ fontSize: 10, color: "var(--ij-ink-soft)" }}>{b.month.slice(5)}月</span>
									</div>
								);
							})}
						</div>
					)}
				</Card>
			);
		}

		default:
			return undefined;
	}
}
