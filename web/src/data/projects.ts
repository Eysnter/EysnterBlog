/**
 * 项目页数据源（纯内容）。
 * 页面展示与筛选规则由 src/config/projectsConfig.ts 控制。
 */
import type { ProjectItem } from "@/types/projectsConfig";

export const projectsData: ProjectItem[] = [
	{
        key: "eysnter-blog",
        title: "Eysnter Blog",
        summary: "双主题个人博客与内容管理系统，支持实时外观配置、可视化组件编排和增强 Markdown。",
        category: "theme",
        phase: "building",
        technologies: ["Astro", "Svelte", "React", "FastAPI", "MySQL"],
        icon: "material-symbols:deployed-code-outline-rounded",
        featured: true,
        repository: "https://github.com/Eysnter/EysnterBlog",
        year: "2026",
    },
    {
		key: "folkpatch",
		title: "FolkPatch",
		summary: "A kernel-level root solution for Android, built on APatch.",
		category: "android",
		phase: "building",
		technologies: ["Kotlin", "APatch", "Android"],
		icon: "material-symbols:terminal-rounded",
		repository: "https://github.com/LyraVoid/FolkPatch",
	},
	{
		key: "kernelpatch",
		title: "KernelPatch",
		summary:
			"A kernel patch framework that powers APatch-style root on Android by loading code into the running kernel.",
		category: "android",
		phase: "shipped",
		technologies: ["C", "Linux Kernel", "Android"],
		icon: "material-symbols:extension-outline-rounded",
		repository: "https://github.com/lyravoid/KernelPatch",
	},
];

/** 获取所有项目数据列表 */
export function getProjectsList(): ProjectItem[] {
	return projectsData;
}
