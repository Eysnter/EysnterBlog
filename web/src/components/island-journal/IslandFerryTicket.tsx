import React, { useMemo } from "react";
import { IslandIcon, type IslandIconName } from "./IslandIcon";
import { IslandSocialIcon } from "./IslandSocialIcon";
import type { IslandWallpaperSocialLink } from "./IslandWallpaperHero";
import "./island-ferry-ticket.css";

interface Props {
	siteName: string;
	profileName?: string;
	heading: string;
	avatar?: string;
	typedText: string;
	longestLine: string;
	typing: boolean;
	days: number;
	postCount: number;
	noteText?: string;
	socials: ReadonlyArray<IslandWallpaperSocialLink>;
	translate: (text: string) => string;
	onRead: () => void;
}

const TICKET_NAV: ReadonlyArray<{ label: string; href: string; icon: IslandIconName }> = [
	{ label: "文章", href: "/archive/", icon: "archive" },
	{ label: "友人账", href: "/friends/", icon: "friends" },
	{ label: "日记", href: "/moments/", icon: "moments" },
	{ label: "关于", href: "/about/", icon: "about" },
];

const STAMP_PALETTES = [
	{ ink: "#13857a", bg: "#e3f7f4", rim: "#96d7cf", rot: "-2.4deg", value: "01" },
	{ ink: "#c25667", bg: "#fdecef", rim: "#efb4be", rot: "1.6deg", value: "02" },
	{ ink: "#b6721e", bg: "#fef4df", rim: "#ecd094", rot: "-1.2deg", value: "03" },
	{ ink: "#3f7f4c", bg: "#e8f5ea", rim: "#aad3b1", rot: "2.1deg", value: "04" },
	{ ink: "#3f6ca8", bg: "#e8f1fc", rim: "#aec8eb", rot: "-1.8deg", value: "05" },
];

const FALLBACK_STAMPS: IslandWallpaperSocialLink[] = [
	{ name: "留言板", url: "/guestbook/", icon: "mail" },
	{ name: "仪表盘", url: "/dashboard/", icon: "compass" },
	{ name: "RSS", url: "/rss.xml", icon: "rss" },
];

function renderStampGlyph(soc: IslandWallpaperSocialLink) {
	if (/rss/i.test(soc.name) || soc.icon === "rss") {
		return (
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<circle cx="5.5" cy="18.5" r="1.5" fill="currentColor" stroke="none" />
				<path d="M4 11a9 9 0 0 1 9 9" />
				<path d="M4 4a16 16 0 0 1 16 16" />
			</svg>
		);
	}
	if (soc.icon === "mail") {
		return (
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<rect x="3" y="5" width="18" height="14" rx="2.5" />
				<path d="m4 7 8 6 8-6" />
			</svg>
		);
	}
	if (soc.icon === "compass") {
		return (
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<circle cx="12" cy="12" r="9" />
				<path d="m16 8-2.5 5.5L8 16l2.5-5.5Z" />
			</svg>
		);
	}
	return <IslandSocialIcon icon={soc.icon} name={soc.name} />;
}

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 2, 1, 1, 3, 1, 2, 1, 2, 3, 1, 2, 1, 1, 2, 2, 1, 3, 1, 2];

