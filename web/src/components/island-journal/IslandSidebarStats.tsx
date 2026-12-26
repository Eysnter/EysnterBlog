import React, { useState } from "react";
import { IslandIcon } from "./IslandIcon";
import type { IslandRankRow } from "./types";
import { SIDE_BRAND_PATHS } from "./island-side-brand-paths";

type Kind = "sources" | "browsers" | "devices";
const tones = ["#6d9e91", "#d7a45a", "#9c91c6", "#ce8991", "#7b9ec5", "#a4a16b"];
const brands: Record<string, [keyof typeof SIDE_BRAND_PATHS, string]> = {
  chrome: ["googlechrome","#538d71"], edge: ["microsoftedge","#418c9f"],
  safari: ["safari","#558ab7"], firefox: ["firefox","#c37b48"], opera: ["opera","#bd6276"],
  brave: ["brave","#c37b48"], vivaldi: ["vivaldi","#bd6276"],
  github: ["github","#69627b"], google: ["google","#588c70"], bilibili: ["bilibili","#c4768c"],
  baidu: ["baidu","#647bc4"], duckduckgo: ["duckduckgo","#c37b48"], youtube: ["youtube","#bd6276"],
  wechat: ["wechat","#538d71"],
};
function brandFor(name: string, kind: Kind) {
  const value = name.toLowerCase();
  const key = kind === "browsers"
    ? Object.keys(brands).slice(0, 7).find(k => value.includes(k))
    : Object.keys(brands).slice(7).find(k => new RegExp("(^|[./\\s])"+k+"([./\\s]|$)").test(value));
  return key ? brands[key] : undefined;
}
const deviceLabels: Record<string, string> = {desktop:"电脑",mobile:"手机",tablet:"平板",laptop:"笔记本",tv:"电视",unknown:"未知设备"};
const deviceName = (name: string) => deviceLabels[name.toLowerCase()] || name;
const number = (n: number) => n.toLocaleString("zh-CN");
const percent = (n: number, t: number) => (Math.round(n / Math.max(1,t) * 1000) / 10).toLocaleString("zh-CN",{maximumFractionDigits:1});

function DeviceDrawing({ name }: { name: string }) {
  const kind = name.toLowerCase();
  return <svg viewBox="0 0 48 42" fill="none" aria-hidden="true" className="ij-side-stats-device-art" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {kind === "desktop" || kind === "laptop" ? <><rect x="5" y="5" width="38" height="25" rx="4" fill="var(--ij-paper)"/><rect x="9" y="9" width="30" height="17" rx="2" fill="var(--ij-side-tint)"/><path d="M18 34h12m-6-4v4m-10 3h20"/><path d="M13 21l6-5 5 4 6-7" strokeDasharray="2 2"/></>
    : kind === "mobile" ? <><rect x="14" y="3" width="20" height="36" rx="4" fill="var(--ij-paper)"/><rect x="17" y="8" width="14" height="25" rx="2" fill="var(--ij-side-tint)"/><path d="M21 6h6m-4 30h2"/></>
    : kind === "tablet" ? <><rect x="7" y="4" width="34" height="34" rx="5" fill="var(--ij-paper)"/><rect x="11" y="8" width="26" height="25" rx="2" fill="var(--ij-side-tint)"/><path d="M22 35h4m-11-9 6-5 5 5 6-9" strokeDasharray="2 2"/></>
    : <><rect x="8" y="7" width="32" height="28" rx="5" fill="var(--ij-paper)"/><path d="M18 16c0-7 13-7 13 0 0 4-7 5-7 9m0 4h.1"/></>}
  </svg>;
}

function EntryIcon({ name, kind }: { name: string; kind: Kind }) {
  if (kind === "devices") return <DeviceDrawing name={name}/>;
  const brand = brandFor(name,kind);
  if (brand) return <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="ij-side-stats-brand" style={{color:brand[1]}}><path d={SIDE_BRAND_PATHS[brand[0]]}/></svg>;
  return <IslandIcon name={kind === "browsers" ? "compass" : /direct|直接/i.test(name) ? "home" : "globe"} size={28}/>;
}

