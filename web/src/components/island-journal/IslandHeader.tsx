import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Drawer, Input, Modal, NoData, Tag } from "animal-island-ui";
import { IslandIcon, resolveNavIconName } from "./IslandIcon";
import type { IslandNavItem, IslandPostSummary } from "./types";

interface IslandHeaderProps {
	siteName: string;
	avatar?: string;
	currentPath: string;
	navLinks: IslandNavItem[];
	searchablePosts: IslandPostSummary[];
	allowThemeSwitch?: boolean;
	siteThemeVersion?: number;
	lightCodeTheme?: string;
	darkCodeTheme?: string;
}

const NOOK_APPS: { name: string; url: string; icon: ReturnType<typeof resolveNavIconName>; tint: string }[] = [
	{ name: "首页", url: "/", icon: "home", tint: "#e6f9f6" },
	{ name: "归档", url: "/archive/", icon: "archive", tint: "#fff8e0" },
	{ name: "友人账", url: "/friends/", icon: "friends", tint: "#fde4e8" },
	{ name: "朋友圈", url: "/circle/", icon: "circle", tint: "#e8f5e8" },
	{ name: "日记", url: "/moments/", icon: "moments", tint: "#fff0e8" },
	{ name: "追番", url: "/anime/", icon: "anime", tint: "#f0e8ff" },
	{ name: "音乐馆", url: "/music/", icon: "music", tint: "#e8edff" },
	{ name: "站点罗盘", url: "/compass/", icon: "compass", tint: "#f5f8e0" },
	{ name: "相册", url: "/albums/", icon: "albums", tint: "#fde4e8" },
	{ name: "留言板", url: "/guestbook/", icon: "guestbook", tint: "#e6f9f6" },
	{ name: "仪表盘", url: "/dashboard/", icon: "dashboard", tint: "#fff8e0" },
	{ name: "技能树", url: "/skills/", icon: "skills", tint: "#e8f5e8" },
	{ name: "时间轴", url: "/timeline/", icon: "timeline", tint: "#fff0e8" },
	{ name: "关于", url: "/about/", icon: "about", tint: "#f5f0e0" },
	{ name: "RSS 订阅", url: "/rss/", icon: "rss", tint: "#ffe8e8" },
];

