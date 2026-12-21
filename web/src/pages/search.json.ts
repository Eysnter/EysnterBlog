import type { APIRoute } from "astro";
import { escapeXml } from "@utils/feed";
import { readArticles, unavailable, type Article } from "@utils/preview";

export const prerender = false;
export const GET: APIRoute = async ({ url }) => {
 const q = url.searchParams.get("q")?.trim().slice(0, 100);
 const matches: Article[] = q ? await readArticles("?q="+encodeURIComponent(q)).catch(()=>null) : [];
 if (!matches) return unavailable(503);
 return Response.json(matches.map(p=>({
  url:"/posts/"+p.slug+"/", meta:{title:p.title}, excerpt:escapeXml(p.description),
 })),{headers:{"Cache-Control":"no-store"}});
};
