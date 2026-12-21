/**
 * The site-default color scheme as static CSS. Server only.
 *
 * Lives apart from `theme-utils.ts` because it needs the color engine at
 * module scope, and `theme-utils.ts` is client code that must not import it
 * statically (see `loadSchemeEngine` there).
 */
import type { McSpec, McStyle } from "@utils/mc-types";
import { resolveScheme } from "@utils/mc-utils";
import { ROLE_TO_CSS } from "@utils/theme-utils";
import { siteConfig } from "@/config";

/**
 * The layout asks for this on every page while the inputs are site-wide
 * constants, so the two scheme resolutions run once per build.
 */
const defaultSchemeStyleCache = new Map<string, string>();

/**
 * Serialize the site-default light and dark schemes as static CSS so the first
 * paint already carries them and visitors on the defaults never run the engine.
 */
export function createDefaultSchemeStyle(override?: {
	hue?: number;
	style?: McStyle;
	spec?: McSpec;
}): string {
	const hue = override?.hue ?? siteConfig.themeColor.hue;
	const style = (override?.style ?? siteConfig.themeColor.style) as McStyle;
	const spec = (override?.spec ?? siteConfig.themeColor.spec) as McSpec;
	const cacheKey = `${hue}|${style}|${spec}`;
	const cached = defaultSchemeStyleCache.get(cacheKey);
	if (cached) {
		return cached;
	}
	const block = (isDark: boolean) => {
		const scheme = resolveScheme(hue, isDark, style, spec);
		return Object.entries(ROLE_TO_CSS)
			.filter(([role]) => scheme[role])
			.map(([role, cssVar]) => `${cssVar}:${scheme[role]}`)
			.join(";");
	};
	const css = `:root{${block(false)}}:root.dark{${block(true)}}`;
	if (defaultSchemeStyleCache.size >= 32) {
		defaultSchemeStyleCache.delete(defaultSchemeStyleCache.keys().next().value!);
	}
	defaultSchemeStyleCache.set(cacheKey, css);
	return css;
}
