import { rewritePublicAssetUrl } from "@utils/appearance";
import {
	sanitizeWidgetCardBg,
  CENTER_CARD_CATALOG,
  parseCenterCardInstanceId,
  sanitizeCenterCardBackgrounds, sanitizeCenterCardMinHeights,
  type CenterCardInstanceId,
  type CenterCardBackgrounds,
	sanitizeWidgetVisibility,
	type WidgetCardBg,
	type WidgetSurfaceStyle,
	type WidgetVisibility,
} from "@utils/page-widgets";

export interface WidgetBgGradientPreset {
	light: string;
	dark: string;
}

export const WIDGET_BG_GRADIENTS: Record<string, WidgetBgGradientPreset> = {
  "island-paper": {"light":"repeating-linear-gradient(0deg, #b8957330 0 1px, transparent 1px 18px), repeating-linear-gradient(90deg, #b8957330 0 1px, transparent 1px 18px), linear-gradient(135deg, #fffaf0, #f7f3df)","dark":"repeating-linear-gradient(0deg, #f4e3c51b 0 1px, transparent 1px 18px), repeating-linear-gradient(90deg, #f4e3c51b 0 1px, transparent 1px 18px), linear-gradient(135deg, #322c26, #3d332c)"},
  "island-dots": {"light":"radial-gradient(circle, #88c5ad66 1px, transparent 2px) 0 0 / 18px 18px, linear-gradient(145deg, #effaf4, #e0f2ec)","dark":"radial-gradient(circle, #88c5ad4d 1px, transparent 2px) 0 0 / 18px 18px, linear-gradient(145deg, #152d2c, #233f39)"},
  "island-gingham": {"light":"repeating-linear-gradient(0deg, #eab5c444 0 10px, transparent 10px 20px), repeating-linear-gradient(90deg, #eab5c444 0 10px, transparent 10px 20px), linear-gradient(135deg, #fff5f8, #f9e6eb)","dark":"repeating-linear-gradient(0deg, #f0b5c424 0 10px, transparent 10px 20px), repeating-linear-gradient(90deg, #f0b5c424 0 10px, transparent 10px 20px), linear-gradient(135deg, #37242e, #462e3b)"},
  "island-sunshine": {"light":"radial-gradient(circle at 15% 15%, #fff 0, #fff5 22%, transparent 35%), linear-gradient(135deg, #fff9e6, #fbe3c9)","dark":"radial-gradient(circle at 15% 15%, #ffe4b72b 0, transparent 35%), linear-gradient(135deg, #342c24, #48352b)"},
	"sakura-mist": {
		light: "linear-gradient(135deg, rgba(255, 241, 247, 0.96) 0%, rgba(252, 228, 240, 0.92) 55%, rgba(247, 212, 231, 0.94) 100%)",
		dark: "linear-gradient(135deg, rgba(56, 30, 46, 0.92) 0%, rgba(44, 24, 42, 0.9) 55%, rgba(64, 30, 52, 0.92) 100%)",
	},
	"sky-mint": {
		light: "linear-gradient(135deg, rgba(238, 250, 255, 0.96) 0%, rgba(231, 248, 244, 0.93) 55%, rgba(220, 242, 252, 0.94) 100%)",
		dark: "linear-gradient(135deg, rgba(22, 46, 56, 0.92) 0%, rgba(22, 48, 46, 0.9) 55%, rgba(24, 42, 58, 0.92) 100%)",
	},
	"violet-nebula": {
		light: "linear-gradient(135deg, rgba(245, 240, 255, 0.96) 0%, rgba(236, 232, 255, 0.93) 55%, rgba(246, 232, 252, 0.94) 100%)",
		dark: "linear-gradient(135deg, rgba(42, 32, 64, 0.92) 0%, rgba(34, 28, 56, 0.9) 55%, rgba(50, 32, 62, 0.92) 100%)",
	},
	"warm-sunset": {
		light: "linear-gradient(135deg, rgba(255, 247, 237, 0.96) 0%, rgba(254, 235, 224, 0.93) 55%, rgba(253, 226, 232, 0.94) 100%)",
		dark: "linear-gradient(135deg, rgba(58, 36, 26, 0.92) 0%, rgba(52, 30, 32, 0.9) 55%, rgba(58, 28, 38, 0.92) 100%)",
	},
	"aurora-ice": {
		light: "linear-gradient(135deg, rgba(240, 247, 255, 0.96) 0%, rgba(234, 243, 255, 0.93) 55%, rgba(241, 236, 255, 0.94) 100%)",
		dark: "linear-gradient(135deg, rgba(24, 38, 58, 0.92) 0%, rgba(28, 36, 56, 0.9) 55%, rgba(36, 32, 60, 0.92) 100%)",
	},
	"midnight-ink": {
		light: "linear-gradient(135deg, rgba(242, 244, 249, 0.96) 0%, rgba(232, 236, 245, 0.94) 55%, rgba(224, 230, 242, 0.95) 100%)",
		dark: "linear-gradient(135deg, rgba(24, 28, 40, 0.94) 0%, rgba(30, 35, 50, 0.92) 55%, rgba(22, 26, 38, 0.95) 100%)",
	},
};

