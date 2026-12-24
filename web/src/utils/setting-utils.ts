import {
	AUTO_MODE,
	DARK_MODE,
	DEFAULT_THEME,
	LIGHT_MODE,
	TEXTURE_CHANGE_EVENT,
	TEXTURE_OPACITY_KEY,
	TEXTURE_PRESET_KEY,
	TEXTURE_PRESETS,
	THEME_CHANGE_EVENT,
	WALLPAPER_MODE_CHANGE_EVENT,
	WALLPAPER_MODE_KEY,
} from "@constants/constants.ts";
import { applyCurrentScheme } from "@utils/theme-utils";
import { expressiveCodeConfig, siteConfig } from "@/config";
import type { LIGHT_DARK_MODE, WallpaperMode } from "@/types/config";
import type { TexturePreset } from "@/types/textureConfig";
import { readPreference, writePreference } from "./preferences-storage";

export function isTexturePreset(value: unknown): value is TexturePreset {
	return (
		typeof value === "string" &&
		(TEXTURE_PRESETS as readonly string[]).includes(value)
	);
}

export function getDefaultTexturePreset(): TexturePreset {
	const textureCfg =
		typeof siteConfig.texture === "object" ? siteConfig.texture : undefined;
	const fallback = textureCfg?.defaultPreset ?? "starlight";
	const value =
		document.getElementById("config-carrier")?.dataset.texturePreset;
	return isTexturePreset(value) ? value : fallback;
}

export function getStoredTexturePreset(): TexturePreset {
	const value = readPreference(TEXTURE_PRESET_KEY);
	return isTexturePreset(value) ? value : getDefaultTexturePreset();
}

export function setTexturePreset(preset: TexturePreset): void {
	writePreference(TEXTURE_PRESET_KEY, preset);
	document.documentElement.dataset.texturePreset = preset;
	window.dispatchEvent(
		new CustomEvent(TEXTURE_CHANGE_EVENT, {
			detail: { preset, opacity: getStoredTextureOpacity() },
		}),
	);
}

export function getDefaultTextureOpacity(): number {
	const textureCfg =
		typeof siteConfig.texture === "object" ? siteConfig.texture : undefined;
	const fallback = textureCfg?.defaultOpacity ?? 0.12;
	const carrier = document.getElementById("config-carrier");
	const val = carrier?.dataset.textureOpacity;
	if (val) {
		const parsed = Number.parseFloat(val);
		if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
			return parsed;
		}
	}
	return fallback;
}

export function getStoredTextureOpacity(): number {
	const value = readPreference(TEXTURE_OPACITY_KEY);
	if (value) {
		const parsed = Number.parseFloat(value);
		if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
			return parsed;
		}
	}
	return getDefaultTextureOpacity();
}

export function setTextureOpacity(opacity: number): void {
	const clamped = Math.min(Math.max(opacity, 0), 1);
	writePreference(TEXTURE_OPACITY_KEY, String(clamped));
	document.documentElement.style.setProperty(
		"--texture-opacity",
		String(clamped),
	);
	window.dispatchEvent(
		new CustomEvent(TEXTURE_CHANGE_EVENT, {
			detail: { preset: getStoredTexturePreset(), opacity: clamped },
		}),
	);
}

export function isWallpaperMode(value: unknown): value is WallpaperMode {
	return value === "banner" || value === "none" || value === "fullscreen" || value === "overlay";
}

export function getDefaultWallpaperMode(): WallpaperMode {
	const value =
		document.getElementById("config-carrier")?.dataset.wallpaperMode;
	return isWallpaperMode(value) ? value : "none";
}

function isWallpaperSwitchable(): boolean {
	return document.getElementById("config-carrier")?.dataset.wallpaperSwitchable !== "false";
}
export function getDefaultFullscreenLayout(): "classic" | "hero" {
	return document.getElementById("config-carrier")?.dataset.fullscreenLayout === "hero" ? "hero" : "classic";
}
export function getStoredFullscreenLayout(): "classic" | "hero" {
	if (!isWallpaperSwitchable()) return getDefaultFullscreenLayout();
	const layout=readPreference("fullscreen-layout");
	return layout==="classic"||layout==="hero"?layout:getDefaultFullscreenLayout();
}
export function setFullscreenLayout(layout: "classic"|"hero"): void {
	if (!isWallpaperSwitchable()) return;
	writePreference("fullscreen-layout",layout);
	document.documentElement.dataset.fullscreenLayout=layout;
	window.dispatchEvent(new CustomEvent(WALLPAPER_MODE_CHANGE_EVENT,{detail:{mode:getStoredWallpaperMode(),fullscreenLayout:layout}}));
}
export function getStoredWallpaperMode(): WallpaperMode {
	if (!isWallpaperSwitchable()) return getDefaultWallpaperMode();
	const value = readPreference(WALLPAPER_MODE_KEY);
	return isWallpaperMode(value) ? value : getDefaultWallpaperMode();
}

