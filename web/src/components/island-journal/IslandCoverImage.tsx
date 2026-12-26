import React from "react";
import { IslandIcon, type IslandIconName } from "./IslandIcon";

export function IslandCoverImage({src,alt="",icon="albums",label="封面暂不可用",fallbackClassName=""}: {src?:string;alt?:string;icon?:IslandIconName;label?:string;fallbackClassName?:string}) {
 return <>
  <span className={"ij-cover-fallback "+fallbackClassName} aria-hidden={Boolean(src)}><IslandIcon name={icon} size={30}/><span>{label}</span></span>
  {src&&<img key={src} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" ref={img=>{if(img?.complete&&!img.naturalWidth)img.hidden=true;}} onLoad={event=>{event.currentTarget.hidden=false;}} onError={event=>{event.currentTarget.hidden=true;}}/>}
 </>;
}
