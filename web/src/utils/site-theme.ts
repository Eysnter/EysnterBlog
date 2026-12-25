import type { AstroCookies } from "astro";
import type { AppearanceSettings, SiteThemeId } from "@utils/appearance";
import { activeAppearancePreview } from "@utils/appearance-preview-context";

export const SITE_THEME_COOKIE = "eysnter_site_theme";
export const SITE_THEME_VERSION_COOKIE = "eysnter_site_theme_ver";

export function normalizeSiteTheme(raw: unknown): SiteThemeId | null {
	if (raw === "shirone" || raw === "island-journal") return raw;
	return null;
}

/**
 * Resolve active site theme on SSR.
 * Priority:
 * 0. Admin live preview context (explicit preview siteTheme override or preview draft theme)
 * 1. Explicit URL query `?siteTheme=shirone|island-journal` (for preview/testing)
 * 2. Visitor cookie `eysnter_site_theme` (when visitor switching is enabled & version matches)
 * 3. Admin MySQL default `appearance.theme.siteTheme` (defaults to "shirone")
 */
export function resolveSiteTheme(
	cookies: AstroCookies | undefined,
	url: URL,
	appearance: AppearanceSettings,
): SiteThemeId {
	const preview = activeAppearancePreview();
	if (preview) {
		const forced = normalizeSiteTheme(preview.siteTheme);
		if (forced) return forced;
		if (preview.purpose === "design") return "shirone";
		return appearance.theme.siteTheme === "island-journal" ? "island-journal" : "shirone";
	}

	const fromQuery = normalizeSiteTheme(url.searchParams.get("siteTheme"));
	if (fromQuery) return fromQuery;

	if (appearance.theme.allowVisitorSiteThemeSwitch !== false) {
		const targetVer = Math.max(1, Number(appearance.theme.siteThemeVersion || 1));
		const cookieVer = cookies?.get(SITE_THEME_VERSION_COOKIE)?.value;
		const versionValid = targetVer <= 1 || cookieVer === String(targetVer);
		if (versionValid) {
			const fromCookie = normalizeSiteTheme(cookies?.get(SITE_THEME_COOKIE)?.value);
			if (fromCookie) return fromCookie;
		}
	}

	return appearance.theme.siteTheme === "island-journal" ? "island-journal" : "shirone";
}