export function setWallpaperMode(mode: WallpaperMode): void {
	if (!isWallpaperSwitchable()) return;
	writePreference(WALLPAPER_MODE_KEY, mode);
	document.documentElement.dataset.wallpaperMode = mode;
	window.dispatchEvent(
		new CustomEvent(WALLPAPER_MODE_CHANGE_EVENT, { detail: { mode } }),
	);
}

export function getDefaultHue(): number {
	const raw =
		typeof document !== "undefined"
			? document.getElementById("config-carrier")?.dataset.defaultHue
			: undefined;
	if (raw !== undefined) {
		const parsed = Number.parseInt(raw, 10);
		if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 360) return parsed;
	}
	return siteConfig.themeColor.hue;
}

export function getHue(): number {
	const stored = readPreference("hue");
	return stored ? Number.parseInt(stored, 10) : getDefaultHue();
}

export function setHue(hue: number): void {
	writePreference("hue", String(hue));
	const r = document.querySelector(":root") as HTMLElement;
	if (!r) {
		return;
	}
	r.style.setProperty("--hue", String(hue));
	applyCurrentScheme();
}

export function applyThemeToDocument(theme: LIGHT_DARK_MODE): void {
	switch (theme) {
		case LIGHT_MODE:
			document.documentElement.classList.remove("dark");
			break;
		case DARK_MODE:
			document.documentElement.classList.add("dark");
			break;
		case AUTO_MODE:
			if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
				document.documentElement.classList.add("dark");
			} else {
				document.documentElement.classList.remove("dark");
			}
			break;
	}

	// Set the theme for Expressive Code based on current mode
	// (light/dark code block themes)
	const isDark = document.documentElement.classList.contains("dark");
	const carrier = document.getElementById("config-carrier");
	const liveDarkCode = carrier?.dataset.codeDarkTheme || expressiveCodeConfig.darkTheme || expressiveCodeConfig.theme;
	const liveLightCode = carrier?.dataset.codeLightTheme || expressiveCodeConfig.lightTheme || expressiveCodeConfig.theme;
	document.documentElement.setAttribute(
		"data-theme",
		isDark ? liveDarkCode : liveLightCode,
	);

	// 广播明暗状态变化，供按需加载的第三方组件（如 giscus iframe）同步主题
	window.dispatchEvent(
		new CustomEvent(THEME_CHANGE_EVENT, { detail: { isDark } }),
	);

	// Dark mode affects the resolved M3/M3E scheme
	applyCurrentScheme();
}

export function setTheme(theme: LIGHT_DARK_MODE): void {
	writePreference("theme", theme);
	applyThemeToDocument(theme);
}

export function getStoredTheme(): LIGHT_DARK_MODE {
	const stored = readPreference("theme") as LIGHT_DARK_MODE | null;
	if (stored === LIGHT_MODE || stored === DARK_MODE || stored === AUTO_MODE) {
		return stored;
	}
	const carrierDefault =
		typeof document !== "undefined"
			? document.getElementById("config-carrier")?.dataset.defaultTheme
			: undefined;
	if (
		carrierDefault === LIGHT_MODE ||
		carrierDefault === DARK_MODE ||
		carrierDefault === AUTO_MODE
	) {
		return carrierDefault;
	}
	return DEFAULT_THEME;
}

const MOTION_KEY = "mc-motion";

/** 是否开启「减少动态效果」（手动覆盖 prefers-reduced-motion） */
export function getMotionPreference(): boolean {
	return readPreference(MOTION_KEY) === "reduced";
}

export function applyMotionPreference(reduced: boolean): void {
	document.documentElement.classList.toggle("motion-reduced", reduced);
}

export function setMotionPreference(reduced: boolean): void {
	writePreference(MOTION_KEY, reduced ? "reduced" : "full");
	applyMotionPreference(reduced);
}
