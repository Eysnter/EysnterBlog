export type ChatRole = "guest" | "member" | "admin" | "moderator" | "owner" | string;
export interface ChatIdentity {id:number; public_id?:string; nickname:string; avatar_url?:string|null; role:ChatRole;matrix_id?:string;source_site?:string;source_label?:string;trusted_relay?:boolean}
export interface ChatRoom {id:number; slug:string; title:string; description?:string|null; announcement?:string|null; kind:"text"|"radio"; is_public:boolean; is_active:boolean; created_at:string}
export interface ChatAttachment {id:number; url:string; mime:string; size:number; width?:number|null; height?:number|null;kind?:"image"|"sticker"|"audio"|"video"|"file";name?:string;duration_ms?:number|null}
export interface ChatReaction {emoji:string;count:number;active?:boolean}
export interface ChatPoll {question:string;multiple:boolean;closed:boolean;options:{id:number;text:string;count:number;active?:boolean}[];voter_count:number}
export interface ChatPollInput {question:string;options:string[];multiple:boolean}
export interface ChatRead {identity_id:number;message_id:number;read_at:string}
export interface ChatMessage {id:number; room_id:number; client_id:string; author:ChatIdentity; text?:string|null; attachment?:ChatAttachment|null; reply_to_id?:number|null; created_at:string; retracted_at?:string|null; is_pinned?:boolean; reactions?:ChatReaction[]; reply_to?:{id:number;author_name:string;text:string|null;retracted:boolean;has_attachment:boolean}|null;edited_at?:string|null;thread_root_id?:number|null;thread_reply_count?:number;format?:"plain"|"markdown";mention_ids?:number[];attachments?:ChatAttachment[];poll?:ChatPoll|null;favorite?:boolean;source?:string;source_info?:unknown}
export interface ChatSession {token:string; identity:ChatIdentity; expires_at:string}
export interface ChatHistory {items:ChatMessage[]; next_before:number|null; has_more:boolean}
export interface ChatSettings {enabled?:boolean; allow_guest_read?:boolean; allow_guest_write?:boolean; allow_uploads?:boolean; max_message_length?:number; image_upload_enabled?:boolean; uploads_enabled?:boolean; guest_enabled?:boolean; radio_enabled?:boolean; matrix_enabled?:boolean; radio_name?:string; radio_description?:string}
export interface ChatSend {client_id:string; text?:string; attachment_id?:number; reply_to_id?:number; bridge_opt_in?:boolean;attachment_ids?:number[];thread_root_id?:number;format?:"plain"|"markdown";mention_ids?:number[];poll?:ChatPollInput}
export interface ChatPresence {items:ChatIdentity[];online_count:number}
export type ChatEvent =
 | {type:"ready";identity:ChatIdentity;room_id:number}
 | {type:"message"|"retract"|"pin"|"edit"; message:ChatMessage}
 | ({type:"presence";room_id:number}&ChatPresence)
 | {type:"typing";room_id:number;author:ChatIdentity;active:boolean}
 | {type:"reaction";room_id:number;message_id:number;reactions:ChatReaction[]}
 | {type:"poll";room_id?:number;message_id:number;poll:ChatPoll}
 | ({type:"read_receipt";room_id:number}&ChatRead)
 | {type:"pong"}
 | {type:"error";code:string;message:string;client_id?:string};
