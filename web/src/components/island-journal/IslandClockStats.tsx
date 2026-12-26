import React, { useEffect, useState } from "react";
import { Card, Tag } from "animal-island-ui";
import { IslandIcon, type IslandIconName } from "./IslandIcon";
import type { IslandSiteStats } from "./types";
import type { IslandClockStyle } from "@utils/appearance";
import type { IslandLanguage } from "./island-locale";
import "./island-clock-stats.css";

type Translate = (text: string) => string;
const previewDate = new Date(2026, 11, 26, 14, 30, 15);
const pad = (value: number) => String(value).padStart(2, "0");

export function IslandClockWidget({ title, t, language, style = "digital", isPreview = false }: {
 title?: string; t: Translate; language: IslandLanguage; style?: IslandClockStyle; isPreview?: boolean;
}) {
 const [current, setCurrent] = useState<Date | null>(isPreview ? previewDate : null);
 useEffect(() => {
   if (isPreview) return;
   const tick = () => setCurrent(new Date());
   tick();
   const timer = window.setInterval(tick, 1000);
   return () => window.clearInterval(timer);
 }, [isPreview]);
 const now = current || previewDate;
 const hr = now.getHours(), min = now.getMinutes(), sec = now.getSeconds();
 const hh = current ? pad(hr) : "--", mm = current ? pad(min) : "--", ss = current ? pad(sec) : "--";
 const weekday = new Intl.DateTimeFormat(language, { weekday: "long" }).format(now);
 const date = new Intl.DateTimeFormat(language, { month: "short", day: "numeric" }).format(now);
 const dayStamp = current ? [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join("-") : undefined;
 const daytime = hr >= 6 && hr < 18;
 const dateText = <time dateTime={dayStamp}>{current ? date : "—"}</time>;
 const dayText = <span>{current ? weekday : "—"}</span>;
 const titleText = title || t("岛屿时刻");
 const design = {
  digital: {pattern:"app-teal",icon:daytime?"sun":"moon",badge:"LIVE",color:"app-teal"},
  analog: {pattern:"app-yellow",icon:"compass",badge:"24H",color:"app-yellow"},
  flip: {pattern:"app-orange",icon:"send",badge:"MAIL",color:"app-orange"},
  lcd: {pattern:"purple",icon:"notebook",badge:"LCD",color:"purple"},
 } as const;
 const theme = design[style] || design.digital;
 return <Card pattern={theme.pattern} className={"ij-widget-card ij-clock-widget ij-clock-widget--"+style} data-clock-day={daytime?"day":"night"}>
   <div className="ij-widget-head ij-clock-heading" style={{ marginBottom: 8 }}>
     <span className="ij-widget-head-title"><IslandIcon name={theme.icon} size={18}/><span title={titleText}>{titleText}</span></span>
     <Tag size="small" variant="soft" color={theme.color}>{theme.badge}</Tag>
   </div>
   <div className={"ij-clock-body ij-clock-body--"+style} data-island-clock-style={style} role="timer" aria-label={hh+":"+mm+":"+ss} aria-live="off">
     {style === "analog" ? <>
       <div className="ij-clock-harbor-hanger" aria-hidden="true"><span/><i/></div>
       <svg className="ij-clock-dial" viewBox="0 0 160 160" aria-hidden="true">
         <circle className="ij-clock-rim" cx="80" cy="80" r="76"/>
         <circle className="ij-clock-face" cx="80" cy="80" r="68"/>
         <circle className="ij-clock-inner-ring" cx="80" cy="80" r="61"/>
         {Array.from({length:60},(_,i)=><line key={i} x1="80" y1="17" x2="80" y2={i%5===0?24:20} transform={'rotate('+i*6+' 80 80)'} className={i%5===0?"ij-clock-hour-tick":"ij-clock-minute-tick"}/>)}
         {Array.from({length:12},(_,i)=>{const n=i+1,angle=n*Math.PI/6;return <text key={n} x={80+48*Math.sin(angle)} y={80-48*Math.cos(angle)} className="ij-clock-number">{n}</text>})}
         <line className="ij-clock-hand-hour" x1="80" y1="87" x2="80" y2="48" transform={'rotate('+((hr%12)*30+min/2)+' 80 80)'}/>
         <line className="ij-clock-hand-minute" x1="80" y1="90" x2="80" y2="36" transform={'rotate('+((min+sec/60)*6)+' 80 80)'}/>
         <line className="ij-clock-hand-second" x1="80" y1="94" x2="80" y2="24" transform={'rotate('+sec*6+' 80 80)'}/>
         <circle cx="80" cy="80" r="5" className="ij-clock-pin"/>
       </svg>
       <div className="ij-clock-harbor-plaque">
        <span className="ij-clock-analog-time">{hh}:{mm}</span>
        <div className="ij-clock-date">{dateText}{dayText}</div>
       </div>
     </> : style === "flip" ? <>
       <div className="ij-clock-mail-top" aria-hidden="true"><span className="ij-clock-mail-stamp"><IslandIcon name="sailboat" size={24}/></span><span className="ij-clock-mail-lines"><i/><i/><i/></span><span className="ij-clock-mail-postmark">ISLAND<br/>POST</span></div>
       <div className="ij-clock-flip-time"><span>{hh}</span><i>:</i><span>{mm}</span></div>
       <div className="ij-clock-mail-ticket"><IslandIcon name="calendar" size={18}/><div className="ij-clock-date">{dateText}{dayText}</div><img src="/images/island-stickers/writing-book.webp" alt="" aria-hidden="true" loading="lazy" decoding="async"/></div>
     </> : style === "lcd" ? <>
       <div className="ij-clock-binder-rings" aria-hidden="true">{Array.from({length:4},(_,i)=><i key={i}/>)}</div>
       <div className="ij-clock-lcd-device">
         <div className="ij-clock-lcd-screen"><div className="ij-clock-lcd-label"><IslandIcon name={daytime?"sun":"moon"} size={17}/><span>{hr<12?"AM":"PM"}</span></div><strong>{hh}:{mm}</strong><small>{ss}</small></div>
         <div className="ij-clock-lcd-device-foot" aria-hidden="true"><span/><span/><span/><span className="ij-clock-lcd-screw"/></div>
       </div>
       <div className="ij-clock-binder-note"><div className="ij-clock-date">{dateText}{dayText}</div><img src="/images/island-stickers/coffee-welcome.webp" alt="" aria-hidden="true" loading="lazy" decoding="async"/></div>
     </> : <>
       <div className="ij-clock-sun-scene" aria-hidden="true"><span className="ij-clock-day-icon"><IslandIcon name={daytime?"sun":"moon"} size={35}/></span><i className="ij-clock-sun-cloud"/><i className="ij-clock-sun-land"/><img src={daytime?"/images/island-stickers/voyage-balloon.webp":"/images/island-stickers/night-star.webp"} alt="" loading="lazy" decoding="async"/></div>
       <div className="ij-clock-sun-readout"><div className="ij-clock-digital-time">{hh}<span>:</span>{mm}</div><small>{hr<12?"AM":"PM"}</small></div>
       <div className="ij-clock-date ij-clock-sun-calendar"><IslandIcon name="calendar" size={16}/>{dateText}{dayText}</div>
     </>}
   </div>
 </Card>;
}

export function IslandStatsWidget({ title, t, language, stats }: { title?: string; t:Translate; language:IslandLanguage; stats:IslandSiteStats }) {
 const fmt = new Intl.NumberFormat(language);
 const compact = new Intl.NumberFormat(language, { notation:"compact", maximumFractionDigits:1 });
 const entries: { key:string; value:number; label:string; icon:IslandIconName; href:string; accent:string }[] = [
   {key:"posts",value:stats.posts,label:"公开文章",icon:"book",href:"/archive/",accent:"mint"},
   {key:"days",value:stats.days,label:"航行天数",icon:"sailboat",href:"/dashboard/",accent:"blue"},
   {key:"words",value:stats.words,label:"累计字数",icon:"feather",href:"/dashboard/",accent:"amber"},
   {key:"tags",value:stats.tags,label:"手账标签",icon:"tags",href:"/tags/",accent:"rose"}
 ];
 return <Card pattern="app-yellow" className="ij-widget-card ij-journal-stats">
   <div className="ij-widget-head">
     <span className="ij-widget-head-title"><IslandIcon name="sunflower" size={18}/><span>{title||t("海岛日志统计")}</span></span>
     <a href="/dashboard/" className="ij-journal-stats-link">{t("仪表盘")} <span aria-hidden="true">›</span></a>
   </div>
   <div className="ij-journal-stats-grid">
     {entries.map(e=><a key={e.key} href={e.href} className={"ij-journal-metric ij-journal-metric--"+e.accent} aria-label={t(e.label)+": "+fmt.format(e.value)} title={t(e.label)+": "+fmt.format(e.value)}>
       <span className="ij-journal-metric-icon"><IslandIcon name={e.icon} size={22}/></span>
       <strong>{e.value>=10000?compact.format(e.value):fmt.format(e.value)}</strong>
       <span className="ij-journal-metric-label">{t(e.label)}</span>
     </a>)}
   </div>
 </Card>;
}