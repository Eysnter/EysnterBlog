import React, { useMemo } from "react";
import { IslandSocialIcon } from "./IslandSocialIcon";
import type { IslandWallpaperSocialLink } from "./IslandWallpaperHero";
import "./island-rain-postcard.css";

interface Props {
	siteName: string;
	profileName?: string;
	heading: string;
	avatar?: string;
	typedText: string;
	longestLine: string;
	typing: boolean;
	noteText?: string;
	showStickers: boolean;
	socials: ReadonlyArray<IslandWallpaperSocialLink>;
	translate: (text: string) => string;
}

const POSTCARD_NAV = [
	{
		label: "文章",
		href: "/archive/",
		icon: (
			<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
				<path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm8 0v5h5M9 12h6m-6 4h4" />
			</svg>
		),
	},
	{
		label: "友人账",
		href: "/friends/",
		icon: (
			<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
				<path d="M9 15l6-6m-2.5-1.7 2.2-2.2a4.4 4.4 0 0 1 6.2 6.2l-3 3a4.4 4.4 0 0 1-5.6.5m-.8 1.9-2.2 2.2a4.4 4.4 0 0 1-6.2-6.2l3-3a4.4 4.4 0 0 1 5.6-.5" />
			</svg>
		),
	},
	{
		label: "日记",
		href: "/moments/",
		icon: (
			<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
				<path d="M4 10h13v3a6.5 6.5 0 0 1-13 0Zm13 1h2a2.6 2.6 0 0 1 0 5h-2.6M2 21h18M8 7C10 5 6 5 8 3m5 4c2-2-2-2 0-4" />
			</svg>
		),
	},
	{
		label: "关于",
		href: "/about/",
		icon: (
			<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
				<path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-1v5m0-9v.5" />
			</svg>
		),
	},
];

const RIBBON_THEMES = [
	{ cloth: "#faabb7", thread: "#af5266", accent: "#733048", tilt: "-4deg", drop: "0.1cqw", emblem: "ij-rb-heart", burst: "♡", peek: "/images/eysnter-hero/chibi-witch.webp" },
	{ cloth: "#ffdb86", thread: "#c18739", accent: "#824912", tilt: "2.5deg", drop: "0.95cqw", emblem: "ij-rb-star", burst: "✦", peek: "/images/eysnter-hero/chibi-coder.webp" },
	{ cloth: "#96dec0", thread: "#449677", accent: "#155748", tilt: "-1deg", drop: "0.38cqw", emblem: "ij-rb-flower", burst: "✿", peek: "/images/eysnter-hero/chibi-reader.webp" },
	{ cloth: "#9ccefc", thread: "#558fc2", accent: "#244f83", tilt: "3.2deg", drop: "1.15cqw", emblem: "ij-rb-shine", burst: "✧", peek: "/images/eysnter-hero/chibi-music.webp" },
	{ cloth: "#cfb6f0", thread: "#9063bd", accent: "#563875", tilt: "-2.2deg", drop: "0.16cqw", emblem: "ij-rb-heart", burst: "♡", peek: "/images/eysnter-hero/chibi-cat.webp" },
];

const FALLBACK_RIBBONS: IslandWallpaperSocialLink[] = [
	{ name: "留言板", url: "/guestbook/", icon: "mail" },
	{ name: "仪表盘", url: "/dashboard/", icon: "compass" },
	{ name: "RSS", url: "/rss.xml", icon: "rss" },
];

function renderRibbonGlyph(soc: IslandWallpaperSocialLink) {
	if (/rss/i.test(soc.name) || soc.icon === "rss") {
		return (
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<circle cx="5.5" cy="18.5" r="1.5" fill="currentColor" stroke="none" />
				<path d="M4 11a9 9 0 0 1 9 9" />
				<path d="M4 4a16 16 0 0 1 16 16" />
			</svg>
		);
	}
	if (soc.icon === "mail") {
		return (
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<rect x="3" y="5" width="18" height="14" rx="2.5" />
				<path d="m4 7 8 6 8-6" />
			</svg>
		);
	}
	if (soc.icon === "compass") {
		return (
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<circle cx="12" cy="12" r="9" />
				<path d="m16 8-2.5 5.5L8 16l2.5-5.5Z" />
			</svg>
		);
	}
	return <IslandSocialIcon icon={soc.icon} name={soc.name} />;
}

