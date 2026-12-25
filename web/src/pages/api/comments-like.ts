import type { APIRoute } from "astro";
import { publicOrigin } from "@utils/sections";

export const prerender = false;

export const POST: APIRoute = async ({ request, clientAddress }) => {
	try {
		const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
		const id = Number(body?.id);
		if (!Number.isInteger(id) || id <= 0) {
			return new Response(JSON.stringify({ detail: "无效的评论 ID" }), {
				status: 400,
				headers: { "Content-Type": "application/json; charset=utf-8" },
			});
		}
		const headers: Record<string, string> = {};
		const forwarded = request.headers.get("x-forwarded-for") || clientAddress || "";
		if (forwarded) headers["X-Forwarded-For"] = forwarded;
		const upstream = await fetch(`${publicOrigin}comments/${id}/like`, {
			method: "POST",
			headers,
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
		return new Response(JSON.stringify({ detail: "点赞失败，请稍后重试" }), {
			status: 503,
			headers: { "Content-Type": "application/json; charset=utf-8" },
		});
	}
};
