/** Local typeface preference for this admin browser only. No backend style API. */
export type AdminFontPreference = 'sans' | 'system' | 'serif';
export const ADMIN_FONT_KEY = 'eysnter:admin-ui-font:v1';
export const DEFAULT_ADMIN_FONT:AdminFontPreference = 'sans';

export const ADMIN_FONT_STACKS:Record<AdminFontPreference,string> = {
  sans: '"Noto Sans SC", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  serif: '"Songti SC", "SimSun", "Noto Serif CJK SC", "Source Han Serif SC", "STSong", Georgia, "Times New Roman", serif',
};

interface AdminFontSnapshot {
  font:AdminFontPreference;
  storageAvailable:boolean;
}
const DEFAULT_SNAPSHOT:AdminFontSnapshot={font:DEFAULT_ADMIN_FONT,storageAvailable:true};
let snapshot=DEFAULT_SNAPSHOT;
let initialized=false;
const listeners=new Set<()=>void>();

export function normalizeAdminFont(raw:unknown):AdminFontPreference {
  return raw==='system'||raw==='serif'||raw==='sans'?raw:DEFAULT_ADMIN_FONT;
}
function readStorage():AdminFontSnapshot {
  try{return {font:normalizeAdminFont(window.localStorage.getItem(ADMIN_FONT_KEY)),storageAvailable:true}}
  catch{return {font:DEFAULT_ADMIN_FONT,storageAvailable:false}}
}
function apply(next:AdminFontSnapshot){
  const root=document.documentElement;
  root.dataset.adminFont=next.font;
  root.style.setProperty('--font-sans',ADMIN_FONT_STACKS[next.font]);
  if(snapshot.font!==next.font||snapshot.storageAvailable!==next.storageAvailable){
    snapshot=next;
    for(const listener of listeners)listener();
  }
}
function handleStorage(event:StorageEvent){
  if(event.key!==ADMIN_FONT_KEY&&event.key!==null)return;
  // Only the same origin's localStorage preference, not sessionStorage.
  try{if(event.storageArea!==window.localStorage)return}catch{return}
  apply(event.key===null?readStorage():{font:normalizeAdminFont(event.newValue),storageAvailable:true});
}

/** Call before createRoot(), so the first rendered admin/login UI uses the saved local font. */
export function initAdminTypography(){
  if(initialized)return;
  initialized=true;
  apply(readStorage());
  window.addEventListener('storage',handleStorage);
}
export function getAdminFontSnapshot(){return snapshot;}
export function getDefaultAdminFontSnapshot(){return DEFAULT_SNAPSHOT;}
export function subscribeAdminFont(listener:()=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener)};
}
export function setAdminFont(font:AdminFontPreference){
  initAdminTypography();
  const next=normalizeAdminFont(font);
  let storageAvailable=true;
  try{window.localStorage.setItem(ADMIN_FONT_KEY,next)}catch{storageAvailable=false}
  apply({font:next,storageAvailable});
}
export function resetAdminFont(){
  initAdminTypography();
  let storageAvailable=true;
  try{window.localStorage.removeItem(ADMIN_FONT_KEY)}catch{storageAvailable=false}
  apply({font:DEFAULT_ADMIN_FONT,storageAvailable});
}

if(import.meta.hot){
  import.meta.hot.dispose(()=>{
    if(initialized)window.removeEventListener('storage',handleStorage);
    initialized=false;
    listeners.clear();
  });
}
