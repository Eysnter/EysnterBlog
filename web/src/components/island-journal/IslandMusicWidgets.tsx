import React, { useState } from "react";
import { IslandIcon } from "./IslandIcon";
import { Card, NoData } from "animal-island-ui";
import { type MusicSnapshot } from "@/types/musicConfig";
import type { IslandMusicTrack, IslandSidebarData, IslandWidgetPlacement } from "./types";
import { fmtMusicTime, islandMusicActions as actions, musicError, musicTrackKey, playIslandTrack, useIslandMusic } from "./island-music-runtime";
import "./island-music.css";

export const modeLabels = { sequence: "顺序循环", "repeat-one": "单曲循环", shuffle: "随机漫游" } as const;

export function MusicCover({ src, label, className = "" }: { src?: string; label?: string; className?: string }) {
	return <span className={"ij-music-art " + className}><IslandIcon name="vinyl" size={22} />{src && <img src={src} alt={label || ""} loading="lazy" referrerPolicy="no-referrer" ref={el => { if (el?.complete && !el.naturalWidth) el.hidden = true; }} onLoad={e => { e.currentTarget.hidden = false; }} onError={e => { e.currentTarget.hidden = true; }} />}</span>;
}

export function MusicControls({ state, preview = false, full = false, compact = false, t = (x:string)=>x }: { state: MusicSnapshot; preview?: boolean; full?: boolean; compact?: boolean; t?: (x:string)=>string }) {
	const disabled = preview || !state.currentTrack;
	return <>
		{(full||compact) && <div className="ij-music-seek"><input type="range" className="ij-range ij-music-progress" style={{"--ij-progress":(state.duration>0?Math.min(100,state.currentTime/state.duration*100):0)+"%"} as React.CSSProperties} min={0} max={Math.max(1,state.duration)} step={.1} value={Math.min(state.duration,state.currentTime)} disabled={disabled || !state.duration} aria-label={t("拖动调整播放进度")} onChange={e=>actions.seek(Number(e.target.value))}/><div><span>{fmtMusicTime(state.currentTime)}</span><span>{fmtMusicTime(state.duration)}</span></div></div>}
		<div className="ij-music-controls">
			<button type="button" className="ij-icon-pill" aria-label={t("上一曲")} disabled={disabled || state.playlist.length < 2} onClick={actions.prev}><IslandIcon name="skip-back" size={16}/></button>
			<button type="button" className="ij-music-toggle" aria-label={t(state.status === "playing" ? "暂停" : "播放")} disabled={disabled} onClick={actions.toggle}><IslandIcon name={state.status === "playing" ? "pause" : "play"} size={16}/>{t(state.status === "playing" ? "暂停" : state.status === "loading" ? "加载中" : "播放")}</button>
			<button type="button" className="ij-icon-pill" aria-label={t("下一曲")} disabled={disabled || state.playlist.length < 2} onClick={actions.next}><IslandIcon name="skip-forward" size={16}/></button>
		</div>
		{full && <div className="ij-music-settings"><button type="button" className="ij-music-chip" disabled={disabled} onClick={actions.cycle}>{t(modeLabels[state.mode])}</button><button type="button" className="ij-music-chip" disabled={disabled} aria-label={state.muted?t("取消静音"):t("静音")} aria-pressed={state.muted} onClick={actions.mute}>{state.muted ? "静音" : Math.round(state.volume*100)+"%"}</button><input type="range" className="ij-range" min={0} max={1} step={.05} value={state.muted?0:state.volume} disabled={disabled} aria-label={t("调整音量")} onChange={e=>actions.volume(Number(e.target.value))}/></div>}
		{musicError(state) && <small className="ij-music-error" role="status">{musicError(state)}</small>}
	</>;
}

export function IslandMusicPlayer({ tracks, title, preview=false, full=false, t=(x:string)=>x }: { tracks:IslandMusicTrack[]; title?:string; preview?:boolean; full?:boolean; t?:(x:string)=>string }) {
	const [expanded,setExpanded]=useState(false);
	const state=useIslandMusic(tracks,preview);
	const current=state.currentTrack;
	return <Card pattern={full?"app-pink":"app-orange"} className={"ij-widget-card ij-music-widget "+(full?"ij-music-widget--full":"ij-music-widget--mini")}>
		<div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name="vinyl" size={18}/><span>{title || t(full?"海岛唱片机":"海岛随身听")}</span></span><span className="ij-music-head-actions"><a href="/music/" className="ij-music-link">{t("音乐馆")}</a><button type="button" className="ij-music-disclosure" aria-label={expanded?t("收起播放列表"):t("展开播放列表")} aria-expanded={expanded} disabled={preview||!current} onClick={()=>setExpanded(v=>!v)}><IslandIcon name="chevron-down" size={15}/></button></span></div>
		{current?<div className="ij-music-body" data-island-player={full?"full":"mini"} data-player-expanded={expanded} data-playing={state.status==="playing"}><div className="ij-music-now">
			<span className="ij-music-pocket-deck"><MusicCover src={current.cover} label={current.title} className={"ij-music-record "+(state.status==="playing"?"is-playing":"")}/><i className="ij-music-pocket-arm" aria-hidden="true"/><i className="ij-music-pocket-light" aria-hidden="true"/></span>
			<div className="ij-music-info"><strong title={current.title}>{current.title}</strong><small title={current.artist}>{current.artist||t("未知歌手")}</small><small className="ij-music-status"><span aria-hidden="true"/> {state.status==="playing"?t("正在播放"):state.status==="loading"?t("加载中"):state.status==="error"?t("暂不可播"):state.currentTime>0?t("已暂停"):t("待播放")} · {state.currentIndex+1}/{state.playlist.length}</small></div>
		</div><MusicControls state={state} preview={preview} full={full||expanded} compact t={t}/>{expanded&&<div className="ij-music-queue" aria-label={t("播放列表")}>{state.playlist.map((item,i)=><button key={item.id} type="button" className={"ij-music-entry "+(state.currentIndex===i?"is-active":"")} aria-pressed={state.currentIndex===i} onClick={()=>{const queue=state.playlist.map(row=>({id:row.id,title:row.title,artist:row.artist||"",url:row.source,cover:row.cover,duration:row.duration}));playIslandTrack(queue[i],queue);}}><span className="ij-music-index">{String(i+1).padStart(2,"0")}</span><span className="ij-music-info"><strong>{item.title}</strong><small>{item.artist}</small></span><IslandIcon name="play" size={15}/></button>)}</div>}</div>:<NoData variant="simple" size="small" title={t("暂无可播放曲目")}/>}
	</Card>;
}

