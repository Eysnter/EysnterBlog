import React,{useEffect,useRef,useState} from "react";
import {readIslandDisplayPrefs,type IslandDisplayPrefs} from "./island-display-prefs";
import {ISLAND_INTRO_SEEN,ISLAND_INTRO_PREVIEW,type IslandIntroOptions} from "./island-intro-options";
import "./island-portfolio-intro.css";
import {translateIsland,useIslandLanguage} from "./island-locale";

type Phase="idle"|"preparing"|"playing"|"finishing"|"complete";
type Scene={character: string; characterId:string; top:string; topId:string; bottom:string;bottomId:string};
interface Props {options:IslandIntroOptions; defaults:IslandDisplayPrefs; initialPrefs:IslandDisplayPrefs;initialHome:boolean}
/** Dedicated full-screen shutter overlay. Reference art is only provided in the private local pack. */
export function IslandPortfolioIntro({options,defaults,initialPrefs,initialHome}:Props){
 const language=useIslandLanguage(initialPrefs.language||"zh-CN");
 const t=(key:string)=>translateIsland(key,language);
 const [phase,setPhase]=useState<Phase>("idle"), [scene,setScene]=useState<Scene|null>(null);
 const phaseRef=useRef<Phase>("idle"), skipRef=useRef<HTMLButtonElement>(null), cancelRef=useRef<()=>void>(()=>{});
 const set=(value:Phase)=>{phaseRef.current=value;setPhase(value)};
 useEffect(()=>{
  const root=document.documentElement,body=document.body;
  let token=0,activeTimer=0,finishTimer=0,wasHome=false,seenMemory=false;
  let shell:HTMLElement|null=null,priorInert=false,priorFocus:HTMLElement|null=null,locked=false;
  const reduced=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const onHome=()=>root.dataset.siteTheme==="island-journal"&&!root.hasAttribute("data-appearance-preview")&& /^\/(?:1\/?)?$/.test(location.pathname);
  const seen=()=>{try{return seenMemory||sessionStorage.getItem(ISLAND_INTRO_SEEN)==="1"}catch{return seenMemory}};
  const markSeen=()=>{seenMemory=true;try{sessionStorage.setItem(ISLAND_INTRO_SEEN,"1")}catch{}};
  const unlock=()=>{
   root.classList.remove("ij-intro-boot","ij-portfolio-intro-active");body.classList.remove("ij-portfolio-intro-active");
   if(locked){if(shell)shell.inert=priorInert;const focus=priorFocus;locked=false;shell=null;priorFocus=null;if(focus?.isConnected)focus.focus({preventScroll:true});}
  };
  const lock=(preview:boolean)=>{
   if(!locked){locked=true;shell=document.getElementById("island-swup-shell");priorInert=shell?.inert??false;if(shell)shell.inert=true;if(preview&&document.activeElement instanceof HTMLElement)priorFocus=document.activeElement;}
   root.classList.add("ij-portfolio-intro-active");body.classList.add("ij-portfolio-intro-active");
   root.classList.remove("ij-intro-boot");
   requestAnimationFrame(()=>skipRef.current?.focus({preventScroll:true}));
  };
  const clear=()=>{clearTimeout(activeTimer);clearTimeout(finishTimer);activeTimer=finishTimer=0};
  const cancel=()=>{token++;clear();set("complete");unlock()};
  cancelRef.current=cancel;
  const select=(p:IslandDisplayPrefs):Scene=>{
   const c=options.characters.find(x=>x.id===p.introCharacter)||options.characters[2]||options.characters[0];
   const mobile=matchMedia("(max-width:779px)").matches;
   const top=options.top.find(x=>x.id===p.introTop)||options.top[0], bottom=options.bottom.find(x=>x.id===p.introBottom)||options.bottom[0];
   return {character:c.src,characterId:c.id,top:mobile?options.mobileTop.src:top.src,topId:top.id,bottom:mobile?options.mobileBottom.src:bottom.src,bottomId:bottom.id};
  };
  const preload=(src:string)=>new Promise<void>((resolve)=>{
   const image=new Image();image.decoding="async";image.onload=()=>{void image.decode().catch(()=>{}).finally(resolve)};image.onerror=()=>resolve();image.src=src;
  });
  const play=async(force=false)=>{
   const prefs=readIslandDisplayPrefs(defaults);
   if(!onHome()||prefs.entrance===false||(!force&&(seen()||reduced()))){if(phaseRef.current==="idle")cancel();else root.classList.remove("ij-intro-boot");return;}
   clear();const own=++token;if(!force)markSeen();const selected=select(prefs);setScene(selected);set("preparing");lock(force);
   await Promise.race([Promise.all([preload(selected.character),preload(selected.top),preload(selected.bottom)]),new Promise(resolve=>window.setTimeout(resolve,1800))]);
   if(own!==token||!onHome()){if(own===token)cancel();return;}
   requestAnimationFrame(()=>{if(own!==token)return;set("playing");activeTimer=window.setTimeout(()=>{
    if(own!==token)return;set("finishing");finishTimer=window.setTimeout(()=>{if(own===token){set("complete");unlock();window.dispatchEvent(new CustomEvent("island-portfolio-intro-complete"));}},reduced()?180:1150);
   },reduced()?1500:4275);});
  };
  const sync=()=>{const home=onHome();if(!home){if(wasHome||locked)cancel();wasHome=false;return}if(!wasHome){wasHome=true;void play(false)}};
  const settings=()=>{if(readIslandDisplayPrefs(defaults).entrance===false){cancel();}};
  const preview=()=>{if(onHome()){wasHome=true;void play(true);}};
  const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape"&&locked){event.preventDefault();event.stopImmediatePropagation();cancel()}};
  const schedule=()=>requestAnimationFrame(sync);
  window.addEventListener(ISLAND_INTRO_PREVIEW,preview);
  window.addEventListener("island-display-change",settings);
  document.addEventListener("astro:page-load",schedule);
  document.addEventListener("swup:page:view",schedule);
  document.addEventListener("swup:content:replace",schedule);
  document.addEventListener("swup:visit:start",cancel);
  window.addEventListener("pagehide",cancel);window.addEventListener("pageshow",schedule);
  window.addEventListener("keydown",onKey,true);
  sync();
  return ()=>{token++;clear();unlock();window.removeEventListener(ISLAND_INTRO_PREVIEW,preview);window.removeEventListener("island-display-change",settings);document.removeEventListener("astro:page-load",schedule);document.removeEventListener("swup:page:view",schedule);document.removeEventListener("swup:content:replace",schedule);document.removeEventListener("swup:visit:start",cancel);window.removeEventListener("pagehide",cancel);window.removeEventListener("pageshow",schedule);window.removeEventListener("keydown",onKey,true);};
 },[defaults,options]);
 const active=phase==="preparing"||phase==="playing"||phase==="finishing";
 const classes=["ij-portfolio-intro",phase==="idle"&&initialHome&&initialPrefs.entrance!==false?"ij-portfolio-intro--boot":"",phase==="idle"?"":"is-"+phase].filter(Boolean).join(" ");
 return <section id="island-portfolio-intro" className={classes} aria-hidden={!active} role={active?"dialog":undefined} aria-label={t("首页开屏动画")}>
  <div className="ij-portfolio-intro__backdrop"/>
  <div className="ij-portfolio-intro__scenes">
   <img className="ij-portfolio-intro__scene ij-portfolio-intro__scene--top" src={scene?.top} data-banner-id={scene?.topId} alt="" decoding="async" fetchPriority="high"/>
   <img className="ij-portfolio-intro__scene ij-portfolio-intro__scene--bottom" src={scene?.bottom} data-banner-id={scene?.bottomId} alt="" decoding="async" fetchPriority="high"/>
  </div>
  <div className="ij-portfolio-intro__band"><div className="ij-portfolio-intro__title" aria-hidden="true"><span className="ij-portfolio-intro__word ij-portfolio-intro__word--left">海岛</span><span className="ij-portfolio-intro__word ij-portfolio-intro__word--right">手账</span></div></div>
  <img className="ij-portfolio-intro__character" src={scene?.character} data-character-id={scene?.characterId} alt="" decoding="async" fetchPriority="high"/>
  <div className="ij-portfolio-intro__vignette"/>
  {active&&<button ref={skipRef} className="ij-portfolio-intro__skip" type="button" onClick={()=>cancelRef.current()}>{t("跳过 · Esc")}</button>}
 </section>
}
