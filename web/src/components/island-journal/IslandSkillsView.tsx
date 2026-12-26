import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Chart, CountUp, Input, NoData, Progress, Tag, Title, type CardProps, type ChartSeries, type TagColor } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";
import { orderIslandCenterModules, type IslandCenterModuleItem } from "./island-center-modules";
import type { SkillDetailItem } from "@utils/sections";

export interface IslandSkillRow {
	id: number;
	name: string;
	category: string;
	description?: string;
	level?: string;
	learning_days?: number;
	project_ids: number[];
}

const LEVEL_INFO: Record<string, { label: string; pct: number; color: TagColor; tone: "mint" | "yellow" | "green" | "brown" | "pink" }> = {
	expert: { label: "专家", pct: 96, color: "app-red", tone: "pink" },
	advanced: { label: "熟练", pct: 82, color: "app-orange", tone: "yellow" },
	intermediate: { label: "掌握", pct: 65, color: "app-teal", tone: "mint" },
	junior: { label: "入门", pct: 45, color: "app-green", tone: "green" },
	beginner: { label: "初识", pct: 35, color: "app-green", tone: "green" },
};

const PATTERNS: NonNullable<CardProps["pattern"]>[] = ["default", "app-teal", "app-yellow", "app-pink", "app-green", "app-blue"];

export const IslandSkillsView: React.FC<{
	title: string;
	description: string;
	skills: IslandSkillRow[];
	centerItems?: readonly IslandCenterModuleItem[];
	designPreview?: boolean;
}> = ({ title, description, skills, centerItems, designPreview=false }) => {
	const [mounted, setMounted] = useState(false);
	const [category, setCategory] = useState("all");
	const [query, setQuery] = useState("");

	useEffect(() => {
		setMounted(true);
	}, []);

	const categories = useMemo(() => {
		const m = new Map<string, number>();
		for (const s of skills) {
			const c = s.category || "其他";
			m.set(c, (m.get(c) || 0) + 1);
		}
		return Array.from(m, ([name, count]) => ({ name, count }));
	}, [skills]);

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		return skills.filter((s) => {
			if (category !== "all" && (s.category || "其他") !== category) return false;
			if (!q) return true;
			return s.name.toLowerCase().includes(q) || (s.description || "").toLowerCase().includes(q);
		});
	}, [skills, category, query]);

	const totalDays = skills.reduce((sum, s) => sum + (s.learning_days || 0), 0);
	const chartSeries: ChartSeries[] = [
		{
			name: "技能数量",
			data: categories.map((c) => ({ name: c.name, value: c.count })),
			color: "#19c8b9",
		},
	];

	const orderedModules: Record<string, React.ReactNode> = {
		"center-skills-hero": (<><div className="ij-tape-wrap">
				<span className="ij-washi-tape" aria-hidden="true" />
				<div className="ij-torn-card" data-center-card="skills-main" style={{ padding: "22px 24px" }}>
					<div className="ij-welcome-row">
						<div>
							<h1 className="ij-welcome-title">
								<IslandIcon name="skills" size={24} />
								<span>{title}</span>
							</h1>
							<p className="ij-welcome-sub">{description || "探索技术树与持续成长的技能手账。"}</p>
						</div>
						<div style={{ display: "flex", gap: 10 }}>
							<CountUp end={skills.length} isCounting duration={1} variant="island" size="small" suffix="项" />
							<CountUp end={totalDays} isCounting duration={1.1} variant="island" size="small" suffix="天" />
						</div>
					</div>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div></>),
		"center-skills-radar": (<>{(mounted || designPreview) && categories.length >= 3 && (
				<Card pattern="app-yellow" className="ij-widget-card">
					<div style={{ marginBottom: 10 }}>
						<Title variant="tab" size="small" color="app-yellow">
							技能领域雷达图
						</Title>
					</div>
					<Chart type="radar" height={220} categories={categories.map((c) => c.name)} series={chartSeries} legend={false} />
				</Card>
			)}</>),
		"center-skills-filter": (<><div style={{ display: "grid", gap: 10 }}>
				<div className="ij-comment-inputs">
					<Input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="搜索技能名称或简介..."
						allowClear
						onClear={() => setQuery("")}
						prefix={<IslandIcon name="search" size={16} />}
					/>
				</div>
				<div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
					<Tag size="small" variant={category === "all" ? "solid" : "outlined"} color="app-teal" onClick={() => setCategory("all")}>
						全部 ({skills.length})
					</Tag>
					{categories.map((c) => (
						<Tag
							key={c.name}
							size="small"
							variant={category === c.name ? "solid" : "soft"}
							color="app-green"
							onClick={() => setCategory(category === c.name ? "all" : c.name)}
						>
							{c.name} ({c.count})
						</Tag>
					))}
				</div>
			</div></>),
		"center-skills-list": (<><Title variant="ribbon" size="small" color="app-teal">
				全部技能卡片 ({filtered.length})
			</Title>

			{filtered.length === 0 ? (
				<Card type="dashed" className="ij-widget-card">
					<NoData variant="search" size="small" title="没有找到匹配的技能" />
				</Card>
			) : (
				<div className="ij-post-grid">
					{filtered.map((skill, idx) => {
						const lv = LEVEL_INFO[(skill.level || "beginner").toLowerCase()] || LEVEL_INFO.beginner;
						return (
							<a key={skill.id} href={`/skills/${skill.id}/`} style={{ display: "block" }}>
								<Card pattern={PATTERNS[idx % PATTERNS.length]} hoverable className="ij-post-card">
									<div className="ij-post-meta-top">
										<Tag size="small" variant="solid" color={lv.color}>
											{lv.label}
										</Tag>
										<Tag size="small" variant="soft" color="brown">
											{skill.category || "综合"}
										</Tag>
									</div>
									<h3 className="ij-post-title">
										<span className="ij-marker-link">{skill.name}</span>
									</h3>
									<p className="ij-post-excerpt">{skill.description || "点击查看学习历程与关联项目。"}</p>
									<div style={{ display: "grid", gap: 6 }}>
										<Progress percent={lv.pct} size="small" tone={lv.tone} showInfo={false} />
										<div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--ij-ink-soft)" }}>
											<span>累计学习 {skill.learning_days || 0} 天</span>
											<span>关联项目 {skill.project_ids?.length || 0} 个</span>
										</div>
									</div>
								</Card>
							</a>
						);
					})}
				</div>
			)}</>),
	};
	return (
		<div className="ij-skills-root" style={{ display: "grid", gap: 20 }}>
			{orderIslandCenterModules(centerItems, Object.keys(orderedModules)).map(id=>(
				<div key={id} data-island-center-module={id} style={{display:"contents"}}>{orderedModules[id]}</div>
			))}
		</div>
	);
};

