import React, { useEffect, useState } from "react";
import { BackTop, Footer } from "animal-island-ui";
import { IslandIcon } from "./IslandIcon";

interface IslandFooterProps {
	siteName: string;
	days: number;
	allowThemeSwitch?: boolean;
	siteThemeVersion?: number;
}

export const IslandFooter: React.FC<IslandFooterProps> = ({
	siteName,
	days,
	allowThemeSwitch = true,
	siteThemeVersion = 1,
}) => {
	const [mounted, setMounted] = useState(false);
	useEffect(() => {
		setMounted(true);
	}, []);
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

	return (
		<div className="ij-footer-wrap">
			<div className="ij-footer-bar">
				<span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
					<IslandIcon name="sailboat" size={17} />
					<span>{siteName} 已在温暖海岛上稳定航行 {days} 天</span>
				</span>
				<div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", fontWeight: 700 }}>
					<a href="/rss/">RSS 订阅</a>
					<a href="/guestbook/">留言板</a>
					<a href="/dashboard/">站点仪表盘</a>
					<a href="/friends/">友人账</a>
					{allowThemeSwitch && (
						<button
							type="button"
							onClick={switchToShirone}
							style={{
								border: "none",
								background: "transparent",
								padding: 0,
								cursor: "pointer",
								font: "inherit",
								color: "var(--ij-mint)",
								fontWeight: 800,
							}}
						>
							切回 Shirone 风格
						</button>
					)}
				</div>
			</div>
			<Footer text={`${siteName} · Island Journal Edition · Powered by Astro & animal-island-ui`} />
			{mounted && <BackTop visibilityHeight={320} />}
		</div>
	);
};
