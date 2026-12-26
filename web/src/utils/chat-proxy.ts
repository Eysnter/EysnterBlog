/** Public chat proxy. No arbitrary target, credentials, cookies or client-provided
 * forwarding headers, and no SSR cache of tokens, messages or private media. */
const JSON_LIMIT=64*1024;
const MULTIPART_LIMIT=13*1024*1024;
const RESPONSE_JSON_LIMIT=2*1024*1024;
const RESPONSE_IMAGE_LIMIT=5*1024*1024;
const RESPONSE_MEDIA_LIMIT=12*1024*1024;
const SAFE_ID="[1-9][0-9]{0,18}";
const validId=(v:string)=>new RegExp("^"+SAFE_ID+"$").test(v)&&Number.isSafeInteger(Number(v));
const SAFE_UUID="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const room="rooms/"+SAFE_ID;
const message=room+"/messages/"+SAFE_ID;
const routes:{pattern:RegExp;methods:readonly string[];upload?:boolean;image?:boolean;media?:boolean;avatar?:boolean;history?:boolean;matrix?:boolean;auth?:boolean;jsonLimit?:number;query?:"radio-tracks"|"radio-history"|"room"|"profile-stats"|"profile-records";timeout?:number}[]=[
 {pattern:/^rooms$/,methods:["GET"]},
 {pattern:/^settings$/,methods:["GET"]},
 {pattern:/^push\/config$/,methods:["GET"],query:"room"},
 {pattern:/^push\/(?:subscribe|unsubscribe|test)$/,methods:["POST"],auth:true,jsonLimit:4096},
 {pattern:/^session$/,methods:["POST"]},
 {pattern:/^matrix\/public-status$/,methods:["GET"],matrix:true},
 {pattern:new RegExp("^"+room+"/messages$"),methods:["GET","POST"],history:true},
 {pattern:new RegExp("^"+message+"/retract$"),methods:["POST"]},
 {pattern:new RegExp("^"+message+"$"),methods:["GET"]},
 {pattern:new RegExp("^"+message+"/thread$"),methods:["GET"],history:true},
 {pattern:new RegExp("^"+message+"/(?:edit|poll/vote|poll/close|favorite|pin)$"),methods:["POST"]},
 {pattern:new RegExp("^"+room+"/read$"),methods:["GET","POST"],auth:true},
 {pattern:new RegExp("^"+room+"/(?:favorites|mentions)$"),methods:["GET"],auth:true,history:true},
 {pattern:new RegExp("^"+room+"/pinned$"),methods:["GET"]},
 {pattern:new RegExp("^"+message+"/reactions$"),methods:["POST"]},
 {pattern:new RegExp("^"+room+"/reports$"),methods:["POST"]},
 {pattern:new RegExp("^"+room+"/presence$"),methods:["GET"]},
 {pattern:/^attachments$/,methods:["POST"],upload:true},
 {pattern:new RegExp("^attachments/"+SAFE_ID+"$"),methods:["GET"],media:true},
 {pattern:new RegExp("^"+room+"/radio$"),methods:["GET"]},
 {pattern:new RegExp("^"+room+"/radio/tracks$"),methods:["GET"],query:"radio-tracks"},
 {pattern:new RegExp("^"+room+"/radio/tracks/"+SAFE_ID+"/lyrics$"),methods:["GET"]},
 {pattern:new RegExp("^"+room+"/radio/history$"),methods:["GET"],query:"radio-history"},
 {pattern:new RegExp("^"+room+"/radio/library$"),methods:["GET","PUT"],auth:true,jsonLimit:32*1024},
 {pattern:/^profile\/me$/,methods:["GET","PATCH"],auth:true,jsonLimit:4096,query:"room"},
 {pattern:new RegExp("^profile/users/"+SAFE_ID+"$"),methods:["GET"],auth:true,query:"room"},
 {pattern:/^profile\/stats$/,methods:["GET"],auth:true,query:"profile-stats"},
 {pattern:/^profile\/records$/,methods:["GET"],auth:true,query:"profile-records"},
 {pattern:/^matrix\/account\/status$/,methods:["GET"],auth:true},
 {pattern:/^matrix\/account\/connect$/,methods:["POST"],auth:true,jsonLimit:4096},
 {pattern:/^matrix\/account\/disconnect$/,methods:["POST"],auth:true,jsonLimit:1024},
 {pattern:new RegExp("^matrix/avatars/"+SAFE_ID+"$"),methods:["GET"],avatar:true},
 {pattern:/^assistant\/status$/,methods:["GET"],query:"room"},
 {pattern:/^assistant\/ask$/,methods:["POST"],auth:true,jsonLimit:8192,timeout:35000},
 {pattern:new RegExp("^assistant/tasks/"+SAFE_ID+"$"),methods:["GET"],auth:true},
 {pattern:new RegExp("^"+room+"/radio/requests$"),methods:["POST"]},
 {pattern:new RegExp("^"+room+"/radio/requests/"+SAFE_UUID+"$"),methods:["DELETE"]},
 {pattern:new RegExp("^"+room+"/radio/requests/"+SAFE_UUID+"/vote$"),methods:["POST"],jsonLimit:4096},
 {pattern:new RegExp("^"+room+"/radio/control$"),methods:["POST"]},
];
const safeHeaders=()=>new Headers({"Cache-Control":"private, no-store, max-age=0","Pragma":"no-cache","Expires":"0","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"});
function error(status:number,code:string,message:string,allow?:readonly string[]){const headers=safeHeaders();headers.set("Content-Type","application/json; charset=utf-8");if(allow)headers.set("Allow",allow.join(", "));return new Response(JSON.stringify({detail:{code,message}}),{status,headers})}
const localHost=(host:string)=>["127.0.0.1","localhost","[::1]"].includes(host);
function validOrigin(origin:string,request:URL,rawHost:string|null,publicOrigin?:string){
 try{
  const supplied=new URL(origin);
  if(supplied.origin!==origin||!["http:","https:"].includes(supplied.protocol))return false;
  // Astro's Node adapter normalises untrusted Host to localhost:actualPort.
  // Original Host is only used for this comparison, never for outbound URLs.
  if(rawHost){
   if(!/^(?:[a-zA-Z0-9.-]+|\[::1\])(?::[0-9]{1,5})?$/.test(rawHost))return false;
   const host=new URL(supplied.protocol+"//"+rawHost);
   if(host.host!==supplied.host)return false;
  }
  if(supplied.origin===request.origin)return true;
  if(!rawHost)return false;
  // Accept browser loopback aliases only when request is genuinely served on
  // the same port/scheme and the original Host exactly matched browser Origin.
  if(localHost(request.hostname)&&localHost(supplied.hostname)&&supplied.port===request.port&&supplied.protocol===request.protocol)return true;
  // A TLS-terminating reverse proxy may leave Request.url as localhost:3000.
  // Only the operator's exact HTTPS public origin is permitted in that case.
  if(publicOrigin){
   const configured=new URL(publicOrigin);
   if(configured.protocol==="https:"&&configured.pathname==="/"&&!configured.search&&!configured.hash&&!configured.username&&!configured.password&&configured.origin===supplied.origin)return true;
  }
  return false;
 }catch{return false}
}
async function boundedBody(stream:ReadableStream<Uint8Array>|null,limit:number):Promise<Uint8Array|null>{
 if(!stream)return new Uint8Array();
 const reader=stream.getReader();const chunks:Uint8Array[]=[];let bytes=0;
 try{
  while(true){const {value,done}=await reader.read();if(done)break;if(!value)continue;bytes+=value.byteLength;
   if(bytes>limit){await reader.cancel().catch(()=>{});return null}chunks.push(value);}
 }finally{reader.releaseLock()}
 const output=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){output.set(chunk,offset);offset+=chunk.length}return output;
}
function bodyTooLarge(headers:Headers,limit:number){const raw=headers.get("content-length");return raw!==null&&(!/^\d+$/.test(raw)||Number(raw)>limit)}
export async function handleChatProxy(request:Request,path:string|undefined,backendOrigin:string,fetcher:typeof fetch=fetch,publicOrigin?:string):Promise<Response>{
 const route=path&&routes.find(entry=>entry.pattern.test(path));
 if(!route||!path||path.split("/").some(part=>/^\d+$/.test(part)&&!validId(part)))return error(404,"chat_path_not_found","聊天室接口不存在");
 const method=request.method.toUpperCase();
 if(!route.methods.includes(method))return error(405,"chat_method_not_allowed","此聊天室接口不支持该方法",route.methods);
 const url=new URL(request.url),origin=request.headers.get("origin");
 const write=method!=="GET";
 if(request.headers.get("sec-fetch-site")==="cross-site"||(origin&&!validOrigin(origin,url,request.headers.get("host"),publicOrigin))||(write&&!origin)){
  return error(403,"chat_origin_denied","仅允许同站点聊天室请求");
 }
 const auth=request.headers.get("authorization");
 if(auth&&(!/^Bearer [A-Za-z0-9._~+\/=-]{1,2048}$/i.test(auth)))return error(401,"chat_invalid_bearer","无效登录凭据");
 if((route.auth||write&&path!=="session")&&!auth)return error(401,"chat_auth_required","请先加入聊天室");
 const query=new URLSearchParams();
 for(const [k,v] of url.searchParams){
  if(route.query){
   const bad=()=>error(400,"chat_query_invalid","无效聊天室查询参数");
   if(query.has(k))return bad();
   if(route.query==="radio-tracks"){
    if(k==="q"?([...v].length>100||/[\u0000-\u001f\u007f]/.test(v)):k==="page"?(!validId(v)||Number(v)>1000):k==="size"?(!validId(v)||Number(v)>100):k==="track_id"?!validId(v):true)return bad();
   }else if(route.query==="radio-history"){
    if(k!=="limit"||!validId(v)||Number(v)>100)return bad();
   }else if(k==="room_id"){
    if(!validId(v))return bad();
   }else if(route.query==="profile-stats"&&k==="days"){
    if(!["7","30","90"].includes(v))return bad();
   }else if(route.query==="profile-records"&&k==="before"){
    if(!validId(v))return bad();
   }else return bad();
   query.set(k,v);continue;
  }
  if(route.matrix){if(k!=="room_id"||query.has(k)||!validId(v))return error(400,"chat_query_invalid","无效房间编号");query.set(k,v);continue;}
  if(!route.history||method!=="GET"||query.has(k)||!["before","limit","q"].includes(k)||k==="q"&&!path.endsWith("/messages"))return error(400,"chat_query_invalid","无效聊天室查询参数");
  if(k==="q"?([...v].length>100||/[\u0000-\u001f\u007f]/.test(v)):(!validId(v)||k==="limit"&&Number(v)>100))return error(400,"chat_query_invalid","无效聊天室查询参数");
  query.set(k,v);
 }
 if((route.matrix||route.query==="room"||route.query==="profile-stats"||route.query==="profile-records")&&!query.has("room_id"))return error(400,"chat_query_invalid","缺少房间编号");
 try{
  const destination=new URL(backendOrigin);
  if(!["http:","https:"].includes(destination.protocol)||destination.username||destination.password||destination.search||destination.hash)throw Error("invalid backend");
  destination.pathname="/public/chat/"+path;destination.search=query.toString();
  const headers=new Headers({Accept:route.media?"image/webp,audio/wav,audio/webm,audio/mp4,video/webm,video/mp4,text/plain,application/pdf,application/json":route.avatar?"image/webp,application/json":"application/json"});
  if(origin)headers.set("Origin",origin);
  if(auth)headers.set("Authorization",auth);
  if(route.media){const range=request.headers.get("range");if(range){if(!/^bytes=(?:\d{1,10}-\d{0,10}|-\d{1,10})$/.test(range))return error(416,"chat_range_invalid","无效文件读取范围");headers.set("Range",range);}}
  let body:Uint8Array|undefined;
  if(write){
   const type=request.headers.get("content-type")||"";
   const limit=route.upload?MULTIPART_LIMIT:route.jsonLimit??JSON_LIMIT;
   if(bodyTooLarge(request.headers,limit))return error(413,"chat_body_too_large","请求内容过大");
   if(route.upload&&!/^multipart\/form-data;\s*boundary=[A-Za-z0-9'()+_,./:=?-]{1,100}$/i.test(type))return error(415,"chat_content_type","附件必须采用 multipart/form-data");
   if(!route.upload&&type&&!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type))return error(415,"chat_content_type","聊天室仅接受 JSON 数据");
   const read=await boundedBody(request.body,limit);
   if(read===null)return error(413,"chat_body_too_large","请求内容过大");
   if(read.byteLength){if(!type)return error(415,"chat_content_type","缺少请求内容类型");body=read;headers.set("Content-Type",type);}
   else if(route.upload)return error(400,"chat_missing_file","未选择附件");
  }
  const upstream=await fetcher(destination,{method,headers,body:body as BodyInit|undefined,cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(route.upload?20000:route.timeout??12000)});
  if(upstream.status>=300&&upstream.status<400)return error(502,"chat_upstream_redirect","聊天室服务响应异常");
  const responseHeaders=safeHeaders();
  if(upstream.status===204)return new Response(null,{status:204,headers:responseHeaders});
  const mime=(upstream.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  const media=route.media&&upstream.ok&&["image/webp","image/png","image/jpeg","image/gif","audio/wav","audio/webm","audio/mp4","video/webm","video/mp4","text/plain","application/pdf"].includes(mime);
  const image=route.avatar&&upstream.ok&&mime==="image/webp";
  if(!image&&!media&&mime!=="application/json")return error(502,"chat_upstream_type","聊天室服务返回了无效响应");
  const limit=image?128*1024:media?(mime.startsWith("audio/")||mime.startsWith("video/")?RESPONSE_MEDIA_LIMIT:RESPONSE_IMAGE_LIMIT):RESPONSE_JSON_LIMIT;
  if(bodyTooLarge(upstream.headers,limit))return error(502,"chat_response_large","聊天室服务返回内容过大");
  const data=await boundedBody(upstream.body,limit);
  if(data===null)return error(502,"chat_response_large","聊天室服务返回内容过大");
  responseHeaders.set("Content-Type",image||media?mime==="text/plain"?"text/plain; charset=utf-8":mime:"application/json; charset=utf-8");
  if(media){
   const range=upstream.headers.get("content-range");
   if(upstream.status===206){if(!range||!/^bytes \d+-\d+\/\d+$/.test(range))return error(502,"chat_range_invalid","聊天室文件响应异常");const parts=range.match(/\d+/g)!.map(Number);if(parts[0]>parts[1]||parts[1]>=parts[2]||parts[1]-parts[0]+1!==data.byteLength||parts[2]>limit)return error(502,"chat_range_invalid","聊天室文件响应异常");responseHeaders.set("Content-Range",range);}
   responseHeaders.set("Accept-Ranges","bytes");
   if(mime==="text/plain"||mime==="application/pdf")responseHeaders.set("Content-Disposition",mime==="text/plain"?'attachment; filename="chat-file.txt"':'attachment; filename="chat-file.pdf"');
  }
  if(route.matrix&&upstream.ok){
   const obj=JSON.parse(new TextDecoder().decode(data));const enabled=obj?.enabled===true;const connected=enabled&&obj?.connected===true;return new Response(JSON.stringify({enabled,connected,connection_state:connected?"connected":enabled?"unavailable":"disabled"}),{status:upstream.status,headers:responseHeaders});
  }
  if(image||media){responseHeaders.set("Content-Security-Policy","default-src 'none'; sandbox");responseHeaders.set("Cross-Origin-Resource-Policy","same-origin");}
  return new Response(data as BodyInit,{status:upstream.status,headers:responseHeaders});
 }catch{return error(503,"chat_unavailable","聊天室暂时无法连接，请稍后重试")}
}
