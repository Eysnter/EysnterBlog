import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Drawer, Input, Modal, NoData, Tag } from "animal-island-ui";
import { isStandaloneChatHref } from "@utils/nav-utils";
import { IslandIcon, resolveNavIconName } from "./IslandIcon";
import type { IslandNavItem, IslandPostSummary } from "./types";
import { IslandDisplaySettings, type IslandDisplayTab, type IslandWallpaperOption } from "./IslandDisplaySettings";
import type { IslandIntroOptions } from "./island-intro-options";
import type { IslandDisplayPrefs } from "./island-display-prefs";
import { translateIsland, translateIslandNav, useIslandLanguage, type IslandLanguage } from "./island-locale";

interface IslandHeaderProps {
	siteName: string;
	avatar?: string;
	currentPath: string;
	navLinks: IslandNavItem[];
	searchablePosts: IslandPostSummary[];
	allowThemeSwitch?: boolean;
	allowDisplaySettings?: boolean;
	siteThemeVersion?: number;
	lightCodeTheme?: string;
	darkCodeTheme?: string;
	displayDefaults?: IslandDisplayPrefs;
	wallpaperOptions?: IslandWallpaperOption[];
	introOptions?: IslandIntroOptions;
	initialLanguage?: IslandLanguage;
}

const NOOK_APPS: { name: string; url: string; icon: ReturnType<typeof resolveNavIconName>; tint: string }[] = [
	{ name: "首页", url: "/", icon: "home", tint: "#e6f9f6" },
	{ name: "归档", url: "/archive/", icon: "archive", tint: "#fff8e0" },
	{ name: "友人账", url: "/friends/", icon: "friends", tint: "#fde4e8" },
	{ name: "朋友圈", url: "/circle/", icon: "circle", tint: "#e8f5e8" },
	{ name: "聊天室", url: "/chat/", icon: "chat", tint: "#e6f9f6" },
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
	allowDisplaySettings = true,
	siteThemeVersion = 1,
	lightCodeTheme = "github-light",
	darkCodeTheme = "github-dark",
	displayDefaults,
	wallpaperOptions,
	introOptions,
	initialLanguage = "zh-CN",
}) => {
	const language = useIslandLanguage(initialLanguage);
	const t = (text: string) => translateIsland(text, language);
	const [openMenu, setOpenMenu] = useState<string | null>(null);
	const [searchOpen, setSearchOpen] = useState(false);
	const [drawerOpen, setDrawerOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [isDark, setIsDark] = useState(false);
	const [mounted, setMounted] = useState(false);
	const navRef = useRef<HTMLDivElement>(null);
	const settingsButtonRef = useRef<HTMLButtonElement>(null);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [settingsTab, setSettingsTab] = useState<IslandDisplayTab>("appearance");
	const closeSettings = useCallback(() => setSettingsOpen(false), []);

	useEffect(() => {
		setMounted(true);
		try {
			const reopen = sessionStorage.getItem("eysnter-island-reopen-display");
			if (allowDisplaySettings && (reopen === "appearance" || reopen === "wallpaper" || reopen === "preferences")) {
				sessionStorage.removeItem("eysnter-island-reopen-display");
				setSettingsTab(reopen);
				setSettingsOpen(true);
			}
		} catch {}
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

	// React closes (and unmounts) these links before Swup's delegated click arrives.
	const followMenuLink = (event: React.MouseEvent<HTMLAnchorElement>, close: () => void) => {
		const anchor = event.currentTarget;
		const swup = window.swup;
		if(isStandaloneChatHref(anchor.getAttribute("href")||"")&&!event.defaultPrevented&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
		 event.preventDefault();close();window.location.assign(anchor.href);return;
		}
		if (!event.defaultPrevented && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && swup && !anchor.hasAttribute("download") && !swup.shouldIgnoreVisit(anchor.href, { el: anchor, event: event.nativeEvent })) {
			event.preventDefault();
			swup.navigate(anchor.href, { animate: false });
		}
		close();
	};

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

					<nav className="ij-nav-desktop" aria-label={t("海岛手账主导航")}>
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
											<span>{translateIslandNav(item.name,language,item.pageKey,item.url,Boolean(item.children?.length))}</span>
											<IslandIcon name="chevron-down" size={14} />
										</button>
										{expanded && (
											<div className="ij-nav-dropdown" role="menu">
												{item.children.map((child) => (
													<a
														key={child.name + (child.url || "")}
														href={child.url || "/"}
												data-no-swup={isStandaloneChatHref(child.url)?"true":undefined}
														target={child.external ? "_blank" : undefined}
														rel={child.external ? "noopener noreferrer" : undefined}
														className="ij-nav-dropdown-item"
														role="menuitem"
														onClick={(event) => followMenuLink(event, () => setOpenMenu(null))}
													>
														<IslandIcon
															name={resolveNavIconName(child.pageKey, child.url, child.name)}
															size={16}
														/>
														<span>{translateIslandNav(child.name,language,child.pageKey,child.url)}</span>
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
									data-no-swup={isStandaloneChatHref(item.url)?"true":undefined}
									target={item.external ? "_blank" : undefined}
									rel={item.external ? "noopener noreferrer" : undefined}
									className={`ij-nav-pill${isPathActive(item.url) ? " is-active" : ""}`}
								>
									<IslandIcon name={iconName} size={17} />
									<span>{translateIslandNav(item.name,language,item.pageKey,item.url,Boolean(item.children?.length))}</span>
								</a>
							);
						})}
					</nav>

					<div className="ij-header-actions">
						<button
							type="button"
							className="ij-icon-pill"
							aria-label={t("站内搜索")}
							title={t("站内搜索 (Ctrl+K)")}
							onClick={() => setSearchOpen(true)}
						>
							<IslandIcon name="search" size={17} />
							<span className="ij-icon-pill--label">{t("搜索")}</span>
						</button>

						<button
							type="button"
							className="ij-icon-pill"
							aria-label={t(isDark ? "切换暖纸日间模式" : "切换暖炭暗夜模式")}
							title={t(isDark ? "切换暖纸日间模式" : "切换暖炭暗夜模式")}
							onClick={toggleDark}
						>
							<IslandIcon name={isDark ? "sun" : "moon"} size={17} />
						</button>

						{allowDisplaySettings ? (
						<button
							ref={settingsButtonRef}
							type="button"
							id="ij-display-settings-switch"
							className="ij-icon-pill"
							aria-label={t("外观设置")}
							title={t("外观设置")}
							aria-expanded={settingsOpen}
							aria-haspopup="dialog"
							aria-controls={settingsOpen ? "ij-display-settings-panel" : undefined}
							onClick={() => { setOpenMenu(null); setSettingsTab("appearance"); setSettingsOpen(prev => !prev); }}
						>
							<IslandIcon name="palette" size={17} />
						</button>
						) : allowThemeSwitch ? (
							<button type="button" className="ij-icon-pill" id="ij-switch-shirone" title={t("切换回清新风")} onClick={switchToShirone}>
								<IslandIcon name="palette" size={17} /><span className="ij-icon-pill--label">{t("清新风")}</span>
							</button>
						) : null}

						<button
							type="button"
							className="ij-icon-pill"
							aria-haspopup="dialog"
							aria-expanded={drawerOpen}
							aria-label={t("打开岛屿便携导航")}
							title={t("岛屿便携导航")}
							onClick={() => setDrawerOpen(true)}
						>
							<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
						</button>
					</div>
				</div>
			</header>

			{mounted && allowDisplaySettings && <IslandDisplaySettings open={settingsOpen} anchorRef={settingsButtonRef} onClose={closeSettings} onSwitchShirone={allowThemeSwitch ? switchToShirone : undefined} defaults={displayDefaults} wallpaperOptions={wallpaperOptions} introOptions={introOptions} avatar={avatar} initialTab={settingsTab} initialLanguage={initialLanguage} />}

			{mounted && (
				<Modal
					open={searchOpen}
				variant="game"
				typewriter={false}
				width={580}
				title={
					<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
						<IslandIcon name="search" size={20} />
						<span>{t("在海岛手账中检索文章")}</span>
					</span>
				}
				footer={null}
				onClose={() => setSearchOpen(false)}
			>
				<div style={{ display: "grid", gap: 14 }}>
					<Input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder={t("输入标题、摘要、分类或标签关键词...")}
						allowClear
						onClear={() => setQuery("")}
						prefix={<IslandIcon name="search" size={16} />}
					/>

					<div style={{ maxHeight: 320, overflowY: "auto", display: "grid", gap: 8, paddingRight: 4 }}>
						{filteredPosts.length === 0 ? (
							<NoData
								variant="search"
								size="small"
								title={t("没有翻到相关手账页")}
								description={t("换个关键词试试吧")}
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
									onClick={(event) => followMenuLink(event, () => setSearchOpen(false))}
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
				className="ij-nook-drawer"
				open={drawerOpen}
				placement="right"
				width={360}
				pushBackground={true}
				title={
					<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
						<IslandIcon name="sailboat" size={20} />
						<span>{t("岛屿便携手册")}</span>
					</span>
				}
				onClose={() => setDrawerOpen(false)}
			>
				<div style={{ display: "grid", gap: 16 }}>
					<p style={{ margin: 0, fontSize: 13, color: "var(--ij-ink-soft)" }}>
						{t("快速前往博客各个功能角落，或一键切换页面风格与明暗主题。")}
					</p>

					<div className="ij-nook-grid">
						{NOOK_APPS.map((app) => (
							<a
								key={app.url}
								href={app.url}
								data-no-swup={isStandaloneChatHref(app.url)?"true":undefined}
								className="ij-nook-app"
								aria-current={isPathActive(app.url) ? "page" : undefined}
								onClick={(event) => followMenuLink(event, () => setDrawerOpen(false))}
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
								<span>{t(app.name)}</span>
							</a>
						))}
					</div>

					<div style={{ display: "flex", gap: 10, flexWrap: "wrap", paddingTop: 6 }}>
						<Button type="default" size="small" onClick={toggleDark} icon={<IslandIcon name={isDark ? "sun" : "moon"} size={15} />}>
							{t(isDark ? "切换日间暖纸" : "切换暗夜木炭")}
						</Button>
						{allowThemeSwitch && (
							<Button type="primary" size="small" onClick={switchToShirone} icon={<IslandIcon name="palette" size={15} />}>
								{t("切回清新风")}
							</Button>
						)}
					</div>
				</div>
			</Drawer>
			)}
		</>
	);
};
