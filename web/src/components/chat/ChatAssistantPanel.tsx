import {useEffect,useState,useRef} from "react";
import {Icon} from "./chat-ui";
import "./chat-assistant.css";

type Status={enabled:boolean;name:string;allow_guests:boolean;provider?:string|null};
type Task={id:number;status:string;answer:string|null};
export default function ChatAssistantPanel({roomId,token,onShare}:{roomId:number;token:string|null;onShare?:(draft:string)=>void}){
 const [status,setStatus]=useState<Status|null>(null),[open,setOpen]=useState(false),[prompt,setPrompt]=useState(""),[answer,setAnswer]=useState(""),[pending,setPending]=useState(false),[error,setError]=useState("");
 const requestRef=useRef<AbortController|null>(null),generation=useRef(0);
 const resetRequest=()=>{generation.current++;requestRef.current?.abort();requestRef.current=null;setPending(false);setAnswer("");setError("")};
 useEffect(()=>{let alive=true;resetRequest();setStatus(null);setOpen(false);setPrompt("");
  void fetch("/api/chat/assistant/status/?room_id="+roomId,{cache:"no-store"}).then(r=>r.ok?r.json():null).then(s=>{if(alive)setStatus(s)}).catch(()=>{});return()=>{alive=false;generation.current++;requestRef.current?.abort();requestRef.current=null}
 },[roomId,token]);
 if(!status?.enabled)return null;
 const ask=async()=>{if(!token||!prompt.trim()||pending)return;const current=++generation.current;requestRef.current?.abort();const controller=new AbortController();requestRef.current=controller;setPending(true);setError("");setAnswer("");
  try{const response=await fetch("/api/chat/assistant/ask/",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({room_id:roomId,prompt:prompt.trim(),consent:true}),cache:"no-store",signal:controller.signal});
   const task=await response.json() as Task&{detail?:{message?:string}};
   if(!response.ok)throw Error(task.detail?.message||"请求暂未完成");
   if(task.status!=="succeeded"||!task.answer)throw Error("助手暂时未能回答，请稍后再试。");
   if(generation.current===current)setAnswer(task.answer);
  }catch(e){if(generation.current===current&&!controller.signal.aborted)setError(e instanceof Error?e.message:"助手暂时不可用")}finally{if(generation.current===current){setPending(false);requestRef.current=null}}
 };
 return <div className="ey-chat-assistant">
  <button className="chat-assistant-toggle" type="button" onClick={()=>{if(open)resetRequest();setOpen(v=>!v)}} aria-expanded={open}><span aria-hidden="true">✧</span>{status.name}</button>
  {open&&<section className="chat-assistant-panel" aria-label="AI 助手"><header><strong><span aria-hidden="true">✧</span> {status.name}</strong><button type="button" aria-label="关闭助手" onClick={()=>{resetRequest();setOpen(false)}}><Icon name="close" size={16}/></button></header>
    <p>只将下方主动输入的这一条问题发送给站主配置的模型服务（{status.provider==="glm"?"智谱 GLM":status.provider==="deepseek"?"DeepSeek":"站点配置的模型"}）。不会上传房间聊天记录，也不会自动发到群里。答复保留 24 小时。</p>
    {!token?<small>进入聊天室后即可提问。</small>:<form onSubmit={e=>{e.preventDefault();void ask()}}>
      <textarea aria-label="向 AI 提问" placeholder="想聊点什么？" maxLength={1000} value={prompt} onChange={e=>setPrompt(e.target.value)} disabled={pending}/>
      <button className="chat-assistant-send" type="submit" disabled={pending||!prompt.trim()}><Icon name="send" size={15}/>{pending?"正在思考…":"同意并提问"}</button>
    </form>}
    {error&&<p role="alert">{error}</p>}
    {answer&&<><div className="chat-assistant-answer" aria-live="polite">{answer}</div>{onShare&&<button className="chat-assistant-send" type="button" onClick={()=>onShare(answer)}>将 AI 回答放入聊天草稿</button>}<button className="chat-assistant-toggle" type="button" onClick={()=>setAnswer("")}>清除本次显示</button></>}
  </section>}
 </div>
}



