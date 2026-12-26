import { resolveScheme } from "@utils/mc-utils";
import type { McStyle } from "@utils/mc-types";
import type { IslandColorStyle } from "@utils/appearance";
/** Reuse the exact M3 color engine, but map roles to native Island paper tokens.
    Default native mode deliberately emits no palette override. */
const roles={page:"surface",paper:"surfaceContainerLowest",warm:"surfaceContainerLow",deep:"surfaceContainerHigh",ink:"onSurface",soft:"onSurfaceVariant",border:"outlineVariant",outline:"outline",primary:"primary",primarySoft:"primaryContainer",onPrimary:"onPrimary",onPrimarySoft:"onPrimaryContainer",secondary:"secondary",secondarySoft:"secondaryContainer",onSecondarySoft:"onSecondaryContainer",tertiary:"tertiary"} as const;
const cache=new Map<string,Record<string,string>>();
export function islandPaletteVariables(hue:number, style:IslandColorStyle):Record<string,string>{
 if(style==="native")return {};
 const key=hue+"|"+style;
 const saved=cache.get(key);if(saved)return saved;
 const result:Record<string,string>={};
 for(const mode of ["light","dark"] as const){
  const scheme=resolveScheme(hue,mode==="dark",style as McStyle,"2025");
  for(const [name,role] of Object.entries(roles)){const color=scheme[role];if(color&&/^#[0-9a-f]{6}$/i.test(color))result["--ijp-"+name+"-"+mode]=color;}
 }
 if(cache.size>=32)cache.delete(cache.keys().next().value!);
 cache.set(key,result);return result;
}
export function islandPaletteInline(hue:number,style:IslandColorStyle):string{return Object.entries(islandPaletteVariables(hue,style)).map(([k,v])=>k+":"+v+";").join("");}
