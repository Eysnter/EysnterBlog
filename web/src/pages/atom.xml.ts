import {liveFeed} from "@utils/live-feed";
export const prerender=false;
import { buildAtomXml } from "@utils/feed";
import type { APIContext } from "astro";
import { siteConfig } from "@/config";

export async function GET(context: APIContext): Promise<Response> {
	const site = new URL("/",process.env.BLOG_PUBLIC_ORIGIN || context.url);
	const {items:posts,profile} = await liveFeed(site);

	const xml = buildAtomXml({
		title: profile.site_name,
		subtitle: profile.site_signature || "No description",
		lang: siteConfig.lang,
		author: profile.site_name,
		siteUrl: site.href,
		feedUrl: new URL("atom.xml", site).href,
		items: posts,
	});

	return new Response(xml, {
		headers: {
			"Cache-Control":"no-store",
			"Content-Type": "application/atom+xml; charset=utf-8",
		},
	});
}
