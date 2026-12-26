import {useLayoutEffect,useState} from 'react';

/** Pass only resolved color values to the local opaque preview; do not copy admin CSS,
 * custom backgrounds, auth, or other authenticated DOM into its document. */
type Theme='light'|'dark';
const record=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
/** Keep authoring geometry while applying admin colors locally; explicit blog mode uses the real theme. */
export function articleStudioSeedAppearance(appearance:unknown,followAdminTheme=true):unknown {
 return followAdminTheme?{...record(appearance),theme:{...record(record(appearance).theme),siteTheme:'shirone'}}:appearance;
}
type Palette={theme:Theme;css:string};
const safeColor=/^(?:#[\da-f]{3,8}|rgba?\([\d.,% /\-]+\)|hsla?\([\d.,% /\-]+\)|oklch\([\d.,% /\-]+\))$/i;
function readPalette():Palette {
 const root=document.documentElement,style=getComputedStyle(root);
 const dark=root.dataset.theme==='dark';
 const color=(names:string[],fallback:string)=>names.map(name=>style.getPropertyValue(name).trim()).find(value=>safeColor.test(value)&&CSS.supports('color',value))??fallback;
 const page=color(['--cozy-desk','--bg-page'],dark?'#262e26':'#f5f1e6');
 const paper=color(['--cozy-paper-solid','--bg-modal-glass'],dark?'#30392e':'#fffdf6');
 const ink=color(['--cozy-ink','--text-primary'],dark?'#edf0dc':'#363c32');
 const muted=color(['--cozy-ink-muted','--text-secondary'],dark?'#b7c2a9':'#6c7464');
 const edge=color(['--cozy-border-strong','--border'],dark?'#525b49':'#d9d5bd');
 const accent=color(['--cozy-accent-deep','--primary-600'],dark?'#b5d293':'#496e52');
 const accentSoft=color(['--cozy-accent-soft','--bg-active'],dark?'#465b40':'#dcebcf');
 const wash=color(['--cozy-paper-alt','--bg-code'],dark?'#343b31':'#f0eee2');
 const secondary=color(['--cozy-accent-2','--secondary'],accent);
 const high='color-mix(in srgb,'+accentSoft+' 66%,'+paper+')';
 const tokens:Record<string,string>={
  'page-bg':page,'card-bg':paper,'surface':paper,'surface-bright':paper,'surface-dim':page,
  'surface-container-lowest':paper,'surface-container-low':wash,'surface-container':wash,
  'surface-container-high':high,'surface-container-highest':high,'surface-variant':high,
  'float-panel-bg':paper,'on-surface':ink,'on-surface-variant':muted,'outline':edge,'outline-variant':edge,
  'primary':accent,'on-primary':paper,'primary-container':high,'on-primary-container':ink,'surface-tint':accent,
  'secondary':secondary,'secondary-container':high,'on-secondary-container':ink,
  'tertiary':secondary,'tertiary-container':high,'on-tertiary-container':ink,
  'codeblock-bg':wash,'codeblock-topbar-bg':high,'codeblock-selection':high,
  'inline-code-bg':wash,'inline-code-color':accent,'line-divider':edge,'license-block-bg':wash,
  'btn-regular-bg':high,'btn-regular-bg-hover':wash,
 };
 const declarations=Object.entries(tokens).map(([key,value])=>'--'+key+':'+value+'!important').join(';');
 // Explicitly keep the blog seed's geometry, font faces, and enhanced Markdown colors.
 const css='html[data-article-studio-document],html[data-article-studio-document] body{'+declarations+';color:'+ink+'!important;color-scheme:'+(dark?'dark':'light')+'}'+
  'html[data-article-studio-document] .post-card{background-color:var(--card-bg)!important;border-color:var(--outline-variant)!important}'+
  'html[data-article-studio-document] [data-article-studio-title]{color:var(--on-surface)!important}'+
  // Tailwind typography derives prose foregrounds from separate variables; bridge both modes without overriding author inline colors.
  'html[data-article-studio-document] [data-article-studio-body]{'+Object.entries({body:'--on-surface',headings:'--on-surface',lead:'--on-surface-variant',links:'--primary',bold:'--on-surface',counters:'--on-surface-variant',bullets:'--primary',hr:'--outline-variant',quotes:'--on-surface', 'quote-borders':'--outline-variant',captions:'--on-surface-variant',code:'--inline-code-color','pre-code':'--on-surface','pre-bg':'--codeblock-bg','th-borders':'--outline-variant','td-borders':'--outline-variant'}).map(([key,variable])=>'--tw-prose-'+key+':var('+variable+');--tw-prose-invert-'+key+':var('+variable+');').join('')+'}';
 return {theme:dark?'dark':'light',css};
}
export function useArticleStudioAdminPalette(){
 const [palette,setPalette]=useState(readPalette);
 useLayoutEffect(()=>{
  const refresh=()=>{const next=readPalette();setPalette(old=>old.theme===next.theme&&old.css===next.css?old:next)};
  refresh();const observer=new MutationObserver(refresh);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-admin-style','data-admin-mode','data-cozy-palette','style','class']});
  return()=>observer.disconnect();
 },[]);
 return palette;
}