export class ChatApiError extends Error{
 constructor(public status:number,public code:string,message:string){super(message);this.name="ChatApiError"}
}
const jsonHeaders={"Content-Type":"application/json"};
export class ChatApi {
 constructor(readonly base="/api/chat"){}
 async request<T>(path:string,token?:string,init:RequestInit={}):Promise<T>{
  const headers=new Headers(init.headers);
  if(token)headers.set("Authorization","Bearer "+token);
  const queryAt=path.indexOf("?"),pathname=queryAt<0?path:path.slice(0,queryAt),query=queryAt<0?"":path.slice(queryAt);
  const res=await fetch(this.base.replace(/\/$/,"")+pathname.replace(/\/$/,"")+"/"+query,{...init,headers,cache:"no-store",credentials:"same-origin"});
  const data=await res.json().catch(()=>null);
  if(!res.ok){const d=data?.detail;throw new ChatApiError(res.status,typeof d?.code==="string"?d.code:"http_"+res.status,typeof d?.message==="string"?d.message:typeof d==="string"?d:"请求暂时失败，请重试。")}
  return data as T;
 }
 rooms(signal?:AbortSignal,token?:string){return this.request<{items:ChatRoom[];server_time:string}>("/rooms",token,{signal})}
 settings(signal?:AbortSignal){return this.request<ChatSettings>("/settings",undefined,{signal})}
 session(nickname:string,avatar_url?:string,token?:string){return this.request<ChatSession>("/session",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify({nickname,avatar_url:avatar_url||null})})}
 history(roomId:number,token?:string,before?:number|null,signal?:AbortSignal,limit=50,q?:string){return this.request<ChatHistory>("/rooms/"+roomId+"/messages?limit="+limit+(before?"&before="+before:"")+(q?"&q="+encodeURIComponent(q):""),token,{signal})}
 send(roomId:number,token:string,message:ChatSend){return this.request<ChatMessage>("/rooms/"+roomId+"/messages",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify(message)})}
 reaction(roomId:number,messageId:number,emoji:string,active:boolean,token:string){return this.request<{message_id:number;reactions:ChatReaction[]}>("/rooms/"+roomId+"/messages/"+messageId+"/reactions",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify({emoji,active})})}
 presence(roomId:number,token?:string,signal?:AbortSignal){return this.request<ChatPresence>("/rooms/"+roomId+"/presence",token,{signal})}
 retract(roomId:number,id:number,token:string){return this.request<ChatMessage>("/rooms/"+roomId+"/messages/"+id+"/retract",token,{method:"POST",headers:jsonHeaders})}
 report(roomId:number,id:number,reason:string,token:string){return this.request<{id:number;status:string}>("/rooms/"+roomId+"/reports",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify({message_id:id,reason})})}
 upload(roomId:number,token:string,file:File,signal?:AbortSignal,kind?:ChatAttachment["kind"]){
  const body=new FormData();body.set("room_id",String(roomId));body.set("file",file,file.name);if(kind)body.set("kind",kind);
  return this.request<ChatAttachment>("/attachments",token,{method:"POST",body,signal});
 }
 message(roomId:number,id:number,token?:string,signal?:AbortSignal){return this.request<ChatMessage>("/rooms/"+roomId+"/messages/"+id,token,{signal})}
 edit(roomId:number,id:number,token:string,data:{text:string;format?:"plain"|"markdown";mention_ids?:number[]}){return this.request<ChatMessage>("/rooms/"+roomId+"/messages/"+id+"/edit",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify(data)})}
 thread(roomId:number,id:number,token?:string,before?:number,signal?:AbortSignal){return this.request<ChatHistory&{root:ChatMessage}>("/rooms/"+roomId+"/messages/"+id+"/thread?limit=50"+(before?"&before="+before:""),token,{signal})}
 vote(roomId:number,id:number,token:string,option_ids:number[]){return this.request<ChatPoll>("/rooms/"+roomId+"/messages/"+id+"/poll/vote",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify({option_ids})})}
 closePoll(roomId:number,id:number,token:string){return this.request<ChatPoll>("/rooms/"+roomId+"/messages/"+id+"/poll/close",token,{method:"POST",headers:jsonHeaders,body:"{}"})}
 read(roomId:number,token:string,message_id:number){return this.request<unknown>("/rooms/"+roomId+"/read",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify({message_id})})}
 receipts(roomId:number,token:string,signal?:AbortSignal){return this.request<{items:ChatRead[];my_message_id:number;unread_count:number}>("/rooms/"+roomId+"/read",token,{signal})}
 favorite(roomId:number,id:number,token:string,active:boolean){return this.request<{message_id:number;active:boolean}>("/rooms/"+roomId+"/messages/"+id+"/favorite",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify({active})})}
 pin(roomId:number,id:number,token:string,active:boolean){return this.request<ChatMessage>("/rooms/"+roomId+"/messages/"+id+"/pin",token,{method:"POST",headers:jsonHeaders,body:JSON.stringify({active})})}
 lists(roomId:number,type:"favorites"|"mentions"|"pinned",token?:string,before?:number,signal?:AbortSignal){return this.request<ChatHistory>("/rooms/"+roomId+"/"+type+"?limit=50"+(before?"&before="+before:""),token,{signal})}
 matrixStatus(roomId:number,signal?:AbortSignal){return this.request<{enabled:boolean;connected?:boolean;connection_state?:string;external_room_name?:string}>("/matrix/public-status?room_id="+roomId,undefined,{signal})}
}
export const MAX_IMAGE_SIZE=5*1024*1024;
export const ALLOWED_IMAGE_TYPES=new Set(["image/jpeg","image/png","image/webp","image/gif"]);
export const CHAT_AVATARS=["/images/design-preview-avatar-1.svg","/images/design-preview-avatar-2.svg","/images/design-preview-avatar-3.svg"];
export const errorText=(error:unknown)=>error instanceof Error?error.message:"暂时无法连接服务，请稍后重试。";
export function safeMediaURL(url:string|null|undefined):string|undefined{
 if(!url||typeof url!=="string"||/[\u0000-\u001f\\]/.test(url))return undefined;
 if(/^\/(?!\/)/.test(url))return url;
 if(typeof location==="undefined")return undefined;
 try{const u=new URL(url);if(u.origin===location.origin&&["https:","http:"].includes(u.protocol))return u.pathname+u.search;return undefined}catch{return undefined}
}
export function wsAddress(value?:string):string{
 const u=new URL(value||"/api/chat/ws",location.href);
 if(u.protocol==="http:")u.protocol="ws:";
 if(u.protocol==="https:")u.protocol="wss:";
 if(!["ws:","wss:"].includes(u.protocol))throw Error("无效的聊天室连接地址");
 u.username="";u.password="";u.search="";u.hash="";return u.href;
}
export function readChatSession():ChatSession|null{
 if(typeof sessionStorage==="undefined")return null;
 try{const s=JSON.parse(sessionStorage.getItem("eysnter-chat-session-v1")||"null") as ChatSession|null;
 return s&&typeof s.token==="string"&&s.identity?.id>0&&Date.parse(s.expires_at)>Date.now()?s:null}catch{return null}
}
export function saveChatSession(session:ChatSession|null){
 try{if(session)sessionStorage.setItem("eysnter-chat-session-v1",JSON.stringify(session));else sessionStorage.removeItem("eysnter-chat-session-v1")}catch{}
}
export function mergeMessages(previous:ChatMessage[],incoming:ChatMessage[]):ChatMessage[]{
 const merged=new Map<number,ChatMessage>();
 for(const m of [...previous,...incoming])if(m&&Number.isSafeInteger(m.id)&&m.id>0){
  const old=merged.get(m.id);if(old?.retracted_at&&!m.retracted_at){merged.set(m.id,old);continue}if(old?.edited_at&&(!m.edited_at||Date.parse(old.edited_at)>Date.parse(m.edited_at))&&!m.retracted_at){merged.set(m.id,{...m,text:old.text,edited_at:old.edited_at,format:old.format,mention_ids:old.mention_ids});continue}merged.set(m.id,old?{...m,favorite:m.favorite??old.favorite,reactions:m.reactions?.map(r=>({...r,active:r.active??old.reactions?.find(x=>x.emoji===r.emoji)?.active})),poll:m.poll?{...m.poll,options:m.poll.options.map(o=>({...o,active:o.active??old.poll?.options.find(x=>x.id===o.id)?.active}))}:m.poll}:m);
 }
 return [...merged.values()].sort((a,b)=>a.id-b.id);
}
export function asClock(value:string):string{
 const date=new Date(value);return Number.isFinite(date.valueOf())?new Intl.DateTimeFormat("zh-CN",{hour:"2-digit",minute:"2-digit",hour12:false}).format(date):"";
}
export function asDay(value:string):string{
 const date=new Date(value),now=new Date();
 if(!Number.isFinite(date.valueOf()))return "未知日期";
 return date.toDateString()===now.toDateString()?"今天":new Intl.DateTimeFormat("zh-CN",{year:date.getFullYear()===now.getFullYear()?undefined:"numeric",month:"long",day:"numeric"}).format(date);
}