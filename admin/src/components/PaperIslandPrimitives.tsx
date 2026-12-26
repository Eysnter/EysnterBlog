import { forwardRef, type ButtonHTMLAttributes } from 'react';
import './PaperIslandPrimitives.css';
/** A keyboard-native compact island button, adapted from Animal Island UI v0.9.8 (MIT). */
export const PaperButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & {tone?:'primary'|'default'|'danger'}>(function PaperButton({tone='default',className='',children,...props},ref){
  return <button ref={ref} type="button" {...props} className={'paper-button paper-button--'+tone+' '+className}>{children}</button>;
});
export function PaperMark(){return <svg className="paper-mark" width="43" height="43" viewBox="0 0 48 48" role="img" aria-label="纸岛"><rect x="2" y="2" width="44" height="44" rx="15" fill="#dcebcf" stroke="#749370" strokeWidth="1.5"/><path d="M11 34c5-3 21-3 26 0M24 32V15m0 9c-9 0-12-5-12-9 8-1 12 3 12 9m0 2c8 0 12-6 12-11-7 0-11 4-12 11" stroke="#476e50" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/><path d="M13 36q11 3 22 0" stroke="#ac805f" strokeWidth="2" fill="none" strokeLinecap="round"/><circle cx="35" cy="10" r="2.2" fill="#e8b36e"/></svg>;}
export function PaperStyleSample({paper}:{paper:boolean}){return <div className={'paper-style-sample'+(paper?' paper-style-sample--island':' paper-style-sample--cozy')} aria-hidden="true"><div className="paper-demo-head"><i/><i/><i/></div><div className="paper-demo-body"><aside><b/><b/><b/><b/></aside><div><header/><section><i/><i/><i/></section><footer/></div></div></div>;}


export function IslandTaskSticker({kind}:{kind:'write'|'widgets'}) {
  return <svg className="paper-task-sticker" aria-hidden="true" width="44" height="44" viewBox="0 0 52 52">
    {kind==='write'?<>
      <path d="M15 23c-4-5-5-13-2-17 4-3 7 4 9 12m4 1c1-7 4-14 8-12 3 2 1 11-1 16" fill="#fff9ef" stroke="#806a50" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M10 31c0-9 7-14 16-14s17 6 17 14c0 8-6 13-17 13S10 40 10 31Z" fill="#fff9ef" stroke="#806a50" strokeWidth="1.6"/>
      <circle cx="20" cy="30" r="1.7" fill="#574636"/><circle cx="32" cy="30" r="1.7" fill="#574636"/><path d="m24 34 2-1 2 1m-2-1v2" stroke="#806a50" strokeWidth="1.2" strokeLinecap="round"/><circle cx="16" cy="34" r="2.4" fill="#edb6a4"/><circle cx="36" cy="34" r="2.4" fill="#edb6a4"/>
      <path d="m9 39 14 2 2 9-15-3zm17 2 14-4-1 10-13 3z" fill="#c9d4ad" stroke="#806a50" strokeWidth="1.3" strokeLinejoin="round"/><path d="m13 42 7 1m9 1 7-2" stroke="#71815f" strokeWidth="1.2" strokeLinecap="round"/>
    </>:<>
      <path d="M12 21 10 11q3-4 9 3l7 3 7-3q7-7 9-2l-2 11" fill="#d9b995" stroke="#71583e" strokeWidth="1.6"/><path d="M9 30c0-9 7-15 17-15s17 6 17 15c0 9-7 14-17 14S9 39 9 30Z" fill="#eacaa0" stroke="#71583e" strokeWidth="1.6"/>
      <path d="M13 30q4-8 9-4l2 6q-6 7-11 2m26-4q-4-8-9-4l-2 6q6 7 11 2" fill="#b19071"/><circle cx="20" cy="30" r="1.6" fill="#493e33"/><circle cx="32" cy="30" r="1.6" fill="#493e33"/><path d="M24 34q2-2 4 0l-2 2z" fill="#71583e"/><path d="M11 43h13v7H11Z" fill="#f3de9e" stroke="#71583e" strokeWidth="1.2"/><path d="M26 40h15v10H26Z" fill="#a9c7b2" stroke="#71583e" strokeWidth="1.2"/><path d="M18 36h14v6H18Z" fill="#e0a999" stroke="#71583e" strokeWidth="1.2"/>
    </>}
  </svg>;
}
export function PaperDateStamp(){ const now=new Date(); return <div className="paper-date-stamp" aria-label={now.toLocaleDateString('zh-CN')}><span>{now.toLocaleDateString('zh-CN',{month:'short'})}</span><strong>{now.getDate()}</strong></div>;}
