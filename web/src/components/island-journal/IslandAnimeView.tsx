import React, { useMemo, useState } from "react";
import { Card, Input, NoData, Pagination, Progress, Rate, Tag, Title, type CardProps, type TagColor } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { AnimeItem, AnimeStatus } from "@/data/anime";

const STATUS_META: Record<AnimeStatus, { label: string; color: TagColor }> = {
	watching: { label: "在看", color: "app-teal" },
	completed: { label: "已看完", color: "app-green" },
	planned: { label: "想看", color: "app-yellow" },
	onHold: { label: "搁置", color: "app-orange" },
	dropped: { label: "弃番", color: "app-pink" },
};

const PATTERNS: NonNullable<CardProps["pattern"]>[] = ["default", "app-teal", "app-pink", "app-yellow", "app-green", "purple"];

export const IslandAnimeView: React.FC<{
	title: string;
	description: string;
	animes: AnimeItem[];
	pageSize?: number;
}> = ({ title, description, animes, pageSize = 12 }) => {
	const [status, setStatus] = useState<string>("all");
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		return animes.filter((a) => {
			if (status !== "all" && a.status !== status) return false;
			if (!q) return true;
			return (
				a.title.toLowerCase().includes(q) ||
				(a.description || "").toLowerCase().includes(q) ||
				(a.studio || "").toLowerCase().includes(q) ||
				(a.genres || []).some((g) => g.toLowerCase().includes(q))
			);
		});
	}, [animes, status, query]);

	const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="anime" size={24} />
								<span>{title}</span>
							</h1>
							<p className="ij-welcome-sub">{description || `共收藏 ${animes.length} 部动画番剧手账。`}</p>
						</div>
						<Tag size="medium" variant="soft" color="purple">
							共 {animes.length} 部
						</Tag>
					</div>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<div style={{ display: "grid", gap: 10 }}>
				<div className="ij-comment-inputs">
					<Input
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setPage(1);
						}}
						placeholder="搜索番剧名称、制作公司或题材..."
						allowClear
						onClear={() => {
							setQuery("");
							setPage(1);
						}}
						prefix={<IslandIcon name="search" size={16} />}
					/>
				</div>
				<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
					<Tag
						size="small"
						variant={status === "all" ? "solid" : "outlined"}
						color="app-teal"
						onClick={() => {
							setStatus("all");
							setPage(1);
						}}
					>
						全部 ({animes.length})
					</Tag>
					{(Object.keys(STATUS_META) as AnimeStatus[]).map((st) => {
						const count = animes.filter((a) => a.status === st).length;
						if (count === 0) return null;
						return (
							<Tag
								key={st}
								size="small"
								variant={status === st ? "solid" : "soft"}
								color={STATUS_META[st].color}
								onClick={() => {
									setStatus(status === st ? "all" : st);
									setPage(1);
								}}
							>
								{STATUS_META[st].label} ({count})
							</Tag>
						);
					})}
				</div>
			</div>

			<Title variant="ribbon" size="small" color="purple">
				番剧陈列架 ({filtered.length})
			</Title>

			{paged.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="search" size="small" title="没有找到符合条件的番剧" />
				</Card>
			) : (
				<div className="ij-post-grid">
					{paged.map((item, idx) => {
						const stMeta = STATUS_META[item.status] || STATUS_META.completed;
						const epPct =
							item.progress && item.progress.total > 0
								? Math.min(100, Math.round((item.progress.watched / item.progress.total) * 100))
								: item.status === "completed"
									? 100
									: 0;
						const stars = Math.round((item.rating || 0) / 2);
						return (
							<Card key={item.title + idx} pattern={PATTERNS[idx % PATTERNS.length]} hoverable className="ij-post-card">
								<div style={{ display: "grid", gridTemplateColumns: item.cover ? "94px minmax(0, 1fr)" : "minmax(0, 1fr)", gap: 14 }}>
									{item.cover && (
										<a
											href={item.link || "#"}
											target={item.link ? "_blank" : undefined}
											rel={item.link ? "noopener noreferrer" : undefined}
											className="ij-polaroid"
											style={{ padding: 4, alignSelf: "start" }}
										>
											<img
												src={item.cover}
												alt={item.title}
												loading="lazy"
												referrerPolicy="no-referrer"
												style={{ width: "100%", height: 124, objectFit: "cover", borderRadius: 10, display: "block" }}
											/>
										</a>
									)}
									<div style={{ display: "grid", gap: 6, minWidth: 0 }}>
										<div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
											<Tag size="small" variant="solid" color={stMeta.color}>
												{stMeta.label}
											</Tag>
											{item.year && <span style={{ fontSize: 12, color: "var(--ij-ink-soft)" }}>{item.year}</span>}
										</div>
										<h3 className="ij-post-title" style={{ margin: 0, fontSize: 15.5 }}>
											{item.link ? (
												<a href={item.link} target="_blank" rel="noopener noreferrer" className="ij-marker-link">
													{item.title}
												</a>
											) : (
												item.title
											)}
										</h3>
										{item.rating > 0 && (
											<div style={{ display: "flex", alignItems: "center", gap: 6 }}>
												<Rate value={stars} count={5} size="small" readonly />
												<span style={{ fontSize: 12, fontWeight: 800, color: "var(--ij-ink-soft)" }}>{item.rating}/10</span>
											</div>
										)}
										{item.description && (
											<p style={{ margin: 0, fontSize: 12.5, color: "var(--ij-ink-soft)", lineHeight: 1.55 }}>
												{item.description.slice(0, 80)}
											</p>
										)}
										{item.progress && item.progress.total > 0 && (
											<div style={{ display: "grid", gap: 3, marginTop: 2 }}>
												<div style={{ fontSize: 11.5, color: "var(--ij-ink-soft)" }}>
													进度：{item.progress.watched} / {item.progress.total} 话
												</div>
												<Progress percent={epPct} size="small" tone="mint" showInfo={false} />
											</div>
										)}
									</div>
								</div>
							</Card>
						);
					})}
				</div>
			)}

			{filtered.length > pageSize && (
				<div style={{ display: "flex", justifyContent: "center" }}>
					<Pagination total={filtered.length} current={page} pageSize={pageSize} variant="teal" showTotal onChange={setPage} />
				</div>
			)}
		</div>
	);
};
