import React, { useMemo, useState } from "react";
import { Card, Input, NoData, Tabs, Tag, Title } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import "./island-archive.css";

export interface IslandArchivePost {
	slug: string;
	url: string;
	title: string;
	published: string;
	category: string;
	tags: string[];
	words?: number;
}

interface IslandArchiveViewProps {
	defaultTab?: "year" | "category" | "tag";
	initialCategory?: string;
	initialTag?: string;
	posts: IslandArchivePost[];
}

function ArchiveFilters({ items, selected, select, total, tags = false }: {
	items: { name: string; count: number }[];
	selected: string;
	select: (name: string) => void;
	total: number;
	tags?: boolean;
}) {
	return (
		<Card pattern="default" className="ij-widget-card">
			<div className="ij-tag-cloud" role="group" aria-label={tags ? "按标签筛选" : "按分类筛选"}>
				<button className="ij-filter-chip" type="button" aria-pressed={!selected} onClick={() => select("")}>
					{tags ? "全部标签" : "全部分类"} ({total})
				</button>
				{items.map(({ name, count }) => (
					<button key={name} className="ij-filter-chip" type="button" aria-pressed={selected === name}
						onClick={() => select(selected === name ? "" : name)}>
						{tags && "#"}{name} ({count})
					</button>
				))}
			</div>
		</Card>
	);
}

export const IslandArchiveView: React.FC<IslandArchiveViewProps> = ({
	defaultTab = "year",
	initialCategory = "",
	initialTag = "",
	posts,
}) => {
	const [activeTab, setActiveTab] = useState<string>(defaultTab);
	const [query, setQuery] = useState("");
	const [selectedCategory, setSelectedCategory] = useState(initialCategory);
	const [selectedTag, setSelectedTag] = useState(initialTag);

	const categories = useMemo(() => {
		const map = new Map<string, number>();
		for (const p of posts) {
			const c = p.category?.trim() || "未分类";
			map.set(c, (map.get(c) || 0) + 1);
		}
		return Array.from(map, ([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
	}, [posts]);

	const tags = useMemo(() => {
		const map = new Map<string, number>();
		for (const p of posts) {
			for (const t of new Set(p.tags || [])) {
				map.set(t, (map.get(t) || 0) + 1);
			}
		}
		return Array.from(map, ([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
	}, [posts]);

	const filteredPosts = useMemo(() => {
		const q = query.trim().toLowerCase();
		return posts.filter((p) => {
			if (activeTab === "category" && selectedCategory && (p.category?.trim() || "未分类") !== selectedCategory) {
				return false;
			}
			if (activeTab === "tag" && selectedTag && !(p.tags || []).includes(selectedTag)) {
				return false;
			}
			if (!q) return true;
			return (
				p.title.toLowerCase().includes(q) ||
				(p.category || "").toLowerCase().includes(q) ||
				(p.tags || []).some((t) => t.toLowerCase().includes(q))
			);
		});
	}, [posts, activeTab, selectedCategory, selectedTag, query]);

	const groupedByYear = useMemo(() => {
		const map = new Map<string, IslandArchivePost[]>();
		for (const p of filteredPosts) {
			const yr = (p.published || "").slice(0, 4) || "未知";
			const list = map.get(yr) || [];
			list.push(p);
			map.set(yr, list);
		}
		return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
	}, [filteredPosts]);

	const renderPostRows = (list: IslandArchivePost[], byYear = false) => {
		if (list.length === 0) {
			return <NoData variant="search" size="small" title="没有符合条件的手账文章" />;
		}
		return (
			<ol className="ij-archive-rows">
				{list.map((p) => (
					<li key={p.slug}>
						<a href={p.url}>
							<time dateTime={p.published || undefined}>
								{(byYear ? p.published?.slice(5, 10) : p.published?.slice(0, 10)) || p.published || "—"}
							</time>
							<strong className="ij-marker-link">{p.title}</strong>
							{p.category && <span>{p.category}</span>}
						</a>
					</li>
				))}
			</ol>
		);
	};

	const tabItems = [
		{
			key: "year",
			label: (
				<span className="ij-archive-tab-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
					<IslandIcon name="archive" size={16} />
					<span>按年份归档</span>
				</span>
			),
			children: (
				<div style={{ display: "grid", gap: 18, paddingTop: 12 }}>
					{groupedByYear.length === 0 ? (
						<NoData variant="search" size="small" title="暂无匹配文章" />
					) : (
						groupedByYear.map(([yr, list]) => (
							<Card key={yr} pattern="default" className="ij-widget-card">
								<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
									<Title variant="tab" size="small" color="app-teal">
										{yr} 年
									</Title>
									<Tag size="small" variant="soft" color="app-yellow">
										{list.length} 篇
									</Tag>
								</div>
								{renderPostRows(list, true)}
							</Card>
						))
					)}
				</div>
			),
		},
		{
			key: "category",
			label: (
				<span className="ij-archive-tab-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
					<IslandIcon name="folder" size={16} />
					<span>按分类 ({categories.length})</span>
				</span>
			),
			children: (
				<div style={{ display: "grid", gap: 16, paddingTop: 12 }}>
					<ArchiveFilters items={categories} selected={selectedCategory} select={setSelectedCategory} total={posts.length} />
					<Card pattern="default" className="ij-widget-card">
						{renderPostRows(filteredPosts)}
					</Card>
				</div>
			),
		},
		{
			key: "tag",
			label: (
				<span className="ij-archive-tab-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
					<IslandIcon name="tags" size={16} />
					<span>按标签 ({tags.length})</span>
				</span>
			),
			children: (
				<div style={{ display: "grid", gap: 16, paddingTop: 12 }}>
					<ArchiveFilters tags items={tags} selected={selectedTag} select={setSelectedTag} total={posts.length} />
					<Card pattern="default" className="ij-widget-card">
						{renderPostRows(filteredPosts)}
					</Card>
				</div>
			),
		},
	];

	return (
		<div className="ij-archive-root" style={{ display: "grid", gap: 18 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<h1 className="ij-welcome-title">
						<IslandIcon name="archive" size={24} />
						<span>海岛手账档案室</span>
					</h1>
					<p className="ij-welcome-sub">
						共收录 {posts.length} 篇公开手账 · {categories.length} 个分类 · {tags.length} 枚贴纸标签。
					</p>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			<div className="ij-comment-inputs">
				<Input
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="快速检索归档标题、分类或标签..."
					allowClear
					onClear={() => setQuery("")}
					prefix={<IslandIcon name="search" size={16} />}
				/>
			</div>

			<Tabs
				items={tabItems}
				activeKey={activeTab}
				onChange={(k) => setActiveTab(k)}
				aria-label="档案室视图切换"
			/>
		</div>
	);
};
