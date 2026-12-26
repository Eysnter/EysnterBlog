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
	{ cloth: "#faabb7", thread: "#af5266", accent: "#733048", tilt: "-4deg", drop: "1px", emblem: "ij-rb-heart", burst: "♡" },
	{ cloth: "#ffdb86", thread: "#c18739", accent: "#824912", tilt: "2.5deg", drop: "5px", emblem: "ij-rb-star", burst: "✦" },
	{ cloth: "#96dec0", thread: "#449677", accent: "#155748", tilt: "-1deg", drop: "2px", emblem: "ij-rb-flower", burst: "✿" },
	{ cloth: "#9ccefc", thread: "#558fc2", accent: "#244f83", tilt: "3.2deg", drop: "6px", emblem: "ij-rb-shine", burst: "✧" },
	{ cloth: "#cfb6f0", thread: "#9063bd", accent: "#563875", tilt: "-2.2deg", drop: "1px", emblem: "ij-rb-heart", burst: "♡" },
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
	profileName,
	heading,
	avatar,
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
		if (!raw || raw.length > 14) return "岁岁有风 ♡";
		return raw.includes("♡") || raw.includes("✦") ? raw : `${raw} ♡`;
	}, [noteText]);

	const signatureLabel = (profileName || "").trim() || siteName;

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

			{/* Stacked Paper Backing Layers */}
			<span className="ij-rain-postcard__sheet ij-rain-postcard__sheet--back" aria-hidden="true" />
			<span className="ij-rain-postcard__sheet ij-rain-postcard__sheet--mid" aria-hidden="true" />

			{/* Main Stitched Dotted Cream Postcard Surface */}
			<div className="ij-rain-postcard__card">
				<span className="ij-rain-postcard__stitch" aria-hidden="true" />

				{/* Top-Center Blue Gingham Check Washi Tape */}
				<span className="ij-rain-postcard__tape" aria-hidden="true" />

				{/* Top-Left Peeking Island Sticker */}
				{showStickers && (
					<div className="ij-rain-postcard__peek" aria-hidden="true">
						<img src="/images/island-stickers/coffee-welcome.webp" alt="" draggable={false} decoding="async" />
						<svg className="ij-rain-postcard__peek-sparks" viewBox="0 0 36 32" fill="none">
							<path d="M5 10 L14 4" stroke="#f5c657" strokeWidth="3.2" strokeLinecap="round" />
							<path d="M12 18 L24 14" stroke="#f5c657" strokeWidth="3.2" strokeLinecap="round" />
							<path d="M14 26 L23 26" stroke="#f5c657" strokeWidth="3" strokeLinecap="round" />
						</svg>
					</div>
				)}

				{/* Top-Right Dusty-Blue Postmark Cancellation Stamp */}
				<svg className="ij-rain-postcard__postmark" viewBox="0 0 132 68" fill="none" aria-hidden="true">
					<g stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" opacity=".68">
						<path d="M4 22 Q16 15 28 22 T52 22" />
						<path d="M2 30 Q14 23 26 30 T50 30" />
						<path d="M4 38 Q16 31 28 38 T52 38" />
						<path d="M6 46 Q18 39 30 46 T54 46" />
					</g>
					<g transform="translate(94 34)" stroke="currentColor">
						<circle r="27" strokeWidth="1.7" opacity=".78" />
						<circle r="22.5" strokeWidth="1.2" strokeDasharray="3.2 2.8" opacity=".62" />
						<path d="M0 14 V-3 M0 8 Q-7 5 -9 0 M0 5 Q7 2 9 -3" strokeWidth="1.4" strokeLinecap="round" opacity=".76" />
						<circle cx="-4.5" cy="-6" r="4" fill="currentColor" fillOpacity=".35" strokeWidth="1.1" />
						<circle cx="4.5" cy="-6" r="4" fill="currentColor" fillOpacity=".35" strokeWidth="1.1" />
						<circle cx="0" cy="-11" r="4" fill="currentColor" fillOpacity=".4" strokeWidth="1.1" />
						<circle cx="0" cy="-4" r="3.5" fill="currentColor" fillOpacity=".45" strokeWidth="1.1" />
					</g>
				</svg>

				{/* Signature & Avatar Mini Line */}
				<div className="ij-rain-postcard__sig">
					{avatar ? (
						<img className="ij-rain-postcard__mini-avatar" src={avatar} alt="" referrerPolicy="no-referrer" />
					) : showStickers ? (
						<img className="ij-rain-postcard__mini-avatar" src="/images/island-stickers/writing-book.webp" alt="" />
					) : null}
					<span className="ij-rain-postcard__sig-name">{signatureLabel}</span>
				</div>

				{/* Expressive Calligraphy-Inspired Display Title + Watercolor Wave + Raindrops */}
				<div className="ij-rain-postcard__title-wrap">
					<h1 className="ij-rain-postcard__title">{heading}</h1>
					<svg className="ij-rain-postcard__drops" viewBox="0 0 36 46" fill="none" aria-hidden="true">
						<path
							d="M21 6 C21 6 31 20 31 27 C31 33 26.5 37 21 37 C15.5 37 11 33 11 27 C11 20 21 6 21 6 Z"
							fill="rgba(147, 197, 245, 0.36)"
							stroke="#5d8fc9"
							strokeWidth="1.9"
						/>
						<path d="M17 24 C16.5 27.5 18 30.5 20.5 31.5" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" />
						<circle cx="8" cy="39" r="3.4" fill="rgba(147, 197, 245, 0.34)" stroke="#6998cf" strokeWidth="1.6" />
					</svg>
				</div>
				<svg className="ij-rain-postcard__wave-brush" viewBox="0 0 220 18" fill="none" aria-hidden="true">
					<path
						d="M8 12 C42 4, 78 16, 114 9 C146 3, 180 14, 212 8"
						stroke="#72a2de"
						strokeWidth="5.2"
						strokeLinecap="round"
						opacity=".72"
					/>
					<path
						d="M16 11 C48 5, 84 14, 118 8 C150 4, 180 12, 206 7.5"
						stroke="#cde2fb"
						strokeWidth="2.2"
						strokeLinecap="round"
						opacity=".85"
					/>
				</svg>

				{/* Subtitle Flanked by Hairline Rules */}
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

				{/* Bottom-Left Hydrangea Floral Cluster */}
				<svg className="ij-rain-postcard__hydrangea" viewBox="0 0 130 124" fill="none" aria-hidden="true">
					<g opacity=".92">
						<path d="M24 106 C20 82 26 54 16 28" stroke="#85a670" strokeWidth="2.2" strokeLinecap="round" />
						<path d="M18 48 C4 42 4 28 18 26 C23 35 23 44 18 48Z" fill="#a8c38a" stroke="#76955d" strokeWidth="1.2" />
						<path d="M24 38 C32 24 44 24 42 36 C36 42 29 42 24 38Z" fill="#bad19c" stroke="#76955d" strokeWidth="1.2" />
						<path d="M20 92 C4 86 2 72 16 68 C24 76 26 85 20 92Z" fill="#9bb87c" stroke="#6d8c55" strokeWidth="1.2" />
						<path d="M62 96 C78 88 94 94 96 108 C82 112 68 106 62 96Z" fill="#98b67b" stroke="#6b8a53" strokeWidth="1.2" />
						<g transform="translate(52 76)">
							{[
								{ x: -16, y: -12, r: 10, c: "#a5b8ee" },
								{ x: 2, y: -18, r: 10.5, c: "#93a9e8" },
								{ x: 18, y: -8, r: 9.5, c: "#b2c2f2" },
								{ x: -20, y: 6, r: 10, c: "#8fa5e4" },
								{ x: -2, y: 2, r: 11, c: "#b7c7f5" },
								{ x: 16, y: 10, r: 10, c: "#9cb0ea" },
								{ x: -6, y: 18, r: 9.5, c: "#a9bbf0" },
							].map((b, i) => (
								<g key={i} transform={`translate(${b.x} ${b.y})`}>
									<ellipse cy="-5.2" rx="4.4" ry="5.5" fill={b.c} stroke="#6d83c6" strokeWidth=".9" />
									<ellipse cy="5.2" rx="4.4" ry="5.5" fill={b.c} stroke="#6d83c6" strokeWidth=".9" />
									<ellipse cx="-5.2" rx="5.5" ry="4.4" fill={b.c} stroke="#6d83c6" strokeWidth=".9" />
									<ellipse cx="5.2" rx="5.5" ry="4.4" fill={b.c} stroke="#6d83c6" strokeWidth=".9" />
									<circle r="2.2" fill="#f7f0c8" />
								</g>
							))}
						</g>
						<path d="M107 95 C107 95 113 103 113 107 C113 110.5 110.3 113 107 113 C103.7 113 101 110.5 101 107 C101 103 107 95 107 95Z" fill="#b4ccf8" stroke="#6c8bc7" strokeWidth="1.2" />
					</g>
				</svg>

				{/* Bottom-Right Botanical Olive Sprig */}
				<svg className="ij-rain-postcard__sprig" viewBox="0 0 88 94" fill="none" aria-hidden="true">
					<path d="M24 88 C36 62 46 38 66 12" stroke="#7d9a7b" strokeWidth="1.8" strokeLinecap="round" />
					<path d="M36 66 C22 60 20 46 34 44 C41 51 41 60 36 66Z" fill="#b3cab0" opacity=".82" />
					<path d="M44 50 C58 46 68 54 62 66 C52 66 45 59 44 50Z" fill="#a4bfa1" opacity=".82" />
					<path d="M49 39 C36 32 36 18 48 18 C55 24 55 33 49 39Z" fill="#bcd2b9" opacity=".82" />
					<path d="M58 27 C70 22 80 28 75 40 C66 40 59 34 58 27Z" fill="#a9c3a6" opacity=".82" />
				</svg>

				{/* Bottom-Right Tilted Butter-Yellow Sticky Note */}
				<div className="ij-rain-postcard__note" aria-hidden="true">
					<span className="ij-rain-postcard__note-tape" />
					<span className="ij-rain-postcard__note-text">{shortNote}</span>
					<svg className="ij-rain-postcard__note-sprout" viewBox="0 0 42 18" fill="none">
						<path d="M4 14 Q18 13 32 6" stroke="#6f9458" strokeWidth="1.7" strokeLinecap="round" />
						<path d="M18 11 C14 5 18 2 24 5 C24 9 21 11 18 11Z" fill="#a2c482" stroke="#6f9458" strokeWidth="1.1" />
						<path d="M28 8 C31 2 38 2 38 7 C35 10 31 10 28 8Z" fill="#b4d297" stroke="#6f9458" strokeWidth="1.1" />
					</svg>
				</div>
			</div>

			{/* 5 Live Stitched Swallowtail Pastel Fabric Bookmarks */}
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
