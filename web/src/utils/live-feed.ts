import { readArticles, readProfile, type Article } from "./preview";
import { escapeXml } from "./feed";

export async function liveFeed(origin: URL) {
 const [posts, profile]:[Article[],Awaited<ReturnType<typeof readProfile>>] =
  await Promise.all([readArticles("?feed=true"),readProfile()]);
 const items=posts.map(post=>({
  id:post.slug, title:post.title, link:new URL("/posts/"+post.slug+"/",origin).href,
  pubDate:new Date(post.published), updated:new Date(post.updated),
  description:post.description, contentHtml:"<p>"+escapeXml(post.description)+"</p>",
  category:post.category,tags:post.tags,isEncrypted:false,
 }));
 return {items,profile};
}