export function IslandSidebarStats({kind, rows, limit=5, isPreview=false}: {kind:Kind;rows:IslandRankRow[];limit?:number;isPreview?:boolean}) {
  const [hover,setHover]=useState<string|null>(null);
  const [locked,setLocked]=useState<string|null>(null);
  const all=rows.filter(r=>Number.isFinite(r.count)&&r.count>0);
  const items=all.slice(0,Math.max(1,limit));
  const total=all.reduce((sum,row)=>sum+row.count,0);
  const omitted=total-items.reduce((sum,row)=>sum+row.count,0);
  const active=items.find(r=>r.name===(hover??locked));
  const label=(r:IslandRankRow)=>kind==="devices"?deviceName(r.name):r.name;
  const propsFor=(r:IslandRankRow)=>({
    type:"button" as const,
    "aria-pressed":locked===r.name,
    "aria-label":label(r)+"，"+number(r.count)+" 次访问，占 "+percent(r.count,total)+"%",
    onMouseEnter:()=>setHover(r.name),onMouseLeave:()=>setHover(null),
    onFocus:()=>setHover(r.name),onBlur:()=>setHover(null),
    onClick:()=>{if(!isPreview)setLocked(old=>old===r.name?null:r.name)},
  });
  const shade=(idx:number)=>tones[idx%tones.length];
  const variables=(idx:number)=>({"--ij-side-tone":shade(idx),"--ij-side-tint":"color-mix(in srgb, "+shade(idx)+" 19%, var(--ij-paper))"} as React.CSSProperties);
  if(!items.length)return null;
  let offset=0;
  return <div className={`ij-side-stats ij-side-stats--${kind}`} data-island-side-stats={kind}>
    {kind==="sources" ? <>
      <div className="ij-side-postmark"><span><IslandIcon name="send" size={20}/> 来访邮路</span><span><strong>{number(total)}</strong> 次记录</span></div>
      <div className="ij-side-letter-list">
        {items.map((r,i)=><button key={r.name+i} {...propsFor(r)} className="ij-side-letter" style={variables(i)}>
          <span className="ij-side-postage"><EntryIcon name={r.name} kind={kind}/></span>
          <span className="ij-side-letter-main"><span className="ij-side-line"><strong>{r.name}</strong><b>{percent(r.count,total)}%</b></span>
            <span className="ij-side-letter-meter"><i style={{width:r.count/total*100+"%"}}/></span>
            <small>{number(r.count)} 次</small></span>
        </button>)}
      </div>
    </> : kind==="browsers" ? <>
      <div className="ij-side-stamp-caption"><span>浏览器邮票册</span><span>{all.length} 种浏览器</span></div>
      <div className="ij-side-stamp-grid">
        {items.map((r,i)=><button key={r.name+i} {...propsFor(r)} className="ij-side-stamp" style={variables(i)}>
          <span className="ij-side-stamp-top"><EntryIcon name={r.name} kind={kind}/><b>{percent(r.count,total)}<small>%</small></b></span>
          <strong className="ij-side-stamp-name">{r.name}</strong><small className="ij-side-stamp-count">{number(r.count)} 次</small>
        </button>)}
      </div>
      <div className="ij-side-stamp-footer"><span>合计</span><strong>{number(total)} 次</strong></div>
    </> : <>
      <div className="ij-side-device-orbit">
        <svg viewBox="0 0 144 144" className="ij-side-device-ring" aria-hidden="true">
          <circle cx="72" cy="72" r="57" fill="none" stroke="var(--ij-border)" strokeWidth="14"/>
          {items.map((r,i)=>{const span=r.count/total*100;const start=offset;offset+=span;return <circle key={r.name+i} cx="72" cy="72" r="57" fill="none" pathLength={100} stroke={shade(i)} strokeWidth={active?.name===r.name?18:14} strokeDasharray={Math.max(0,span-(all.length>1?Math.min(1.2,span/3):0))+" 100"} strokeDashoffset={-start} transform="rotate(-90 72 72)" opacity={active&&active.name!==r.name?0.45:1}/>;})}
        </svg>
        <div className="ij-side-device-total" aria-live="polite"><strong>{number(active?.count??total)}</strong><span>{active?label(active):"设备访问合计"}</span>{active&&<small>{percent(active.count,total)}%</small>}</div>
      </div>
      <div className="ij-side-device-list">
        {items.map((r,i)=><button key={r.name+i} {...propsFor(r)} className="ij-side-device" style={variables(i)}><EntryIcon name={r.name} kind={kind}/><strong>{label(r)}</strong><b>{percent(r.count,total)}%</b><small>{number(r.count)} 次</small></button>)}
      </div>
    </>}
    {omitted>0&&<div className="ij-side-stats-other">其余 {number(omitted)} 次 · {percent(omitted,total)}%</div>}
  </div>;
}

