import {liveFeed} from "@utils/live-feed";
export const prerender=false;
import rss from "@astrojs/rss";
import { escapeXml } from "@utils/feed";
import type { APIContext } from "astro";
import { siteConfig } from "@/config";

export async function GET(context: APIContext): Promise<Response> {
	const site = new URL("/",process.env.BLOG_PUBLIC_ORIGIN || context.url);
	const {items:posts,profile} = await liveFeed(site);

	const response=await rss({
		title: profile.site_name,
		description: profile.site_signature || "No description",
		site: site.href,
		items: posts.map((post) => ({
			title: post.title,
			pubDate: post.pubDate,
			description: post.description,
			link: post.link,
			content: post.contentHtml,
		})),
		customData: `<language>${escapeXml(siteConfig.lang)}</language>`,
	});
	response.headers.set("Cache-Control","no-store");
	return response;
}
