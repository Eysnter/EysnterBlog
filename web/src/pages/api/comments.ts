import type { APIRoute } from "astro";
import { publicOrigin } from "@utils/sections";

export const prerender = false;

function clientForwardHeaders(request: Request, clientAddress?: string): Record<string, string> {
	const headers: Record<string, string> = {};
	const forwarded = request.headers.get("x-forwarded-for") || clientAddress || "";
	if (forwarded) headers["X-Forwarded-For"] = forwarded;
	const ua = request.headers.get("user-agent") || "";
	if (ua) headers["User-Agent"] = ua;
	return headers;
}

export const GET: APIRoute = async ({ url }) => {
	const pageKey = (url.searchParams.get("page_key") || "").trim();
	if (!pageKey) {
		return new Response(JSON.stringify({ enabled: true, total: 0, items: [] }), {
			status: 400,
			headers: { "Content-Type": "application/json; charset=utf-8" },
		});
	}
	try {
		const upstream = await fetch(`${publicOrigin}comments?page_key=${encodeURIComponent(pageKey)}`, {
			cache: "no-store",
			signal: AbortSignal.timeout(8000),
		});
		const text = await upstream.text();
		return new Response(text, {
			status: upstream.status,
			headers: {
				"Content-Type": "application/json; charset=utf-8",
				"Cache-Control": "no-store",
			},
		});
	} catch {
		return new Response(JSON.stringify({ enabled: true, total: 0, items: [], error: "评论服务暂时不可用" }), {
			status: 503,
			headers: { "Content-Type": "application/json; charset=utf-8" },
		});
	}
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
	try {
		const rawBody = await request.text();
		const upstream = await fetch(`${publicOrigin}comments`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json; charset=utf-8",
				...clientForwardHeaders(request, clientAddress),
			},
			body: rawBody,
			cache: "no-store",
			signal: AbortSignal.timeout(10000),
		});
		const text = await upstream.text();
		return new Response(text, {
			status: upstream.status,
			headers: {
				"Content-Type": "application/json; charset=utf-8",
				"Cache-Control": "no-store",
			},
		});
	} catch {
		return new Response(JSON.stringify({ detail: "评论提交超时，请稍后再试" }), {
			status: 503,
			headers: { "Content-Type": "application/json; charset=utf-8" },
		});
	}
};
