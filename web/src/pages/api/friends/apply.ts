import type { APIRoute } from "astro";
import { publicOrigin } from "@utils/sections";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
	try {
		const raw = await request.text();
		const forwardedFor = request.headers.get("x-forwarded-for") || "";
		const upstream = await fetch(`${publicOrigin}friends/apply`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(forwardedFor ? { "X-Forwarded-For": forwardedFor } : {}),
			},
			body: raw,
			signal: AbortSignal.timeout(10000),
		});
		const text = await upstream.text();
		return new Response(text, {
			status: upstream.status,
			headers: {
				"Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
				"Cache-Control": "no-store",
			},
		});
	} catch {
		return new Response(JSON.stringify({ detail: "提交服务暂时不可用，请稍后重试" }), {
			status: 502,
			headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
		});
	}
};
