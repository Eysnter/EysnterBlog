import {useEffect,useState} from 'react';
import axios from 'axios';
import {API_BASE_URL,getAuthToken} from '../config/api';
import './ChatProfileAdmin.css';
type Profile={identity:{id:number;nickname:string};status:string;bio:string;availability:string;badge:string;badge_color:string};
export default function ChatProfileAdmin({identityId}:{identityId:number}){
 const [data,setData]=useState<Profile|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(false),[clearStatus,setClearStatus]=useState(false),[clearBio,setClearBio]=useState(false);
 const path=API_BASE_URL+'/api/v1/chat-admin/profiles/'+identityId;
 const config=()=>({headers:{Authorization:'Bearer '+(getAuthToken()??'')}});
 useEffect(()=>{if(!open)return;const a=new AbortController();setData(null);setError('');axios.get<Profile>(path,{...config(),signal:a.signal}).then(r=>setData(r.data)).catch(e=>{if(!a.signal.aborted)setError(e.response?.data?.detail?.message||'资料读取失败')});return()=>a.abort()},[open,path]);
 async function save(){if(!data)return;setBusy(true);setError('');try{const r=await axios.patch<Profile>(path,{badge:data.badge,badge_color:data.badge_color,clear_status:clearStatus,clear_bio:clearBio},config());setData(r.data);setClearStatus(false);setClearBio(false);setError('已保存')}catch(e){setError(axios.isAxiosError(e)?e.response?.data?.detail?.message||'保存失败':'保存失败')}finally{setBusy(false)}}
 return <div className="cha-profile-admin"><button type="button" className="cha-profile-button" onClick={()=>setOpen(v=>!v)}>{open?'收起资料管理':'资料与徽章'}</button>{open&&<div className="cha-profile-admin-form">{data&&<><small>状态：{data.status||'未填写'} · {data.availability}</small><small style={{overflowWrap:'anywhere'}}>简介：{data.bio||'未填写'}</small><label>自定义徽章<input maxLength={24} value={data.badge} onChange={e=>setData({...data,badge:e.target.value})}/></label><label>徽章颜色<select value={data.badge_color} onChange={e=>setData({...data,badge_color:e.target.value})}>{[['mint','薄荷'],['blue','天空'],['peach','蜜桃'],['violet','紫罗兰'],['gold','金黄']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label><input type="checkbox" checked={clearStatus} onChange={e=>setClearStatus(e.target.checked)}/>清空状态签名</label><label><input type="checkbox" checked={clearBio} onChange={e=>setClearBio(e.target.checked)}/>清空个人简介</label><button type="button" className="cha-profile-button" disabled={busy} onClick={()=>void save()}>{busy?'保存中…':'保存徽章与清理操作'}</button></>}{error&&<small role="status">{error}</small>}{!data&&!error&&<small>正在加载资料…</small>}</div>}</div>
}

