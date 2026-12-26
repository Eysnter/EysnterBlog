import React,{useEffect,useRef,useState} from "react";
import type {RadioTrack} from "./ChatRadioPanel";
type Call=(path?:string,init?:RequestInit)=>Promise<any>;
export type LyricLine={at_ms:number;text:string};
export type RadioPlaylist={id:string;name:string;track_ids:number[]};
export type RadioCollection={revision:number;favorites:number[];playlists:RadioPlaylist[];tracks:RadioTrack[]};
export const emptyCollection:RadioCollection={revision:0,favorites:[],playlists:[],tracks:[]};
export function safeRadioSource(path:string|null|undefined){
 return typeof path==="string"&&/^\/music\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(path)&&!path.includes("..")?path:null
}
const time=(ms:number)=>Math.floor(Math.max(0,ms)/60000)+":"+String(Math.floor(Math.max(0,ms)/1000)%60).padStart(2,"0");
function useLyrics(call:Call,track:RadioTrack|null|undefined){
 const [lines,setLines]=useState<LyricLine[]>([]);
 useEffect(()=>{
   const controller=new AbortController();let alive=true;setLines([]);
   if(track?.has_lyrics)void call("/tracks/"+track.id+"/lyrics",{signal:controller.signal}).then(data=>{
      if(alive)setLines(Array.isArray(data.lines)?data.lines:[])
   }).catch(()=>{});
   return()=>{alive=false;controller.abort()};
 },[call,track?.id,track?.has_lyrics]);
 return lines
}
export function RadioLyric({call,track,position}:{call:Call;track:RadioTrack|null|undefined;position:number}){
 const lines=useLyrics(call,track);
 if(!track)return null;
 const line=lines.findLast(x=>x.at_ms<=position);
 return <div className="chat-radio-lyrics" aria-label="当前歌词"><span>{line?.text??(lines.length?"歌词即将开始":"暂无授权歌词")}</span></div>
}
export function PrivateRadio({call,track,onNext,rotation,enabled,selectionKey}:{call:Call;track:RadioTrack|null;onNext:()=>void;rotation:string;enabled:boolean;selectionKey:number}){
 const [playing,setPlaying]=useState(false),[position,setPosition]=useState(0),[duration,setDuration]=useState(0),[volume,setVolume]=useState(.65),[message,setMessage]=useState("");
 const audio=useRef<HTMLAudioElement>(null),wanted=useRef(false),source=safeRadioSource(track?.audio_url);
 // Selecting a track never initiates outside requests. Playback begins only
 // after the personal listen button; no state is broadcast to peers.
 useEffect(()=>{
   const el=audio.current;if(!el)return;el.pause();setPlaying(false);setPosition(0);setDuration(track?.duration_ms||0);setMessage("");
   el.removeAttribute("src");el.load();
   if(!enabled){wanted.current=false;return}
   if(source&&wanted.current){el.src=source;void el.play().catch((err:DOMException)=>{if(err.name!=="AbortError"){wanted.current=false;setMessage("本机无法继续播放，请手动重试。")}})}
   return()=>{el.pause();el.removeAttribute("src");el.load()};
 },[source,track?.id,enabled,selectionKey]);
 useEffect(()=>{if(audio.current)audio.current.volume=volume},[volume]);
 function toggle(){const el=audio.current;if(!el||!source||!enabled)return;if(playing){wanted.current=false;el.pause();return}
   wanted.current=true;
   if(el.getAttribute("src")!==source)el.src=source;
   void el.play().catch((err:DOMException)=>{if(err.name!=="AbortError")setMessage("本机无法播放这首曲目，请重试。")});
 }
 return <div className="chat-radio-private">
   <div className="chat-radio-now"><div className="chat-radio-disc">♫</div><div className="chat-radio-now-text"><strong>{track?.title||"选择私人聆听曲目"}</strong><small>{track?.artist||"仅自己可听，不影响房间电台"}</small></div></div>
   <RadioLyric call={call} track={track} position={position}/>
   <input className="chat-radio-private-seek" type="range" aria-label="私人播放进度" min={0} max={duration||1} step={100} value={Math.min(position,duration||1)} disabled={!audio.current?.readyState||!track} onChange={e=>{if(audio.current){audio.current.currentTime=Number(e.target.value)/1000;setPosition(Number(e.target.value))}}}/>
   <div className="chat-radio-time"><span>{time(position)}</span><span>{time(duration)}</span></div>
   <div className="chat-radio-controls"><button type="button" disabled={!source||!enabled} onClick={toggle}>{playing?"私人暂停":"私人播放"}</button><button type="button" onClick={onNext} disabled={!enabled}>下一首</button><label className="chat-radio-volume"><span>音量</span><input type="range" aria-label="私人音量" min="0" max="1" step=".05" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label></div>
   {message&&<p className="chat-radio-error" role="status">{message}</p>}
   <audio ref={audio} preload="none" hidden onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onTimeUpdate={()=>setPosition((audio.current?.currentTime||0)*1000)} onLoadedMetadata={()=>{const d=audio.current?.duration;if(d&&Number.isFinite(d))setDuration(d*1000)}} onEnded={()=>{setPlaying(false);if(rotation!=="off")onNext();else wanted.current=false}} onError={()=>{if(audio.current?.hasAttribute("src"))setMessage("本机音频暂不可用。")}}/>
 </div>
}

