import { widgetType } from "@utils/island-center-layout";
import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Carousel, Divider, NoData, Pagination, Tag, Title, type TagColor } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import type {IslandCenterItem} from "@utils/island-center-layout";
import {IslandCenterAnalytics, IslandCenterTags, type CenterTag, type IslandCenterAnalyticsData} from "./IslandCenterAnalytics";
import { translateIsland,useIslandLanguage,type IslandLanguage } from "./island-locale";
import type { IslandPostSummary } from "./types";
import { readIslandDisplayPrefs } from "./island-display-prefs";
import { IslandArticleCard } from "./IslandArticleCard";
import type { IslandArticleCardSettings } from "./island-article-card-settings";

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
	excludeFeaturedDefault?: boolean;
	showCategoryBar?: boolean;
	centerCardInstances?: Record<string, string>;
	cardSettings?: IslandArticleCardSettings;
	centerItems?: readonly IslandCenterItem[];
	centerTags?: CenterTag[];
	centerAnalytics?: IslandCenterAnalyticsData;
	designPreview?: boolean;
	initialLanguage?:IslandLanguage;
}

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
	excludeFeaturedDefault = false,
	showCategoryBar = true,
	centerCardInstances = {},
	cardSettings,
	centerItems,
	centerTags = [],
	centerAnalytics,
	designPreview = false,
	initialLanguage="zh-CN",
}) => {
	const [activeCat, setActiveCat] = useState<string>("");
	const [excludeFeatured, setExcludeFeatured] = useState(excludeFeaturedDefault);
	useEffect(() => {
		if (designPreview) return;
		const sync = () => setExcludeFeatured((readIslandDisplayPrefs().excludeFeatured ?? excludeFeaturedDefault) === true);
		sync();
		window.addEventListener("island-display-change", sync);
		return () => window.removeEventListener("island-display-change", sync);
	}, [designPreview,excludeFeaturedDefault]);
	const language=useIslandLanguage(initialLanguage);
	const t=(key:string)=>translateIsland(key,language);
	const coverCount=language==="en"?`${totalPosts} public posts`:language==="ja"?`公開記事 ${totalPosts} 件`:`${t("共收录")} ${totalPosts} ${t("篇公开手账")}`;

	const visiblePosts = useMemo(() => {
		if (!activeCat) {
			const featuredVisible=showHomeCarousel && currentPage===1 && (!centerItems || centerItems.some(item=>item.id==="center-home-featured"));
			return excludeFeatured && featuredVisible ? posts.filter(post=>!featuredPosts.some(feature=>feature.slug===post.slug)) : posts;
		}
		return posts.filter((p) => (p.category || "未分类") === activeCat);
	}, [posts, activeCat, excludeFeatured, featuredPosts, showHomeCarousel, currentPage, centerItems]);

	const handlePageChange = (nextPage: number) => {
		const target = nextPage <= 1 ? "/" : `/${nextPage}/`;
		if (designPreview) return;
		if (window.swup) window.swup.navigate(target, { animate: false });
		else window.location.assign(target);
	};

	const welcome=(<>
			<Card pattern="app-yellow" className="ij-welcome-card">
				<div className="ij-welcome-row">
					<div>
						<h1 className="ij-welcome-title">
							<IslandIcon name="sailboat" size={24} />
							<span>{t("欢迎登岛")} · {siteName}</span>
						</h1>
						<p className="ij-welcome-sub">{bio}</p>
					</div>
					<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
						<a href="/moments/">
							<Button type="primary" size="small" icon={<IslandIcon name="notebook" size={15} />}>
								{t("翻看日记")}
							</Button>
						</a>
						<a href="/guestbook/">
							<Button type="default" size="small" icon={<IslandIcon name="comment" size={15} />}>
								{t("写张留言")}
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
							{t("全部本页")} ({posts.length})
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

	</>);
	const featured=(<>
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
												{t(post.pinned ? "岛主置顶手账" : "近期精选")}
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
										<a href={post.url} className="ij-post-title-link">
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
											<a href={post.url} className="ij-post-title-link">
												<Button type="primary" size="small" icon={<IslandIcon name="book" size={15} />}>{t("展开阅读")}</Button>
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

	</>);
	const feed=(<>
			<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
				<Title variant="ribbon" size="middle" color="app-teal">
					{activeCat ? `${t("本页筛选")} · ${activeCat}` : currentPage === 1 ? t("最新海岛手账") : language==="en"?`Island Journal · Page ${currentPage}`:language==="ja"?`島の日記帳 · ${currentPage}ページ`:`${t("海岛手账")} · 第 ${currentPage} ${t("页")}`}
				</Title>
				<div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5, fontWeight: 700, color: "var(--ij-ink-soft)" }}>
					{activeCat && (
						<a
							href={`/categories/?category=${encodeURIComponent(activeCat)}`}
							className="ij-filter-action" style={{ color: "var(--ij-mint)" }}
						>
							{language==="en"?`All posts in ${activeCat} →`:language==="ja"?`「${activeCat}」の記事一覧 →`:`查看「${activeCat}」全站文章 →`}
						</a>
					)}
					<span>{coverCount}</span>
				</div>
			</div>

			{/* 2-Column Patterned Article Grid */}
			{visiblePosts.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData
						variant="default"
						title={t("当前筛选下还没有手账")}
						description={t("切换其他分类标签，或点击查看本页全部文章")}
						extra={
							activeCat ? (
								<Button type="primary" size="small" onClick={() => setActiveCat("")}>{t("显示本页全部")}</Button>
							) : null
						}
					/>
				</Card>
			) : (
				<div className="ij-post-grid">
					{visiblePosts.map((post, idx) => <IslandArticleCard key={post.slug} post={post} index={idx} instanceId={centerCardInstances[post.slug]} settings={cardSettings} t={t}/>)}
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
		</>);
	const order=centerItems??["center-home-welcome","center-home-featured","center-home-posts"].map(id=>({id,slot:"top" as const}));
	return <>{order.map(item=>widgetType(item.id)==="tags"?<IslandCenterTags key={item.id} item={item} tags={centerTags}/>:item.id==="dash-activity"||widgetType(item.id)==="dash-rhythm"?centerAnalytics&&<IslandCenterAnalytics key={item.id} item={item} data={centerAnalytics}/>:<div key={item.id} data-island-center-module={item.id} style={{display:"contents"}}>{item.id==="center-home-welcome"?welcome:item.id==="center-home-featured"?featured:item.id==="center-home-posts"?feed:null}</div>)}</>;
};
