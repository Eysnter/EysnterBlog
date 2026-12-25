import { createHash } from 'node:crypto';
import type { CenterCardInstanceId, RepeatedCenterCardId } from './page-widgets';

/** Stable pseudonymous ID for content already chosen by a public renderer.
 * Callers must never pass private content, or a design-only fixture index.
 * It is not an authentication secret; the public article ID itself is not rendered. */
export function cardInstanceId(kind:RepeatedCenterCardId, identity:unknown):CenterCardInstanceId|undefined{
 const positive=typeof identity==='number'&&Number.isSafeInteger(identity)&&identity>0;
 // Music libraries can use a nonnumeric but stable ID from the public payload.
 const musicId=kind==='music-playlist-card'&&typeof identity==='string'&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(identity);
 if(!positive&&!musicId)return undefined;
 return (kind+'--'+createHash('sha256').update('eysnter-center-card-v1:'+kind+':'+String(identity),'utf8').digest('hex').slice(0,24)) as CenterCardInstanceId;
}
/** Preserve only the pseudonymous token of a real public article in the design feed. */
export function articleCenterCardInstance(article:Record<string,unknown>, design:boolean):CenterCardInstanceId|undefined{
 if(design){
   const key=article.center_card_instance;
   return typeof key==='string'&&/^home-post-card--[a-f0-9]{24}$/.test(key)?key as CenterCardInstanceId:undefined;
 }
 return cardInstanceId('home-post-card',article.id);
}
