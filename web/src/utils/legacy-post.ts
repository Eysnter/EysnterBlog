const apiOrigin = process.env.BLOG_API_ORIGIN || "http://127.0.0.1:18001";
import { unavailable } from './preview';

export async function legacyPost(slug: string) {
 if (!/^(?:[1-9]\d{0,9}|note-[a-z0-9-]+)$/.test(slug)) return unavailable(404);
 try {
  const response=await fetch(apiOrigin+"/legacy/"+slug,{cache:"no-store",signal:AbortSignal.timeout(5000)});
  if(response.status===404) return unavailable(404);
  if(!response.ok) return unavailable(503);
  const {id}=await response.json();
  if(Number.isSafeInteger(id)&&id>0) return new Response(null,{
   status:307,headers:{Location:"/posts/article-"+id+"/","Cache-Control":"no-store"}
  });
 } catch { return unavailable(503) }
 return unavailable(503);
}