export interface WidgetCardBgAttrs {
  "data-auto-card-kind"?:string;
  "data-widget-bg-disabled"?: "true";
	"data-widget-bg"?: "color" | "gradient" | "image" | "inherit" | "transparent";
	"data-widget-bg-pos"?: "right" | "center" | "cover" | "left";
  "data-widget-bg-mobile-hide"?: "true";
	"data-widget-surface"?: Exclude<WidgetSurfaceStyle, "default">;
	"data-hide-desktop"?: "true";
	"data-hide-tablet"?: "true";
	"data-hide-mobile"?: "true";
	"data-widget-custom-title"?: string;
	"data-widget-default-collapsed"?: "true";
	"data-widget-min-height"?: "true";
	style?: string;
}

export interface WidgetHostOptions {
  id?:string;
	cardBg?: WidgetCardBg;
	visibility?: WidgetVisibility;
	surfaceStyle?: WidgetSurfaceStyle;
	customTitle?: string;
	defaultCollapsed?: boolean;
	minHeight?: number;
}

/** 统一输出卡片外壳属性（独立背景 + 表面质感 + 设备显隐 + 标题/折叠微调） */
export function widgetItemHostAttrs(opts?: WidgetHostOptions): WidgetCardBgAttrs {
	if (!opts) return {};
	const attrs: WidgetCardBgAttrs = { ...widgetCardBgAttrs(opts.cardBg), ...(typeof opts.id==="string"&&/^[a-z0-9:-]{1,48}$/.test(opts.id)?{"data-auto-card-kind":opts.id}:{}) };
	if(typeof opts.minHeight==="number"&&Number.isFinite(opts.minHeight)&&opts.minHeight>0){attrs["data-widget-min-height"]="true";attrs.style=(attrs.style||"")+"--widget-min-height:"+Math.max(80,Math.min(1200,Math.round(opts.minHeight)))+"px;";}
	if (opts.surfaceStyle && opts.surfaceStyle !== "default") {
		attrs["data-widget-surface"] = opts.surfaceStyle;
	}
	const vis = sanitizeWidgetVisibility(opts.visibility);
	if (vis) {
		if (vis.desktop === false) attrs["data-hide-desktop"] = "true";
		if (vis.tablet === false) attrs["data-hide-tablet"] = "true";
		if (vis.mobile === false) attrs["data-hide-mobile"] = "true";
	}
	if (opts.customTitle && opts.customTitle.trim()) {
		attrs["data-widget-custom-title"] = opts.customTitle.trim().slice(0, 40);
	}
	if (opts.defaultCollapsed) {
		attrs["data-widget-default-collapsed"] = "true";
	}
	return attrs;
}