export const IslandFerryTicket: React.FC<Props> = ({
	siteName,
	profileName,
	heading,
	avatar,
	typedText,
	longestLine,
	typing,
	days,
	postCount,
	noteText,
	socials,
	translate: t,
	onRead,
}) => {
	const stamps = useMemo(() => {
		const list = socials.slice(0, 5).map((s) => ({ ...s, internal: s.url.startsWith("/") }));
		for (const fb of FALLBACK_STAMPS) {
			if (list.length >= 5) break;
			if (!list.some((item) => item.name.toLowerCase() === fb.name.toLowerCase() || item.url === fb.url)) {
				list.push({ ...fb, internal: true });
			}
		}
		return list.slice(0, 5);
	}, [socials]);

	const ticketNo = `№ ${String(Math.max(1, postCount)).padStart(4, "0")}`;
	const shortMotto = (noteText || "").trim() || "慢行海风里";

	return (
		<article className="ij-ferry-wrap" data-hero-card-style="rain-postcard">
			{/* Main Perforated Ferry Boarding Pass */}
			<div className="ij-ferry-ticket">
				{/* Left Main Body (68%) */}
				<div className="ij-ferry-main">
					<div className="ij-ferry-topband">
						<span className="ij-ferry-route">
							<IslandIcon name="sailboat" size={14} />
							<span>EYSNTER FERRY · 海岛登船票</span>
						</span>
						<span className="ij-ferry-serial">{ticketNo}</span>
					</div>

					<div className="ij-ferry-hero-row">
						<div className="ij-ferry-avatar-frame">
							{avatar ? (
								<img src={avatar} alt={siteName} referrerPolicy="no-referrer" />
							) : (
								<span className="ij-ferry-avatar-fallback" aria-hidden="true">
									<IslandIcon name="sailboat" size={26} />
								</span>
							)}
						</div>

						<div className="ij-ferry-heading-block">
							<div className="ij-ferry-kicker">
								<span>{profileName || siteName}</span>
								{days > 0 && <span className="ij-ferry-day-pill">航行第 {days} 天</span>}
							</div>
							<h1 className="ij-ferry-title">{heading}</h1>
						</div>
					</div>

					<div className="ij-ferry-ruled-bio">
						<span className="ij-ferry-ruled-label" aria-hidden="true">LOG</span>
						<div className="ij-wp-typed-stack ij-ferry-bio-text">
							<span className="ij-wp-typed-ghost" aria-hidden="true">{longestLine}</span>
							<span className="ij-wp-typed-live">
								{typedText}
								{typing && <i className="ij-wp-cursor" aria-hidden="true" />}
							</span>
						</div>
					</div>

					<nav className="ij-ferry-nav" aria-label={t("首页快捷导航")}>
						{TICKET_NAV.map((item) => (
							<a key={item.href} href={item.href} className="ij-ferry-nav-btn">
								<IslandIcon name={item.icon} size={16} />
								<span>{t(item.label)}</span>
							</a>
						))}
					</nav>
				</div>

				{/* Vertical Perforation Seam with Semicircular Punch Notches */}
				<div className="ij-ferry-perf" aria-hidden="true" />

				{/* Right Tear-Off Boarding Stub (32%) */}
				<div className="ij-ferry-stub">
					{/* Original Hand-Crafted Vector Lighthouse & Wave Ink Seal */}
					<div className="ij-ferry-seal" aria-hidden="true">
						<svg viewBox="0 0 112 112" fill="none">
							<circle cx="56" cy="56" r="50" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 3" opacity=".78" />
							<circle cx="56" cy="56" r="42" stroke="currentColor" strokeWidth="1.3" opacity=".68" />
							{/* Minimal Lighthouse Illustration */}
							<path d="M49 74 L52 44 H60 L63 74 Z" fill="currentColor" fillOpacity=".14" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
							<path d="M51 54 H61 M50.5 64 H61.5" stroke="currentColor" strokeWidth="1.5" />
							<rect x="52.5" y="38" width="7" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
							<path d="M50 38 L56 31 L62 38 Z" fill="currentColor" fillOpacity=".28" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
							{/* Light rays */}
							<path d="M44 41 H37 M68 41 H75 M46 35 L41 31 M66 35 L71 31" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".75" />
							{/* Gentle waves */}
							<path d="M32 76 Q44 71 56 76 T80 76" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
							<path d="M38 82 Q47 78 56 82 T74 82" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".72" />
						</svg>
						<span className="ij-ferry-seal__caption">ISLAND PASS</span>
					</div>

					<div className="ij-ferry-stub-meta">
						<div>
							<small>收录笔记</small>
							<strong>{postCount} 篇</strong>
						</div>
						<div>
							<small>手账寄语</small>
							<strong>{shortMotto.slice(0, 8)}</strong>
						</div>
					</div>

					{/* Vector Ticket Barcode */}
					<div className="ij-ferry-barcode" aria-hidden="true">
						{BARCODE_WIDTHS.map((w, i) => (
							<i key={i} style={{ width: w }} />
						))}
					</div>

					<button type="button" className="ij-ferry-board-btn" onClick={onRead}>
						<span>{t("登岛阅览")}</span>
						<span className="ij-ferry-board-arrow" aria-hidden="true">↓</span>
					</button>
				</div>
			</div>

			{/* Original Bottom Collector Strip: 5 Perforated Island Postage Stamps */}
			<div className="ij-ferry-stamps" role="group" aria-label={`${siteName} 邮票社交链接`}>
				{stamps.map((soc, idx) => {
					const pal = STAMP_PALETTES[idx % STAMP_PALETTES.length];
					return (
						<a
							key={`${soc.name}-${idx}`}
							href={soc.url}
							target={soc.internal ? undefined : "_blank"}
							rel={soc.internal ? undefined : "noopener noreferrer"}
							className="ij-postage-stamp"
							aria-label={soc.name}
							title={soc.name}
							style={{
								["--st-ink" as string]: pal.ink,
								["--st-bg" as string]: pal.bg,
								["--st-rim" as string]: pal.rim,
								["--st-rot" as string]: pal.rot,
								["--st-i" as string]: idx,
							}}
						>
							<span className="ij-postage-stamp__inner">
								<span className="ij-postage-stamp__val">{pal.value}¢</span>
								<span className="ij-postage-stamp__icon">{renderStampGlyph(soc)}</span>
								<span className="ij-postage-stamp__name">{soc.name}</span>
							</span>
						</a>
					);
				})}
			</div>
		</article>
	);
};
