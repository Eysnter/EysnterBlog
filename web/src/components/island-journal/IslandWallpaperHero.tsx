import React, { useEffect, useMemo, useRef, useState } from "react";
import type { IslandWallpaperStyle } from "@utils/appearance";
import { IslandIcon } from "./IslandIcon";
import { translateIsland } from "./island-locale";
import { IslandSocialIcon, islandSocialIconKey } from "./IslandSocialIcon";
import "./island-wallpaper-enhanced.css";
import { IslandFerryTicket } from "./IslandFerryTicket";
import { IslandSummerLetter } from "./IslandSummerLetter";
import { readIslandDisplayPrefs, updateIslandDisplayPrefs, type IslandDisplayPrefs } from "./island-display-prefs";

export interface IslandWallpaperSocialLink {
	name: string;
	url: string;
	icon?: string;
}

export interface IslandWallpaperHeroProps {
	mode: Exclude<IslandWallpaperStyle, "none">;
	cardStyle?: NonNullable<IslandDisplayPrefs["cardStyle"]>;
	displayDefaults?: IslandDisplayPrefs;
	initialDisplayPrefs?: IslandDisplayPrefs;
	referenceStickers?: HeroStickerSpec[];
	referenceDecor?: { left?: string; right?: string; avatarBadge?: string; note?: string };
	showPetals?: boolean;
	profileName?: string;
	noteText?: string;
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
	label?: string;
	x: string;
	y: string;
	rot: number;
	size: number;
	mobileShow?: boolean;
}