export const IslandHeader: React.FC<IslandHeaderProps> = ({
	siteName,
	avatar,
	currentPath,
	navLinks,
	searchablePosts,
	allowThemeSwitch = true,
	siteThemeVersion = 1,
	lightCodeTheme = "github-light",
	darkCodeTheme = "github-dark",
}) => {
	const [openMenu, setOpenMenu] = useState<string | null>(null);
	const [searchOpen, setSearchOpen] = useState(false);
	const [drawerOpen, setDrawerOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [isDark, setIsDark] = useState(false);
	const [mounted, setMounted] = useState(false);
	const navRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setMounted(true);
		setIsDark(document.documentElement.classList.contains("dark"));
		const onKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				setSearchOpen((prev) => !prev);
			}
			if (e.key === "Escape") {
				setOpenMenu(null);
			}
		};
		const onClickOutside = (e: MouseEvent) => {
			if (navRef.current && !navRef.current.contains(e.target as Node)) {
				setOpenMenu(null);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		document.addEventListener("mousedown", onClickOutside);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			document.removeEventListener("mousedown", onClickOutside);
		};
	}, []);

	const toggleDark = () => {
		const next = !isDark;
		setIsDark(next);
		document.documentElement.classList.toggle("dark", next);
		document.documentElement.setAttribute("data-theme", next ? darkCodeTheme : lightCodeTheme);
		try {
			localStorage.setItem("theme", next ? "dark" : "light");
		} catch {}
	};

	const switchToShirone = () => {
		document.cookie = "eysnter_site_theme=shirone; path=/; max-age=31536000; SameSite=Lax";
		document.cookie = `eysnter_site_theme_ver=${encodeURIComponent(String(siteThemeVersion))}; path=/; max-age=31536000; SameSite=Lax`;
		try {
			localStorage.setItem("eysnter_site_theme", "shirone");
		} catch {}
		const nextUrl = new URL(window.location.href);
		nextUrl.searchParams.delete("siteTheme");
		window.location.assign(nextUrl.pathname + nextUrl.search + nextUrl.hash);
	};

	const filteredPosts = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return searchablePosts.slice(0, 8);
		return searchablePosts.filter((p) => {
			return (
				p.title.toLowerCase().includes(q) ||
				p.description.toLowerCase().includes(q) ||
				p.category.toLowerCase().includes(q) ||
				p.tags.some((t) => t.toLowerCase().includes(q))
			);
		});
	}, [query, searchablePosts]);

	const isPathActive = (url?: string) => {
		if (!url) return false;
		if (url === "/") return currentPath === "/" || /^\/\d+\/?$/.test(currentPath);
		return currentPath.startsWith(url);
	};

	return (
		<>
			<header className="ij-header-shell">
				<div className="ij-header-bar" ref={navRef}>
					<a href="/" className="ij-brand" aria-label={siteName}>
						<span className="ij-brand-badge">
							{avatar ? (
								<img src={avatar} alt={siteName} referrerPolicy="no-referrer" />
							) : (
								<IslandIcon name="sailboat" size={20} />
							)}
						</span>
						<span>{siteName}</span>
					</a>

					<nav className="ij-nav-desktop" aria-label="海岛手账主导航">
						{navLinks.map((item) => {
							const iconName = resolveNavIconName(item.pageKey, item.url, item.name);
							if (item.children && item.children.length > 0) {
								const expanded = openMenu === item.name;
								const active = item.children.some((c) => isPathActive(c.url));
								return (
									<div key={item.name} className="ij-nav-group">
										<button
											type="button"
											className={`ij-nav-pill${active ? " is-active" : ""}`}
											aria-expanded={expanded}
											onClick={() => setOpenMenu(expanded ? null : item.name)}
										>
											<IslandIcon name={iconName} size={17} />
											<span>{item.name}</span>
											<IslandIcon name="chevron-down" size={14} />
										</button>
										{expanded && (
											<div className="ij-nav-dropdown" role="menu">
												{item.children.map((child) => (
													<a
														key={child.name + (child.url || "")}
														href={child.url || "/"}
														target={child.external ? "_blank" : undefined}
														rel={child.external ? "noopener noreferrer" : undefined}
														className="ij-nav-dropdown-item"
														role="menuitem"
														onClick={() => setOpenMenu(null)}
													>
														<IslandIcon
															name={resolveNavIconName(child.pageKey, child.url, child.name)}
															size={16}
														/>
														<span>{child.name}</span>
													</a>
												))}
											</div>
										)}
									</div>
								);
							}
							return (
								<a
									key={item.name + (item.url || "")}
									href={item.url || "/"}
									target={item.external ? "_blank" : undefined}
									rel={item.external ? "noopener noreferrer" : undefined}
									className={`ij-nav-pill${isPathActive(item.url) ? " is-active" : ""}`}
								>
									<IslandIcon name={iconName} size={17} />
									<span>{item.name}</span>
								</a>
							);
						})}
					</nav>

					<div className="ij-header-actions">
						<button
							type="button"
							className="ij-icon-pill"
							aria-label="站内搜索"
							title="站内搜索 (Ctrl+K)"
							onClick={() => setSearchOpen(true)}
						>
							<IslandIcon name="search" size={17} />
							<span className="ij-icon-pill--label">搜索</span>
						</button>

						<button
							type="button"
							className="ij-icon-pill"
							aria-label={isDark ? "切换暖纸日间模式" : "切换暖炭暗夜模式"}
							title={isDark ? "切换暖纸日间模式" : "切换暖炭暗夜模式"}
							onClick={toggleDark}
						>
							<IslandIcon name={isDark ? "sun" : "moon"} size={17} />
						</button>

						{allowThemeSwitch && (
							<button
								type="button"
								id="ij-switch-shirone"
								className="ij-icon-pill"
								title="切换回样式一（Shirone 原版风）"
								onClick={switchToShirone}
							>
								<IslandIcon name="palette" size={17} />
								<span className="ij-icon-pill--label">Shirone</span>
							</button>
						)}

						<button
							type="button"
							className="ij-icon-pill"
							aria-label="打开岛屿便携导航"
							title="岛屿便携导航"
							onClick={() => setDrawerOpen(true)}
						>
							<IslandIcon name="menu" size={17} />
						</button>
					</div>
				</div>
			</header>

			{mounted && (
				<Modal
					open={searchOpen}
				variant="game"
				typewriter={false}
				width={580}
				title={
					<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
						<IslandIcon name="search" size={20} />
						<span>在海岛手账中检索文章</span>
					</span>
				}
				footer={null}
				onClose={() => setSearchOpen(false)}
			>
				<div style={{ display: "grid", gap: 14 }}>
					<Input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="输入标题、摘要、分类或标签关键词..."
						allowClear
						onClear={() => setQuery("")}
						prefix={<IslandIcon name="search" size={16} />}
					/>

					<div style={{ maxHeight: 320, overflowY: "auto", display: "grid", gap: 8, paddingRight: 4 }}>
						{filteredPosts.length === 0 ? (
							<NoData
								variant="search"
								size="small"
								title="没有翻到相关手账页"
								description="换个关键词试试吧"
							/>
						) : (
							filteredPosts.map((post) => (
								<a
									key={post.slug}
									href={post.url}
									style={{
										display: "grid",
										gap: 4,
										padding: "10px 14px",
										borderRadius: 16,
										border: "1.5px solid var(--ij-border)",
										background: "var(--ij-paper-warm)",
										transition: "border-color 0.16s ease",
									}}
									onClick={() => setSearchOpen(false)}
								>
									<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
										<strong style={{ fontSize: 14, color: "var(--ij-ink-strong)" }}>{post.title}</strong>
										<span style={{ fontSize: 11.5, color: "var(--ij-ink-soft)", flexShrink: 0 }}>{post.published}</span>
									</div>
									{post.description && (
										<span style={{ fontSize: 12.5, color: "var(--ij-ink-soft)", lineHeight: 1.45 }}>
											{post.description.slice(0, 90)}
										</span>
									)}
									<div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
										{post.category && (
											<Tag size="small" variant="soft" color="app-teal">
												{post.category}
											</Tag>
										)}
										{post.tags.slice(0, 3).map((tag) => (
											<Tag key={tag} size="small" variant="outlined" color="brown">
												#{tag}
											</Tag>
										))}
									</div>
								</a>
							))
						)}
					</div>
				</div>
			</Modal>
			)}

			{mounted && (
			<Drawer
				open={drawerOpen}
				placement="right"
				width={360}
				pushBackground={true}
				title={
					<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
						<IslandIcon name="sailboat" size={20} />
						<span>岛屿便携手册</span>
					</span>
				}
				onClose={() => setDrawerOpen(false)}
			>
				<div style={{ display: "grid", gap: 16 }}>
					<p style={{ margin: 0, fontSize: 13, color: "var(--ij-ink-soft)" }}>
						快速前往博客各个功能角落，或一键切换页面风格与明暗主题。
					</p>

					<div className="ij-nook-grid">
						{NOOK_APPS.map((app) => (
							<a
								key={app.url}
								href={app.url}
								className="ij-nook-app"
								onClick={() => setDrawerOpen(false)}
							>
								<span
									style={{
										width: 40,
										height: 40,
										borderRadius: 14,
										display: "inline-flex",
										alignItems: "center",
										justifyContent: "center",
										background: isDark ? "var(--ij-paper-deep)" : app.tint,
									}}
								>
									<IslandIcon name={app.icon} size={22} />
								</span>
								<span>{app.name}</span>
							</a>
						))}
					</div>

					<div style={{ display: "flex", gap: 10, flexWrap: "wrap", paddingTop: 6 }}>
						<Button type="default" size="small" onClick={toggleDark} icon={<IslandIcon name={isDark ? "sun" : "moon"} size={15} />}>
							{isDark ? "切换日间暖纸" : "切换暗夜木炭"}
						</Button>
						{allowThemeSwitch && (
							<Button type="primary" size="small" onClick={switchToShirone} icon={<IslandIcon name="palette" size={15} />}>
								切回 Shirone 风格
							</Button>
						)}
					</div>
				</div>
			</Drawer>
			)}
		</>
	);
};
