import type { SkillItem } from "@/types/skillsConfig";
import type { TimelineItem } from "@/types/timelineConfig";
import type { ProjectItem } from "@/types/projectsConfig";
import type { GameItem } from "@/types/gamesConfig";
import type { AnimeItem } from "@/data/anime";
import type { FriendItem } from "@/data/friends";
import type { CompassShelf } from "@/data/compass";
import type { AlbumGroup, AlbumIndexItem } from "@/types/album";
import type { PublicMomentItem } from "./content-utils";
import { activeAppearancePreview } from "./appearance-preview-context";
import { demoFriends, demoCircle, demoMusic, demoMoments, demoSkills, demoDashboard } from "./design-preview-fixtures";

export interface FriendHealthInfo {
 status: "online" | "slow" | "offline" | "restricted" | "unknown" | "blocked";
 latency_ms?: number | null;
 checked_at?: string | null;
 stale?: boolean;
}
export interface RichFriendItem extends FriendItem {
 recommendation_tier?: "static" | "animated";
 recommendation_reason?: string;
 visibility_status?: "normal" | "temporarily_unavailable";
 unavailable_since?: string | null;
 health?: FriendHealthInfo | null;
 visitor_clicks?: number;
 owner_clicks?: number;
 category?: string;
 rss_url?: string;
 rss_status?: string;
 is_recommended?: boolean;
 is_mutual?: boolean;
 last_article_at?: string | null;
 created_at?: string;
}

export interface FriendCircleArticleItem {
 id: number;
 link_id: number | null;
 friend_name: string;
 friend_url: string;
 friend_avatar: string;
 title: string;
 article_url: string;
 summary: string;
 published_at: string;
 is_own_site: boolean;
 is_recommended: boolean;
}

export interface FriendCircleSourceItem {
 id: number;
 name: string;
 url: string;
 avatar: string;
 rss_url: string;
 rss_status: string;
 rss_error: string;
 article_count?: number;
 is_recommended?: boolean;
 is_mutual?: boolean;
 last_article_at?: string | null;
}

export interface FriendCirclePayload {
 stats: {
  total_friends: number;
  subscribed_friends: number;
  total_articles: number;
  own_articles?: number;
  recent_week_articles: number;
  last_sync_at: string | null;
 };
 sources: FriendCircleSourceItem[];
 unsubscribed: FriendCircleSourceItem[];
 articles: FriendCircleArticleItem[];
}

export interface PublicChangelogItem {
 id: number;
 version: string;
 title: string;
 content: string;
 category: "feat" | "design" | "fix" | "milestone";
 release_date: string;
 is_pinned: boolean;
 tags: string[];
}

export interface PublicBillItem {
 id: number;
 name: string;
 category: string;
 category_label: string;
 amount: number;
 annualized: number;
 currency: string;
 billing_cycle: "yearly" | "monthly" | "one_time";
 provider: string;
 paid_date: string;
 next_due_date: string;
 note: string;
}

export interface PublicBillsPayload {
 items: PublicBillItem[];
 summary: {
  count: number;
  yearly_recurring: number;
  monthly_avg: number;
  one_time_total: number;
  total_spent: number;
  categories: Array<{ category: string; label: string; amount: number; annualized: number; count: number }>;
 };
}

type Sections = {
 about: {title:string;body:string}[],
 skills: (Omit<SkillItem, 'level'> & {id:number; level:string; learning_days:number; project_ids:number[]})[], timeline: TimelineItem[], projects: ProjectItem[], games: GameItem[],
 anime: AnimeItem[], friends: RichFriendItem[], circle: FriendCirclePayload, compass: CompassShelf[], moments: PublicMomentItem[],
 albums: AlbumIndexItem[], sponsors: {name:string;message:string}[],
 changelogs: PublicChangelogItem[],
 bills: PublicBillsPayload,
 music: {id?:string;title:string;description:string;cover?:string;url:string;track_count?:number;tracks:{id:string;title:string;artist:string;album?:string;cover?:string;duration?:number;category?:string;play_count?:number;is_favorite?:boolean;url:string;src?:string}[]}[],
 dashboard: {uptime_days:number;uptime_hours:number; album_count:number;photo_count:number;diary_count:number;article_count:number;total_words?:number;content_activity?:string[]},
};

export const publicOrigin = (process.env.BLOG_API_ORIGIN || "http://127.0.0.1:18001")+"/public/";
export async function section<K extends keyof Sections>(page:K): Promise<Sections[K]> {
 if(activeAppearancePreview()?.purpose==="design"){
  if(page==="friends")return demoFriends() as Sections[K];
  if(page==="circle")return demoCircle() as Sections[K];
  if(page==="music")return demoMusic() as Sections[K];
  if(page==="moments")return demoMoments() as unknown as Sections[K];
  if(page==="skills")return demoSkills() as Sections[K];
  if(page==="dashboard")return demoDashboard() as Sections[K];
 }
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
export type SkillDetailItem = {
 id: number;
 name: string;
 category: string;
 description: string;
 level: string;
 learning_days: number;
 created_at: string;
 updated_at: string;
 periods: { id: number; start_date: string; end_date: string | null; description: string }[];
 related_projects: { id: number; title: string; summary: string; platform: string; tag: string; url: string; technologies: string[] }[];
};
export async function skillDetail(id: string): Promise<SkillDetailItem | null> {
 if (!/^\d+$/.test(id)) return null;
 const response = await fetch(publicOrigin + "skills/" + id, { cache: "no-store", signal: AbortSignal.timeout(5000) });
 if (response.status === 404) return null;
 if (!response.ok) throw new Error("Skill unavailable");
 return response.json();
}
export function categories(items:{category?:string}[]) {
 return Array.from(new Set(items.map(item=>item.category || "其他")),key=>({key,label:key}));
}
