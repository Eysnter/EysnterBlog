import type {ChatSession} from './chat-api';
/** A public document accepts only a one-shot message from its configured admin opener. */
const PAIRS:Record<string,string>={
 'http://127.0.0.1:13471':'http://127.0.0.1:15173',
 'http://localhost:13471':'http://localhost:15173',
 'https://blog.eysnter.cn':'https://admin.eysnter.cn',
};
export function trustedChatAdminOrigin(publicOrigin:string,provided?:string):string|null{
 const known=PAIRS[publicOrigin];
 if(known)return provided===known?known:null;
 if(!provided)return null;
 try{const admin=new URL(provided),site=new URL(publicOrigin);return site.protocol==='https:'&&admin.protocol==='https:'&&provided===admin.origin&&admin.origin!==site.origin?admin.origin:null}catch{return null}
}
export function validateOwnerSession(value:unknown):ChatSession|null{
 if(!value||typeof value!=='object')return null;
 const x=value as Record<string,unknown>,identity=x.identity as Record<string,unknown>|undefined;
 if(typeof x.token!=='string'||!/^eychat_[A-Za-z0-9_-]{43}$/.test(x.token)||!identity||identity.role!=='admin'||!Number.isSafeInteger(identity.id)||Number(identity.id)<=0||typeof identity.nickname!=='string'||identity.nickname.length>40||typeof x.expires_at!=='string')return null;
 const expiry=Date.parse(x.expires_at),now=Date.now();if(!Number.isFinite(expiry)||expiry<=now||expiry>now+30*60*1000+10000)return null;
 return {token:x.token,identity:{id:Number(identity.id),nickname:identity.nickname,role:'admin',...(typeof identity.public_id==='string'?{public_id:identity.public_id}:{})},expires_at:x.expires_at};
}
type Handler={onSession:(s:ChatSession)=>void;onError:(message:string)=>void};
let active:{handlers:Handler|null;dispose:()=>void}|null=null;
/** Capture and remove the nonce fragment immediately. The receiver never reads a token from URL.
 * A zero-delay unmount cleanup also supports React's development effect replay. */
export function installOwnerHandoff(adminOrigin:string|undefined,onSession:Handler['onSession'],onError:Handler['onError']):()=>void{
 const handlers={onSession,onError};
 if(active){active.handlers=handlers;const pending=active;return()=>{if(pending.handlers===handlers){pending.handlers=null;setTimeout(()=>{if(!pending.handlers)pending.dispose()},0)}}}
 const fragment=location.hash;
 if(!fragment.startsWith('#chat-owner='))return()=>{};
 const id=fragment.slice('#chat-owner='.length),source=window.opener;
 try{history.replaceState(history.state,'',location.pathname+location.search)}catch{window.opener=null;onError('无法安全清理站主跳转凭证，请重新打开。');return()=>{}}
 const origin=trustedChatAdminOrigin(location.origin,adminOrigin);
 if(!/^[a-f0-9]{48}$/.test(id)||!origin||!source){window.opener=null;onError('站主跳转来源未通过校验，请从管理后台重新打开。');return()=>{}}
 let closed=false,timer:number|undefined,repeat:number|undefined;
 const finish=(message?:string)=>{if(closed)return;closed=true;window.removeEventListener('message',receive);if(timer!==undefined)clearTimeout(timer);if(repeat!==undefined)clearInterval(repeat);const callback=active?.handlers;if(active===state)active=null;window.opener=null;if(message)callback?.onError(message)};
 const receive=(event:MessageEvent)=>{
  const data=event.data;if(closed||event.source!==source||event.origin!==origin||!data||typeof data!=='object'||data.type!=='eysnter:chat-owner-session'||data.nonce!==id)return;
  const session=validateOwnerSession(data.session);if(!session||!active?.handlers)return;
  try{active.handlers.onSession(session);source.postMessage({type:'eysnter:chat-owner-ack',nonce:id},origin);finish()}
  catch{finish('无法保存站主聊天身份，请重新打开。')}
 };
 const state={handlers:handlers as Handler|null,dispose:()=>finish()};
 active=state;window.addEventListener('message',receive);
 const ready=()=>{if(closed)return;try{source.postMessage({type:'eysnter:chat-owner-ready',nonce:id},origin)}catch{finish('无法联系管理后台，请重新打开聊天室。')}};
 ready();repeat=window.setInterval(ready,600);timer=window.setTimeout(()=>finish('站主身份交接已超时，请从后台重新进入。'),20000);
 return()=>{if(state.handlers===handlers){state.handlers=null;setTimeout(()=>{if(!state.handlers)state.dispose()},0)}};
}