/** 生成卡片独立背景挂载属性（直接挂在 .sidebar-widget 或三栏卡片外壳上） */
export function widgetCardBgAttrs(raw?: WidgetCardBg): WidgetCardBgAttrs {
	const bg = sanitizeWidgetCardBg(raw);
	if (bg?.enabled===false) return {"data-widget-bg-disabled":"true"};
  if (!bg || bg.mode === "default") return {};
 if(bg.mode==="inherit" || bg.mode==="transparent") return {"data-widget-bg":bg.mode};

	if (bg.mode === "color") {
		const color = bg.color || "#f8edf4";
		const alpha = `${bg.opacity ?? 92}%`;
		return {
			"data-widget-bg": "color",
			style: `--wbg-color:${color};--wbg-alpha:${alpha};`,
		};
	}

	if (bg.mode === "gradient") {
		const key = bg.gradient || "sakura-mist";
		const preset = WIDGET_BG_GRADIENTS[key];
		const fallback=WIDGET_BG_GRADIENTS["sakura-mist"];
    const custom=/^(?:linear|radial)-gradient\(/.test(key)?key:undefined;
    const light = preset ? preset.light : custom || fallback.light;
    const dark = preset ? preset.dark : custom || fallback.dark;
		const opacity = ((bg.opacity ?? 95) / 100).toFixed(2);
		return {
			"data-widget-bg": "gradient",
			style: `--wbg-grad-light:${light};--wbg-grad-dark:${dark};--wbg-opacity:${opacity};`,
		};
	}

	const resolvedUrl = rewritePublicAssetUrl(bg.imageUrl || "");
	if (!resolvedUrl) return {};
	const safeUrl = resolvedUrl.replace(/["'\\)\n\r]/g, "");
	const pos = bg.imagePos || "right";
	const veil = Math.max(0, Math.min(95, bg.veilStrength ?? 72));
	const opacity = ((bg.opacity ?? 88) / 100).toFixed(2);
	return {
		"data-widget-bg": "image",
		"data-widget-bg-pos": pos,
    ...(bg.mobileHide?{"data-widget-bg-mobile-hide":"true" as const}:{}),
		style: `--wbg-image:url("${safeUrl}");--wbg-veil-pct:${veil}%;--wbg-opacity:${opacity};--wbg-position:${bg.imageX??(pos==="right"?100:pos==="left"?0:50)}% ${bg.imageY??50}%;--wbg-size:${bg.scale&&bg.scale!==100?bg.scale+"% auto":"cover"};--wbg-blur:${bg.blur??0}px;`,
	};
}

/** Min-height for only the selected native central card or explicit type fallback. */
export function centerCardMinHeightCss(raw: unknown,scope:string,visibleInstances:readonly string[]=[]):string{
 const heights=sanitizeCenterCardMinHeights(raw);
 const rules:string[]=[];
 for(const {id,scope:cardScope} of CENTER_CARD_CATALOG){
  if(scope!==cardScope)continue;
  const selector='#swup-container [data-center-card="'+id+'"]';
  const value=heights[id];if(value)rules.push(selector+'{min-height:'+value+'px;box-sizing:border-box}');
  for(const key of visibleInstances){const x=parseCenterCardInstanceId(key);const n=x&&x.base===id?heights[x.id]:undefined;if(n)rules.push(selector+'[data-center-card-instance="'+x!.id+'"]{min-height:'+n+'px;box-sizing:border-box}');}
 }
 return rules.join("\n");
}
/** Native central cards keep their original CSS until a specific override exists.
 * Rules use a fixed registry, clamped numbers and sanitized image/gradient values. */
export function centerCardBackgroundCss(rawBackgrounds: CenterCardBackgrounds, scope: string, visibleInstances: readonly string[] = []): string {
  const backgrounds=sanitizeCenterCardBackgrounds(rawBackgrounds);
  const rules:string[]=[];
  const render=(selector:string,raw:WidgetCardBg,theme:"light"|"dark")=>{
    const bg=sanitizeWidgetCardBg(raw);
    if(!bg)return;
    const attrs=widgetCardBgAttrs(bg);
    // Never let a URL or custom CSS terminate the inline style element.
    if(attrs.style && /[<>]/.test(attrs.style))return;
    const decl=(bg.mode==="inherit"||bg.mode==="default"?"":"--eysnter-card-watermark-opacity:0;")+(attrs.style||"");
    const base="var(--card-bg, var(--surface-container, #fff))";
    const nativeArt=selector+":is(.metric,.ae-hero)";
    const reset=nativeArt+"::before,"+nativeArt+"::after{content:none!important;background:none!important;box-shadow:none!important;}"+selector+">.fr-card-backdrop{display:none!important;}";
    const layer=selector+"::before,"+nativeArt+"::before";
    if(bg.enabled===false){rules.push(selector+"{--eysnter-card-watermark-content:none;--eysnter-card-watermark-opacity:0;}"+reset);return;}
    if(bg.mode==="transparent"||bg.mode==="inherit"){
      rules.push(selector+"{"+decl+"background:"+(bg.mode==="transparent"?"transparent":base)+"!important;--m3-card-bg:"+(bg.mode==="transparent"?"transparent":base)+";}"+reset);
    }else if(bg.mode==="color"){
      rules.push(selector+"{"+decl+"background:color-mix(in srgb,var(--wbg-color) var(--wbg-alpha),"+base+")!important;}"+reset);
    }else if(bg.mode==="gradient"){
      rules.push(selector+"{"+decl+"position:relative;isolation:isolate;background:"+base+"!important;}"+reset+layer+"{content:''!important;position:absolute!important;inset:0!important;width:auto!important;height:auto!important;z-index:-1!important;border:0!important;box-shadow:none!important;border-radius:inherit;transform:none!important;pointer-events:none;background:var(--wbg-grad-"+theme+")!important;opacity:var(--wbg-opacity);}");
    }else if(bg.mode==="image"&&attrs.style){
      const direction=bg.imagePos==="left"?"270deg":bg.imagePos==="right"?"90deg":"180deg";
      const edge=bg.imagePos==="cover"?"var(--wbg-veil-pct)":"calc(var(--wbg-veil-pct) * .22)";
      rules.push(selector+"{"+decl+"position:relative;isolation:isolate;background:"+base+"!important;}"+reset+
        layer+"{content:''!important;position:absolute!important;inset:0!important;width:auto!important;height:auto!important;z-index:-1!important;border:0!important;box-shadow:none!important;border-radius:inherit;transform:none!important;pointer-events:none;background:linear-gradient("+direction+",color-mix(in srgb,"+base+" var(--wbg-veil-pct),transparent),color-mix(in srgb,"+base+" "+edge+",transparent)),var(--wbg-image) var(--wbg-position)/var(--wbg-size) no-repeat!important;opacity:var(--wbg-opacity);filter:blur(var(--wbg-blur));clip-path:inset(0 round 12px);}");
      if(bg.mobileHide)rules.push("@media(max-width:599px){"+layer+"{display:none!important;}}");
    }
  };
  for(const {id,scope:cardScope} of CENTER_CARD_CATALOG){
    if(scope!==cardScope)continue;
    const selector='#swup-container [data-center-card="'+id+'"]';
    const instances=Array.from(new Set(visibleInstances.filter(key=>parseCenterCardInstanceId(key)?.base===id))).slice(0,500) as CenterCardInstanceId[];
    for (const theme of ["light","dark"] as const){
      const prefix=theme==="dark"?":root.dark ":":root:not(.dark) ";
      const effective=(key:typeof id|CenterCardInstanceId)=>theme==="dark"?(backgrounds[key+":dark" as keyof CenterCardBackgrounds]??backgrounds[key]):backgrounds[key];
      // Native default is an explicit instance override. Exclude these too so a
      // type-wide illustration/pseudo-layer cannot leak into a single reset card.
      const overridden=instances.filter(key=>!!effective(key));
      const typeBg=effective(id);
      if(typeBg){
        const exclusions=overridden.map(key=>':not([data-center-card-instance="'+key+'"])').join('');
        render(prefix+selector+exclusions,typeBg,theme);
      }
      for(const key of overridden){
        const bg=effective(key);
        if(bg&&(bg.mode!=="default"||bg.enabled===false))render(prefix+selector+'[data-center-card-instance="'+key+'"]',bg,theme);
      }
    }
  }
  return rules.join("\n");
}
