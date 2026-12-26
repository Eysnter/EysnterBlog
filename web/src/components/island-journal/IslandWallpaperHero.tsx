import React, { useEffect, useMemo, useRef, useState } from "react";
import type { IslandWallpaperStyle } from "@utils/appearance";
import { IslandIcon } from "./IslandIcon";

export interface IslandWallpaperSocialLink {
	name: string;
	url: string;
	icon?: string;
}

export interface IslandWallpaperHeroProps {
	mode: Exclude<IslandWallpaperStyle, "none">;
	siteName: string;
	title?: string;
	bio: string;
	subtitles?: string[];
	avatar?: string;
	desktopImages: string[];
	mobileImages: string[];
	position?: "top" | "center" | "bottom";
	dimOpacity?: number;
	showWaves?: boolean;
	showStickers?: boolean;
	scrollZoom?: boolean;
	typewriterEnable?: boolean;
	typewriterSpeed?: number;
	carouselEnable?: boolean;
	carouselInterval?: number;
	carouselAnimation?: string;
	glassBlur?: number;
	socialLinks?: IslandWallpaperSocialLink[];
	postCount?: number;
	days?: number;
	isPreview?: boolean;
}

interface HeroStickerSpec {
	key: string;
	src: string;
	label: string;
	x: string;
	y: string;
	rot: number;
	size: number;
	mobileShow?: boolean;
}

const HERO_STICKERS: HeroStickerSpec[] = [
	{ key: "balloon", src: "/images/island-stickers/visitor-balloon.webp", label: "气球小鸡", x: "11%", y: "24%", rot: -6, size: 86, mobileShow: true },
	{ key: "voyage", src: "/images/island-stickers/voyage-balloon.webp", label: "热气球旅人", x: "83%", y: "22%", rot: 5, size: 92, mobileShow: true },
	{ key: "book", src: "/images/island-stickers/writing-book.webp", label: "手账阅读", x: "14%", y: "74%", rot: -4, size: 82 },
	{ key: "music", src: "/images/island-stickers/music-hedgehog.webp", label: "听歌小刺猬", x: "82%", y: "72%", rot: 6, size: 84 },
	{ key: "star", src: "/images/island-stickers/night-star.webp", label: "星夜小鸡", x: "23%", y: "82%", rot: 4, size: 70 },
	{ key: "friends", src: "/images/island-stickers/friends-buddies.webp", label: "岛屿伙伴", x: "72%", y: "81%", rot: -5, size: 76 },
];

const QUICK_LINKS = [
	{ label: "归档", href: "/archive/", icon: "archive" as const },
	{ label: "友人账", href: "/friends/", icon: "friends" as const },
	{ label: "朋友圈", href: "/circle/", icon: "circle" as const },
	{ label: "日记", href: "/moments/", icon: "moments" as const },
	{ label: "仪表盘", href: "/dashboard/", icon: "dashboard" as const },
	{ label: "关于", href: "/about/", icon: "about" as const },
];

function useTypewriter(lines: string[], enabled: boolean, speed: number): string {
	const clean = useMemo(() => lines.map((s) => s.trim()).filter(Boolean), [lines]);
	const [lineIdx, setLineIdx] = useState(0);
	const [charIdx, setCharIdx] = useState(() => (enabled ? 0 : (clean[0]?.length ?? 0)));
	const [deleting, setDeleting] = useState(false);

	useEffect(() => {
		if (!enabled || clean.length === 0) return;
		const full = clean[lineIdx % clean.length] || "";
		if (!deleting && charIdx < full.length) {
			const t = window.setTimeout(() => setCharIdx((c) => c + 1), Math.max(32, speed));
			return () => window.clearTimeout(t);
		}
		if (!deleting && charIdx >= full.length) {
			if (clean.length === 1) return;
			const t = window.setTimeout(() => setDeleting(true), 2200);
			return () => window.clearTimeout(t);
		}
		if (deleting && charIdx > 0) {
			const t = window.setTimeout(() => setCharIdx((c) => c - 1), Math.max(24, Math.round(speed * 0.48)));
			return () => window.clearTimeout(t);
		}
		const t = window.setTimeout(() => {
			setDeleting(false);
			setLineIdx((i) => (i + 1) % clean.length);
		}, 260);
		return () => window.clearTimeout(t);
	}, [enabled, clean, lineIdx, charIdx, deleting, speed]);

	if (clean.length === 0) return "";
	if (!enabled) return clean[0];
	const full = clean[lineIdx % clean.length] || "";
	return full.slice(0, charIdx);
}

