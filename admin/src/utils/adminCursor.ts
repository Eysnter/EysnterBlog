import { API_BASE_URL } from '../config/api';
type CursorExtras = { cursorPreset?: unknown; cursorSize?: unknown; cursorCustomUrl?: unknown };
type CursorModule = { setCursorMode: (options: { preset: string; size: number; customUrl: string }) => Promise<void> };
const allowed = ['default','chunyun','doll-classic','doll-angel','doll-sakura','custom'];
const modulePath = '/cursors/chunyun/runtime.mjs?v=3';
let runtime: Promise<CursorModule> | undefined;
let revision=0;
type CursorWindow = Window & { __eysnterCursorRuntime?: CursorModule };
export function normalizeCursorSize(value: unknown) {
 const n=Number(value); return Number.isFinite(n)&&n>0?Math.max(24,Math.min(64,Math.round(n/8)*8)):32;
}
export function normalizeCursorPreset(value: unknown) {
 return typeof value==='string'&&allowed.includes(value)?value:'chunyun';
}
function loadRuntime(): Promise<CursorModule> {
 const win=window as CursorWindow;
 if(win.__eysnterCursorRuntime)return Promise.resolve(win.__eysnterCursorRuntime);
 if(!runtime)runtime=new Promise<CursorModule>((resolve,reject)=>{
  const script=document.createElement('script');
  script.type='module';script.src=modulePath;
  script.onload=()=>{if(win.__eysnterCursorRuntime)resolve(win.__eysnterCursorRuntime);else reject(new Error('光标模块未初始化'));};
  script.onerror=()=>{script.remove();reject(new Error('光标模块加载失败'));};
  document.head.append(script);
 }).catch(error=>{runtime=undefined;throw error;});
 return runtime;
}
export async function previewAdminCursor(extras: CursorExtras) {
 const seq=++revision;
 const options={preset:normalizeCursorPreset(extras.cursorPreset),size:normalizeCursorSize(extras.cursorSize),customUrl:typeof extras.cursorCustomUrl==='string'?extras.cursorCustomUrl:''};
 // A chosen site cursor applies in login, normal views, and fullscreen. Native fallback is
 // immediately available while an image loads, instead of being overridden by a Cozy overlay.
 document.documentElement.dataset.adminCursorMode=options.preset==='default'?'native':'image';
 if(options.preset==='default'&&!runtime&&!(window as CursorWindow).__eysnterCursorRuntime)return;
 try {
  const player=await loadRuntime();
  if(seq===revision)await player.setCursorMode(options);
 } catch(error) { console.warn('后台光标预览失败:',error); }
}
export async function initAdminCursor() {
 const seq=revision;
 try{
  const res=await fetch(API_BASE_URL+'/api/v1/site-config/public',{cache:'no-store'});
  if(!res.ok)return;
  const data=await res.json();
  const extras=data?.appearance_settings?.extras;
  // Legacy/new Cozy installations with no cursor preference keep the decorative ring.
  // Explicit default means the system pointer, not another custom cursor.
  if(seq===revision&&extras&&typeof extras.cursorPreset==='string'&&allowed.includes(extras.cursorPreset))await previewAdminCursor(extras);
 }catch{}
}

