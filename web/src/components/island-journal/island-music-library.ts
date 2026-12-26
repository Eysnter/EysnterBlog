import { availableMusicOptions } from "@utils/music/default-local-assets";
import { musicConfig, resolveMusicOptions } from "@/config/musicConfig";
import { islandTrackSource } from "./island-music-source";
import type { IslandMusicTrack } from "./types";

/** Keep the existing music hall collections, distinguish detail-page links from audio,
 * and add only the configured local tracks actually present in this installation. */
type LibraryTrack={id:string;title:string;artist:string;album?:string;cover?:string;duration?:number;category?:string;play_count?:number;is_favorite?:boolean;url:string;src?:string};
type Library={id?:string;title:string;description?:string;cover?:string;url?:string;tracks?:LibraryTrack[]};
export function islandMusicLibrary(libraries:Library[],preview=false):Library[]{
 if(preview)return libraries;
 const existing=new Set(libraries.flatMap(lib=>(lib.tracks||[]).map(islandTrackSource)).filter(Boolean));
 const local=availableMusicOptions(resolveMusicOptions(musicConfig))?.playlist.filter(track=>track.source.startsWith("/assets/music/local-default/")&&!existing.has(track.source))||[];
 if(!local.length)return libraries;
 return [{id:"island-local-default",title:"本地精选",description:"站点默认曲目",cover:local[0]?.cover,url:"",tracks:local.map(track=>({id:"local:"+track.id,title:track.title,artist:track.artist||"未知歌手",album:"本地精选",cover:track.cover,duration:track.duration,url:track.source,src:track.source}))},...libraries];
}
export function islandLibraryTrack(t:LibraryTrack,lib:Library,preview=false):IslandMusicTrack{
 return {id:t.id,title:t.title||"未命名曲目",artist:t.artist||"未知歌手",album:t.album||lib.title,cover:t.cover||lib.cover||"",url:preview?"":islandTrackSource(t),pageUrl:preview?undefined:/^https?:\/\//i.test(t.url)&&!islandTrackSource({url:t.url})?t.url:undefined,duration:t.duration,category:t.category,play_count:t.play_count,is_favorite:t.is_favorite,playlistTitle:lib.title};
}
