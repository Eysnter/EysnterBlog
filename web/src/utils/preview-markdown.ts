import { createRenderer } from "astro-expressive-code";
import { toHtml } from "@expressive-code/core/hast";
import { pluginLineNumbers } from "@expressive-code/plugin-line-numbers";
import { pluginCollapsibleSections } from "@expressive-code/plugin-collapsible-sections";
import { safeDatabaseCodeMeta } from "./database-code-meta.mjs";
import { expressiveCodeConfig } from "../config/expressiveCodeConfig";
import { expressiveCodeShared } from "../config/integrationsConfig";
import { getMarkdownStylesheetAssets } from "./markdown-assets";
import { createDatabaseMarkdownProcessor } from "./markdown-processor.mjs";
import { getSourceMarkdownSyntaxSnapshot } from "./markdown-source-syntaxes.mjs";
import { mergeMarkdownSyntaxSnapshots } from "./markdown-syntaxes.mjs";

const processorPromise = createDatabaseMarkdownProcessor().createRenderer({
	syntaxHighlight: false,
});

const ecRendererCache = new Map<string, ReturnType<typeof createRenderer>>();

function getEcRenderer(lightTheme?: string, darkTheme?: string) {
	const dark = darkTheme || expressiveCodeConfig.darkTheme || "github-dark";
	const light = lightTheme || expressiveCodeConfig.lightTheme || "github-light";
	const key = `${dark}|${light}`;
	let promise = ecRendererCache.get(key);
	if (!promise) {
		if (ecRendererCache.size >= 8) {
			ecRendererCache.delete(ecRendererCache.keys().next().value!);
		}
		promise = createRenderer({
			...expressiveCodeShared,
			themes: [dark, light] as never,
			frames: { showCopyToClipboardButton: true },
			plugins: [pluginLineNumbers(), pluginCollapsibleSections()],
		});
		ecRendererCache.set(key, promise);
	}
	return promise;
}

const TRUSTED_IFRAME_HOSTS =
	/^(?:https?:)?\/\/(?:player\.bilibili\.com|www\.youtube\.com|www\.youtube-nocookie\.com|www\.acfun\.cn|music\.163\.com)\//i;

const LANG_ALIAS: Record<string, string> = {
	mysql: "sql",
	ps1: "powershell",
	sh: "bash",
	shell: "bash",
	yml: "yaml",
	md: "markdown",
	js: "javascript",
	ts: "typescript",
	py: "python",
};

function decodeEntities(s: string): string {
	return s
		.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
		.replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, "&");
}

function sanitizeRenderedHtml(html: string): string {
	// Strip dangerous raw <script> tags (never allow inline script execution from DB content)
	let out = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) =>
		m.replace(/</g, "&lt;").replace(/>/g, "&gt;"),
	);
	// Strip raw <object>, <embed>, <applet>, <base> tags
	out = out.replace(/<\/?(?:object|embed|applet|base)\b[^>]*>/gi, "");
	// Restrict <iframe> strictly to trusted media embed hosts
	out = out.replace(/<iframe\b([^>]*)>([\s\S]*?)<\/iframe>/gi, (full, attrs) => {
		const srcMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
		const src = srcMatch?.[1] || srcMatch?.[2] || "";
		return TRUSTED_IFRAME_HOSTS.test(src) ? full : "";
	});
	// Strip inline event handlers (onclick=, onerror=, onload=, etc.)
	out = out.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
	// Neutralize javascript: URLs in href/src
	out = out.replace(
		/(\b(?:href|src)\s*=\s*["'])\s*javascript:[^"']*(["'])/gi,
		"$1#$2",
	);
	// Add referrerpolicy="no-referrer" to external images so external image hosts with Referer checks display cleanly
	out = out.replace(
		/<img\b((?:(?!referrerpolicy=)[^>])*\bsrc\s*=\s*["']https?:\/\/[^"']+["'][^>]*)>/gi,
		'<img$1 referrerpolicy="no-referrer">',
	);
	return out;
}

/**
 * 保留普通段落中的单行换行（不破坏代码块、指令块 :::、表格、列表和标题），
 * 让动态/公告里按回车即可直观换行，同时完整支持标准与 Shirone 进阶 Markdown 语法。
 */
export function preserveParagraphBreaks(source: string): string {
	const lines = (source || "").replace(/\r\n?/g, "\n").split("\n");
	let inFence = false;
	const out: string[] = [];
	const isSpecialLine = (line: string) => {
		const t = line.trim();
		if (!t) return true;
		if (/^(`{3,}|~{3,})/.test(t)) return true;
		if (/^:{3,}/.test(t)) return true;
		if (/^(#{1,6}\s|>\s?|[-*+]\s|\d+\.\s|\||\$\$)/.test(t)) return true;
		return false;
	};
	for (let i = 0; i < lines.length; i++) {
		const cur = lines[i];
		if (/^\s*(`{3,}|~{3,})/.test(cur)) {
			inFence = !inFence;
			out.push(cur);
			continue;
		}
		if (inFence) {
			out.push(cur);
			continue;
		}
		const next = i + 1 < lines.length ? lines[i + 1] : "";
		if (!isSpecialLine(cur) && next && !isSpecialLine(next)) {
			out.push(cur.endsWith("  ") ? cur : `${cur}  `);
		} else {
			out.push(cur);
		}
	}
	return out.join("\n");
}

