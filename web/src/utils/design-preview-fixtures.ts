// Original design-only fixtures, never written to the content store or public collections.
import tutorial from "./design-preview-tutorial.md?raw";
import type { Article } from "./preview";
import { cardInstanceId } from "./card-instance-id";
import type { FriendCirclePayload, RichFriendItem } from "./sections";
export const DESIGN_ARTICLE_SLUG = "design-preview-markdown";
export const DESIGN_COVER = "/images/design-preview-cover.svg";
export const designArticle: Article = {
 id: -1, slug: DESIGN_ARTICLE_SLUG, title: "Markdown 写作手册 · 从入门到进阶",
 description: "完整的原创排版教学示例，仅用于外观设计预览。",
 published: "2026-01-15", updated: "2026-01-18", pinned: false,
 tags: ["Markdown", "教程", "写作"], category: "设计预览",
 image: DESIGN_COVER, raw_image: DESIGN_COVER, show_cover: true,
 words: tutorial.replace(/\s+/g,"").length, revision: "design-preview-original-markdown-v1",
 body: tutorial,
};
export function designFeed(posts: Article[]): Article[] {
 const source = posts.length ? posts.slice(0,10).map(p=>({title:p.title,description:p.description,center_card_instance:cardInstanceId("home-post-card",p.id)})) : [
  {title:"示例 · 把想法整理成文章",description:"这是没有公开文章时用于查看排版的中性示例。"},
  {title:"示例 · 记录平凡的日常",description:"预览标题、摘要、标签和封面搭配。"},
  {title:"示例 · 一份学习笔记",description:"示例不会保存或进入真实博客文章列表。"},
 ];
 return source.map((p,i)=>({
  id:-(i+2),slug:"design-preview-card-"+(i+1),title:String(p.title??"").slice(0,300),
  description:String(p.description??"").slice(0,1000),...("center_card_instance" in p&&p.center_card_instance?{center_card_instance:p.center_card_instance}:{}),published:"2026-01-"+String(20-i).padStart(2,"0"),updated:"2026-01-"+String(20-i).padStart(2,"0"),
  tags:[["设计","写作"],["记录","生活"],["学习","笔记"]][i%3],category:["示例分类","学习笔记","日常记录"][i%3],
  pinned:i===0,image:DESIGN_COVER,words:300+i*60,revision:"design-feed-v1-"+i,body:"",
 }));
}
const names = ["云间笔记","纸上星光","清风书屋","晨曦实验室","小径拾光","蓝色备忘录"];
const tags = [["生活","随笔"],["设计","技术"],["阅读","生活"],["技术","教程"],["旅行","摄影"],["技术","随笔"]];
const descriptions = ["收藏日常里的细小惊喜。","一起探索设计与创意。","记录读书、咖啡和故事。","把技术笔记写成小实验。","散步时收集光与颜色。","保存有用的小知识。"];
const demoUrl=(i:number)=>"https://design-preview-"+(i+1)+".example.invalid/";
const avatar = (i:number)=>"/images/design-preview-avatar-"+(i%3+1)+".svg";
export function demoFriends(): RichFriendItem[] {
 return names.map((name,i)=>({
  id:i+1,title:"示例 · "+name,imgurl:avatar(i),desc:descriptions[i],siteurl:demoUrl(i),tags:tags[i],
  category:i%2===0?"个人博客":"技术博客",rss_url:i<4?demoUrl(i)+"rss.xml":"",
  rss_status:i<4?"ok":"",is_recommended:i===0||i===1,is_mutual:i<3,
  last_article_at:i<4?"2026-01-20T09:00:00Z":null,created_at:"2026-01-01T08:00:00Z",
  recommendation_tier:i===0?"animated":"static",recommendation_reason:i===0?"原创设计示例：把灵感写进日常。":i===1?"原创设计示例：精致的阅读体验。":"",
  visibility_status:i===4?"temporarily_unavailable":"normal",unavailable_since:i===4?"2026-01-18T08:00:00Z":null,
  health:i<3?{status:i===2?"slow":"online",latency_ms:[126,380,1260][i],checked_at:"2026-01-20T09:00:00Z"}:null,
  visitor_clicks:12-i,owner_clicks:i===0?3:1,
 }));
}
export function demoCircle(): FriendCirclePayload {
 const friends=demoFriends();
 const sources=friends.map((f,i)=>({
  id:f.id,name:f.title,url:f.siteurl,avatar:f.imgurl,rss_url:f.rss_url||"",
  rss_status:f.rss_status||"",rss_error:"",article_count:i<4?3:0,is_recommended:f.is_recommended,is_mutual:f.is_mutual,last_article_at:f.last_article_at,
 }));
 const titles=["样例：把灵感写成清单","样例：今天的配色实验","样例：阅读一页，思考一会儿","样例：给代码加一点注释","样例：周末的随笔","样例：整理工作台的小技巧","样例：记录一场小雨","样例：分享一份阅读清单","样例：一张明信片","样例：学习日志"];
 return {
 stats:{total_friends:friends.length,subscribed_friends:4,total_articles:titles.length,own_articles:0,recent_week_articles:6,last_sync_at:"2026-01-20T09:00:00Z"},
 sources:sources.slice(0,4),unsubscribed:sources.slice(4),
 articles:titles.map((title,i)=>{const f=friends[i%4];return {id:i+1,link_id:f.id,friend_name:f.title,friend_url:f.siteurl,friend_avatar:f.imgurl,title,article_url:f.siteurl+"sample-"+(i+1),summary:"这是一条原创模拟的朋友圈动态，只用于查看字体、摘要、标签与列表样式，不读取真实朋友的内容。",published_at:"2026-01-"+String(20-i).padStart(2,"0")+"T09:00:00Z",is_own_site:false,is_recommended:Boolean(f.is_recommended)};}),
 };
}

