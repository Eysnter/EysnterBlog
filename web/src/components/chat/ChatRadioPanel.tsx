import React,{useCallback,useEffect,useRef,useState} from "react";
import "./chat-radio.css";
import {PrivateRadio,RadioLyric,emptyCollection,type RadioCollection,type RadioPlaylist} from "./ChatRadioExtras";

export type RadioTrack={id:number;title:string;artist:string;duration_ms:number|null;audio_url:string|null;playable:boolean;source_label:string;album?:string;has_lyrics?:boolean};
export type RadioEntry={request_id:string;requested_by:string;requested_by_name:string;track:RadioTrack;votes?:string[]};
export type RadioSnapshot={room_id:number;enabled:boolean;available_tracks?:number;rotation_mode?:"off"|"sequence"|"shuffle";revision:number;current:RadioEntry|null;queue:RadioEntry[];paused:boolean;started_at_ms:number|null;position_ms:number;server_time_ms:number};
type Props={roomId:number|string;token:string;identityId?:string;canControl?:boolean;apiBase?:string;radioEvent?:RadioSnapshot|null};
type Clocked={snapshot:RadioSnapshot;received:number;latency:number};
const format=(ms:number)=>Math.floor(Math.max(ms,0)/60000)+":"+String(Math.floor(Math.max(ms,0)/1000)%60).padStart(2,"0");
const safeSource=(path:string|null|undefined)=>typeof path==="string"&&/^\/music\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(path)&&!path.includes("..")?path:null;
const uuid=()=>crypto.randomUUID();
const Icons={headphones:<><path d="M3 13v-2a9 9 0 0 1 18 0v2"/><rect x="3" y="11" width="5" height="9" rx="2"/><rect x="16" y="11" width="5" height="9" rx="2"/></>,music:<><path d="M10 18V5l10-2v13M10 8l10-2"/><ellipse cx="7" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/></>,play:<path d="m8 5 12 7-12 7z"/>,pause:<><path d="M8 5v14M16 5v14"/></>,skip:<><path d="m5 5 12 7-12 7zM20 5v14"/></>,queue:<><path d="M3 6h17M3 12h14M3 18h8M18 16v6m-3-3h6"/></>};
function Icon({name}:{name:keyof typeof Icons}){return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{Icons[name]}</svg>}