const OceanWaves: React.FC = () => (
	<div className="ij-wp-waves" aria-hidden="true">
		<svg viewBox="0 24 150 28" preserveAspectRatio="none" shapeRendering="auto">
			<defs>
				<path
					id="ij-gentle-wave"
					d="M-160 44c30 0 58-18 88-18s 58 18 88 18 58-18 88-18 58 18 88 18 v44h-352z"
				/>
			</defs>
			<g className="ij-wp-waves__parallax">
				<use href="#ij-gentle-wave" x="48" y="0" className="ij-wp-waves__l1" />
				<use href="#ij-gentle-wave" x="48" y="3" className="ij-wp-waves__l2" />
				<use href="#ij-gentle-wave" x="48" y="5" className="ij-wp-waves__l3" />
				<use href="#ij-gentle-wave" x="48" y="7" className="ij-wp-waves__l4" />
			</g>
		</svg>
	</div>
);

export const IslandWallpaperHero: React.FC<IslandWallpaperHeroProps> = ({
	mode,
	siteName,
	title,
	bio,
	subtitles = [],
	avatar,
	desktopImages,
	mobileImages,
	position = "center",
	dimOpacity = 0.24,
	showWaves = true,
	showStickers = true,
	scrollZoom = true,
	typewriterEnable = true,
	typewriterSpeed = 90,
	carouselEnable = true,
	carouselInterval = 6000,
	carouselAnimation = "ken-burns",
	glassBlur = 12,
	socialLinks = [],
	postCount = 0,
	days = 0,
	isPreview = false,
}) => {
	const [isMobile, setIsMobile] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);
	const [offsets, setOffsets] = useState<Record<string, { dx: number; dy: number }>>({});
	const heroRef = useRef<HTMLElement | null>(null);
	const dragRef = useRef<{ key: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

	useEffect(() => {
		const mq = window.matchMedia("(max-width: 767px)");
		const sync = () => setIsMobile(mq.matches);
		sync();
		mq.addEventListener?.("change", sync);
		return () => mq.removeEventListener?.("change", sync);
	}, []);

	const images = useMemo(() => {
		const primary = isMobile && mobileImages.length > 0 ? mobileImages : desktopImages;
		const fallback = primary.length > 0 ? primary : mobileImages;
		return fallback.filter(Boolean);
	}, [isMobile, desktopImages, mobileImages]);

	const safeIndex = images.length > 0 ? activeIndex % images.length : 0;

	// Auto carousel when 2+ images
	useEffect(() => {
		if (isPreview || !carouselEnable || images.length <= 1) return;
		const ms = Math.max(2500, carouselInterval || 6000);
		const timer = window.setInterval(() => {
			setActiveIndex((prev) => (prev + 1) % images.length);
		}, ms);
		return () => window.clearInterval(timer);
	}, [isPreview, carouselEnable, carouselInterval, images.length]);

	// Progressive scroll-exit zoom & blur (FlatPaper / 手帐风 signature!)
	useEffect(() => {
		if (mode === "glass-overlay" || !scrollZoom || isPreview) return;
		const el = heroRef.current;
		if (!el) return;
		const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
		if (reduceMotion) return;

		let raf = 0;
		const update = () => {
			raf = 0;
			const rect = el.getBoundingClientRect();
			const h = Math.max(1, rect.height);
			const progress = Math.min(1, Math.max(0, -rect.top / h));
			const scale = 1 + progress * 0.16;
			const blur = progress * (mode === "journal-hero" ? 9 : 5.5);
			el.style.setProperty("--ij-hero-scale", scale.toFixed(4));
			el.style.setProperty("--ij-hero-blur", blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : "none");
			const scrolledPast = rect.bottom <= 84;
			document.documentElement.classList.toggle("ij-hero-scrolled", scrolledPast);
		};
		const onScroll = () => {
			if (!raf) raf = window.requestAnimationFrame(update);
		};
		update();
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll, { passive: true });
		return () => {
			if (raf) window.cancelAnimationFrame(raf);
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
			document.documentElement.classList.remove("ij-hero-scrolled");
		};
	}, [mode, scrollZoom, isPreview]);

	// Also track hero-scrolled when scrollZoom is off so header still adapts smoothly
	useEffect(() => {
		if (mode === "glass-overlay" || scrollZoom || isPreview) return;
		const el = heroRef.current;
		if (!el) return;
		const onScroll = () => {
			const rect = el.getBoundingClientRect();
			document.documentElement.classList.toggle("ij-hero-scrolled", rect.bottom <= 84);
		};
		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			window.removeEventListener("scroll", onScroll);
			document.documentElement.classList.remove("ij-hero-scrolled");
		};
	}, [mode, scrollZoom, isPreview]);

	// Draggable stickers pointer handling
	useEffect(() => {
		const onMove = (e: PointerEvent) => {
			const d = dragRef.current;
			if (!d) return;
			setOffsets((prev) => ({
				...prev,
				[d.key]: { dx: d.origX + (e.clientX - d.startX), dy: d.origY + (e.clientY - d.startY) },
			}));
		};
		const onUp = () => {
			dragRef.current = null;
		};
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", onUp);
		return () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
		};
	}, []);

	const startDrag = (key: string, e: React.PointerEvent) => {
		if (isPreview) return;
		e.preventDefault();
		const cur = offsets[key] || { dx: 0, dy: 0 };
		dragRef.current = { key, startX: e.clientX, startY: e.clientY, origX: cur.dx, origY: cur.dy };
	};

	const subtitleLines = useMemo(() => {
		const list = subtitles.map((s) => s.trim()).filter(Boolean);
		if (list.length > 0) return list;
		if (bio.trim()) return [bio.trim()];
		return ["在纸页与海风之间，记录缓慢发光的日常。"];
	}, [subtitles, bio]);

	const longestLine = useMemo(
		() => subtitleLines.reduce((best, s) => (s.length > best.length ? s : best), subtitleLines[0] || ""),
		[subtitleLines],
	);
	const typedText = useTypewriter(subtitleLines, typewriterEnable && !isPreview, typewriterSpeed);

	const handleScrollDown = () => {
		const target = document.getElementById("island-home-content");
		if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
		else window.scrollTo({ top: window.innerHeight - 72, behavior: "smooth" });
	};

	const bgPosition = position === "top" ? "center top" : position === "bottom" ? "center bottom" : "center center";
	const headingText = (title || "").trim() || siteName;

	// Mode 4: Fullscreen Frosted Glass Overlay (site-wide background wallpaper)
	if (mode === "glass-overlay") {
		return (
			<div
				className="ij-glass-wallpaper"
				aria-hidden="true"
				style={{
					["--ij-wp-blur" as string]: `${Math.max(0, glassBlur)}px`,
					["--ij-wp-dim" as string]: String(dimOpacity),
				}}
			>
				{images.length > 0 ? (
					images.map((src, idx) => (
						<div
							key={`${src}-${idx}`}
							className={`ij-glass-wallpaper__slide${idx === safeIndex ? " is-active" : ""}`}
							style={{ backgroundImage: `url("${src}")`, backgroundPosition: bgPosition }}
						/>
					))
				) : (
					<div className="ij-glass-wallpaper__fallback" />
				)}
				<div className="ij-glass-wallpaper__veil" />
			</div>
		);
	}

	const isFullscreen = mode === "aemeath-hero" || mode === "journal-hero";
	const animClass =
		carouselAnimation && carouselAnimation !== "none" ? `ij-wp-anim--${carouselAnimation}` : "";

	return (
		<section
			ref={heroRef}
			className={[
				"ij-wp-hero",
				`ij-wp-hero--${mode}`,
				scrollZoom && isFullscreen && "ij-wp-hero--progressive",
				images.length === 0 && "ij-wp-hero--no-image",
			]
				.filter(Boolean)
				.join(" ")}
			style={{
				["--ij-wp-dim" as string]: String(dimOpacity),
				["--ij-wp-pos" as string]: bgPosition,
			}}
			aria-label={`${siteName} 首页壁纸扉页`}
		>
			{/* Sticky / Progressive Backdrop Track */}
			<div className="ij-wp-backdrop" aria-hidden="true">
				<div className={`ij-wp-media ${animClass}`}>
					{images.length > 0 ? (
						images.map((src, idx) => (
							<div
								key={`${src}-${idx}`}
								className={`ij-wp-slide${idx === safeIndex ? " is-active" : ""}`}
								style={{ backgroundImage: `url("${src}")`, backgroundPosition: bgPosition }}
							/>
						))
					) : (
						<div className="ij-wp-fallback-sky" />
					)}
				</div>
				<div className="ij-wp-dim" />
				{mode === "journal-hero" && <div className="ij-wp-paper-grain" />}
			</div>

			{/* Corner Wallpaper Switcher (only when multiple wallpapers configured) */}
			{images.length > 1 && (
				<div className="ij-wp-tools">
					<button
						type="button"
						className="ij-wp-tool-btn"
						onClick={() => setActiveIndex((prev) => (prev + 1) % images.length)}
						title={`切换下一张壁纸 (${safeIndex + 1}/${images.length})`}
						aria-label="切换下一张壁纸"
					>
						<IslandIcon name="sparkle" size={14} />
						<span>
							{safeIndex + 1}/{images.length}
						</span>
					</button>
				</div>
			)}

			{/* Draggable Floating Island Stickers (Fullscreen modes) */}
			{isFullscreen && showStickers && (
				<div className="ij-wp-stickers" aria-hidden="true">
					{HERO_STICKERS.map((st) => {
						const off = offsets[st.key] || { dx: 0, dy: 0 };
						return (
							<div
								key={st.key}
								className={`ij-wp-sticker${st.mobileShow ? " is-mobile-visible" : ""}`}
								style={{
									left: st.x,
									top: st.y,
									width: st.size,
									transform: `translate(-50%, -50%) translate3d(${off.dx}px, ${off.dy}px, 0) rotate(${st.rot}deg)`,
								}}
								onPointerDown={(e) => startDrag(st.key, e)}
								title="按住拖动贴纸"
							>
								<img src={st.src} alt="" draggable={false} loading="eager" decoding="async" />
							</div>
						);
					})}
					<div className="ij-wp-note-badge">
						<span>欢迎登岛 ✦</span>
					</div>
				</div>
			)}

			{/* Foreground Hero Content */}
			{mode === "banner-waves" ? (
				<div className="ij-wp-banner-copy">
					<span className="ij-wp-eyebrow">
						<IslandIcon name="sailboat" size={15} />
						<span>ISLAND JOURNAL</span>
					</span>
					<h1 className="ij-wp-banner-title">{headingText}</h1>
					<div className="ij-wp-typed-stack ij-wp-banner-sub">
						<span className="ij-wp-typed-ghost" aria-hidden="true">
							{longestLine}
						</span>
						<span className="ij-wp-typed-live">
							{typedText}
							{typewriterEnable && !isPreview && <i className="ij-wp-cursor" aria-hidden="true" />}
						</span>
					</div>
				</div>
			) : mode === "journal-hero" ? (
				<div className="ij-wp-center">
					<article className="ij-hero-card ij-hero-card--journal">
						<span className="ij-hero-tape" aria-hidden="true" />
						{avatar && (
							<div className="ij-hero-avatar-box ij-hero-avatar-box--polaroid">
								<img src={avatar} alt={siteName} referrerPolicy="no-referrer" />
							</div>
						)}
						<div className="ij-hero-eyebrow">
							<IslandIcon name="notebook" size={14} />
							<span>
								海岛手账 · {postCount} 篇笔记{days > 0 ? ` · 航行 ${days} 天` : ""}
							</span>
						</div>
						<h1 className="ij-hero-title">{headingText}</h1>
						<div className="ij-wp-typed-stack ij-hero-bio">
							<span className="ij-wp-typed-ghost" aria-hidden="true">
								{longestLine}
							</span>
							<span className="ij-wp-typed-live">
								{typedText}
								{typewriterEnable && !isPreview && <i className="ij-wp-cursor" aria-hidden="true" />}
							</span>
						</div>
						<div className="ij-hero-wave-rule" aria-hidden="true" />
						<nav className="ij-hero-links" aria-label="快速导航">
							{QUICK_LINKS.map((link) => (
								<a key={link.href} href={link.href} className="ij-hero-link">
									<IslandIcon name={link.icon} size={14} />
									<span>{link.label}</span>
								</a>
							))}
						</nav>
						<div className="ij-hero-cta-row">
							<button type="button" className="ij-hero-cta-btn" onClick={handleScrollDown}>
								<span>翻开今日手账</span>
								<span className="ij-hero-cta-arrow" aria-hidden="true">↓</span>
							</button>
						</div>
					</article>
				</div>
			) : (
				/* mode === "aemeath-hero" */
				<div className="ij-wp-center">
					<article className="ij-hero-card ij-hero-card--aemeath">
						<div className="ij-hero-avatar-wrap">
							{avatar ? (
								<img className="ij-hero-avatar-round" src={avatar} alt={siteName} referrerPolicy="no-referrer" />
							) : (
								<span className="ij-hero-avatar-round ij-hero-avatar-fallback">
									<IslandIcon name="sailboat" size={34} />
								</span>
							)}
							{showStickers && (
								<img
									className="ij-hero-avatar-buddy"
									src="/images/island-stickers/coffee-welcome.webp"
									alt=""
									aria-hidden="true"
									draggable={false}
								/>
							)}
						</div>
						<div className="ij-hero-identity">
							<span>{siteName}</span>
							{days > 0 && <span className="ij-hero-days">第 {days} 天</span>}
						</div>
						<h1 className="ij-hero-title ij-hero-title--wavy">{headingText}</h1>
						<div className="ij-wp-typed-stack ij-hero-bio">
							<span className="ij-wp-typed-ghost" aria-hidden="true">
								{longestLine}
							</span>
							<span className="ij-wp-typed-live">
								{typedText}
								{typewriterEnable && !isPreview && <i className="ij-wp-cursor" aria-hidden="true" />}
							</span>
						</div>
						<nav className="ij-hero-pills" aria-label="快捷入口">
							{QUICK_LINKS.map((link) => (
								<a key={link.href} href={link.href} className="ij-hero-pill">
									<IslandIcon name={link.icon} size={14} />
									<span>{link.label}</span>
								</a>
							))}
						</nav>
						{socialLinks.length > 0 && (
							<div className="ij-hero-socials">
								{socialLinks.slice(0, 5).map((soc, idx) => (
									<a
										key={`${soc.name}-${idx}`}
										href={soc.url}
										target="_blank"
										rel="noopener noreferrer"
										className="ij-hero-social-tag"
										style={{ ["--ij-tag-rot" as string]: idx % 2 === 0 ? "-2deg" : "2deg" }}
									>
										{soc.name}
									</a>
								))}
							</div>
						)}
					</article>
				</div>
			)}

			{/* Bottom Scroll Cue (Fullscreen modes) */}
			{isFullscreen && (
				<button
					type="button"
					className="ij-wp-scroll-cue"
					onClick={handleScrollDown}
					aria-label="下滑查看博客内容"
					title="下滑查看博客内容"
				>
					<span className="ij-wp-scroll-cue__chev" aria-hidden="true">⌄</span>
				</button>
			)}

			{/* Bottom Transition: Aemeath 4-layer Animated Ocean Waves or Smooth Gradient */}
			{showWaves ? <OceanWaves /> : <div className="ij-wp-bottom-fade" aria-hidden="true" />}
		</section>
	);
};