// Isolated populated design states for dynamic/sidebar widgets, not real activity data.
export function demoMusic() {
 const titles=["晨间旋律","纸页轻声","星光缓行","山间微风"];
 const cover="/images/design-preview-avatar-3.svg";
 return [{id:"design-music-1",title:"示例 · 轻音乐精选",description:"仅展示播放控件与歌单样式",cover,url:"",track_count:titles.length,tracks:titles.map((title,i)=>({id:"design-track-"+i,title:"示例 · "+title,artist:"示例音乐人",album:"本地设计示例",cover,duration:184+i*21,category:i%2?"classical":"pop",play_count:15-i*2,is_favorite:i===0,url:"",src:"data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA="}))}];
}
export function demoMoments() {
 return ["整理新的学习笔记。","设计配色与排版的小实验。","今天记录一个小目标。","把一件小事做得更好。"].map((text,i)=>({id:"design-moment-"+i,published:"2026-01-"+String(20-i).padStart(2,"0")+"T09:00:00Z",html:"<p>示例 · "+text+"</p>",pinned:i===0,location:"",mood:"",filterTags:[],tags:[],images:[],encrypted:false as const,passwordHint:"" as const,payload:null}));
}
export function demoSkills() {
 return [{id:1,name:"TypeScript",category:"前端开发",description:"示例 · 记录类型与组件学习",level:"advanced",learning_days:180,project_ids:[1],icon:"simple-icons:typescript"},{id:2,name:"CSS",category:"前端开发",description:"示例 · 页面布局练习",level:"intermediate",learning_days:120,project_ids:[1],icon:"simple-icons:css"},{id:3,name:"Git",category:"开发工具",description:"示例 · 版本管理",level:"beginner",learning_days:30,project_ids:[2],icon:"simple-icons:git"}];
}
export function demoDashboard() {
 const now = Date.UTC(2026, 0, 20, 12, 0, 0);
 const content_activity = Array.from({ length: 48 }, (_, i) => {
  const daysAgo = (i * 7 + ((i * 3) % 5)) % 320;
  return new Date(now - daysAgo * 86400000).toISOString();
 }).sort((a, b) => b.localeCompare(a));
 return {uptime_days:365,uptime_hours:4,album_count:3,photo_count:24,diary_count:4,article_count:10,total_words:32600,content_activity};
}
