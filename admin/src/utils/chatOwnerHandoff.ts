/** One-time, origin-bound transfer of a separate chat token. No JWT is sent to the public site. */
export type OwnerSession={token:string;identity:{id:number;public_id?:string;nickname:string;avatar_url?:string|null;role:'admin'};expires_at:string};
const knownPairs:Record<string,string>={
 'http://127.0.0.1:15173':'http://127.0.0.1:13471',
 'http://localhost:15173':'http://localhost:13471',
 'https://admin.eysnter.cn':'https://blog.eysnter.cn',
};
function httpsOrigin(raw:string|undefined):string|null{
 if(!raw)return null;try{const value=new URL(raw.trim());return value.protocol==='https:'&&value.pathname==='/'&&!value.search&&!value.hash&&!value.username&&!value.password?value.origin:null}catch{return null}
}
export function ownerChatOrigin(adminOrigin:string,configuredBlog?:string,configuredAdmin?:string):string|null{
 if(knownPairs[adminOrigin])return knownPairs[adminOrigin];
 const admin=httpsOrigin(configuredAdmin),blog=httpsOrigin(configuredBlog);
 return admin&&blog&&adminOrigin===admin&&admin!==blog?blog:null;
}
function cleanSession(value:unknown):OwnerSession|null{
 if(!value||typeof value!=='object')return null;const x=value as Record<string,unknown>,identity=x.identity as Record<string,unknown>|undefined;
 if(typeof x.token!=='string'||!/^eychat_[A-Za-z0-9_-]{43}$/.test(x.token)||!identity||identity.role!=='admin'||!Number.isSafeInteger(identity.id)||Number(identity.id)<=0||typeof identity.nickname!=='string'||identity.nickname.length>40||typeof x.expires_at!=='string')return null;
 const expiry=Date.parse(x.expires_at),now=Date.now();if(!Number.isFinite(expiry)||expiry<=now||expiry>now+30*60*1000+10000)return null;
 return {token:x.token,identity:{id:Number(identity.id),nickname:identity.nickname,role:'admin',...(typeof identity.public_id==='string'?{public_id:identity.public_id}:{})},expires_at:x.expires_at};
}
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,'0')).join('');
/** Start synchronously from a click: popup opens before awaiting the JWT-backed exchange.
 * Mint a session only after the exact new window proves it loaded the trusted origin. */
export function launchOwnerChat(targetOrigin:string,getSession:(signal:AbortSignal)=>Promise<unknown>):Promise<void>{
 return new Promise((resolve,reject)=>{
  const target=ownerChatOrigin(location.origin,import.meta.env.VITE_PUBLIC_BLOG_ORIGIN,import.meta.env.VITE_CHAT_ADMIN_ORIGIN);
  if(!target||target!==targetOrigin){reject(Error('当前站点尚未配置可信的聊天室跳转域名。'));return}
  const id=nonce(),url=new URL('/chat/',target);url.hash='chat-owner='+id;
  const controller=new AbortController();let child:Window|null=null,started=false,sent=false,done=false;
  let timeout:number|undefined,closedCheck:number|undefined;
  const cleanup=()=>{window.removeEventListener('message',receive);window.removeEventListener('pagehide',leave);if(timeout!==undefined)clearTimeout(timeout);if(closedCheck!==undefined)clearInterval(closedCheck);controller.abort()};
  const finish=(error?:Error)=>{if(done)return;done=true;cleanup();if(error){try{if(child&&!child.closed)child.opener=null}catch{}reject(error)}else resolve()};
  const leave=()=>finish(Error('站主跳转已取消。'));
  const receive=async(event:MessageEvent)=>{
   const data=event.data;if(!child||event.source!==child||event.origin!==target||!data||typeof data!=='object'||data.nonce!==id)return;
   if(data.type==='eysnter:chat-owner-ready'&&!started){
    started=true;try{
     const session=cleanSession(await getSession(controller.signal));
     if(done)return;
     if(!session||!child||child.closed){finish(Error('站主聊天会话无效或窗口已关闭。'));return}
     sent=true;child.postMessage({type:'eysnter:chat-owner-session',nonce:id,session},target);
    }catch{finish(Error('未能建立站主聊天会话，请重新登录后台后重试。'))}
   }else if(data.type==='eysnter:chat-owner-ack'&&sent){finish()}
  };
  window.addEventListener('message',receive);
  window.addEventListener('pagehide',leave,{once:true});
  try{child=window.open(url.href,'_blank')}catch{finish(Error('无法打开聊天室窗口。'));return}
  if(!child){finish(Error('浏览器阻止了新窗口，请允许后重试。'));return}
  timeout=window.setTimeout(()=>finish(Error('聊天室未确认站主身份，跳转已超时。请重试。')),20000);
  closedCheck=window.setInterval(()=>{if(child?.closed)finish(Error('聊天室窗口已关闭。'))},250);
 });
}
