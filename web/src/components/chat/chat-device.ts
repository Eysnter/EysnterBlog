export type ChatNoticeMode='off'|'all'|'mentions';
export interface ChatNotice{roomId:number;messageId:number;author?:string;text?:string;mention?:boolean;own?:boolean}
const key='eysnter-chat-device-notice-v1';
export const readDeviceMode=(mode:unknown):ChatNoticeMode=>mode==='all'||mode==='mentions'?mode:'off';
export function getChatNoticeMode(){try{return readDeviceMode(localStorage.getItem(key))}catch{return 'off'}}
export function setChatNoticeMode(mode:ChatNoticeMode){try{localStorage.setItem(key,mode)}catch{}}
export function shouldNotifyChat(mode:ChatNoticeMode,hidden:boolean,notice:ChatNotice){return hidden&&!notice.own&&(mode==='all'||mode==='mentions'&&!!notice.mention)}
export function chatNoticeBody(notice:ChatNotice){return notice.mention?'聊天室有一条提及你的消息':'聊天室有一条新消息'}
const positive=(id:number)=>Number.isSafeInteger(id)&&id>0;
export function chatNoticeUrl(notice:ChatNotice){return positive(notice.roomId)&&positive(notice.messageId)?`/chat/?room=${notice.roomId}&msg=${notice.messageId}`:'/chat/'}
export function chatNoticeUnavailable(){if(typeof window==='undefined'||!window.isSecureContext)return '系统通知需要 HTTPS 或本机安全环境。';if(!('Notification' in window))return '该浏览器不支持系统通知。';if(Notification.permission==='denied')return '通知权限已拒绝，请在浏览器站点设置中允许。';return ''}
let registration:Promise<ServiceWorkerRegistration>|null=null;
export function registerChatWorker(){if(typeof navigator==='undefined'||!navigator.serviceWorker)return Promise.reject(new Error('不支持服务工作线程'));if(!registration)registration=navigator.serviceWorker.register('/chat-push-sw.js',{scope:'/chat/'}).catch(err=>{registration=null;throw err});return registration;}
export async function requestChatNoticeMode(mode:ChatNoticeMode){if(mode==='off'){setChatNoticeMode(mode);return mode;}if(chatNoticeUnavailable())return getChatNoticeMode();const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();if(permission!=='granted')return getChatNoticeMode();setChatNoticeMode(mode);await registerChatWorker().catch(()=>undefined);return mode;}
const seen=new Map<string,number>();
export async function notifyChatMessage(notice:ChatNotice){if(typeof document==='undefined'||!shouldNotifyChat(getChatNoticeMode(),document.hidden,notice)||chatNoticeUnavailable()||Notification.permission!=='granted')return false;const tag=`chat-${notice.roomId}-${notice.messageId}`;if(seen.has(tag))return false;seen.set(tag,Date.now());if(seen.size>150)seen.delete(seen.keys().next().value!);return showChatNotice(chatNoticeBody(notice),chatNoticeUrl(notice),tag);}
async function showChatNotice(body:string,url:string,tag:string){try{const reg=await registerChatWorker();if(!reg.active)return false;await reg.showNotification('岛屿聊天室 · Eysnter Blog',{body,tag,icon:'/favicon/favicon-light-192.png',data:{url}});return true;}catch{try{const n=new Notification('岛屿聊天室 · Eysnter Blog',{body,tag,icon:'/favicon/favicon-light-192.png'});n.onclick=()=>{window.focus();window.location.assign(url);n.close()};return true}catch{return false}}}
export async function testChatNotice(){if(chatNoticeUnavailable()||Notification.permission!=='granted'||getChatNoticeMode()==='off')return false;return showChatNotice('测试通知已送达。','/chat/','chat-notice-test')}
export function isChatStandalone(){return typeof window!=='undefined'&&(window.matchMedia('(display-mode: standalone)').matches||!!(navigator as Navigator&{standalone?:boolean}).standalone)}
export type ChatInstallPrompt=Event&{prompt():Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};
let pendingInstall:ChatInstallPrompt|null=null;
if(typeof window!=='undefined'){
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pendingInstall=event as ChatInstallPrompt;window.dispatchEvent(new Event('chat-install-available'));});
 window.addEventListener('appinstalled',()=>{pendingInstall=null;window.dispatchEvent(new Event('chat-install-available'));});
}
export function canInstallChat(){return !!pendingInstall;}
export async function installChat(){const prompt=pendingInstall;if(!prompt)return false;pendingInstall=null;await prompt.prompt();const result=await prompt.userChoice;window.dispatchEvent(new Event('chat-install-available'));return result.outcome==='accepted';}
export type ChatPushMode='all'|'mentions';
async function pushRequest(path:string,token:string,body?:Record<string,unknown>){const response=await fetch(`/api/chat/push/${path}`,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,credentials:'omit',cache:'no-store'});if(!response.ok)throw Error('设备通知服务不可用');return response.json()}
const subscriptionState=(identity:number,room:number)=>`eysnter-chat-push-${identity}-${room}`;
export function getRoomPushMode(identity:number,room:number):ChatNoticeMode{try{return readDeviceMode(localStorage.getItem(subscriptionState(identity,room)))}catch{return 'off'}}
function setRoomPushMode(identity:number,room:number,mode:ChatNoticeMode){try{if(mode==='off')localStorage.removeItem(subscriptionState(identity,room));else localStorage.setItem(subscriptionState(identity,room),mode)}catch{}}
function keyBytes(value:string){return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')),c=>c.charCodeAt(0));}
async function deviceHash(endpoint:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(endpoint))),b=>b.toString(16).padStart(2,'0')).join('')}
export async function chatPushConfig(room:number,token:string){if(!positive(room)||!token||typeof PushManager==='undefined')return {enabled:false,public_key:null};const result=await pushRequest(`config/?room_id=${room}`,token);return {enabled:result.enabled===true&&typeof result.public_key==='string',public_key:typeof result.public_key==='string'?result.public_key:null}}
export async function enableRoomPush(identity:number,room:number,token:string,mode:ChatPushMode){if(chatNoticeUnavailable())throw Error('浏览器不支持或已拒绝系统通知');const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();if(permission!=='granted')throw Error('通知权限未获授权');const config=await chatPushConfig(room,token);if(!config.enabled||!config.public_key)throw Error('站点未配置离线推送');await registerChatWorker();const reg=await navigator.serviceWorker.ready;let subscription=await reg.pushManager.getSubscription();if(!subscription)subscription=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(config.public_key)});const json=subscription.toJSON();if(!json.keys?.p256dh||!json.keys.auth)throw Error('浏览器订阅密钥不可用');await pushRequest('subscribe/',token,{room_id:room,endpoint:subscription.endpoint,p256dh:json.keys.p256dh,auth:json.keys.auth,mode});setRoomPushMode(identity,room,mode);}
async function activeEndpointHash(){await registerChatWorker();const reg=await navigator.serviceWorker.ready;const subscription=await reg.pushManager.getSubscription();if(!subscription)throw Error('没有浏览器订阅');return deviceHash(subscription.endpoint)}
export async function disableRoomPush(identity:number,room:number,token:string){const hash=await activeEndpointHash();await pushRequest('unsubscribe/',token,{room_id:room,endpoint_hash:hash});setRoomPushMode(identity,room,'off')}
export async function testRoomPush(room:number,token:string){const hash=await activeEndpointHash();await pushRequest('test/',token,{room_id:room,endpoint_hash:hash})}