export async function renderMarkdownWithBreaks(source: string): Promise<RenderedArticle> {
	return renderArticle(preserveParagraphBreaks(source));
}

async function highlightCodeBlocksWithEC(
	html: string,
	themeOpts?: { lightTheme?: string; darkTheme?: string },
): Promise<{
	html: string;
	css: string;
	scripts: string[];
}> {
	const preRe = /<pre\b([^>]*)><code\b([^>]*)>([\s\S]*?)<\/code><\/pre>/gi;
	const matches: Array<{ full: string; index: number; preAttrs: string; lang: string; code: string; meta: string }> = [];
	let m: RegExpExecArray | null;
	while ((m = preRe.exec(html)) !== null) {
		const preAttrs = m[1] || "";
		// Skip mermaid pre blocks so Shirone's mermaid runtime renders them as diagrams
		if (preAttrs.includes("mermaid") || (m[2] || "").includes("language-mermaid")) continue;
		const classAttr = /\bclass="([^"]*)"/.exec(m[2] || "")?.[1] || "";
        const langMatch = /language-([a-zA-Z0-9_+-]+)/.exec(classAttr);
		const rawLang = (langMatch?.[1] || "text").toLowerCase();
		const code = decodeEntities(m[3] || "").replace(/\n$/, "");
		if (code.length > 48000 || matches.length >= 80) continue;
		const encoded = /\bdata-ec-meta="([A-Za-z0-9_-]{1,3000})"/.exec(m[2] || "")?.[1];
        const meta = encoded ? safeDatabaseCodeMeta(Buffer.from(encoded,"base64url").toString("utf8"),code) : "";
        matches.push({ full: m[0], index: m.index, preAttrs, lang: LANG_ALIAS[rawLang] || rawLang, code, meta });
	}
	if (!matches.length) return { html, css: "", scripts: [] };

	const { ec, baseStyles, themeStyles, jsModules } = await getEcRenderer(
		themeOpts?.lightTheme,
		themeOpts?.darkTheme,
	);
	const styles = new Set<string>();
	let out = "";
	let lastIdx = 0;

	for (const item of matches) {
		out += html.slice(lastIdx, item.index);
		lastIdx = item.index + item.full.length;
		try {
			const res = await ec.render({ code: item.code, language: item.lang, meta: item.meta });
			for (const s of res.styles) styles.add(s);
			out += toHtml(res.renderedGroupAst);
		} catch {
			try {
				const res = await ec.render({ code: item.code, language: "text" });
				for (const s of res.styles) styles.add(s);
				out += toHtml(res.renderedGroupAst);
			} catch {
				out += item.full;
			}
		}
	}
	out += html.slice(lastIdx);

	return {
		html: out,
		css: [baseStyles, themeStyles, ...styles].join("\n"),
		scripts: jsModules,
	};
}

export interface RenderedArticle {
	html: string;
	headings: { slug: string; depth: number; text: string }[];
	css: string;
	packs: Array<{ pack: string; css: string }>;
	scripts: string[];
}

export async function renderArticle(
	source: string,
	themeOpts?: { lightTheme?: string; darkTheme?: string },
): Promise<RenderedArticle> {
	const safeSource = source;
	const renderer = await processorPromise;
	const rendered = await renderer.render(safeSource, {});
	const rawHtml = rendered.code || "";
	const sanitized = sanitizeRenderedHtml(rawHtml);
	const { html, css, scripts } = await highlightCodeBlocksWithEC(sanitized, themeOpts);

	const headings = Array.isArray(rendered.metadata?.headings)
		? rendered.metadata.headings.map(
				(h: { slug: string; depth: number; text: string }) => ({
					slug: String(h.slug || ""),
					depth: Number(h.depth || 2),
					text: String(h.text || ""),
				}),
			)
		: [];

	const renderedSyntaxes = (
		rendered.metadata?.frontmatter as Record<string, unknown> | undefined
	)?.markdownSyntaxes as { schema: 1; syntaxes: readonly string[] } | undefined;
	const sourceSyntaxes = getSourceMarkdownSyntaxSnapshot(safeSource);
	const mergedSyntaxes = mergeMarkdownSyntaxSnapshots(
		renderedSyntaxes,
		sourceSyntaxes,
	);
	const packs = await getMarkdownStylesheetAssets(mergedSyntaxes);

	return {
		html,
		headings,
		css,
		packs,
		scripts,
	};
}

const fragments = new Map<string, RenderedArticle>();

// The route rechecks publication and retrieves the current revision before every lookup.
export async function renderRevision(
	revision: string,
	source: string,
	themeOpts?: { lightTheme?: string; darkTheme?: string },
) {
	const cacheKey = `${revision}|${themeOpts?.lightTheme || ""}|${themeOpts?.darkTheme || ""}`;
	const hit = fragments.get(cacheKey);
	if (hit) return hit;
	const result = await renderArticle(source, themeOpts);
	const totalSize =
		result.html.length +
		result.css.length +
		result.packs.reduce((sum, p) => sum + p.css.length, 0);
	if (totalSize <= 1_800_000) {
		if (fragments.size >= 16) fragments.delete(fragments.keys().next().value!);
		fragments.set(cacheKey, result);
	}
	return result;
}
