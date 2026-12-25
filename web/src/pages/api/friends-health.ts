import type { APIRoute } from "astro";
import { publicOrigin } from "@utils/sections";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
	const refresh = url.searchParams.get("refresh") === "1" ? "?refresh=1" : "";
	try {
		const upstream = await fetch(`${publicOrigin}friends/health${refresh}`, {
			cache: "no-store",
			signal: AbortSignal.timeout(12000),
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
		return new Response(JSON.stringify({ checked_at: null, items: {} }), {
			status: 503,
			headers: { "Content-Type": "application/json; charset=utf-8" },
		});
	}
};
