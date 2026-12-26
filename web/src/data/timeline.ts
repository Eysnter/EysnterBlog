/**
 * 时间线页数据源（纯内容）。
 * 页面展示与筛选规则由 src/config/timelineConfig.ts 控制。
 */
import type { TimelineItem } from "@/types/timelineConfig";

export const timelineData: TimelineItem[] = [
	{
        title: "Eysnter Blog 双主题与可视化工作台",
        date: "2026.12",
        category: "milestone",
        subtitle: "博客开发",
        description: "完善清新风与海岛手账风，以及独立的文章编辑、组件编排和内容管理。",
        highlights: ["双主题独立配置", "可视化工作台", "MySQL 实时内容管理"],
        tags: ["Astro", "Svelte", "React", "FastAPI"],
        links: [{label: "GitHub Repository", url: "https://github.com/Eysnter/EysnterBlog"}],
        featured: true,
    },
    {
		title: "Senior Frontend Engineer",
		date: "2025.03 – Present",
		category: "career",
		subtitle: "Technology Lab",
		location: "Tokyo, Japan",
		description:
			"Leading frontend architecture, web performance optimization, and interactive design system development for modern web platforms.",
		highlights: [
			"Spearheaded design system unification across web products",
			"Reduced core bundle load times by 40% using modern SSR and asset pipelines",
		],
		tags: ["TypeScript", "Architecture", "Performance", "Design System"],
		icon: "material-symbols:work-rounded",
		featured: true,
	},
	{
		title: "Full-Stack Web Application Launch",
		date: "2024.11",
		category: "project",
		subtitle: "Independent Creation",
		description:
			"Designed and built an end-to-end creative workflow application with real-time collaboration and cloud synchronization.",
		highlights: [
			"Designed intuitive fluid canvas interface with low-latency interaction",
			"Built serverless backend APIs with edge caching and relational persistence",
		],
		tags: ["Svelte", "Node.js", "PostgreSQL", "Cloudflare"],
		icon: "material-symbols:deployed-code-outline-rounded",
	},
	{
		title: "Computer Science & Engineering Degree",
		date: "2020.09 – 2024.06",
		category: "education",
		subtitle: "University of Technology",
		location: "Hangzhou, China",
		description:
			"Focused on computer systems, software engineering, human-computer interaction, and distributed architectures.",
		highlights: [
			"Graduated with honors and outstanding graduate thesis award",
			"Led university open source student community and hackathons",
		],
		tags: ["Computer Science", "Algorithms", "Software Engineering"],
		icon: "material-symbols:school-rounded",
	},
	{
		title: "Started Personal Blog & Tech Notes",
		date: "2022.04",
		category: "life",
		subtitle: "First Step into Tech Writing",
		description:
			"Published my first article online and began documenting frontend exploration, creative coding, and personal reflections.",
		tags: ["Blogging", "Writing", "Open Web"],
		icon: "material-symbols:edit-note-rounded",
	},
];

/** 获取所有时间线数据列表 */
export function getTimelineList(): TimelineItem[] {
	return timelineData;
}
