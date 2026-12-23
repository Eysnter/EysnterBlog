import type { APIRoute } from "astro";
import { publicOrigin } from "@utils/sections";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
	const targetUrl = (url.searchParams.get("url") || "").trim();
	if (!targetUrl) {
		return new Response(JSON.stringify({ found: false, message: "请输入站点地址" }), {
			status: 400,
			headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
		});
	}
	try {
		const upstream = await fetch(
			`${publicOrigin}friends/apply-status?url=${encodeURIComponent(targetUrl)}`,
			{
				cache: "no-store",
				signal: AbortSignal.timeout(8000),
			},
		);
		const text = await upstream.text();
		return new Response(text, {
			status: upstream.status,
			headers: {
				"Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
				"Cache-Control": "no-store",
			},
		});
	} catch {
		return new Response(JSON.stringify({ found: false, message: "查询服务暂时不可用" }), {
			status: 502,
			headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
		});
	}
};
