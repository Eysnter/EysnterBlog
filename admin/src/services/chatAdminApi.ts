import axios from 'axios';
import {API_BASE_URL,getAuthToken} from '../config/api';

const base=API_BASE_URL+'/api/v1/chat-admin';
const bridge=API_BASE_URL+'/api/v1/chat/admin/matrix';
const radioBase=API_BASE_URL+'/api/v1/chat';
const config=(signal?:AbortSignal)=>({headers:{Authorization:'Bearer '+(getAuthToken()??'')},signal});
const get=<T>(url:string,params?:Record<string,unknown>,signal?:AbortSignal)=>axios.get<T>(url,{...config(signal),params}).then(r=>r.data);
const post=<T>(url:string,data:unknown={})=>axios.post<T>(url,data,config()).then(r=>r.data);
const patch=<T>(url:string,data:unknown)=>axios.patch<T>(url,data,config()).then(r=>r.data);

export type ChatSettings={enabled:boolean;allow_guest_read:boolean;allow_guest_write:boolean;allow_uploads:boolean;max_message_length:number;radio_enabled:boolean;radio_name:string;radio_description:string};
export type ChatRoom={id:number;slug:string;title:string;description:string;announcement:string;kind:'text'|'radio';is_public:boolean;is_active:boolean;online?:number;message_count?:number};
export type RoomForm=Omit<ChatRoom,'id'|'online'|'message_count'>;
export type ChatIdentity={id:number;public_id:string;nickname:string;avatar_url?:string|null;role:'guest'|'admin';created_at?:string;is_active?:boolean};
export type ChatMessage={id:number;room_id:number;room_title?:string;identity_id:number;author?:ChatIdentity;identity?:ChatIdentity;sender?:ChatIdentity;text?:string|null;attachment?:unknown;created_at:string;retracted_at?:string|null;is_pinned:boolean};
export type ChatRestriction={id:number;identity:ChatIdentity|null;identity_id:number;room_id:number|null;room_title?:string|null;kind:'mute'|'ban';reason:string;expires_at?:string|null;is_active:boolean;effective_active:boolean;created_at:string};
export type ChatReport={id:number;room_id:number;room_title?:string;message_id:number;message:ChatMessage|null;reporter:ChatIdentity|null;reason:string;status:'pending'|'reviewed'|'dismissed';review_note?:string;created_at:string};
export type Page<T>={items:T[];total:number;page:number;size:number};
export type ChatStats={online_by_room:Record<string,number>;online_room_seats:number;rooms:number;active_rooms:number;messages:number;pending_reports:number;active_restrictions:number};
export type MatrixForm={enabled:boolean;homeserver:string;bot_user_id:string;room_mappings:{room_id:number;matrix_room_id:string}[];allow_invite_rooms?:boolean;trusted_relays?:{sender:string;site:string;site_name:string}[];site_origin?:string};
export type MatrixStatus=MatrixForm&{token_present:boolean;allowed_host:boolean;state:'disabled'|'misconfigured'|'connecting'|'connected'|'error'|'backoff';last_sync_at:string|null;last_error:string|null;pending:number;account_login_available?:boolean};
export type RadioStatus={enabled:boolean;paused:boolean;revision:number;current:{request_id:string;track:{id:number;title:string;artist:string;duration_ms:number}}|null;queue:unknown[];position_ms:number};

export const chatAdminApi={
 ownerSession:(signal:AbortSignal)=>axios.post<unknown>(base+'/owner-session',{},config(signal)).then(r=>r.data),
 settings:(signal?:AbortSignal)=>get<ChatSettings>(base+'/settings',undefined,signal),
 saveSettings:(data:Partial<ChatSettings>)=>patch<ChatSettings>(base+'/settings',data),
 rooms:(signal?:AbortSignal)=>get<ChatRoom[]>(base+'/rooms',undefined,signal),
 createRoom:(data:RoomForm)=>post<ChatRoom>(base+'/rooms',data),
 editRoom:(id:number,data:Omit<RoomForm,'slug'>|{is_active:boolean})=>patch<ChatRoom>(base+'/rooms/'+id,data),
 deleteRoom:(id:number)=>axios.delete(base+'/rooms/'+id,config()).then(r=>r.data),
 stats:(signal?:AbortSignal)=>get<ChatStats>(base+'/stats',undefined,signal),
 messages:(params:Record<string,unknown>,signal?:AbortSignal)=>get<Page<ChatMessage>>(base+'/messages',params,signal),
 retract:(id:number)=>post<ChatMessage>(base+'/messages/'+id+'/retract'),
 pin:(id:number,pinned:boolean)=>post<ChatMessage>(base+'/messages/'+id+'/pin',{pinned}),
 identities:(params:Record<string,unknown>,signal?:AbortSignal)=>get<Page<ChatIdentity>>(base+'/identities',params,signal),
 restrictions:(params:Record<string,unknown>,signal?:AbortSignal)=>get<Page<ChatRestriction>>(base+'/restrictions',params,signal),
 restrict:(data:{identity_id:number;room_id:number|null;kind:'mute'|'ban';reason:string;duration_minutes:number|null})=>post<ChatRestriction>(base+'/restrictions',data),
 lift:(id:number)=>post<ChatRestriction>(base+'/restrictions/'+id+'/lift'),
 reports:(params:Record<string,unknown>,signal?:AbortSignal)=>get<Page<ChatReport>>(base+'/reports',params,signal),
 review:(id:number,status:'reviewed'|'dismissed',review_note:string)=>post<ChatReport>(base+'/reports/'+id+'/review',{status,review_note}),
 matrix:(signal?:AbortSignal)=>get<MatrixStatus>(bridge,undefined,signal),
 saveMatrix:(data:MatrixForm)=>axios.put<MatrixStatus>(bridge,data,config()).then(r=>r.data),
 radio:(id:number,signal?:AbortSignal)=>get<RadioStatus>(radioBase+'/rooms/'+id+'/radio',undefined,signal),
 radioControl:(id:number,action:'skip'|'pause'|'resume')=>post<RadioStatus>(radioBase+'/rooms/'+id+'/radio/control',{action,request_id:crypto.randomUUID()}),
};

