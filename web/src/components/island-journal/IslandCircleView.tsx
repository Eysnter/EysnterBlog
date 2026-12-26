import React, { useMemo, useState } from "react";
import { Avatar, Button, Card, Input, NoData, Pagination, Tag, Title, type CardProps } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import { orderIslandCenterModules, type IslandCenterModuleItem } from "./island-center-modules";
import "./island-friend-widgets.css";

export interface IslandCircleArticle {
	id: number;
	centerCardInstance?: string;
	title: string;
	link: string;
	summary?: string | null;
	published_at?: string | null;
	author?: string | null;
	friend_id?: number | null;
	friend_name?: string | null;
	friend_avatar?: string | null;
	is_own_site?: boolean;
}

export interface IslandCircleSource {
	friend_id: number;
	name: string;
	avatar?: string | null;
	article_count: number;
}

interface IslandCircleViewProps {
	stats: {
		total_friends: number;
		subscribed_friends: number;
		total_articles: number;
		recent_week_articles: number;
		last_sync_at?: string | null;
	};
	sources: IslandCircleSource[];
	articles: IslandCircleArticle[];
	initialSource?: string;
	centerItems?: readonly IslandCenterModuleItem[];
}

const PATTERNS: NonNullable<CardProps["pattern"]>[] = [
	"default",
	"app-teal",
	"app-yellow",
	"app-pink",
	"app-green",
	"app-orange",
];

const PAGE_SIZE = 12;

