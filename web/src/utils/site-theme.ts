import type { AstroCookies } from "astro";
import type { AppearanceSettings, SiteThemeId } from "@utils/appearance";

export const SITE_THEME_COOKIE = "eysnter_site_theme";

export function normalizeSiteTheme(raw: unknown): SiteThemeId | null {
	if (raw === "shirone" || raw === "island-journal") return raw;
	return null;
}

/**
 * Resolve active site theme on SSR.
 * Priority:
 * 1. Explicit URL query `?siteTheme=shirone|island-journal` (for preview/testing)
 * 2. Visitor cookie `eysnter_site_theme` (when visitor switching is enabled)
 * 3. Admin MySQL default `appearance.theme.siteTheme` (defaults to "shirone")
 */
export function resolveSiteTheme(
	cookies: AstroCookies | undefined,
	url: URL,
	appearance: AppearanceSettings,
): SiteThemeId {
	const fromQuery = normalizeSiteTheme(url.searchParams.get("siteTheme"));
	if (fromQuery) return fromQuery;

	if (appearance.theme.allowVisitorSiteThemeSwitch !== false) {
		const fromCookie = normalizeSiteTheme(cookies?.get(SITE_THEME_COOKIE)?.value);
		if (fromCookie) return fromCookie;
	}

	return appearance.theme.siteTheme === "island-journal" ? "island-journal" : "shirone";
}
