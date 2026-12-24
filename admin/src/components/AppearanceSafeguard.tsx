import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBlocker } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import './AppearanceSafeguard.css';

export type AppearanceConfirmation = {
 title:string;
 message:string;
 detail?:string;
 confirmText?:string;
 cancelText?:string;
 danger?:boolean;
 /** Optional callback; callers may instead await request()'s boolean. */
 onConfirm?:()=>void;
};

interface DialogProps extends Omit<AppearanceConfirmation,'onConfirm'> {
 onConfirm:()=>void;
 onCancel:()=>void;
 busy?:boolean;
 restoreOnConfirm?:boolean;
}

/** Native modal top-layer, deliberately hosted inside a fullscreen editor
 * when present. The background becomes inert and Escape is always cancel.
 */
export function AppearanceConfirmDialog({title,message,detail,confirmText='确认',cancelText='取消',danger=false,busy=false,restoreOnConfirm=true,onConfirm,onCancel}:DialogProps){
 const ref=useRef<HTMLDialogElement>(null);
 const titleId=useId(),messageId=useId(),detailId=useId();
 const host=useRef<Element|null>(document.fullscreenElement??document.body);
 const restoreFocus=useRef(true);
 useLayoutEffect(()=>{
  const dialog=ref.current;if(!dialog)return;
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const previousSummary=previous?.closest('details')?.querySelector<HTMLElement>('summary');
  if(!dialog.open)dialog.showModal();
  return()=>{
   if(dialog.open)dialog.close();
   if(!restoreFocus.current)return;
   if(previous?.isConnected&&previous.getClientRects().length)previous.focus({preventScroll:true});
   else if(previousSummary?.isConnected)previousSummary.focus({preventScroll:true});
  };
 },[]);
 const accept=()=>{
  if(busy)return;
  restoreFocus.current=restoreOnConfirm;
  onConfirm();
 };
 return createPortal(
  <dialog ref={ref} className="appearance-safeguard-dialog" data-appearance-confirmation=""
   aria-labelledby={titleId} aria-describedby={messageId+(detail?' '+detailId:'')}
   onCancel={e=>{e.preventDefault();onCancel()}}>
   <div className="appearance-safeguard-heading">
    <span className={'appearance-safeguard-icon'+(danger?' is-danger':'')} aria-hidden="true"><AlertTriangle size={21}/></span>
    <h2 id={titleId}>{title}</h2>
   </div>
   <p id={messageId}>{message}</p>
   {detail&&<p className="appearance-safeguard-detail" id={detailId}>{detail}</p>}
   <footer>
    <button type="button" className="wc-btn wc-btn-secondary" autoFocus onClick={onCancel}>{cancelText}</button>
    <button type="button" className={'wc-btn '+(danger?'appearance-safeguard-danger':'wc-btn-primary')} disabled={busy} onClick={accept}>{confirmText}</button>
   </footer>
  </dialog>,host.current??document.body);
}

interface PendingConfirmation { options:AppearanceConfirmation; resolve:(result:boolean)=>void; }
/** Reusable promise/callback modal for intentional draft overwrites. */
export function useAppearanceConfirmation(){
 const [pending,setPending]=useState<PendingConfirmation|null>(null);
 const current=useRef<PendingConfirmation|null>(null);
 useEffect(()=>()=>{const p=current.current;current.current=null;p?.resolve(false)},[]);
 const request=useCallback((options:AppearanceConfirmation)=>{
  if(current.current)return Promise.resolve(false);
  return new Promise<boolean>(resolve=>{
   const p={options,resolve};
   current.current=p;
   setPending(p);
  });
 },[]);
 const finish=(confirmed:boolean)=>{
  const p=current.current;
  if(!p)return;
  current.current=null;
  setPending(null);
  p.resolve(confirmed);
  if(confirmed)p.options.onConfirm?.();
 };
 const dialog=pending?<AppearanceConfirmDialog {...pending.options} onCancel={()=>finish(false)} onConfirm={()=>finish(true)}/>:null;
 return {request,dialog};
}

/** Router-relative canonical comparison; all query/subtab and hash changes
 * within the same Appearance page retain the same draft and must not block.
 */
export function isAppearanceRoute(pathname:string):boolean{
 return pathname.replace(/\/+$/,'').toLowerCase()==='/appearance';
}

export function AppearanceDraftGuard({dirty,busy=false}:{dirty:boolean;busy?:boolean}){
 const blocker=useBlocker(({currentLocation,nextLocation})=>(dirty||busy)&&isAppearanceRoute(currentLocation.pathname)&&!isAppearanceRoute(nextLocation.pathname));
 useEffect(()=>{
  if(!dirty&&!busy)return;
  const beforeUnload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};
  window.addEventListener('beforeunload',beforeUnload);
  return()=>window.removeEventListener('beforeunload',beforeUnload);
 },[dirty,busy]);
 if(blocker.state!=='blocked')return null;
 return <AppearanceConfirmDialog title="离开外观编辑器？"
  message={busy?'正在保存配置或处理上传，请等待本次操作完成。':dirty?'还有未保存的修改。离开页面将丢失这些草稿。':'配置已保存，可以安全离开。'}
  detail={busy?'继续编辑不会打断正在进行的操作。':dirty?'之前保存到博客的配置不受影响；你也可以继续编辑并保存。':undefined}
  cancelText="继续编辑" confirmText={dirty?'放弃修改并离开':'离开页面'} danger={dirty} busy={busy} restoreOnConfirm={false}
  onCancel={()=>blocker.reset()} onConfirm={()=>{if(busy)return;if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});blocker.proceed()}}/>;
}