export const IslandSkillDetailView: React.FC<{ skill: SkillDetailItem }> = ({ skill }) => {
	const lv = LEVEL_INFO[(skill.level || "beginner").toLowerCase()] || LEVEL_INFO.beginner;
	return (
		<div style={{ display: "grid", gap: 20 }}>
			<div className="ij-tape-wrap">
				<span className="ij-washi-tape ij-washi-tape--amber" aria-hidden="true" />
				<div className="ij-torn-card" style={{ padding: "22px 24px" }}>
					<div className="ij-welcome-row">
						<div>
							<div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
								<Tag size="small" variant="solid" color={lv.color}>{lv.label}</Tag>
								<Tag size="small" variant="soft" color="app-teal">{skill.category}</Tag>
							</div>
							<h1 className="ij-welcome-title">{skill.name}</h1>
							<p className="ij-welcome-sub">{skill.description || "持续精进的技能笔记。"}</p>
						</div>
						<a href="/skills/">
							<Button type="default" size="small" icon={<IslandIcon name="arrow-left" size={15} />}>
								返回技能树
							</Button>
						</a>
					</div>
					<div style={{ marginTop: 14 }}>
						<Progress percent={lv.pct} size="middle" tone={lv.tone} />
					</div>
				</div>
				<div className="ij-torn-edge" aria-hidden="true" />
			</div>

			{skill.periods && skill.periods.length > 0 && (
				<Card pattern="default" className="ij-widget-card" style={{ display: "grid", gap: 12 }}>
					<Title variant="ribbon" size="small" color="app-green">
						学习历程 ({skill.periods.length})
					</Title>
					{skill.periods.map((p) => (
						<div key={p.id} style={{ padding: "12px 14px", borderRadius: 16, border: "1.5px solid var(--ij-border)", background: "var(--ij-paper)" }}>
							<div style={{ fontSize: 12.5, fontWeight: 800, color: "var(--ij-mint)", marginBottom: 4 }}>
								{p.start_date} ~ {p.end_date || "至今"}
							</div>
							<div style={{ fontSize: 13.5, color: "var(--ij-ink)" }}>{p.description || "阶段性实践与总结"}</div>
						</div>
					))}
				</Card>
			)}

			{skill.related_projects && skill.related_projects.length > 0 && (
				<Card pattern="app-yellow" className="ij-widget-card" style={{ display: "grid", gap: 12 }}>
					<Title variant="ribbon" size="small" color="app-orange">
						关联实战项目 ({skill.related_projects.length})
					</Title>
					<div className="ij-post-grid">
						{skill.related_projects.map((proj) => (
							<a key={proj.id} href={proj.url || "/projects/"} target={proj.url?.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
								<Card pattern="default" hoverable className="ij-widget-card">
									<strong style={{ fontSize: 15, color: "var(--ij-ink-strong)" }}>{proj.title}</strong>
									<p style={{ margin: "6px 0 8px", fontSize: 12.5, color: "var(--ij-ink-soft)" }}>{proj.summary}</p>
									<div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
										{(proj.technologies || []).slice(0, 4).map((t) => (
											<Tag key={t} size="small" variant="outlined" color="brown">{t}</Tag>
										))}
									</div>
								</Card>
							</a>
						))}
					</div>
				</Card>
			)}
		</div>
	);
};