const catLabels: Record<string,string> = { pop:"流行", rock:"摇滚",electronic:"电子",classical:"古典",jazz:"爵士",acg:"ACG",folk:"民谣",other:"其他" };
export const categoryName=(key:string)=>catLabels[key.toLowerCase()]||key||"精选";
export const musicHref=(param:string,value:string)=>"/music/?"+new URLSearchParams({[param]:value}).toString();
const titleMap:Record<string,string>={"music-overview":"音乐馆馆藏","music-player":"海岛唱片机","music-categories":"曲风分布","music-playlists":"精选歌单","music-recent":"常听热曲榜"};

export function IslandMusicDedicatedWidget({ item,data,preview=false,t=(x:string)=>x }:{item:IslandWidgetPlacement;data:IslandSidebarData;preview?:boolean;t?:(x:string)=>string}) {
	const music=data.dedicated?.music;
	const id=item.id;
	const title=item.customTitle||t(titleMap[id]||"音乐馆");
	if(id==="music-player") return <IslandMusicPlayer tracks={data.musicTracks||[]} title={title} preview={preview} full t={t}/>;
	const pattern=id==="music-overview"?"app-pink":id==="music-categories"?"app-yellow":id==="music-playlists"?"app-teal":"app-blue";
	const icon=id==="music-overview"?"music":id==="music-categories"?"tag":id==="music-playlists"?"folder":"star";
	return <Card pattern={pattern} className="ij-widget-card ij-music-dedicated">
		<div className="ij-widget-head"><span className="ij-widget-head-title"><IslandIcon name={icon} size={18}/><span>{title}</span></span><a href="/music/" className="ij-music-link">{t("音乐馆")}</a></div>
		{id==="music-overview" ? <div className="ij-music-library">
			<div className="ij-music-tally"><img src="/images/island-stickers/music-hedgehog.webp" alt="" loading="lazy"/><div><strong>{music?.trackCount||0}</strong><small>{t("馆藏曲目")}</small></div></div>
			<div className="ij-music-tickets"><span><IslandIcon name="playlist" size={16}/><b>{music?.playlistCount||0}</b>{t("歌单")}</span><span><IslandIcon name="heart" size={16}/><b>{music?.favoriteCount||0}</b>{t("收藏")}</span><span><IslandIcon name="clock" size={16}/><b>{Math.round((music?.totalDurationSec||0)/60)}</b>{t("分钟")}</span></div>
		</div> : id==="music-categories" ? <div className="ij-music-genres">
			{music?.categories?.length ? music.categories.slice(0,6).map((cat,i)=><a href={musicHref("category",cat.name)} key={cat.name} className="ij-music-genre"><span>{categoryName(cat.name)}</span><i aria-hidden="true" style={{width:Math.round(cat.count/Math.max(1,music.trackCount)*100)+"%",background:["#78bda6","#e4b86c","#e69caf","#89b8dc"][i%4]}}/><b>{cat.count}</b></a>):<NoData variant="simple" size="small" title={t("暂无曲风分类")}/>}
		</div> : id==="music-playlists"? <div className="ij-music-brief-list">
			{music?.playlists?.length ? music.playlists.slice(0,5).map(pl=><a key={pl.id} href={musicHref("playlist",pl.id)} className="ij-music-entry"><MusicCover src={pl.cover}/><span className="ij-music-info"><strong>{pl.title}</strong><small>{pl.count} 首</small></span><IslandIcon name="arrow-right" size={14}/></a>):<NoData variant="simple" size="small" title={t("暂无歌单")}/>}
		</div>:<div className="ij-music-brief-list">
			{music?.recentTracks?.length ? music.recentTracks.slice(0,5).map((track,i)=><button type="button" key={musicTrackKey(track)+i} disabled={preview||!track.url} className="ij-music-entry" onClick={()=>playIslandTrack(track,data.musicTracks?.length?data.musicTracks:music.recentTracks)}><MusicCover src={track.cover}/><span className="ij-music-info"><strong>{track.title}</strong><small>{track.artist}</small></span><IslandIcon name="play" size={16}/></button>):<NoData variant="simple" size="small" title={t("暂无播放记录")}/>}
		</div>}
	</Card>;
}