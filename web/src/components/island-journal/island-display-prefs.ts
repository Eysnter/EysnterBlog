import type { IslandColorStyle,IslandPaperPattern } from "@utils/appearance";
export const ISLAND_AMBIENT_TEXTURES = ["starlight","cyber-dots","topography","geometric","sakura"] as const;
export const ISLAND_PAPER_PATTERNS = ["dots","grid","grain","lined","cross","sprinkles","plain",...ISLAND_AMBIENT_TEXTURES] as const;
export const ISLAND_COLOR_STYLES = ["native","tonalSpot","vibrant","content","expressive","rainbow","fruitSalad","monochrome","neutral","fidelity"] as const;
export const islandAmbientTexture = (paper:unknown) => (ISLAND_AMBIENT_TEXTURES as readonly unknown[]).includes(paper)?String(paper):"none";
export interface IslandDisplayPrefs {
 paperPattern?:IslandPaperPattern; colorStyle?:IslandColorStyle; textureOpacity?:number; textureMotion?:boolean;
 language?:'zh-CN'|'zh-TW'|'en'|'ja'; cardStyle?:'rain-postcard'|'glass'|'journal'|'summer-letter'; font?:'original'|'wenkai'; hue?:number; decoration?:'soft'|'flat'; navbarBehavior?:'auto'|'static'; navPosition?:'wallpaper'|'content'|'floating'; wallpaperMode?:'banner'|'fullscreen'|'overlay'|'none'; wallpaperIndex?:number; carousel?:boolean; mobileCompactHero?:boolean; excludeFeatured?:boolean; title?:boolean; waves?:boolean; gradient?:boolean; dim?:number; blur?:number; cardOpacity?:number; entrance?:boolean; introCharacter?:'character-01'|'character-02'|'character-03'|'character-04'|'character-original';introTop?:'wuthering'|'original';introBottom?:'wuthering'|'original'; sakura?:boolean; layout?:'list'|'grid'|'list-right';
}
export const ISLAND_DISPLAY_KEY='eysnter-island-display-v1';
export const ISLAND_DISPLAY_COOKIE='eysnter_island_display';
const enums={paperPattern:ISLAND_PAPER_PATTERNS,colorStyle:ISLAND_COLOR_STYLES,language:['zh-CN','zh-TW','en','ja'],cardStyle:['rain-postcard','glass','journal','summer-letter'],font:['original','wenkai'],decoration:['soft','flat'],navbarBehavior:['auto','static'],navPosition:['wallpaper','content','floating'],wallpaperMode:['banner','fullscreen','overlay','none'],layout:['list','grid','list-right'],introCharacter:['character-01','character-02','character-03','character-04','character-original'],introTop:['wuthering','original'],introBottom:['wuthering','original']} as const;
export function cleanIslandDisplayPrefs(raw:unknown):IslandDisplayPrefs {
 const res:Record<string,unknown>={};
 if(!raw||typeof raw!=='object')return res as IslandDisplayPrefs;
 const obj=raw as Record<string,unknown>;
 for(const [key,values] of Object.entries(enums))if((values as readonly unknown[]).includes(obj[key]))res[key]=obj[key];
 for(const key of ['carousel','title','waves','gradient','entrance','sakura','mobileCompactHero','excludeFeatured','textureMotion'])if(typeof obj[key]==='boolean')res[key]=obj[key];
 for(const [key,min,max] of [['textureOpacity',0,.35],['hue',0,360],['wallpaperIndex',0,120],['dim',0,.72],['blur',0,28],['cardOpacity',.12,1]] as const){
  const n=obj[key];if(typeof n==='number'&&Number.isFinite(n))res[key]=Math.max(min,Math.min(max,key==='wallpaperIndex'?Math.floor(n):n));
 }
 return res as IslandDisplayPrefs;
}
export function parseIslandDisplayPrefs(raw:string|undefined):IslandDisplayPrefs{
 if(!raw||raw.length>3500)return {};
 try{return cleanIslandDisplayPrefs(JSON.parse(raw))}catch{try{return cleanIslandDisplayPrefs(JSON.parse(decodeURIComponent(raw)))}catch{return {}}}
}
let currentDefaults:IslandDisplayPrefs={};
export function readIslandDisplayPrefs(defaults?:IslandDisplayPrefs):IslandDisplayPrefs {
 if(typeof window==='undefined')return defaults||{};
 if(defaults)currentDefaults=cleanIslandDisplayPrefs(defaults);
 if((document.documentElement.hasAttribute('data-appearance-preview')||document.documentElement.dataset.ijAllowDisplay==='false'))return {...currentDefaults};
 try{return {...currentDefaults,...parseIslandDisplayPrefs(localStorage.getItem(ISLAND_DISPLAY_KEY)||undefined)}}catch{return {...currentDefaults}}
}
export function applyIslandDisplayPrefs(p:IslandDisplayPrefs){
 if(typeof document==='undefined')return;
 const root=document.documentElement;if(root.dataset.siteTheme!=='island-journal'||root.hasAttribute('data-appearance-preview'))return;
 for(const [name,v] of Object.entries({'font':p.font,'decoration':p.decoration,'navbar-behavior':p.navbarBehavior,'nav-position':root.dataset.ijHasHero==='true'||p.navPosition==='floating'?p.navPosition:'wallpaper','list':p.layout,'mobile-compact-hero':p.mobileCompactHero===true})){
  if(v===undefined)root.removeAttribute('data-ij-'+name);else root.setAttribute('data-ij-'+name,String(v));
 }
 if(p.language){root.lang=p.language;root.dataset.ijLanguage=p.language;}
 if(p.hue===undefined)root.style.removeProperty('--ij-visitor-hue');else root.style.setProperty('--ij-visitor-hue',String(p.hue));
 if(p.hue===undefined)root.removeAttribute('data-ij-custom-hue');else root.setAttribute('data-ij-custom-hue','true');
 if(p.paperPattern)root.dataset.ijPaper=p.paperPattern;
 root.dataset.texturePreset=islandAmbientTexture(p.paperPattern);
 root.dataset.ijTextureMotion=String(p.textureMotion!==false);
 root.style.setProperty("--texture-opacity",String(p.textureOpacity??.12));
 const colorStyle=p.colorStyle??"native";
 if(colorStyle==="native"){delete root.dataset.ijPaletteRequest;root.dataset.ijColorStyle="native";for(let i=root.style.length-1;i>=0;i--){const name=root.style.item(i);if(name.startsWith("--ijp-"))root.style.removeProperty(name)}}
 else {const hue=p.hue??190;const requested=colorStyle+"|"+hue;root.dataset.ijPaletteRequest=requested;
  import("./island-palette").then(({islandPaletteVariables})=>{if(root.dataset.ijPaletteRequest!==requested||root.dataset.siteTheme!=="island-journal")return;for(const [key,value] of Object.entries(islandPaletteVariables(hue,colorStyle)))root.style.setProperty(key,value);root.dataset.ijColorStyle=colorStyle;}).catch(()=>{if(root.dataset.ijPaletteRequest===requested)root.dataset.ijColorStyle="native"});
 }
 if(p.cardOpacity!==undefined)root.style.setProperty('--ij-glass-opacity',String(p.cardOpacity));
 if(p.navbarBehavior!=='auto')root.classList.remove('ij-nav-collapsed');
}
function storedPatch():IslandDisplayPrefs{try{return parseIslandDisplayPrefs(localStorage.getItem(ISLAND_DISPLAY_KEY)||undefined)}catch{return {}}}
function persist(p:IslandDisplayPrefs){
 try{localStorage.setItem(ISLAND_DISPLAY_KEY,JSON.stringify(p))}catch{}
 document.cookie=ISLAND_DISPLAY_COOKIE+'='+encodeURIComponent(JSON.stringify(p))+'; path=/; max-age=31536000; SameSite=Lax';
}
function refreshMode(){
 const swup=window.swup;
 if(swup){swup.cache.clear();swup.navigate(location.href,{animate:false,history:'replace',cache:{read:false,write:false}})}
 else location.reload();
}
export function updateIslandDisplayPrefs(patch:Partial<IslandDisplayPrefs>):IslandDisplayPrefs{
 if(typeof window==='undefined')return cleanIslandDisplayPrefs(patch);
 if((document.documentElement.hasAttribute('data-appearance-preview')||document.documentElement.dataset.ijAllowDisplay==='false'))return readIslandDisplayPrefs();
 const before=readIslandDisplayPrefs(), rawPatch={...storedPatch(),...patch};
 if(patch.carousel===true)delete rawPatch.wallpaperIndex;
 const afterPatch=cleanIslandDisplayPrefs(rawPatch);
 persist(afterPatch);
 const after=readIslandDisplayPrefs();applyIslandDisplayPrefs(after);
 window.dispatchEvent(new CustomEvent('island-display-change',{detail:after}));
 if(before.wallpaperMode!==after.wallpaperMode)refreshMode();else window.swup?.cache.clear();
 return after;
}
export function resetIslandDisplayPrefs():IslandDisplayPrefs{
 if(typeof window==='undefined')return {};
 if((document.documentElement.hasAttribute('data-appearance-preview')||document.documentElement.dataset.ijAllowDisplay==='false'))return readIslandDisplayPrefs();
 const before=readIslandDisplayPrefs();
 try{localStorage.removeItem(ISLAND_DISPLAY_KEY)}catch{}
 document.cookie=ISLAND_DISPLAY_COOKIE+'=; path=/; max-age=0; SameSite=Lax';
 const after=readIslandDisplayPrefs();applyIslandDisplayPrefs(after);
 window.dispatchEvent(new CustomEvent('island-display-change',{detail:after}));
 if(before.wallpaperMode!==after.wallpaperMode)refreshMode();else window.swup?.cache.clear();
 return after;
}
