<script lang="ts">
import {onMount} from "svelte";
import type {ResolvedMusicOptions} from "@/config/musicConfig";
import type {MusicRuntime,MusicSnapshot} from "@/types/musicConfig";

let {options}:{options:ResolvedMusicOptions}=$props();
let runtime=$state<MusicRuntime|null>(null);
let snapshot=$state<MusicSnapshot>({playlist:options.playlist,currentIndex:options.playlist.length?0:-1,currentTrack:options.playlist[0]??null,status:"idle",currentTime:0,duration:options.playlist[0]?.duration??0,volume:options.defaultVolume,muted:false,mode:options.defaultMode,error:null});
let playing=$derived(snapshot.status==="playing");
let track=$derived(snapshot.currentTrack);
const time=(n:number)=>Number.isFinite(n)&&n>=0?`${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,"0")}`:"0:00";
onMount(()=>{let disposed=false,unsubscribe=()=>{};void import("@utils/music").then(({getMusicRuntime})=>{if(disposed)return;runtime=getMusicRuntime(options);snapshot=runtime.getSnapshot();unsubscribe=runtime.subscribe(s=>snapshot=s)});return()=>{disposed=true;unsubscribe()}});
</script>
<section class="wc3-card wm-vinyl-card">
 <h3 class="wm-side-title">黑胶唱片机</h3>
 <div class="wm-turntable" class:is-playing={playing}>
  <div class="wm-vinyl-disc"><div class="wm-vinyl-grooves"></div>
  {#if track?.cover}<img class="wm-vinyl-label" src={track.cover} alt={track.title} loading="lazy"/>{:else}<span class="wm-vinyl-label wm-pl-ph"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 3v11.55A4 4 0 1 0 14 18V7h5V3z"/></svg></span>{/if}<span class="wm-vinyl-spindle"></span></div>
  <div class="wm-tonearm-assembly" aria-hidden="true"><span class="wm-tonearm-pivot"></span><span class="wm-tonearm-rod"></span><span class="wm-tonearm-head"></span></div><span class="wm-led" aria-hidden="true"></span>
 </div>
 <div class="wm-now-text"><div class="wm-now-title">{track?.title??"暂无歌曲"}</div><div class="wm-now-artist">{track?.artist??""}</div></div>
 <div class="wm-progress-box"><input class="wm-prog-input" type="range" min="0" max={snapshot.duration||1} step="0.1" value={snapshot.currentTime} aria-label="播放进度" disabled={!runtime||!snapshot.duration} oninput={e=>runtime?.seek(Number(e.currentTarget.value))}/><div class="wm-time-row"><span>{time(snapshot.currentTime)}</span><span>{time(snapshot.duration)}</span></div></div>
 <div class="wm-vinyl-btns"><button type="button" class="wm-vbtn" aria-label="上一首" disabled={!runtime} onclick={()=>runtime?.previous()}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg></button><button type="button" class="wm-vbtn wm-vbtn-main" aria-label={playing?"暂停":"播放"} disabled={!runtime} onclick={()=>runtime?.toggle()}><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d={playing?"M6 19h4V5H6zm8-14v14h4V5z":"M8 5v14l11-7z"}/></svg></button><button type="button" class="wm-vbtn" aria-label="下一首" disabled={!runtime} onclick={()=>runtime?.next()}><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg></button></div>
 <a class="wm-library-link" href="/music/">进入音乐馆 →</a>
</section>

<style>
	.wm-vinyl-card { display: flex; flex-direction: column; align-items: center; text-align: center; }
	.wm-vinyl-card .wm-side-title { align-self: flex-start; }
	.wm-turntable {
		position: relative; width: 13.5rem; height: 13.5rem; border-radius: 1.25rem;
		background: linear-gradient(145deg, color-mix(in srgb, var(--primary) 8%, var(--card-bg)), color-mix(in srgb, var(--primary) 3%, var(--card-bg)));
		border: 1px solid color-mix(in srgb, var(--primary) 12%, transparent);
		box-shadow: inset 0 2px 10px rgba(0, 0, 0, 0.04);
		display: flex; align-items: center; justify-content: center; margin-bottom: 0.9rem;
	}
	.wm-vinyl-disc {
		position: relative; width: 10.2rem; height: 10.2rem; border-radius: 50%;
		background: radial-gradient(circle at 50% 50%, #111827 0%, #0b0f19 36%, #1f2937 37%, #0b0f19 42%, #1e293b 48%, #090d16 54%, #1f2937 60%, #090d16 66%, #1e293b 74%, #0b0f19 100%);
		display: flex; align-items: center; justify-content: center;
		box-shadow: 0 14px 28px -8px rgba(15, 23, 42, 0.45), inset 0 0 0 2px rgba(255, 255, 255, 0.06);
	}
	.wm-vinyl-grooves {
		position: absolute; inset: 0; border-radius: 50%;
		background: conic-gradient(from 40deg, rgba(255,255,255,0.09), transparent 18%, transparent 45%, rgba(255,255,255,0.07) 55%, transparent 72%, rgba(255,255,255,0.05) 90%);
		pointer-events: none;
	}
	.wm-turntable.is-playing .wm-vinyl-disc { animation: wm-spin 16s linear infinite; }
	.wm-vinyl-label {
		position: relative; z-index: 1; width: 3.7rem; height: 3.7rem; border-radius: 50%;
		object-fit: cover; border: 3px solid #111827;
	}
	.wm-vinyl-spindle {
		position: absolute; z-index: 2; width: 8px; height: 8px; border-radius: 50%;
		background: #e2e8f0; border: 1.5px solid #475569;
	}
	.wm-tonearm-assembly {
		position: absolute; top: 1rem; right: 1rem; width: 22px; height: 105px;
		transform-origin: 11px 11px; transform: rotate(8deg);
		transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1); pointer-events: none;
	}
	.wm-turntable.is-playing .wm-tonearm-assembly { transform: rotate(24deg); }
	.wm-tonearm-pivot {
		position: absolute; top: 0; left: 0; width: 22px; height: 22px; border-radius: 50%;
		background: radial-gradient(circle at 35% 35%, #f8fafc, #94a3b8);
		box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
	}
	.wm-tonearm-rod {
		position: absolute; top: 18px; left: 9px; width: 4px; height: 72px; border-radius: 3px;
		background: linear-gradient(90deg, #e2e8f0, #94a3b8, #cbd5e1);
	}
	.wm-tonearm-head {
		position: absolute; top: 84px; left: 5px; width: 12px; height: 18px; border-radius: 3px;
		background: #334155; transform: rotate(12deg);
	}
	.wm-led {
		position: absolute; right: 0.9rem; bottom: 0.9rem; width: 8px; height: 8px;
		border-radius: 50%; background: #10b981; box-shadow: 0 0 8px rgba(16, 185, 129, 0.8);
	}
	.wm-now-title { font-size: 0.96rem; font-weight: 800; max-width: 14rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.wm-now-artist { font-size: 0.76rem; opacity: 0.62; margin-top: 0.15rem; }
	.wm-progress-box { width: 100%; margin: 0.75rem 0 0.25rem; }
	.wm-prog-input {
		width: 100%; height: 5px; border-radius: 999px;
		background: color-mix(in srgb, var(--primary) 15%, transparent);
		cursor: pointer; overflow: hidden;
	}
	.wm-prog-fill { width: 0%; height: 100%; border-radius: 999px; background: var(--primary); transition: width 0.15s linear; }
	.wm-time-row { display: flex; justify-content: space-between; font-size: 0.7rem; opacity: 0.58; margin-top: 0.25rem; font-variant-numeric: tabular-nums; }
	.wm-vinyl-btns { display: flex; align-items: center; justify-content: center; gap: 0.85rem; margin-top: 0.45rem; }
	.wm-vbtn {
		width: 2.15rem; height: 2.15rem; border-radius: 50%; border: none;
		background: color-mix(in srgb, var(--primary) 12%, transparent);
		color: var(--primary); cursor: pointer;
		display: inline-flex; align-items: center; justify-content: center;
		transition: transform 0.15s ease, background 0.15s ease;
	}
	.wm-vbtn:hover { transform: scale(1.06); background: color-mix(in srgb, var(--primary) 20%, transparent); }
	.wm-vbtn-main {
		width: 2.65rem; height: 2.65rem; background: var(--primary); color: #fff;
		box-shadow: 0 6px 16px -4px color-mix(in srgb, var(--primary) 55%, transparent);
	}
	.wm-vbtn-main:hover { background: var(--primary); filter: brightness(1.06); }


	@keyframes wm-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
 .wm-side-title {font-size:.92rem;font-weight:800;margin:0 0 .85rem} .wm-pl-ph {display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary)} .wm-prog-input{accent-color:var(--primary);height:auto;overflow:visible} .wm-library-link{font-size:.78rem;color:var(--primary);margin-top:.65rem} .wm-turntable{max-width:100%;aspect-ratio:1;height:auto;min-height:10.5rem} .wm-vinyl-disc{max-width:85%;aspect-ratio:1;height:auto}
</style>
