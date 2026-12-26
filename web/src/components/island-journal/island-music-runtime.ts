import { useEffect, useState } from "react";
import { createMusicRuntime } from "@utils/music";
import type { MusicRuntime, MusicSnapshot, TrackDescriptor } from "@/types/musicConfig";
import type { IslandMusicTrack } from "./types";
import { islandMediaSource } from "./island-music-source";

export const musicTrackKey = (track: IslandMusicTrack) => String(track.id);

function descriptors(tracks: IslandMusicTrack[], preview = false): TrackDescriptor[] {
	const seen = new Set<string>();
	return tracks.flatMap((track) => {
		const id = musicTrackKey(track);
		if (seen.has(id) || (!preview && !islandMediaSource(track.url))) return [];
		seen.add(id);
		return [{ id, title: track.title || "未命名曲目", artist: track.artist, source: preview ? "" : islandMediaSource(track.url), cover: track.cover, duration: track.duration }];
	});
}
const initial = (tracks: TrackDescriptor[]): MusicSnapshot => ({
	playlist: tracks, currentIndex: tracks.length ? 0 : -1, currentTrack: tracks[0] || null,
	status: "idle", currentTime: 0, duration: tracks[0]?.duration || 0, volume: .7,
	muted: false, mode: "sequence", error: null,
});



interface IslandPlayerStore {
 runtime:MusicRuntime|null;
 unsubscribe:()=>void;
 snapshot:MusicSnapshot;
 listeners:Set<(value:MusicSnapshot)=>void>;
}
const makeStore=():IslandPlayerStore=>({runtime:null,unsubscribe:()=>{},snapshot:initial([]),listeners:new Set()});
const serverStore=makeStore();
function store():IslandPlayerStore {
 if(typeof window==="undefined")return serverStore;
 const host=window as Window & {__eysnterIslandMusic?:IslandPlayerStore};
 return host.__eysnterIslandMusic??=makeStore();
}

function publish(value: MusicSnapshot) {
 const {listeners}=store();
	store().snapshot = value;
	for (const listener of listeners) listener(value);
}

function replaceQueue(queue: TrackDescriptor[]) {
	const shared=store();
 const { volume, muted, mode } = shared.snapshot;
	shared.unsubscribe();
	shared.runtime?.destroy();
	shared.runtime = createMusicRuntime({ provider: "custom", playlist: queue, defaultVolume: volume, defaultMode: mode });
	shared.runtime.setMuted(muted);
	shared.unsubscribe = shared.runtime.subscribe(publish);
}

function ensureQueue(tracks: IslandMusicTrack[]) {
	const queue = descriptors(tracks);
	if (!store().runtime && queue.length) replaceQueue(queue);
	return store().runtime;
}

export function playIslandTrack(track: IslandMusicTrack, tracks: IslandMusicTrack[]) {
	const queue = descriptors(tracks);
	const index = queue.findIndex((row) => row.id === musicTrackKey(track));
	if (index < 0 || typeof window === "undefined") return;
	const {runtime,snapshot}=store();
 if (snapshot.currentTrack?.id===musicTrackKey(track)&&snapshot.currentTrack.source===queue[index].source && runtime){if(snapshot.status!=="playing") void runtime.play();return;}
 if (!runtime || queue.length !== snapshot.playlist.length || queue.some((row, i) => row.id !== snapshot.playlist[i]?.id || row.source !== snapshot.playlist[i]?.source)) replaceQueue(queue);

	void store().runtime?.select(index);
}

export const islandMusicActions = {
 toggle: () => void store().runtime?.toggle(),
 prev: () => void store().runtime?.previous(),
 next: () => void store().runtime?.next(),
 seek: (seconds:number)=>store().runtime?.seek(seconds),
 volume: (value:number)=>{const {runtime}=store();runtime?.setVolume(value);runtime?.setMuted(false);},
 mute: ()=>store().runtime?.setMuted(!store().snapshot.muted),
 cycle: ()=>store().runtime?.setMode(store().snapshot.mode==="sequence"?"repeat-one":store().snapshot.mode==="repeat-one"?"shuffle":"sequence"),
};

/** All hydrated Island widgets subscribe to one existing music engine; the instance survives same-document page changes. */
export function useIslandMusic(tracks: IslandMusicTrack[], preview = false): MusicSnapshot {
	const [value, setValue] = useState(() => initial(descriptors(tracks, preview)));
	useEffect(() => {
		if (preview) return;
		ensureQueue(tracks);
		const {listeners,snapshot}=store();
 listeners.add(setValue);
		setValue(snapshot);
		return () => { listeners.delete(setValue); };
	}, [tracks, preview]);
	return value;
}
export function musicError(value: MusicSnapshot) {
	if (value.status !== "error") return "";
	return value.error === "autoplay-blocked" ? "浏览器阻止了播放，请再点击一次" : value.error === "empty-playlist" ? "暂无可播放曲目" : "曲目暂不可播放，请重试或切换";
}
export function fmtMusicTime(value = 0) {
	if (!Number.isFinite(value) || value < 0) return "0:00";
	return Math.floor(value / 60) + ":" + String(Math.floor(value % 60)).padStart(2, "0");
}