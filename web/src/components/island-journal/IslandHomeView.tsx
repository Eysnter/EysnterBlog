import React, { useMemo, useState } from "react";
import { Button, Card, Carousel, Divider, NoData, Pagination, Tag, Title, type CardProps, type TagColor } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type { IslandPostSummary } from "./types";

interface IslandHomeViewProps {
	siteName: string;
	bio: string;
	posts: IslandPostSummary[];
	featuredPosts: IslandPostSummary[];
	categories: { name: string; count: number; url: string }[];
	currentPage: number;
	pageSize: number;
	totalPosts: number;
	showHomeCarousel?: boolean;
	showCategoryBar?: boolean;
	centerCardInstances?: Record<string, string>;
	designPreview?: boolean;
}

const CARD_PATTERNS: NonNullable<CardProps["pattern"]>[] = [
	"default",
	"app-teal",
	"app-yellow",
	"app-pink",
	"app-green",
	"app-orange",
];

const TAG_COLORS: TagColor[] = ["app-teal", "app-pink", "app-yellow", "app-green", "app-blue", "app-orange", "purple"];

export const IslandHomeView: React.FC<IslandHomeViewProps> = ({
	siteName,
	bio,
	posts,
	featuredPosts,
	categories,
	currentPage,
	pageSize,
	totalPosts,
	showHomeCarousel = true,
	showCategoryBar = true,
	centerCardInstances = {},
	designPreview = false,
}) => {
	const [activeCat, setActiveCat] = useState<string>("");

	const visiblePosts = useMemo(() => {
		if (!activeCat) return posts;
		return posts.filter((p) => (p.category || "未分类") === activeCat);
	}, [posts, activeCat]);

	const handlePageChange = (nextPage: number) => {
		const target = nextPage <= 1 ? "/" : `/${nextPage}/`;
		window.location.assign(target);
	};

	return (
		<>
			{/* Welcome Journal Strip */}
			<Card pattern="app-yellow" className="ij-welcome-card">
				<div className="ij-welcome-row">
					<div>
						<h1 className="ij-welcome-title">
							<IslandIcon name="sailboat" size={24} />
							<span>欢迎登岛 · {siteName}</span>
						</h1>
						<p className="ij-welcome-sub">{bio}</p>
					</div>
					<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
						<a href="/moments/">
							<Button type="primary" size="small" icon={<IslandIcon name="notebook" size={15} />}>
								翻看日记
							</Button>
						</a>
						<a href="/guestbook/">
							<Button type="default" size="small" icon={<IslandIcon name="comment" size={15} />}>
								写张留言
							</Button>
						</a>
					</div>
				</div>

				{showCategoryBar && categories.length > 0 && (
					<div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap", marginTop: 14 }}>
						<Tag
							size="small"
							variant={activeCat === "" ? "solid" : "outlined"}
							color="app-teal"
							onClick={() => setActiveCat("")}
						>
							全部本页 ({posts.length})
						</Tag>
						{categories.slice(0, 7).map((cat, idx) => (
							<Tag
								key={cat.name}
								size="small"
								variant={activeCat === cat.name ? "solid" : "soft"}
								color={TAG_COLORS[idx % TAG_COLORS.length]}
								onClick={() => setActiveCat(activeCat === cat.name ? "" : cat.name)}
							>
								{cat.name}
							</Tag>
						))}
					</div>
				)}
			</Card>

			{/* Torn-Paper Featured Carousel (Homepage page 1) */}
			{showHomeCarousel && currentPage === 1 && featuredPosts.length > 0 && (
				<div className="ij-tape-wrap">
					<span className="ij-washi-tape ij-washi-tape--peach" aria-hidden="true" />
					<div className="ij-torn-card">
						<Carousel
							autoplay={!designPreview && featuredPosts.length > 1}
							interval={5500}
							loop={true}
							showArrows={featuredPosts.length > 1}
							showDots={featuredPosts.length > 1}
							pauseOnHover={true}
						>
							{featuredPosts.map((post) => (
								<div
									key={post.slug}
									className={`ij-featured-slide${post.image ? " ij-featured-slide--with-cover" : ""}`}
								>
									{post.image && (
										<a href={post.url} className="ij-polaroid" style={{ display: "block" }}>
											<img
												src={post.image}
												alt={post.title}
												referrerPolicy="no-referrer"
												className="ij-featured-cover"
											/>
										</a>
									)}
									<div style={{ display: "grid", gap: 10 }}>
										<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
											<Tag size="small" variant="solid" color="app-orange">
												{post.pinned ? "岛主置顶手账" : "近期精选"}
											</Tag>
											{post.category && (
												<Tag size="small" variant="soft" color="app-teal">
													{post.category}
												</Tag>
											)}
											<span className="ij-post-date">
												<IslandIcon name="calendar" size={14} />
												<span>{post.published}</span>
											</span>
										</div>
										<a href={post.url}>
											<h2 style={{ margin: 0, fontSize: 22, fontWeight: 900, lineHeight: 1.35, color: "var(--ij-ink-strong)" }}>
												<span className="ij-marker-link">{post.title}</span>
											</h2>
										</a>
										{post.description && (
											<p style={{ margin: 0, fontSize: 13.5, color: "var(--ij-ink-soft)", lineHeight: 1.65 }}>
												{post.description.slice(0, 130)}
											</p>
										)}
										<div>
											<a href={post.url}>
												<Button type="primary" size="small" icon={<IslandIcon name="book" size={15} />}>
													展开阅读
												</Button>
											</a>
										</div>
									</div>
								</div>
							))}
						</Carousel>
					</div>
					<div className="ij-torn-edge" aria-hidden="true" />
				</div>
			)}

			{/* Ribbon Section Header */}
			<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
				<Title variant="ribbon" size="middle" color="app-teal">
					{activeCat ? `本页筛选 · ${activeCat}` : currentPage === 1 ? "最新海岛手账" : `海岛手账 · 第 ${currentPage} 页`}
				</Title>
				<div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5, fontWeight: 700, color: "var(--ij-ink-soft)" }}>
					{activeCat && (
						<a
							href={`/categories/?category=${encodeURIComponent(activeCat)}`}
							style={{ color: "var(--ij-mint)", textDecoration: "underline" }}
						>
							查看「{activeCat}」全站文章 →
						</a>
					)}
					<span>共收录 {totalPosts} 篇公开手账</span>
				</div>
			</div>

			{/* 2-Column Patterned Article Grid */}
			{visiblePosts.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData
						variant="default"
						title="当前筛选下还没有手账"
						description="切换其他分类标签，或点击查看本页全部文章"
						extra={
							activeCat ? (
								<Button type="primary" size="small" onClick={() => setActiveCat("")}>
									显示本页全部
								</Button>
							) : null
						}
					/>
				</Card>
			) : (
				<div className="ij-post-grid">
					{visiblePosts.map((post, idx) => {
						const pattern = CARD_PATTERNS[idx % CARD_PATTERNS.length];
						const readMin = Math.max(1, Math.ceil((post.words || 250) / 250));
						return (
							<Card key={post.slug} pattern={pattern} hoverable className="ij-post-card" data-center-card="home-post-card" data-center-card-instance={centerCardInstances[post.slug]}>
								{post.image && (
									<a href={post.url} className="ij-post-cover-wrap">
										<img src={post.image} alt={post.title} loading="lazy" referrerPolicy="no-referrer" />
									</a>
								)}

								<div className="ij-post-meta-top">
									<div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
										{post.pinned && (
											<Tag size="small" variant="solid" color="app-orange">
												置顶
											</Tag>
										)}
										{post.category && (
											<a href={`/categories/?category=${encodeURIComponent(post.category)}`}>
												<Tag size="small" variant="soft" color="app-teal">
													{post.category}
												</Tag>
											</a>
										)}
									</div>
									<span className="ij-post-date">
										<IslandIcon name="calendar" size={14} />
										<time dateTime={post.published}>{post.published}</time>
									</span>
								</div>

								<a href={post.url}>
									<h3 className="ij-post-title">
										<span className="ij-marker-link">{post.title}</span>
									</h3>
								</a>

								<p className="ij-post-excerpt">
									{post.description || "点击展开这篇海岛手账，阅读完整笔记与代码示例。"}
								</p>

								<div className="ij-post-footer">
									<div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
										{post.tags.slice(0, 2).map((tag, tIdx) => (
											<a key={tag} href={`/tags/?tag=${encodeURIComponent(tag)}`}>
												<Tag size="small" variant="outlined" color={TAG_COLORS[(idx + tIdx) % TAG_COLORS.length]}>
													#{tag}
												</Tag>
											</a>
										))}
									</div>
									<span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
										<span>{post.words || 0} 字</span>
										<span>·</span>
										<span>{readMin} 分钟</span>
										{typeof post.views === "number" && (
											<>
												<span>·</span>
												<span>{post.views} 浏览</span>
											</>
										)}
									</span>
								</div>
							</Card>
						);
					})}
				</div>
			)}

			<Divider type="ocean-wave" />

			{/* Island Pagination */}
			{totalPosts > pageSize && (
				<div style={{ display: "flex", justifyContent: "center", paddingTop: 4 }}>
					<Pagination
						total={totalPosts}
						current={currentPage}
						pageSize={pageSize}
						variant="teal"
						showTotal={true}
						onChange={(nextPage) => handlePageChange(nextPage)}
					/>
				</div>
			)}
		</>
	);
};
