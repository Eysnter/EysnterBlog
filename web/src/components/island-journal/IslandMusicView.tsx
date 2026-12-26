import React, { useEffect, useMemo, useState } from "react";
import { Card, NoData } from "animal-island-ui";
import ChatPublicSharePicker from "../chat/ChatPublicSharePicker";
import {chatItemAnchor,chatItemUrl,chatTrackItemId,chatItemTarget,scrollToChatItem} from "../chat/chat-share";
import { IslandIcon } from "./IslandIcon";
import { orderIslandCenterModules, type IslandCenterModuleItem } from "./island-center-modules";
import { categoryName, MusicControls, MusicCover } from "./IslandMusicWidgets";
import { fmtMusicTime, musicTrackKey, playIslandTrack, useIslandMusic } from "./island-music-runtime";
import type { IslandMusicTrack } from "./types";
import "./island-music.css";

export interface IslandPlaylist {
	id: string;
	centerCardInstance?: string;
	title: string;
	description?: string;
	cover?: string;
	tracks: IslandMusicTrack[];
}
interface IslandMusicViewProps { title: string; playlists: IslandPlaylist[]; designPreview?: boolean; centerItems?: readonly IslandCenterModuleItem[]; shareEnabled?:boolean; }
export const IslandMusicView: React.FC<IslandMusicViewProps> = ({ title,playlists,designPreview=false,centerItems,shareEnabled=false }) => {
	const [activePlaylistIdx,setActivePlaylistIdx]=useState(0);
	const [query,setQuery]=useState("");
	const [category,setCategory]=useState("");
	const [all,setAll]=useState(false);
	const library=useMemo(()=>playlists.flatMap(pl=>pl.tracks),[playlists]);
	const trackAnchors=useMemo(()=>{
		const anchors=new Map<IslandMusicTrack,string>();
		for(const pl of playlists) for(const track of pl.tracks){
			anchors.set(track,chatItemAnchor("music",chatTrackItemId(pl.id,track.id)));
		}
		return anchors;
	},[playlists]);
	const state=useIslandMusic(library,designPreview);
	const current=state.currentTrack;
	const activePlaylist=playlists[activePlaylistIdx];
	const tracks=all||category?library:activePlaylist?.tracks||[];
	const filteredTracks=tracks.filter(track=>(!category || (track.category||track.playlistTitle||"精选")===category) && [track.title,track.artist,track.album].some(text=>(text||"").toLowerCase().includes(query.trim().toLowerCase())));
	const choosePlaylist=(idx:number)=>{setActivePlaylistIdx(idx);setAll(false);setCategory("");setQuery("");};
	useEffect(()=>{
		if(designPreview)return;
		const target=chatItemTarget("music",location.hash);const idx=playlists.findIndex(pl=>pl.tracks.some(t=>chatItemAnchor("music",chatTrackItemId(pl.id,t.id))===target));if(idx>=0){choosePlaylist(idx);const timer=setTimeout(()=>scrollToChatItem(target),120);return()=>clearTimeout(timer)}
        const params=new URLSearchParams(location.search);
		const requested=params.get("playlist");
		const index=playlists.findIndex(pl=>pl.id===requested);
		if(index>=0)choosePlaylist(index);
		const genre=params.get("category");
		if(genre){setCategory(genre);setAll(true);}
		if(params.get("search")){setAll(true);setQuery((params.get("search")||"").slice(0,200));}
	},[playlists,designPreview]);
	const orderedModules: Record<string,React.ReactNode> = {
		"center-music-header": (<><section className="ij-torn-card ij-music-hero" data-center-card="music-header">
			<div className="ij-music-turntable" aria-hidden="true"><MusicCover src={current?.cover} className={"ij-music-record "+(state.status==="playing"?"is-playing":"")}/><span className={"ij-music-arm "+(state.status==="playing"?"is-playing":"")}/><i/></div>
			<div className="ij-music-hero-body"><div className="ij-music-kicker"><IslandIcon name="headphones" size={18}/>{title} <span role="status">{{idle:"待播放",ready:"已就绪",loading:"加载中",playing:"播放中",paused:"已暂停",error:"播放失败"}[state.status]}</span></div><h1>{current?.title||"选择一首歌开始收听"}</h1><p>{current?.artist||"海岛黑胶唱片机"}</p><MusicControls state={state} preview={designPreview} full/>{shareEnabled&&<ChatPublicSharePicker page={{kind:"music",title,url:"/music/"}} items={playlists.flatMap(pl=>pl.tracks.map(t=>({kind:"music",title:t.title,description:t.artist,url:chatItemUrl("music",chatTrackItemId(pl.id,t.id))})))}/>}</div>
		</section></>),
		"center-music-playlists": (<><Card pattern="default" className="ij-widget-card ij-music-shelf" data-center-card="music-playlists">
			<div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name="playlist" size={18}/>唱片收藏</span><button type="button" aria-pressed={all&&!category} className={"ij-music-chip "+(all&&!category?"is-active":"")} onClick={()=>{setAll(true);setCategory("");setQuery("");}}>全部曲目 · {library.length}</button></div>
			{playlists.length?<div className="ij-music-shelf-grid">{playlists.map((pl,idx)=><button type="button" key={pl.id} className={"ij-music-shelf-item "+(!all&&!category&&idx===activePlaylistIdx?"is-active":"")} aria-pressed={!all&&!category&&idx===activePlaylistIdx} onClick={()=>choosePlaylist(idx)} data-center-card="music-playlist-card" data-center-card-instance={pl.centerCardInstance}>
				<MusicCover src={pl.cover||pl.tracks[0]?.cover} label={pl.title}/><span className="ij-music-info"><strong>{pl.title}</strong><small>{pl.tracks.length} 首</small></span><IslandIcon name="arrow-right" size={15}/></button>)}</div>:<NoData variant="simple" size="small" title="暂无歌单"/>}
		</Card></>),
		"center-music-tracks": (<><Card pattern="default" className="ij-widget-card ij-music-track-list" data-center-card="music-tracks">
			<div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name="music" size={18}/><span>{category?categoryName(category):all?"全部曲目":activePlaylist?.title||"曲目列表"} · {filteredTracks.length}</span></span>{category&&<button type="button" className="ij-music-chip" onClick={()=>{setCategory("");setAll(true);}}>清除分类</button>}</div>
			<div className="ij-music-search"><IslandIcon name="search" size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索歌名、歌手或专辑…" aria-label="搜索曲目"/>{query&&<button type="button" onClick={()=>setQuery("")} aria-label="清除搜索">×</button>}</div>
			{!filteredTracks.length?<NoData variant="simple" size="small" title={query?"没有找到匹配的曲目":"当前歌单暂无曲目"}/>:<div className="ij-music-track-rows">{filteredTracks.map((track,i)=>{
				const active=current?.id===musicTrackKey(track);
				if(!designPreview&&!track.url&&track.pageUrl)return <a id={trackAnchors.get(track)||undefined} key={musicTrackKey(track)+i} className="ij-music-entry ij-music-track" href={track.pageUrl} target="_blank" rel="noopener noreferrer"><span className="ij-music-index">{String(i+1).padStart(2,"0")}</span><MusicCover src={track.cover}/><span className="ij-music-info"><strong>{track.title}</strong><small>{track.artist}</small></span><IslandIcon name="link" size={16}/><span className="ij-music-duration">原站收听</span></a>;
 return <button id={trackAnchors.get(track)||undefined} type="button" key={musicTrackKey(track)+i} className={"ij-music-entry ij-music-track "+(active?"is-active":"")} aria-pressed={active} disabled={designPreview||!track.url} onClick={()=>playIslandTrack(track,filteredTracks)}><span className="ij-music-index">{String(i+1).padStart(2,"0")}</span><MusicCover src={track.cover}/><span className="ij-music-info"><strong>{track.title}</strong><small>{track.artist}{track.album?" · "+track.album:""}</small></span>{active&&state.status==="playing"?<span className="ij-music-eq" aria-label="播放中"><i/><i/><i/></span>:<IslandIcon name="play" size={16}/>}<span className="ij-music-duration">{track.duration?fmtMusicTime(track.duration):"--:--"}</span></button>;
			})}</div>}
		</Card></>),
	};
	return <div className="ij-music-hall">
		{orderIslandCenterModules(centerItems,Object.keys(orderedModules)).map(id=><div key={id} data-island-center-module={id} style={{display:"contents"}}>{orderedModules[id]}</div>)}
	</div>;
};