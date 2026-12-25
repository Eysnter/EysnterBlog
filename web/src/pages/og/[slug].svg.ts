import type { APIRoute } from "astro";
import { mergeAppearance } from "@utils/appearance";
import { readArticles, requestProfile, type Article } from "@utils/preview";

export const prerender = false;

function escXml(input: string): string {
	return input
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");
}

function wrapLines(text: string, maxUnits = 20, maxLines = 3): string[] {
	const lines: string[] = [];
	let cur = "";
	let units = 0;
	for (const ch of text.trim()) {
		const w = /[\u2E80-\u9FFF\uF900-\uFAFF\u3000-\u303F\uFF00-\uFFEF]/.test(ch) ? 1.55 : 0.85;
		if (units + w > maxUnits) {
			lines.push(cur);
			cur = ch;
			units = w;
			if (lines.length === maxLines - 1) break;
		} else {
			cur += ch;
			units += w;
		}
	}
	if (cur) {
		const remaining = text.trim().slice(lines.join("").length + cur.length);
		lines.push(remaining.length > 0 ? `${cur.slice(0, -1)}…` : cur);
	}
	return lines.slice(0, maxLines);
}

export const GET: APIRoute = async ({ params, request }) => {
	const rawSlug = params.slug || "";
	const match = /^article-([1-9]\d{0,9})$/.exec(rawSlug);
	const [article, profile] = await Promise.all([
		match ? (readArticles(`/${match[1]}`).catch(() => null) as Promise<Article | null>) : Promise.resolve(null),
		requestProfile(request).catch(() => null),
	]);

	const appearance = mergeAppearance(profile?.appearance_settings);
	const hue = appearance.theme.hue || 315;
	const siteName = profile?.site_name || "Eysnter Blog";
	const title = article?.title || siteName;
	const category = article?.category || "博客文章";
	const dateText = (article?.published || "").slice(0, 10) || new Date().toISOString().slice(0, 10);
	const tags = (article?.tags || []).slice(0, 3);
	const titleLines = wrapLines(title, 22, 3);

	const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="hsl(${hue}, 62%, 97%)"/>
      <stop offset="52%" stop-color="hsl(${(hue + 24) % 360}, 58%, 94%)"/>
      <stop offset="100%" stop-color="hsl(${(hue + 48) % 360}, 52%, 90%)"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="hsl(${hue}, 68%, 56%)"/>
      <stop offset="100%" stop-color="hsl(${(hue + 36) % 360}, 72%, 62%)"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1040" cy="120" r="220" fill="hsl(${hue}, 70%, 72%)" fill-opacity="0.16"/>
  <circle cx="1090" cy="520" r="260" fill="hsl(${(hue + 42) % 360}, 68%, 68%)" fill-opacity="0.14"/>
  <circle cx="1040" cy="120" r="150" fill="none" stroke="hsl(${hue}, 62%, 56%)" stroke-opacity="0.22" stroke-width="2" stroke-dasharray="6 10"/>
  <rect x="64" y="56" width="1072" height="518" rx="34" fill="#ffffff" fill-opacity="0.82" stroke="hsl(${hue}, 45%, 82%)" stroke-width="2"/>
  <rect x="104" y="106" width="10" height="44" rx="5" fill="url(#accent)"/>
  <text x="130" y="137" font-family="PingFang SC, Microsoft YaHei, system-ui, sans-serif" font-size="26" font-weight="700" fill="hsl(${hue}, 58%, 42%)">${escXml(category)}</text>
  <text x="1096" y="136" text-anchor="end" font-family="system-ui, sans-serif" font-size="22" font-weight="600" fill="#6b687a">${escXml(dateText)}</text>
  ${titleLines
		.map(
			(line, idx) =>
				`<text x="104" y="${238 + idx * 72}" font-family="PingFang SC, Microsoft YaHei, system-ui, sans-serif" font-size="52" font-weight="800" fill="#231f2e">${escXml(line)}</text>`,
		)
		.join("\n  ")}
  <g transform="translate(104, 488)">
    <rect x="0" y="-34" width="220" height="46" rx="23" fill="url(#accent)"/>
    <text x="110" y="-4" text-anchor="middle" font-family="PingFang SC, Microsoft YaHei, system-ui, sans-serif" font-size="22" font-weight="700" fill="#ffffff">${escXml(siteName)}</text>
    ${tags
			.map(
				(t, idx) =>
					`<text x="${250 + idx * 175}" y="-5" font-family="PingFang SC, Microsoft YaHei, system-ui, sans-serif" font-size="22" font-weight="600" fill="#5b576d"># ${escXml(t.slice(0, 12))}</text>`,
			)
			.join("\n    ")}
  </g>
</svg>`;

	return new Response(svg, {
		status: 200,
		headers: {
			"Content-Type": "image/svg+xml; charset=utf-8",
			"Cache-Control": "public, max-age=600",
		},
	});
};
