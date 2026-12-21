import type { SkillItem } from "@/types/skillsConfig";
import type { TimelineItem } from "@/types/timelineConfig";
import type { ProjectItem } from "@/types/projectsConfig";
import type { GameItem } from "@/types/gamesConfig";
import type { AnimeItem } from "@/data/anime";
import type { FriendItem } from "@/data/friends";
import type { CompassShelf } from "@/data/compass";
import type { AlbumGroup, AlbumIndexItem } from "@/types/album";
import type { PublicMomentItem } from "./content-utils";

type Sections = {
 about: {title:string;body:string}[],
 skills: SkillItem[], timeline: TimelineItem[], projects: ProjectItem[], games: GameItem[],
 anime: AnimeItem[], friends: FriendItem[], compass: CompassShelf[], moments: PublicMomentItem[],
 albums: AlbumIndexItem[], sponsors: {name:string;message:string}[],
 music: {title:string;description:string;url:string;tracks:{id:string;title:string;artist:string;url:string}[]}[],
};

export const publicOrigin = (process.env.BLOG_API_ORIGIN || "http://127.0.0.1:18001")+"/public/";
export async function section<K extends keyof Sections>(page:K): Promise<Sections[K]> {
 const response = await fetch(publicOrigin+page,{cache:"no-store",signal:AbortSignal.timeout(5000)});
 if(!response.ok) throw new Error("Section unavailable: "+page);
 return response.json();
}
export async function album(id:string): Promise<AlbumGroup|null> {
 if(!/^\d+$/.test(id)) return null;
 const response=await fetch(publicOrigin+"albums/"+id,{cache:"no-store",signal:AbortSignal.timeout(5000)});
 if(response.status===404) return null;
 if(!response.ok) throw new Error("Album unavailable");
 return response.json();
}
export function categories(items:{category?:string}[]) {
 return Array.from(new Set(items.map(item=>item.category || "其他")),key=>({key,label:key}));
}