const HERO_STICKERS: HeroStickerSpec[] = [
	{ key: "seagull", src: "/images/eysnter-island/mascot-seagull.webp", label: "海鸥邮差", x: "10%", y: "86%", rot: -4, size: 96, mobileShow: true },
	{ key: "otter", src: "/images/eysnter-island/mascot-otter.webp", label: "漂流瓶海獭", x: "21%", y: "88%", rot: 3, size: 100, mobileShow: true },
	{ key: "boatcat", src: "/images/eysnter-island/mascot-boatcat.webp", label: "纸船小猫", x: "79%", y: "88%", rot: -3, size: 106, mobileShow: true },
	{ key: "shiba", src: "/images/eysnter-island/mascot-shiba.webp", label: "守灯柴犬", x: "90%", y: "86%", rot: 4, size: 96, mobileShow: true },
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
	cardStyle: initialCardStyle = "journal",
	displayDefaults,
	initialDisplayPrefs,
	referenceStickers,
	referenceDecor,
	showPetals,
	profileName,
	noteText,
	siteName,
	title,
	bio,
	subtitles = [],
	avatar,
	desktopImages,
	mobileImages,
	position = "center",
	dimOpacity: initialDimOpacity = 0.24,
	showWaves: initialShowWaves = true,
	showStickers = true,
	scrollZoom = true,
	typewriterEnable = true,
	typewriterSpeed = 90,
	carouselEnable: initialCarouselEnable = true,
	carouselInterval = 6000,
	carouselAnimation = "ken-burns",
	glassBlur: initialGlassBlur = 12,
	socialLinks = [],
	postCount = 0,
	days = 0,
	isPreview = false,
}) => {
	const [display, setDisplay] = useState<IslandDisplayPrefs>(() => initialDisplayPrefs ?? displayDefaults ?? {});
	const language=display.language||"zh-CN";
	const t=(key:string)=>translateIsland(key,language);
	const dayText=language==="en"?`Day ${days}`:language==="ja"?`${days} 日目`:language==="zh-TW"?`第 ${days} 天`:`第 ${days} 天`;
	const cardStyle = display.cardStyle ?? initialCardStyle;
	const dimOpacity = display.dim ?? initialDimOpacity;
	const showWaves = display.waves ?? initialShowWaves;
	const showGradient = display.gradient ?? true;
	const showTitle = display.title ?? true;
	const entrance = display.entrance ?? true;
	const carouselEnable = (display.carousel ?? initialCarouselEnable) && display.wallpaperIndex === undefined;
	const glassBlur = display.blur ?? initialGlassBlur;
	const [reducedMotion, setReducedMotion] = useState(false);
	const [isMobile, setIsMobile] = useState(false);
	const [activeIndex, setActiveIndex] = useState(initialDisplayPrefs?.wallpaperIndex ?? displayDefaults?.wallpaperIndex ?? -1);
	const [previousSrc, setPreviousSrc] = useState("");
	const [pageVisible, setPageVisible] = useState(true);
	const [heroVisible, setHeroVisible] = useState(true);
	const [pure, setPure] = useState(false);
	const [offsets, setOffsets] = useState<Record<string, { dx: number; dy: number }>>({});
	const heroRef = useRef<HTMLElement | null>(null);
	const pureButton = useRef<HTMLButtonElement | null>(null);
	const pendingSlide = useRef(0);
	const loaded = useRef(new Map<string, HTMLImageElement>());
	const dragRef = useRef<{ key: string; startX: number; startY: number; origX: number; origY: number; minX: number; maxX: number; minY: number; maxY: number } | null>(null);

	useEffect(() => {
		if (isPreview || !displayDefaults) return;
		const sync = () => {
			const next = readIslandDisplayPrefs(displayDefaults);
			document.documentElement.dataset.ijMobileCompactHero=String(next.mobileCompactHero===true);
			setDisplay(next);
		};
		sync();
		window.addEventListener("island-display-change", sync);
		return () => window.removeEventListener("island-display-change", sync);
	}, [displayDefaults, isPreview]);
	useEffect(() => {
		const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
		const sync = () => setReducedMotion(mq.matches);
		sync();
		mq.addEventListener?.("change", sync);
		return () => mq.removeEventListener?.("change", sync);
	}, []);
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

	const defaultIslandWallpaper = "/images/eysnter-island/wallpaper-twilight.webp";
	const defaultIslandIndex = images.indexOf(defaultIslandWallpaper);
	const selectedDesktopSrc = display.wallpaperIndex === undefined ? undefined : desktopImages[display.wallpaperIndex];
	const selectedIndex = selectedDesktopSrc === defaultIslandWallpaper && defaultIslandIndex >= 0
		? defaultIslandIndex
		: display.wallpaperIndex === undefined
			? undefined
			: Math.min(display.wallpaperIndex, images.length - 1);
	const safeIndex = images.length > 0 ? (selectedIndex ?? (activeIndex < 0 ? (cardStyle === "rain-postcard" && defaultIslandIndex >= 0 ? defaultIslandIndex : 0) : activeIndex % images.length)) : 0;

	const activeSrc = images[safeIndex] || "";
	const nextSrc = images[(safeIndex + 1) % images.length] || "";
	const visiblePrevious = images.includes(previousSrc) && previousSrc !== activeSrc ? previousSrc : "";

	// Keep only the current and outgoing layers; decode the next wallpaper off-DOM
	// before revealing it. This avoids fetching every configured image on page load.
	const ensureWallpaper = async (src: string) => {
		if (!src) return false;
		const cached = loaded.current.get(src);
		if (cached?.complete && cached.naturalWidth > 0) return true;
		const image = cached || new Image();
		loaded.current.set(src, image);
		image.decoding = "async";
		return new Promise<boolean>((resolve) => {
			let settled = false;
			const finish = (ok: boolean) => {
				if (settled) return;
				settled = true;
				window.clearTimeout(timeout);
				image.removeEventListener("load", onLoad);
				image.removeEventListener("error", onError);
				if (!ok) loaded.current.delete(src);
				resolve(ok);
			};
			const onLoad = () => image.decode().catch(() => {}).finally(() => finish(image.naturalWidth > 0));
			const onError = () => finish(false);
			const timeout = window.setTimeout(() => finish(false), 8000);
			image.addEventListener("load", onLoad, { once: true });
			image.addEventListener("error", onError, { once: true });
			if (!cached) image.src = src;
			if (image.complete && image.naturalWidth > 0) onLoad();
		});
	};

	useEffect(() => {
		if (typeof display.wallpaperIndex !== "number" || !images.length) return;
		const selected = selectedIndex ?? Math.min(display.wallpaperIndex, images.length - 1);
		if (selected === activeIndex) return;
		const token = ++pendingSlide.current;
		void ensureWallpaper(images[selected]).then((ready) => {
			if (!ready || pendingSlide.current !== token) return;
			setPreviousSrc(activeSrc);
			setActiveIndex(selected);
		});
		return () => { if (pendingSlide.current === token) pendingSlide.current++; };
	}, [display.wallpaperIndex, images, selectedIndex]);

	const changeSlide = async (manual = false) => {
		if (images.length <= 1) return;
		const token = ++pendingSlide.current;
		for (let step = 1; step < images.length; step++) {
			const next = (safeIndex + step) % images.length;
			if (await ensureWallpaper(images[next])) {
				if (token !== pendingSlide.current) return;
				// Limit retained decoded image objects to the two active layers and next candidate.
				for (const key of loaded.current.keys()) {
					if (key !== activeSrc && key !== images[next]) loaded.current.delete(key);
				}
				setPreviousSrc(activeSrc);
				setActiveIndex(next);
				if (manual && !isPreview && displayDefaults) updateIslandDisplayPrefs({ wallpaperIndex: images[next] === defaultIslandWallpaper ? desktopImages.indexOf(defaultIslandWallpaper) : next, carousel: false });
				return;
			}
			if (token !== pendingSlide.current) return;
		}
	};

	useEffect(() => {
		const sync = () => setPageVisible(!document.hidden);
		sync();
		document.addEventListener("visibilitychange", sync);
		return () => document.removeEventListener("visibilitychange", sync);
	}, []);
	useEffect(() => {
		if (!heroRef.current || typeof IntersectionObserver === "undefined") return;
		const observer = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting), { threshold: 0 });
		observer.observe(heroRef.current);
		return () => observer.disconnect();
	}, [mode]);
	useEffect(() => {
		// Invalidate stale requests when responsive wallpaper sets or selection change.
		return () => { pendingSlide.current++; };
	}, [images, safeIndex]);
	useEffect(() => {
		if (isPreview || !pageVisible || !heroVisible || !carouselEnable || images.length <= 1) return;
		const prefetch = window.setTimeout(() => { void ensureWallpaper(nextSrc); }, 150);
		let cancelled = false;
		let timer = 0;
		const schedule = () => {
			timer = window.setTimeout(async () => {
				await changeSlide();
				if (!cancelled) schedule();
			}, Math.max(2500, carouselInterval || 6000));
		};
		schedule();
		return () => {
			cancelled = true;
			pendingSlide.current++;
			window.clearTimeout(timer);
			window.clearTimeout(prefetch);
		};
	}, [isPreview, pageVisible, heroVisible, carouselEnable, carouselInterval, images, safeIndex, nextSrc]);

	// A pure wallpaper view is local visitor state, never a saved site setting.
	// Escape, route change, pagehide and unmount always restore ordinary navigation.
	useEffect(() => {
		if (!pure) return;
		const root = document.documentElement;
		const exit = () => { root.classList.remove("ij-wallpaper-pure"); setPure(false); };
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				exit();
				pureButton.current?.focus({ preventScroll: true });
			}
		};
		root.classList.add("ij-wallpaper-pure");
		pureButton.current?.focus({ preventScroll: true });
		window.addEventListener("keydown", onKey);
		window.addEventListener("pagehide", exit);
		document.addEventListener("swup:visit:start", exit);
		document.addEventListener("swup:content:replace", exit);
		document.addEventListener("astro:before-swap", exit);
		return () => {
			root.classList.remove("ij-wallpaper-pure");
			window.removeEventListener("keydown", onKey);
			window.removeEventListener("pagehide", exit);
			document.removeEventListener("swup:visit:start", exit);
			document.removeEventListener("swup:content:replace", exit);
			document.removeEventListener("astro:before-swap", exit);
		};
	}, [pure]);
	// Progressive scroll-exit zoom & blur (FlatPaper / 手帐风 signature!)
	useEffect(() => {
		if (mode === "glass-overlay" || !scrollZoom || isPreview || pure) return;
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
			el.style.setProperty("--ij-hero-blur", blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : "blur(0px)");
			el.style.setProperty("--ij-wp-scroll-blur", `${blur.toFixed(2)}px`);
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
			el.style.removeProperty("--ij-wp-scroll-blur");
			
		};
	}, [mode, scrollZoom, isPreview, pure]);

	// Navigation follows the wall boundary regardless of animation or reduced-motion preference.
	useEffect(() => {
		if (mode === "glass-overlay" || isPreview || pure) return;
		const el = heroRef.current;
		if (!el) return;
		let raf = 0;
		const update = () => {
			raf = 0;
			const root = document.documentElement;
			const rect = el.getBoundingClientRect();
			// Hybrid navigation floats only while the wallpaper is fully exposed.
			const pastWallpaperTop = root.dataset.ijNavPosition === "floating"
				? window.scrollY > 1 || rect.top < -1
				: rect.bottom <= 84;
			root.classList.toggle("ij-hero-scrolled", pastWallpaperTop);
		};
		const schedule = () => { if (!raf) raf = window.requestAnimationFrame(update); };
		update();
		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("resize", schedule, { passive: true });
		window.addEventListener("island-display-change", schedule);
		return () => {
			if (raf) window.cancelAnimationFrame(raf);
			window.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
			window.removeEventListener("island-display-change", schedule);
			document.documentElement.classList.remove("ij-hero-scrolled");
		};
	}, [mode, isPreview, pure]);

	// Draggable stickers pointer handling
	useEffect(() => {
		const onMove = (e: PointerEvent) => {
			const d = dragRef.current;
			if (!d) return;
			setOffsets((prev) => ({
				...prev,
				[d.key]: { dx: Math.min(d.maxX, Math.max(d.minX, d.origX + e.clientX - d.startX)), dy: Math.min(d.maxY, Math.max(d.minY, d.origY + e.clientY - d.startY)) },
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
		if (isPreview || (e.button !== 0 && e.pointerType !== "touch")) return;
		const hero = heroRef.current?.getBoundingClientRect();
		if (!hero) return;
		e.preventDefault();
		const rect = e.currentTarget.getBoundingClientRect();
		const cur = offsets[key] || { dx: 0, dy: 0 };
		dragRef.current = {
			key, startX: e.clientX, startY: e.clientY, origX: cur.dx, origY: cur.dy,
			minX: cur.dx + hero.left - rect.left, maxX: cur.dx + hero.right - rect.right,
			minY: cur.dy + hero.top - rect.top, maxY: cur.dy + hero.bottom - rect.bottom,
		};
		e.currentTarget.setPointerCapture?.(e.pointerId);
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
	const typedText = useTypewriter(subtitleLines, typewriterEnable && !isPreview && !reducedMotion, typewriterSpeed);

	const handleScrollDown = () => {
		const target = document.getElementById("island-home-content");
		if (target) target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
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
					[visiblePrevious, activeSrc].filter(Boolean).map((src) => (
						<div
							key={src}
							className={`ij-glass-wallpaper__slide ${src === activeSrc ? "is-active" : "is-previous"}${visiblePrevious && src === activeSrc ? " is-transitioning" : ""}`}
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
	const useGlassCard = mode === "aemeath-hero" && cardStyle === "glass";
	const useSummerLetter = cardStyle === "summer-letter";
	const useRainPostcard = isFullscreen && cardStyle === "rain-postcard";
	const hasReference = useGlassCard && Boolean(referenceStickers?.length);
	const referenceOrder = ["blue-witch", "white-haired-reader", "pink-uniform", "bamboo-girl", "aqua-singer", "pink-bows", "brown-lightning", "pink-cat"];
	const referencePositions = [31, 37.5, 44, 56, 63, 70, 77, 83];
	const stickers: HeroStickerSpec[] = hasReference ? referenceOrder.flatMap((key, index) => {
		const sticker = referenceStickers!.find((s) => s.key === key);
		return sticker ? [{ ...sticker, x: `${referencePositions[index]}%`, y: "91%", mobileShow: [0,1,4,7].includes(index) }] : [];
	}) : HERO_STICKERS;
	// Also accept a fully custom sticker manifest, not only the reference names.
	if (hasReference && stickers.length === 0) stickers.push(...referenceStickers!.filter(s => !["dark","blonde","quote"].includes(s.key)));
	const leftDecor = referenceDecor?.left || referenceStickers?.find(s => s.key === "dark")?.src;
	const rightDecor = referenceDecor?.right || referenceStickers?.find(s => s.key === "blonde")?.src;
	const heroSocials = socialLinks.slice(0, 5);
	if (useGlassCard && heroSocials.length < 5 && !heroSocials.some((link) => /rss/i.test(link.name))) {
		heroSocials.push({ name: "RSS", url: "/rss.xml", icon: "material-symbols:rss-feed-rounded" });
	}
	const animClass =
		carouselAnimation && carouselAnimation !== "none" ? `ij-wp-anim--${carouselAnimation}` : "";

	return (
		<section
			ref={heroRef}
			className={[
				"ij-wp-hero",
				`ij-wp-hero--${mode}`,
				scrollZoom && isFullscreen && !pure && "ij-wp-hero--progressive",
				!isPreview && entrance && "ij-wp-hero--enhanced",
				isPreview && "ij-wp-hero--static-preview",
				useGlassCard && "ij-wp-hero--reference-glass",
				useSummerLetter && "ij-wp-hero--summer-letter",
				useRainPostcard && "ij-wp-hero--rain-postcard",
				hasReference && "ij-wp-hero--reference-stickers",
				pure && "ij-wp-hero--pure",
				images.length === 0 && "ij-wp-hero--no-image",
			]
				.filter(Boolean)
				.join(" ")}
			style={{
				["--ij-wp-dim" as string]: String(dimOpacity),
				["--ij-wp-pos" as string]: bgPosition,
				["--ij-hero-card-opacity" as string]: display.cardOpacity == null ? undefined : String(display.cardOpacity),
				["--ij-wp-background-blur" as string]: "0px",
			}}
			aria-label={`${siteName} ${t("首页壁纸扉页")}`}
		>
			{/* Sticky / Progressive Backdrop Track */}
			<div className="ij-wp-backdrop" aria-hidden="true">
				<div className={`ij-wp-media ${animClass}`}>
					{images.length > 0 ? (
						[visiblePrevious, activeSrc].filter(Boolean).map((src) => (
							<div
								key={src}
								className={`ij-wp-slide ${src === activeSrc ? "is-active" : "is-previous"}${visiblePrevious && src === activeSrc ? " is-transitioning" : ""}`}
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
						onClick={() => void changeSlide(true)}
						title={`${t("切换下一张壁纸")} (${safeIndex + 1}/${images.length})`}
						aria-label={t("切换下一张壁纸")}
					>
						<IslandIcon name="sparkle" size={14} />
						<span>
							{safeIndex + 1}/{images.length}
						</span>
					</button>
				</div>
			)}

			{isFullscreen && (display.sakura ?? showPetals ?? useGlassCard) && !isPreview && (
				<div className="ij-wp-petals" aria-hidden="true">
					{Array.from({ length: 22 }, (_, index) => (
						<i key={index} style={{
							left: `${(index * 37 + 7) % 100}%`,
							["--ij-petal-size" as string]: `${9 + (index * 7) % 15}px`,
							["--ij-petal-drift" as string]: `${(index % 2 ? -1 : 1) * (45 + (index * 19) % 90)}px`,
							animationDelay: `-${(index * 1.73) % 15}s`,
							animationDuration: `${11 + index % 8}s`,
						}} />
					))}
				</div>
			)}
			{/* Draggable Floating Island Picture-Book Mascot Stickers (Fullscreen modes) */}
			{isFullscreen && showStickers && (
				<div className="ij-wp-stickers" aria-hidden="true">
					{stickers.map((st, index) => {
						const off = offsets[st.key] || { dx: 0, dy: 0 };
						const mobileXSlots = [12, 34, 66, 88];
						const desktopXSlots = [10, 21, 79, 90];
						return (
							<div
								key={st.key}
								className={`ij-wp-sticker${st.mobileShow ? " is-mobile-visible" : ""}`}
								style={{
									left: hasReference
										? (isMobile ? `${[9, 30, 70, 91][stickers.filter(s => s.mobileShow).findIndex(s => s.key === st.key)] ?? 50}%` : st.x)
										: mode === "aemeath-hero"
											? (isMobile ? `${mobileXSlots[stickers.filter(s => s.mobileShow).findIndex(s => s.key === st.key)] ?? 50}%` : `${desktopXSlots[index] ?? 50}%`)
											: st.x,
									top: hasReference ? (isMobile ? "91%" : st.y) : isMobile ? "89%" : st.y,
									width: hasReference
										? `min(${st.size}px, ${st.size / 19.2}vw, ${st.size / 9.12}vh)`
										: isMobile
											? `clamp(56px, 14vw, 82px)`
											: `clamp(68px, 6.8vw, ${st.size + 8}px)`,
									["--ij-sticker-delay" as string]: `${570 + index * 55}ms`,
									transform: `translate(-50%, -50%) translate3d(${off.dx}px, ${off.dy}px, 0) rotate(${st.rot}deg)`,
								}}
								onPointerDown={(e) => startDrag(st.key, e)}
								title={t("按住拖动贴纸")}
							>
								<img src={st.src} alt="" draggable={false} loading="eager" decoding="async" />
							</div>
						);
					})}
					{!useGlassCard && !useSummerLetter && !useRainPostcard && <div className="ij-wp-note-badge">
						<span>{t("欢迎登岛")} ✦</span>
					</div>}
				</div>
			)}

			{/* Foreground Hero Content */}
			{showTitle && (useRainPostcard ? (
				<div className="ij-wp-center ij-wp-center--ferry-ticket">
					<IslandFerryTicket
						siteName={siteName}
						profileName={profileName}
						heading={headingText}
						avatar={avatar}
						typedText={typedText}
						longestLine={longestLine}
						typing={typewriterEnable && !isPreview && !reducedMotion}
						days={days}
						postCount={postCount}
						noteText={noteText}
						socials={heroSocials}
						translate={t}
						onRead={handleScrollDown}
					/>
				</div>
			) : useSummerLetter ? (
                <div className="ij-wp-center ij-wp-center--summer">
                    <IslandSummerLetter siteName={siteName} heading={headingText} avatar={avatar} typedText={typedText} longestLine={longestLine} typing={typewriterEnable && !isPreview && !reducedMotion} days={days > 0 ? dayText : ""} postCount={postCount} showStickers={showStickers} links={QUICK_LINKS} socials={heroSocials} translate={t} onRead={handleScrollDown}/>
                </div>
            ) : mode === "banner-waves" ? (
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
							{typewriterEnable && !isPreview && !reducedMotion && <i className="ij-wp-cursor" aria-hidden="true" />}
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
								{t("海岛手账")} · {postCount} {t("篇笔记")}{days > 0 ? ` · ${dayText}` : ""}
							</span>
						</div>
						<h1 className="ij-hero-title">{headingText}</h1>
						<div className="ij-wp-typed-stack ij-hero-bio">
							<span className="ij-wp-typed-ghost" aria-hidden="true">
								{longestLine}
							</span>
							<span className="ij-wp-typed-live">
								{typedText}
								{typewriterEnable && !isPreview && !reducedMotion && <i className="ij-wp-cursor" aria-hidden="true" />}
							</span>
						</div>
						<div className="ij-hero-wave-rule" aria-hidden="true" />
						<nav className="ij-hero-links" aria-label={t("快速导航")}>
							{QUICK_LINKS.map((link) => (
								<a key={link.href} href={link.href} className="ij-hero-link">
									<IslandIcon name={link.icon} size={14} />
									<span>{t(link.label)}</span>
								</a>
							))}
						</nav>
						<div className="ij-hero-cta-row">
							<button type="button" className="ij-hero-cta-btn" onClick={handleScrollDown}>
								<span>{t("翻开今日手账")}</span>
								<span className="ij-hero-cta-arrow" aria-hidden="true">↓</span>
							</button>
						</div>
					</article>
				</div>
			) : (
				/* mode === "aemeath-hero" */
				<div className="ij-wp-center">
					<article className={`ij-hero-card ij-hero-card--aemeath${useGlassCard ? " ij-hero-card--reference-glass" : ""}`}>
						<span className="ij-hero-tape" aria-hidden="true" />
						{useGlassCard && showStickers && leftDecor && (() => {
							const off = offsets["decor-left"] || { dx: 0, dy: 0 };
							return <div className="ij-wp-reference-decor ij-wp-reference-decor--left"
								style={{ translate: `${off.dx}px ${off.dy}px` }} onPointerDown={(e) => startDrag("decor-left", e)}>
								<img src={leftDecor} alt="" draggable={false} decoding="async" />
							</div>;
						})()}
						{useGlassCard && showStickers && rightDecor && (() => {
							const off = offsets["decor-right"] || { dx: 0, dy: 0 };
							return <div className="ij-wp-reference-decor ij-wp-reference-decor--right"
								style={{ translate: `${off.dx}px ${off.dy}px` }} onPointerDown={(e) => startDrag("decor-right", e)}>
								<img src={rightDecor} alt="" draggable={false} decoding="async" />
							</div>;
						})()}
						{useGlassCard && showStickers && <div className="ij-wp-reference-note">
							{referenceDecor?.note ? <img src={referenceDecor.note} alt="" draggable={false} /> : <span>{t("欢迎登岛")} ✦</span>}
						</div>}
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
									src={useGlassCard && referenceDecor?.avatarBadge ? referenceDecor.avatarBadge : "/images/island-stickers/coffee-welcome.webp"}
									alt=""
									aria-hidden="true"
									draggable={false}
								/>
							)}
						</div>
						<div className="ij-hero-identity">
							<span>{useGlassCard ? t("海岛手账") : profileName || siteName}</span>
							{days > 0 && <span className="ij-hero-days">{dayText}</span>}
						</div>
						<h1 className="ij-hero-title ij-hero-title--wavy">{headingText}</h1>
						<div className="ij-wp-typed-stack ij-hero-bio">
							<span className="ij-wp-typed-ghost" aria-hidden="true">
								{longestLine}
							</span>
							<span className="ij-wp-typed-live">
								{typedText}
								{typewriterEnable && !isPreview && !reducedMotion && <i className="ij-wp-cursor" aria-hidden="true" />}
							</span>
						</div>
						<nav className="ij-hero-pills" aria-label={t("快捷入口")}>
							{(useGlassCard ? [{ label: "文章", href: "/archive/", icon: "archive" as const }, QUICK_LINKS[1], QUICK_LINKS[2], { label: "留言板", href: "/guestbook/", icon: "notebook" as const }, QUICK_LINKS[5]] : QUICK_LINKS).map((link) => (
								<a key={link.href} href={link.href} className="ij-hero-pill">
									<IslandIcon name={link.icon} size={14} />
									<span>{t(link.label)}</span>
								</a>
							))}
						</nav>
						{heroSocials.length > 0 && (
							<div className="ij-hero-socials">
								{heroSocials.map((soc, idx) => (
									<a
										key={`${soc.name}-${idx}`}
										href={soc.url}
										target="_blank"
										rel="noopener noreferrer"
										className="ij-hero-social-tag"
										data-social-brand={islandSocialIconKey(soc.icon, soc.name)}
										title={soc.name}
										aria-label={soc.name}
										style={{ ["--ij-tag-rot" as string]: idx % 2 === 0 ? "-2deg" : "2deg", ["--ij-tag-delay" as string]: `${570 + idx * 55}ms` }}
									>
										{soc.name === "RSS" ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="5" cy="19" r="1" fill="currentColor"/><path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"/></svg> : <IslandSocialIcon icon={soc.icon} name={soc.name} />}
									</a>
								))}
							</div>
						)}
					</article>
				</div>
			))}

			{/* Bottom Scroll Cue (Fullscreen modes) */}
			{isFullscreen && (
				<button
					type="button"
					className="ij-wp-scroll-cue"
					onClick={handleScrollDown}
					aria-label={t("下滑查看博客内容")}
					title={t("下滑查看博客内容")}
				>
					<span className="ij-wp-scroll-cue__chev" aria-hidden="true">⌄</span>
				</button>
			)}

			{isFullscreen && !isPreview && (
				<button ref={pureButton} type="button" className="ij-wp-pure-toggle" aria-pressed={pure}
					aria-label={t(pure ? "退出纯享模式" : "进入纯享模式")}
					onClick={() => setPure((value) => !value)}>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
						{pure ? <path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5"/> : <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>}
					</svg>
					<span>{t(pure ? "退出纯享" : "纯享模式")}</span>
				</button>
			)}
			{/* Bottom Transition: Aemeath 4-layer Animated Ocean Waves or Smooth Gradient */}
			{showWaves ? <OceanWaves /> : showGradient ? <div className="ij-wp-bottom-fade" aria-hidden="true" /> : null}
		</section>
	);
};
