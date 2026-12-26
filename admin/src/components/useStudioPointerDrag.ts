import {useEffect,useLayoutEffect,useRef,useState,type PointerEvent as ReactPointerEvent,type RefObject} from 'react';
import {pickStudioDrop,studioWheelDelta,type StudioDragBand,type StudioDragColumn,type StudioDragTarget} from '../utils/studioCanvasDrag';
export type StudioPointerItem={id:string;from:StudioDragColumn};
type Session=StudioPointerItem&{pointerId:number;startX:number;startY:number;x:number;y:number;active:boolean;onTap:()=>void};
type Options={frame:RefObject<HTMLDivElement|null>;bands:(source:StudioPointerItem)=>StudioDragBand[];onDrop:(source:StudioPointerItem,target:StudioDragTarget)=>void};
export function useStudioPointerDrag(options:Options){
 const latest=useRef(options);latest.current=options;
 const session=useRef<Session|null>(null),raf=useRef(0);
 const [source,setSource]=useState<StudioPointerItem|null>(null),[target,setTarget]=useState<StudioDragTarget|null>(null);
 const targetRef=useRef<StudioDragTarget|null>(null);
 const [cursor,setCursor]=useState<{x:number;y:number}|null>(null);
 const stop=()=>{cancelAnimationFrame(raf.current);raf.current=0};
 function resolve(s:Session){const v=latest.current.frame.current;if(!v)return null;const r=v.getBoundingClientRect();return s.x<r.left||s.x>r.right||s.y<r.top||s.y>r.bottom?null:pickStudioDrop(latest.current.bands(s),s.x,s.y,100000);}
 function update(s:Session){const next=resolve(s);targetRef.current=next;setTarget(prev=>JSON.stringify(prev)===JSON.stringify(next)?prev:next);}
 function clear(){const s=session.current;session.current=null;stop();targetRef.current=null;setSource(null);setTarget(null);setCursor(null);const v=latest.current.frame.current;if(s&&v?.hasPointerCapture(s.pointerId))v.releasePointerCapture(s.pointerId);}
 function autoPan(){
  const s=session.current,v=latest.current.frame.current;if(!s?.active||!v){stop();return;}
  const r=v.getBoundingClientRect(),speed=(p:number,lo:number,hi:number)=>{const margin=34;return p<lo+margin?-Math.ceil(10*Math.min(1,(lo+margin-p)/margin)):p>hi-margin?Math.ceil(10*Math.min(1,(p-hi+margin)/margin)):0};
  const dx=speed(s.x,r.left,r.right),dy=speed(s.y,r.top,r.bottom);if(dx||dy)v.scrollBy({left:dx,top:dy,behavior:'instant'});update(s);raf.current=requestAnimationFrame(autoPan);
 }
 function begin(e:ReactPointerEvent<HTMLElement>,item:StudioPointerItem,onTap:()=>void){
  const v=latest.current.frame.current;if(!v||e.button!==0||!e.isPrimary||session.current)return;
  e.preventDefault();e.stopPropagation();session.current={...item,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,active:false,onTap};
  v.setPointerCapture(e.pointerId);
 }
 function move(e:ReactPointerEvent<HTMLDivElement>){
  const s=session.current;if(!s||e.pointerId!==s.pointerId)return;s.x=e.clientX;s.y=e.clientY;
  if(!s.active&&Math.hypot(s.x-s.startX,s.y-s.startY)>=5){s.active=true;setSource({id:s.id,from:s.from});if(!raf.current)raf.current=requestAnimationFrame(autoPan);}
  if(s.active){e.preventDefault();e.stopPropagation();setCursor({x:s.x,y:s.y});update(s);}
 }
 function finish(e:ReactPointerEvent<HTMLDivElement>){
  const s=session.current;if(!s||e.pointerId!==s.pointerId)return;e.preventDefault();e.stopPropagation();s.x=e.clientX;s.y=e.clientY;
  const chosen=s.active?resolve(s):null;clear();if(s.active){if(chosen)latest.current.onDrop({id:s.id,from:s.from},chosen);}else s.onTap();
 }
 function cancel(e?:ReactPointerEvent<HTMLDivElement>){const s=session.current;if(!s||e&&e.pointerId!==s.pointerId)return;clear();}
 useLayoutEffect(()=>{const v=options.frame.current;if(!v)return;const wheel=(e:WheelEvent)=>{const s=session.current;if(!s?.active)return;e.preventDefault();e.stopPropagation();const delta=studioWheelDelta(e.deltaX,e.deltaY,e.deltaMode,v.clientHeight);v.scrollBy({...delta,behavior:'instant'});update(s);};v.addEventListener('wheel',wheel,{passive:false,capture:true});return()=>v.removeEventListener('wheel',wheel,true)},[options.frame]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&session.current){e.preventDefault();e.stopImmediatePropagation();clear();}};const blur=()=>{if(session.current)clear()};window.addEventListener('keydown',key,true);window.addEventListener('blur',blur);return()=>{window.removeEventListener('keydown',key,true);window.removeEventListener('blur',blur);stop()}},[]);
 return {source,target,cursor,begin,move,finish,cancel};
}