export const IslandRainPostcard: React.FC<Props> = ({
	siteName,
	heading,
	typedText,
	longestLine,
	typing,
	noteText,
	showStickers,
	socials,
	translate: t,
}) => {
	const ribbons = useMemo(() => {
		const list = socials.slice(0, 5).map((s) => ({ ...s, internal: s.url.startsWith("/") }));
		for (const fb of FALLBACK_RIBBONS) {
			if (list.length >= 5) break;
			if (!list.some((item) => item.name.toLowerCase() === fb.name.toLowerCase() || item.url === fb.url)) {
				list.push({ ...fb, internal: true });
			}
		}
		return list.slice(0, 5);
	}, [socials]);

	const shortNote = useMemo(() => {
		const raw = (noteText || "").trim();
		if (!raw || raw.length > 12) return "星海漫游 ♡";
		return raw.includes("♡") || raw.includes("✦") ? raw : `${raw} ♡`;
	}, [noteText]);

	return (
		<article className="ij-rain-postcard" data-hero-card-style="rain-postcard">
			{/* Shared SVG definitions for the 5 stitched swallowtail fabric bookmarks */}
			<svg className="ij-rb-defs" aria-hidden="true" focusable="false">
				<defs>
					<path id="ij-rb-shape" d="M1 0H99V246Q99 251 95 249L50 226 5 249Q1 251 1 246Z" />
					<linearGradient id="ij-rb-lit">
						<stop stopColor="#431628" stopOpacity=".36" />
						<stop offset=".035" stopColor="#fff" stopOpacity=".8" />
						<stop offset=".07" stopColor="#fff" stopOpacity=".08" />
						<stop offset=".31" stopColor="#fff" stopOpacity=".26" />
						<stop offset=".62" stopColor="#fff" stopOpacity=".04" />
						<stop offset=".94" stopColor="#fff" stopOpacity=".25" />
						<stop offset="1" stopColor="#401210" stopOpacity=".4" />
					</linearGradient>
					<linearGradient id="ij-rb-sheen" x1=".1" y1=".1" x2=".35" y2="1">
						<stop offset=".2" stopColor="#37202b" stopOpacity=".2" />
						<stop offset=".42" stopColor="#fff" stopOpacity=".16" />
						<stop offset=".72" stopColor="#fff" stopOpacity=".18" />
						<stop offset="1" stopColor="#fff" stopOpacity=".2" />
					</linearGradient>
					<pattern id="ij-rb-twill" width="5" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
						<path d="M0 1h5M0 4h5" stroke="#432324" strokeOpacity=".15" strokeWidth="1.2" />
						<path d="M0 2h2.5M2.5 5H5" stroke="#fff" strokeOpacity=".44" strokeWidth="1.2" />
						<path d="M2.5 0v6" stroke="#fff" strokeOpacity=".16" />
					</pattern>
					<path id="ij-rb-seam" d="M9 0V237L50 216 91 237V0" />
					<path
						id="ij-rb-leaf"
						d="M15 201Q18 195 26 200Q22 205 15 201M31 199Q22 195 26 188Q33 192 31 199M32 204Q24 205 24 211Q31 211 32 204M38 200Q30 196 35 192Q40 195 38 200"
					/>
					<g id="ij-rb-sprig">
						<path d="M50 202Q24 203 17 196M50 202Q76 203 83 196" stroke="currentColor" strokeWidth="1.9" fill="none" />
						<use href="#ij-rb-leaf" />
						<use href="#ij-rb-leaf" transform="translate(100 0) scale(-1 1)" />
					</g>
					<path id="ij-rb-heart" d="M0 6C-3 3-10-1-7-5Q-4-9 0-5Q5-9 7-5C10-1 3 3 0 6Z" />
					<path id="ij-rb-star" d="m0-9 2.6 5.6 6.1.6-4.5 4.4L5.5 8 0 5-5.5 8l1.3-6.4-4.5-4.4 6.1-.6Z" />
					<g id="ij-rb-flower">
						<ellipse cy="-5" rx="3.4" ry="4.4" transform="rotate(0)" />
						<ellipse cy="-5" rx="3.4" ry="4.4" transform="rotate(72)" />
						<ellipse cy="-5" rx="3.4" ry="4.4" transform="rotate(144)" />
						<ellipse cy="-5" rx="3.4" ry="4.4" transform="rotate(216)" />
						<ellipse cy="-5" rx="3.4" ry="4.4" transform="rotate(288)" />
						<circle r="2.6" fill="#f8be4a" />
					</g>
					<path id="ij-rb-shine" d="M0-10Q1-2 8 0Q1 1.5 0 10Q-1 1.5-8 0Q-1-2 0-10Z" />
				</defs>
			</svg>

			{/* Original Eysnter Watercolor Postcard Illustration (1536x1024 Transparent WebP) */}
			<h1 className="ij-rain-postcard__art">
				<img
					src="/images/eysnter-hero/eysnter-postcard.webp"
					width={1536}
					height={1024}
					alt={heading || siteName}
					draggable={false}
					fetchPriority="high"
				/>
			</h1>

			{/* Dynamic Handwritten Note Overlaid Cleanly Inside the Illustrated Peach Sticky Note */}
			<span className="ij-rain-postcard__sticky-label" aria-hidden="true">
				{shortNote}
			</span>

			{/* Live Typewriter Subtitle Aligned in the Reserved Dotted-Paper Blank Area */}
			<p className="ij-rain-postcard__subtitle">
				<span className="ij-rain-postcard__rule" aria-hidden="true" />
				<span className="ij-wp-typed-stack">
					<span className="ij-wp-typed-ghost" aria-hidden="true">{longestLine}</span>
					<span className="ij-wp-typed-live">
						{typedText}
						{typing && <i className="ij-wp-cursor" aria-hidden="true" />}
					</span>
				</span>
				<span className="ij-rain-postcard__rule" aria-hidden="true" />
			</p>

			{/* 4-Column Sketchy Icon Navigation */}
			<nav className="ij-rain-postcard__nav" aria-label={t("首页快捷导航")}>
				{POSTCARD_NAV.map((item) => (
					<a key={item.href} href={item.href}>
						{item.icon}
						<span>{t(item.label)}</span>
					</a>
				))}
			</nav>

			{/* 5 Live Stitched Swallowtail Pastel Fabric Bookmarks with Peeking Original Chibis */}
			<div className="ij-rain-ribbons" role="group" aria-label={`${siteName} 社交与快捷书签`}>
				{ribbons.map((soc, idx) => {
					const th = RIBBON_THEMES[idx % RIBBON_THEMES.length];
					return (
						<a
							key={`${soc.name}-${idx}`}
							href={soc.url}
							target={soc.internal ? undefined : "_blank"}
							rel={soc.internal ? undefined : "noopener noreferrer"}
							className="ij-rain-ribbon"
							aria-label={soc.name}
							title={soc.name}
							style={{
								["--cloth" as string]: th.cloth,
								["--thread" as string]: th.thread,
								["--accent" as string]: th.accent,
								["--tilt" as string]: th.tilt,
								["--drop" as string]: th.drop,
								["--i" as string]: idx,
							}}
						>
							<span className="ij-rain-ribbon__tail" aria-hidden="true">
								<svg className="ij-rain-ribbon__fabric" viewBox="0 0 100 252">
									<use href="#ij-rb-shape" fill="var(--cloth)" stroke="var(--thread)" strokeWidth="1.6" />
									<use href="#ij-rb-shape" fill="url(#ij-rb-lit)" />
									<use href="#ij-rb-shape" fill="url(#ij-rb-sheen)" />
									<use href="#ij-rb-shape" fill="url(#ij-rb-twill)" />
									<path d="M2 248L50 224 98 248" fill="none" stroke="#fff8" strokeWidth="2.5" />
									<path d="M1 248L50 224 99 248" fill="none" stroke="var(--thread)" strokeWidth="4" opacity=".44" strokeDasharray="1.4 1.6" />
									<g strokeLinecap="round" strokeLinejoin="round" strokeDasharray="5.2 5.2" fill="none">
										<use href="#ij-rb-seam" y="1" opacity=".66" stroke="var(--thread)" strokeWidth="3.7" />
										<use href="#ij-rb-seam" stroke="#fffbea" strokeWidth="2.7" />
									</g>
									<g className="ij-rain-ribbon__embroidery" color="#fffbe8" fill="currentColor">
										<use href="#ij-rb-sprig" />
										<use href={`#${th.emblem}`} x="50" y="201" />
									</g>
									<g transform="translate(50 156)">
										<circle r="33" cy="2" fill="var(--thread)" opacity=".7" />
										<circle r="33" fill="#fffbec" stroke="#fffdf9" strokeWidth="2" />
										<circle r="29" fill="url(#ij-rb-twill)" opacity=".33" stroke="var(--thread)" strokeWidth="2" />
										<circle r="29" fill="none" stroke="var(--thread)" opacity=".86" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="3.2 4.1" />
									</g>
								</svg>
								{showStickers && (
									<span className="ij-rain-ribbon__peek">
										<img src={th.peek} alt="" draggable={false} decoding="async" />
									</span>
								)}
								<span className="ij-rain-ribbon__seal">{renderRibbonGlyph(soc)}</span>
								<span className="ij-rain-ribbon__word">{soc.name}</span>
							</span>
							<span className="ij-rain-ribbon__burst" aria-hidden="true">
								<i>{th.burst}</i>
								<i>{th.burst}</i>
								<i>{th.burst}</i>
							</span>
						</a>
					);
				})}
			</div>
		</article>
	);
};