export default function ChatRadioPanel({roomId,token,identityId,canControl=false,apiBase="/api/chat",radioEvent}:Props){
 const room=String(roomId),base=apiBase.replace(/\/$/,"")+"/rooms/"+encodeURIComponent(room)+"/radio";
 const [state,setState]=useState<Clocked|null>(null),[tracks,setTracks]=useState<RadioTrack[]>([]),[listOpen,setListOpen]=useState(false);
 const [query,setQuery]=useState(""),[listLoading,setListLoading]=useState(false),[busy,setBusy]=useState(false),[listening,setListening]=useState(false);
 const [volume,setVolume]=useState(.65),[error,setError]=useState(""),[disconnected,setDisconnected]=useState(false),[tick,setTick]=useState(0);
 const [mode,setMode]=useState<"shared"|"private">("shared"),[privateTrack,setPrivateTrack]=useState<RadioTrack|null>(null),[privateRotation,setPrivateRotation]=useState<"off"|"sequence"|"shuffle">("off");
 const [selectionKey,setSelectionKey]=useState(0);
 const searchSeq=useRef(0);
 const [collection,setCollection]=useState<RadioCollection>(emptyCollection),[tab,setTab]=useState<"search"|"favorites"|"playlists"|"history">("search"),[history,setHistory]=useState<Array<{track:RadioTrack;request_id:string;ended_at_ms:number;requested_by_name:string;reason:string}>>([]);
 const [playlistId,setPlaylistId]=useState(""),[newName,setNewName]=useState(""),[page,setPage]=useState(1),[hasMore,setHasMore]=useState(false);
 const [libraryLoading,setLibraryLoading]=useState(false),[collectionBusy,setCollectionBusy]=useState(false);
 const audioRef=useRef<HTMLAudioElement>(null),latest=useRef<Clocked|null>(null),generation=useRef(0),retry=useRef<{signature:string;key:string}|null>(null);
 const busyRef=useRef(false),roomRef=useRef(room);roomRef.current=room;
 const update=useCallback((snapshot:RadioSnapshot,latency=0)=>{
   if(String(snapshot.room_id)!==roomRef.current)return;
   const prior=latest.current?.snapshot;
   if(prior&&(snapshot.revision<prior.revision||(snapshot.revision===prior.revision&&snapshot.server_time_ms<prior.server_time_ms)))return;
   const next={snapshot,received:performance.now(),latency:Math.min(1500,Math.max(0,latency))};latest.current=next;setState(next);setDisconnected(false);
 },[]);
 const call=useCallback(async(path="",init:RequestInit={})=>{
   const [pathname,...query]=path.split("?");
   const url=(base+pathname).replace(/\/+$/,"")+"/"+(query.length?"?"+query.join("?"):"");
   const res=await fetch(url,{...init,credentials:"same-origin",cache:"no-store",headers:{Authorization:"Bearer "+token,...(init.body?{"Content-Type":"application/json"}:{})},signal:init.signal});
   const body=await res.json().catch(()=>null);
   if(!res.ok){const e=new Error(body?.detail?.message||body?.detail||"电台连接暂不可用");(e as Error&{http?:number}).http=res.status;throw e}
   return body;
 },[base,token]);
 useEffect(()=>{
   const gen=++generation.current, controller=new AbortController();let active=true,timer:ReturnType<typeof setTimeout>;
   latest.current=null;setState(null);setTracks([]);setListOpen(false);setQuery("");setListening(false);setMode("shared");setPrivateTrack(null);setPrivateRotation("off");setCollection(emptyCollection);setHistory([]);setTab("search");setPage(1);setPlaylistId("");setNewName("");setBusy(false);busyRef.current=false;retry.current=null;setError("");setDisconnected(false);
   const audio=audioRef.current;if(audio){audio.pause();audio.removeAttribute("src");audio.load()}
   async function poll(){const start=performance.now();try{
     const snap=await call("",{signal:controller.signal});if(active&&gen===generation.current)update(snap,(performance.now()-start)/2);
   }catch{if(active&&gen===generation.current)setDisconnected(true)}
   finally{if(active)timer=setTimeout(poll,3000)}}
   if(token&&roomId)void poll();
   return()=>{active=false;clearTimeout(timer);controller.abort();audioRef.current?.pause()};
 },[room,token,call,update,roomId]);
 useEffect(()=>{if(radioEvent&&token)update(radioEvent)},[radioEvent,token,update]);
 useEffect(()=>{const timer=setInterval(()=>setTick(t=>t+1),500);return()=>clearInterval(timer)},[]);
 const snap=state?.snapshot,current=snap?.current;
 const pos=Math.min(current?.track.duration_ms||0,(snap?.position_ms||0)+(snap&&!snap.paused&&current&&state&&!disconnected?performance.now()-state.received+state.latency:0));
 const source=safeSource(current?.track.audio_url);
 const effective=!!(mode==="shared"&&listening&&snap?.enabled&&source&&!snap.paused&&!disconnected);
 // User gesture is required before playback. Wall clock is not trusted:
 // server time samples projected onto monotonic performance.now() synchronize.
 function align(audio:HTMLAudioElement,force=false){
   if(audio.readyState>=1&&Number.isFinite(audio.duration)){
      const target=Math.min(Math.max(0,audio.duration-.05),pos/1000);
      if(force||Math.abs(audio.currentTime-target)>.8)audio.currentTime=target;
   }
 }
 useEffect(()=>{
   const audio=audioRef.current;if(!audio)return;
   if(mode!=="shared"||!source||!snap?.enabled||!listening||disconnected){audio.pause();if(audio.hasAttribute("src")){audio.removeAttribute("src");audio.load()}return}
   if(audio.getAttribute("src")!==source){audio.src=source;audio.load()}
   align(audio);
   if(effective){if(audio.paused)void audio.play().catch((e:DOMException)=>{if(e.name!=="AbortError"){setError("暂时无法播放此音频，请确认浏览器允许播放后重试。");setListening(false)}})}
   else audio.pause();
 },[source,snap?.enabled,snap?.paused,snap?.revision,listening,disconnected,effective,tick,mode]);
 useEffect(()=>{if(audioRef.current)audioRef.current.volume=volume},[volume]);
 async function loadTrackList(q=query,p=page){
   setListOpen(true);setListLoading(true);const gen=generation.current,seq=++searchSeq.current;
   try{const result=await call("/tracks?"+new URLSearchParams({q,page:String(p),size:"30"}));if(gen===generation.current&&seq===searchSeq.current){setTracks(Array.isArray(result.tracks)?result.tracks:[]);setHasMore(!!result.has_more)}}
   catch{if(gen===generation.current&&seq===searchSeq.current)setError("曲目列表读取失败，请重试。")}
   finally{if(gen===generation.current&&seq===searchSeq.current)setListLoading(false)}
 }
 useEffect(()=>{if(listOpen&&tab==="search"){const timer=setTimeout(()=>void loadTrackList(query,page),220);return()=>clearTimeout(timer)}},[query,page,tab,listOpen]);
 async function loadCollection(){
   const gen=generation.current;setLibraryLoading(true);
   try{const data=await call("/library");if(gen===generation.current&&Array.isArray(data.favorites))setCollection(data)}
   catch{if(gen===generation.current)setError("收藏和歌单读取失败。")}
   finally{if(gen===generation.current)setLibraryLoading(false)}
 }
 async function loadHistory(){
   const gen=generation.current;setLibraryLoading(true);
   try{const data=await call("/history?limit=50");if(gen===generation.current)setHistory(Array.isArray(data.items)?data.items:[])}
   catch{if(gen===generation.current)setError("播放历史读取失败。")}
   finally{if(gen===generation.current)setLibraryLoading(false)}
 }
 function changeTab(next:typeof tab){setTab(next);setError("");if(next==="history")void loadHistory();else if(next!=="search")void loadCollection()}
 async function saveCollection(favorites:number[],playlists:RadioPlaylist[]){
   if(collectionBusy)return;const gen=generation.current;setCollectionBusy(true);setError("");
   try{const data=await call("/library",{method:"PUT",body:JSON.stringify({revision:collection.revision,favorites,playlists})});if(gen===generation.current)setCollection(data)}
   catch(e){if(gen===generation.current){setError((e as Error).message||"收藏保存失败。");void loadCollection()}}
   finally{if(gen===generation.current)setCollectionBusy(false)}
 }
 function toggleFavorite(track:RadioTrack){const ids=collection.favorites;void saveCollection(ids.includes(track.id)?ids.filter(i=>i!==track.id):[...ids,track.id],collection.playlists)}
 function createPlaylist(){const name=newName.trim();if(!name)return;const id=uuid();void saveCollection(collection.favorites,[...collection.playlists,{id,name,track_ids:[]}]);setPlaylistId(id);setNewName("")}
 function renamePlaylist(){const name=newName.trim();if(!name||!playlistId)return;void saveCollection(collection.favorites,collection.playlists.map(p=>p.id===playlistId?{...p,name}:p));setNewName("")}
 function addToPlaylist(track:RadioTrack){if(!playlistId)return;void saveCollection(collection.favorites,collection.playlists.map(p=>p.id===playlistId?{...p,track_ids:[...new Set([...p.track_ids,track.id])]}:p))}
 function removeFromPlaylist(id:number){void saveCollection(collection.favorites,collection.playlists.map(p=>p.id===playlistId?{...p,track_ids:p.track_ids.filter(i=>i!==id)}:p))}
 function selectTrack(track:RadioTrack){if(!track.playable)return;if(mode==="private"){setPrivateTrack(track);setSelectionKey(k=>k+1);return}void mutate("track:"+track.id,"/requests","POST",{track_id:track.id})}
 function toggleMode(next:"shared"|"private"){if(next===mode)return;setListening(false);audioRef.current?.pause();setMode(next);if(next==="private"){setListOpen(true);void loadTrackList();void loadCollection()}}
 // Revalidate the private source against the currently authorized server
 // list on entry and on every search/list edit, and stop on global disable.
 useEffect(()=>{if(!snap?.enabled&&privateTrack)setPrivateTrack(null)},[snap?.enabled]);
 useEffect(()=>{
   if(mode!=="private"||!privateTrack||!snap?.enabled)return;
   let alive=true;const controller=new AbortController();let timer:ReturnType<typeof setTimeout>;
   const id=privateTrack.id,path=privateTrack.audio_url,duration=privateTrack.duration_ms,lyrics=privateTrack.has_lyrics;
   async function validate(){
     try{
       const data=await call("/tracks?track_id="+id,{signal:controller.signal});
       const fresh=data.tracks?.find((t:RadioTrack)=>t.id===id);
       if(alive&&(!fresh?.playable||fresh.audio_url!==path||fresh.duration_ms!==duration)){setPrivateTrack(null);setError("曲目播放授权已撤销或调整，请重新选择。");return}
       if(alive&&fresh.has_lyrics!==lyrics)setPrivateTrack(fresh);
     }catch{if(alive){setPrivateTrack(null);setError("暂时无法验证播放权限，已停止私人播放。");return}}
     if(alive)timer=setTimeout(validate,5000)
   }
   void validate();
   return()=>{alive=false;clearTimeout(timer);controller.abort()};
 },[mode,privateTrack?.id,privateTrack?.audio_url,privateTrack?.duration_ms,privateTrack?.has_lyrics,snap?.enabled,call]);
 function nextPrivate(){
   const pool=(tab==="playlists"?(collection.playlists.find(p=>p.id===playlistId)?.track_ids||[]).map(id=>collection.tracks.find(t=>t.id===id)).filter((t):t is RadioTrack=>!!t):tab==="favorites"?collection.tracks.filter(t=>collection.favorites.includes(t.id)):tracks).filter(t=>t.playable);
   if(!pool.length)return;
   const currentIndex=pool.findIndex(t=>t.id===privateTrack?.id);
   const alternatives=pool.filter(t=>t.id!==privateTrack?.id);
   const next=privateRotation==="shuffle"&&alternatives.length?alternatives[Math.floor(Math.random()*alternatives.length)]:pool[(currentIndex+1)%pool.length];
   setPrivateTrack(next);setSelectionKey(k=>k+1);
 }
 async function mutate(signature:string,path:string,method:string,body?:Record<string,unknown>){
   if(busyRef.current||!token||!snap?.enabled)return;
   busyRef.current=true;setBusy(true);setError("");const gen=generation.current;
   const key=retry.current?.signature===signature?retry.current.key:uuid();retry.current={signature,key};
   try{const result=await call(path,{method,...(body?{body:JSON.stringify({...body,request_id:key})}:{})});
     if(gen===generation.current){retry.current=null;update(result)}}
   catch(e){if(gen===generation.current){if((e as Error&{http?:number}).http)retry.current=null;setError((e as Error).message||"操作失败，重试不会重复点歌。")}}
   finally{if(gen===generation.current){busyRef.current=false;setBusy(false)}}
 }
 function toggleListen(){
   if(listening){setListening(false);audioRef.current?.pause();return}
   if(!source||!audioRef.current)return;
   const audio=audioRef.current;
   // Call play within this gesture; no automatic playback upon initial page load.
   audio.src=source;align(audio,true);
   setError("");setListening(true);
   if(!snap?.paused)void audio.play().catch((e:DOMException)=>{if(e.name!=="AbortError"){setListening(false);setError("浏览器阻止播放，请重试。")}});
 }
 const selectedPlaylist=collection.playlists.find(p=>p.id===playlistId);
 const displayed=(tab==="favorites"?collection.tracks.filter(t=>collection.favorites.includes(t.id)):tab==="playlists"?(selectedPlaylist?.track_ids||[]).map(id=>collection.tracks.find(t=>t.id===id)).filter((t):t is RadioTrack=>!!t):tab==="history"?history.map(x=>x.track):tracks).filter(t=>tab!=="search"||(t.title+" "+t.artist+" "+(t.album||"")).toLocaleLowerCase().includes(query.toLocaleLowerCase())).slice(0,150);
 const hasPlayable=displayed.some(t=>t.playable);
 return <section className="chat-radio" aria-label="房间同步电台">
   <header className="chat-radio-head"><div className="chat-radio-symbol"><Icon name="headphones"/></div><div><strong>房间电台</strong><small>{disconnected?"正在重连":snap?.enabled?"全房间同步":"同步点歌"}</small></div><span className={"chat-radio-dot"+(snap?.enabled&&!disconnected?" on":"")}/></header>
   <div className="chat-radio-mode" role="group" aria-label="播放模式"><button type="button" aria-pressed={mode==="shared"} onClick={()=>toggleMode("shared")}>房间共听</button><button type="button" aria-pressed={mode==="private"} onClick={()=>toggleMode("private")}>私人聆听</button></div>
   {mode==="private"?<><PrivateRadio call={call} track={privateTrack} onNext={nextPrivate} rotation={privateRotation} enabled={!!snap?.enabled&&!disconnected} selectionKey={selectionKey}/><label className="chat-radio-rotation">私人循环<select value={privateRotation} onChange={e=>setPrivateRotation(e.target.value as typeof privateRotation)}><option value="off">单次播放</option><option value="sequence">顺序轮播</option><option value="shuffle">随机播放</option></select></label></>:<>
   <div className="chat-radio-now">
     <div className={"chat-radio-disc"+(effective?" spinning":"")}><Icon name="music"/></div>
     <div className="chat-radio-now-text"><strong>{current?.track.title??(!token?"登录聊天室后收听":disconnected?"等待连接":snap&&!snap.enabled?"电台尚未开启":"等待下一首")}</strong><small>{current?.track.artist??(snap?.enabled?(snap.available_tracks===0?"暂无授权曲目，打开点歌查看收藏来源":"点歌后，全房间一起听"):"站点授权曲目开放后可收听")}</small></div>
   </div>
   <RadioLyric call={call} track={current?.track} position={pos}/>
   <div className="chat-radio-progress" role="progressbar" aria-label="播放进度" aria-valuemin={0} aria-valuemax={current?.track.duration_ms||1} aria-valuenow={Math.round(pos)}><span style={{width:((current?.track.duration_ms?pos/current.track.duration_ms:0)*100)+"%"}}/></div>
   <div className="chat-radio-time"><span>{format(pos)}</span><span>{format(current?.track.duration_ms||0)}</span></div>
   <div className="chat-radio-controls"><button type="button" onClick={toggleListen} disabled={!current||!source||!snap?.enabled||disconnected}><Icon name={listening?"pause":"play"}/>{listening?"停止收听":"收听"}</button><label className="chat-radio-volume"><span>音量</span><input aria-label="本机音量" type="range" min="0" max="1" step=".05" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label></div>
   {canControl&&<div className="chat-radio-admin"><button type="button" disabled={busy||!current||!snap?.enabled} onClick={()=>void mutate("control:"+(snap?.paused?"resume":"pause"),"/control","POST",{action:snap?.paused?"resume":"pause"})}><Icon name={snap?.paused?"play":"pause"}/>{snap?.paused?"全房恢复":"全房暂停"}</button><button type="button" disabled={busy||!current||!snap?.enabled} onClick={()=>void mutate("control:skip","/control","POST",{action:"skip"})}><Icon name="skip"/>切歌</button></div>}
   {canControl&&<label className="chat-radio-rotation">房间空闲时<select value={snap?.rotation_mode||"off"} disabled={busy||!snap?.enabled} onChange={e=>void mutate("rotation:"+e.target.value,"/control","POST",{action:"rotation-"+e.target.value})}><option value="off">只播放点歌队列</option><option value="sequence">顺序轮播</option><option value="shuffle">随机轮播</option></select></label>}
   </>}
   {error&&<div className="chat-radio-error" role="status">{error}</div>}
   <div className="chat-radio-queue-title"><strong><Icon name="queue"/>待播队列 <span>{snap?.queue.length||0}</span></strong><button type="button" disabled={!token||disconnected} aria-expanded={listOpen} onClick={()=>{if(listOpen)setListOpen(false);else{setTab("search");void loadTrackList();void loadCollection()}}}>{listOpen?"收起":mode==="private"?"选曲 ＋":"点歌 ＋"}</button></div>
   {snap?.queue.length?<ol className="chat-radio-queue">{snap.queue.map((entry,i)=><li key={entry.request_id}><span>{i+1}</span><div><strong>{entry.track.title}</strong><small>{entry.requested_by_name}</small></div><button type="button" disabled={busy||!snap?.enabled||disconnected} aria-pressed={!!identityId&&entry.votes?.includes(identityId)} aria-label={(canControl?"播放 ":entry.votes?.includes(identityId||"")?"撤票 ":"投票 ")+entry.track.title} onClick={()=>void mutate("vote:"+entry.request_id+":"+(!entry.votes?.includes(identityId||"")),"/requests/"+entry.request_id+"/vote","POST",{vote:canControl||!entry.votes?.includes(identityId||"")})}>{canControl?"播放":(entry.votes?.length||0)+"/2"}</button>{entry.requested_by===identityId&&<button type="button" disabled={busy} aria-label={"取消 "+entry.track.title} onClick={()=>void mutate("cancel:"+entry.request_id,"/requests/"+encodeURIComponent(entry.request_id),"DELETE")}>取消</button>}</li>)}</ol>:<p className="chat-radio-empty">还没有等待播放的曲目。</p>}
   {listOpen&&<div className="chat-radio-library">
   <div className="chat-radio-tabs" role="group" aria-label="电台曲库"><button type="button" aria-pressed={tab==="search"} onClick={()=>changeTab("search")}>曲库</button><button type="button" aria-pressed={tab==="favorites"} onClick={()=>changeTab("favorites")}>收藏</button><button type="button" aria-pressed={tab==="playlists"} onClick={()=>changeTab("playlists")}>歌单</button><button type="button" aria-pressed={tab==="history"} onClick={()=>changeTab("history")}>历史</button></div>
   {tab==="search"&&<label><span>查找站点曲目</span><input placeholder="歌曲、歌手或专辑" value={query} maxLength={100} onChange={e=>{setPage(1);setQuery(e.target.value)}}/></label>}
   {tab==="playlists"&&<><div className="chat-radio-playlist-create"><input aria-label="新歌单名称" placeholder="新歌单名称" value={newName} maxLength={60} onChange={e=>setNewName(e.target.value)}/><button type="button" disabled={!newName.trim()||collectionBusy||collection.playlists.length>=12} onClick={createPlaylist}>新建</button>{selectedPlaylist&&<button type="button" disabled={!newName.trim()||collectionBusy} onClick={renamePlaylist}>改名</button>}</div><div className="chat-radio-playlist-create"><select aria-label="选择歌单" value={playlistId} onChange={e=>setPlaylistId(e.target.value)}><option value="">请选择歌单</option>{collection.playlists.map(p=><option key={p.id} value={p.id}>{p.name} ({p.track_ids.length})</option>)}</select>{selectedPlaylist&&<button type="button" disabled={collectionBusy} onClick={()=>{void saveCollection(collection.favorites,collection.playlists.filter(p=>p.id!==playlistId));setPlaylistId("")}}>删除</button>}</div><small>从曲库选择曲目，添加至当前歌单。</small></>}
   {tab==="search"&&listLoading||tab!=="search"&&libraryLoading?<p className="chat-radio-empty">读取中…</p>:<>
   {tab==="search"&&!hasPlayable&&<p className="chat-radio-empty">没有匹配的授权可播曲目。音乐收藏仅展示来源，不直接加载第三方音源。</p>}
   {!displayed.length&&tab!=="search"&&<p className="chat-radio-empty">{tab==="history"?"暂时没有播放历史。":tab==="favorites"?"还没有收藏曲目。":"当前歌单为空。"}</p>}
   {displayed.map((track,i)=><div className="chat-radio-track" key={tab==="history"?history[i]?.request_id||i:track.id}><div><strong>{track.title}</strong><small>{track.artist} · {track.source_label}</small>{tab==="history"&&history[i]&&<small>{new Date(history[i].ended_at_ms).toLocaleString()} · {history[i].requested_by_name}</small>}</div><div className="chat-radio-track-actions"><button type="button" aria-label={mode==="private"?"私人播放 "+track.title:"点歌 "+track.title} disabled={!track.playable||busy||!snap?.enabled} onClick={()=>selectTrack(track)}>{track.playable?mode==="private"?"播放":"＋":"仅来源"}</button><button type="button" aria-label={(collection.favorites.includes(track.id)?"取消收藏 ":"收藏 ")+track.title} disabled={collectionBusy} aria-pressed={collection.favorites.includes(track.id)} onClick={()=>toggleFavorite(track)}>{collection.favorites.includes(track.id)?"♥":"♡"}</button>{tab==="playlists"?<button type="button" disabled={collectionBusy} onClick={()=>removeFromPlaylist(track.id)}>移除</button>:selectedPlaylist&&<button type="button" disabled={collectionBusy||selectedPlaylist.track_ids.includes(track.id)} onClick={()=>addToPlaylist(track)}>入歌单</button>}</div></div>)}
   {tab==="search"&&(page>1||hasMore)&&<div className="chat-radio-pagination"><button type="button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>上一页</button><span>第 {page} 页</span><button type="button" disabled={!hasMore} onClick={()=>setPage(p=>p+1)}>下一页</button></div>}
   </>}</div>}
   <audio ref={audioRef} preload="none" hidden onLoadedMetadata={()=>{if(audioRef.current)align(audioRef.current,true)}} onError={()=>{if(listening){setListening(false);setError("该授权媒体暂时不可用，请稍后重试。")}}}/>
 </section>;
}








