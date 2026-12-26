/** Public, explicit share intent. No network, storage, token, remote media or auto-send. */
export type ChatShareDraft={kind:'article'|'music'|'moment'|'friend'|'circle';title:string;url:string;description?:string};
const routes:Record<ChatShareDraft['kind'],RegExp>={article:/^\/(?:zh\/)?(?:posts|articles)\/[^/]+(?:\/[^/]+)*\/?$/,music:/^\/(?:music|music-room)\/?$/,moment:/^\/(?:moments|moment)\/?$/,friend:/^\/(?:friends|friend)\/?$/,circle:/^\/circle\/?$/};
const plain=(value:unknown,max:number)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
export function normalizeChatShareDraft(input:unknown,origin:string):ChatShareDraft|null{
 try{
  if(!input||typeof input!=='object')return null;
  const {kind,title,url,description}=input as Partial<ChatShareDraft>;
  if(!kind||!Object.hasOwn(routes,kind)||typeof url!=='string'||url.length>1800||/[\\\u0000-\u001f\u007f]/.test(url)||url.startsWith('//'))return null;
  const base=new URL(origin),target=new URL(url,base);
  if(!['http:','https:'].includes(base.protocol)||target.origin!==base.origin||target.username||target.password)return null;
  const rawPath=url.split(/[?#]/)[0].replace(/^https?:\/\/[^/]+/i,'');
  if(/%(?:2e|2f|5c|25)/i.test(rawPath)||rawPath.split('/').some(segment=>segment==='.'||segment==='..'))return null;
  if(!routes[kind].test(target.pathname)||target.pathname.length>430)return null;
  // Discard query entirely: preview/auth metadata must never become share text.
  const hash=/^#[\w.-]{1,120}$/.test(target.hash)?target.hash:'';
  const name=plain(title,120);if(!name)return null;
  const detail=plain(description,200);
  return {kind,title:name,url:target.pathname+hash,...(detail?{description:detail}:{})};
 }catch{return null;}
}
export function formatChatShareDraft(draft:ChatShareDraft){return '[EYS:share] '+JSON.stringify(draft)}
function toBase64(value:string){return btoa(String.fromCharCode(...new TextEncoder().encode(value))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function fromBase64(value:string){return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')),c=>c.charCodeAt(0)));}
export function makeChatShareHref(input:unknown,origin:string){const draft=normalizeChatShareDraft(input,origin);return draft?'/chat/#share='+toBase64(JSON.stringify(draft)):null;}
export function decodeChatShareFragment(hash:string,origin:string){if(!/^#share=[A-Za-z0-9_-]{1,4000}$/.test(hash))return null;try{return normalizeChatShareDraft(JSON.parse(fromBase64(hash.slice(7))),origin)}catch{return null}}
export function takeChatShareDraft(){if(typeof window==='undefined'||!window.location.hash.startsWith('#share='))return null;const draft=decodeChatShareFragment(window.location.hash,window.location.origin);window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);return draft;}
/** Only user-clicked public controls invoke navigation; retain full-page chat shell. */
export function openChatShare(input:unknown){if(typeof window==='undefined')return false;const href=makeChatShareHref(input,window.location.origin);if(!href)return false;window.location.assign(href);return true;}
/** Stable public content identifiers never expose URL tokens or remote resources. */
export type ChatItemKind='moment'|'friend'|'circle'|'music';
const itemPrefixes:Record<ChatItemKind,string>={moment:'moment',friend:'friend',circle:'circle',music:'track'};
const itemPaths:Record<ChatItemKind,string>={moment:'/moments/',friend:'/friends/',circle:'/circle/',music:'/music/'};
export function chatItemAnchor(kind:ChatItemKind,id:unknown){const raw=typeof id==='number'&&Number.isSafeInteger(id)&&id>0?String(id):typeof id==='string'?id:'';if(!raw||raw.length>65||/[\u0000-\u001f]/.test(raw))return '';const safe=/^[A-Za-z0-9_-]+$/.test(raw)&&!raw.startsWith('b64-')?raw:'b64-'+toBase64(raw);return safe.length<=110?`${itemPrefixes[kind]}-${safe}`:"";}
export function chatItemUrl(kind:ChatItemKind,id:unknown){const anchor=chatItemAnchor(kind,id);return itemPaths[kind]+(anchor?'#'+anchor:'');}
export function chatItemTarget(kind:ChatItemKind,hash:string){const value=hash.replace(/^#/,'');return new RegExp('^'+itemPrefixes[kind]+'-[A-Za-z0-9_-]{1,110}$').test(value)?value:'';}
export function scrollToChatItem(id:string){if(typeof document==='undefined'||!id)return false;const target=document.getElementById(id);if(!target)return false;target.scrollIntoView({block:'center',behavior:'instant'});target.classList.add('chat-share-highlight');setTimeout(()=>target.classList.remove('chat-share-highlight'),1800);return true;}

export function chatTrackItemId(playlist:unknown,track:unknown){return playlist!==null&&playlist!==undefined&&track!==null&&track!==undefined?String(playlist)+':'+String(track):'';}