export const IslandCircleView: React.FC<IslandCircleViewProps> = ({
	stats,
	sources,
	articles,
	initialSource = "all", centerItems,
}) => {
	const [query, setQuery] = useState("");
	const [selectedSource, setSelectedSource] = useState<string>(initialSource==="own"||sources.some(s=>String(s.friend_id)===initialSource)?initialSource:"all");
	const [page, setPage] = useState(1);
	const [randomIdx, setRandomIdx] = useState(0);

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		return articles.filter((a) => {
			if (selectedSource === "own" && !a.is_own_site) return false;
			if (selectedSource !== "all" && selectedSource !== "own") {
				if (String(a.friend_id ?? "") !== selectedSource) return false;
			}
			if (!q) return true;
			return (
				a.title.toLowerCase().includes(q) ||
				(a.summary || "").toLowerCase().includes(q) ||
				(a.friend_name || a.author || "").toLowerCase().includes(q)
			);
		});
	}, [articles, selectedSource, query]);

	const paged = useMemo(() => {
		const start = (page - 1) * PAGE_SIZE;
		return filtered.slice(start, start + PAGE_SIZE);
	}, [filtered, page]);

	const spotlight = articles.length > 0 ? articles[randomIdx % articles.length] : null;

	const rollRandom = () => {
		if (articles.length <= 1) return;
		setRandomIdx((prev) => (prev + 1 + Math.floor(Math.random() * (articles.length - 1))) % articles.length);
	};

	const orderedModules: Record<string, React.ReactNode> = {
		"center-circle-hero": (<>{/* Torn-paper Header */}
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<div className="ij-torn-card" data-center-card="circle-hero" style={{ padding: "22px 24px" }}>
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="circle" size={24} />
								<span>海岛朋友圈</span>
							</h1>
							<p className="ij-welcome-sub">
								汇聚 {stats.subscribed_friends} 位好友博客的 {stats.total_articles} 篇最新 RSS 动态 · 近 7 日更新 {stats.recent_week_articles} 篇。
							</p>
						</div>
						<a href="/friends/">
							<Button type="primary" size="small" icon={<IslandIcon name="friends" size={15} />}>
								前往友人账
							</Button>
						</a>
					</div>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div></>),
		"center-circle-random": (<>{/* Random Spotlight Card */}
			{spotlight && (
				<Card pattern="app-yellow" className="ij-widget-card" data-center-card="circle-random">
					<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
						<span className="ij-widget-head-title" style={{ fontSize: 13.5, fontWeight: 800 }}>
							<IslandIcon name="sparkle" size={18} />
							<span>随机漂流来信</span>
						</span>
						<Button size="small" type="default" onClick={rollRandom}>
							换一篇看看
						</Button>
					</div>
					<a href={spotlight.link} target="_blank" rel="noopener noreferrer" style={{ display: "grid", gap: 6 }}>
						<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
							<Avatar size={24} src={spotlight.friend_avatar || undefined}>
								{(spotlight.friend_name || spotlight.author || "友").slice(0, 1)}
							</Avatar>
							<strong style={{ fontSize: 13 }}>{spotlight.friend_name || spotlight.author || "友链博主"}</strong>
							<span style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>
								{(spotlight.published_at || "").slice(0, 10)}
							</span>
						</div>
						<div style={{ fontSize: 17, fontWeight: 900, color: "var(--ij-ink-strong)" }} className="ij-marker-link">
							{spotlight.title}
						</div>
						{spotlight.summary && (
							<p style={{ margin: 0, fontSize: 13, color: "var(--ij-ink-soft)", lineHeight: 1.6 }}>
								{spotlight.summary.slice(0, 140)}
							</p>
						)}
					</a>
				</Card>
			)}</>),
		"center-circle-filter": (<>{/* Search & Friend Source Filter */}
			<div id="ij-circle-results" data-center-card="circle-toolbar" style={{ display: "grid", gap: 10 }}>
				<div className="ij-comment-inputs">
					<Input
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setPage(1);
						}}
						placeholder="搜索朋友圈文章标题、摘要或博主名..."
						allowClear
						onClear={() => {
							setQuery("");
							setPage(1);
						}}
						prefix={<IslandIcon name="search" size={16} />}
					/>
				</div>
				<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
					<button className="ij-source-filter" type="button" aria-pressed={selectedSource==="all"} onClick={()=>{setSelectedSource("all");setPage(1)}}>全部动态 ({articles.length})</button>
					{articles.some(a=>a.is_own_site)&&<button className="ij-source-filter" type="button" aria-pressed={selectedSource==="own"} onClick={()=>{setSelectedSource(selectedSource==="own"?"all":"own");setPage(1)}}>本站主理人 ({articles.filter(a=>a.is_own_site).length})</button>}
					{sources.map(s=><button className="ij-source-filter" type="button" key={s.friend_id} aria-pressed={selectedSource===String(s.friend_id)} onClick={()=>{setSelectedSource(selectedSource===String(s.friend_id)?"all":String(s.friend_id));setPage(1)}}>{s.name} ({s.article_count})</button>)}
				</div>
			</div></>),
		"center-circle-list": (<><Title variant="ribbon" size="small" color="app-green">
				友圈来信 ({filtered.length})
			</Title>

			{paged.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="search" size="small" title="暂无匹配的友圈文章" />
				</Card>
			) : (
				<div className="ij-post-grid">
					{paged.map((art, idx) => (
						<a
							key={art.id || art.link}
							href={art.link}
							target="_blank"
							rel="noopener noreferrer"
							style={{ display: "block" }}
						>
							<Card pattern={PATTERNS[idx % PATTERNS.length]} hoverable className="ij-post-card" data-center-card="circle-article" data-center-card-instance={art.centerCardInstance}>
								<div className="ij-post-meta-top">
									<div style={{ display: "flex", alignItems: "center", gap: 7 }}>
										<Avatar size={26} src={art.friend_avatar || undefined}>
											{(art.friend_name || art.author || "友").slice(0, 1)}
										</Avatar>
										<strong style={{ fontSize: 12.5, color: "var(--ij-ink-strong)" }}>
											{art.friend_name || art.author || "友链博主"}
										</strong>
									</div>
									<span className="ij-post-date">
										<IslandIcon name="calendar" size={13} />
										<span>{(art.published_at || "").slice(0, 10) || "近期"}</span>
									</span>
								</div>
								<h3 className="ij-post-title">
									<span className="ij-marker-link">{art.title}</span>
								</h3>
								<p className="ij-post-excerpt">
									{art.summary || "点击阅读好友博客原文。"}
								</p>
							</Card>
						</a>
					))}
				</div>
			)}</>),
		"center-circle-pagination": (<>{filtered.length > PAGE_SIZE && (
				<div data-center-card="circle-pagination" style={{ display: "flex", justifyContent: "center" }}>
					<Pagination
						total={filtered.length}
						current={page}
						pageSize={PAGE_SIZE}
						variant="teal"
						showTotal={true}
						onChange={(p) => setPage(p)}
					/>
				</div>
			)}</>),
	};
	return (
		<div style={{ display: "grid", gap: 20 }}>
			{orderIslandCenterModules(centerItems, Object.keys(orderedModules)).map(id=>(
				<div key={id} data-island-center-module={id} style={{display:"contents"}}>{orderedModules[id]}</div>
			))}
		</div>
	);
};
