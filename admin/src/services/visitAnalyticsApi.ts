import axios from 'axios';
import {API_BASE_URL,getAuthToken} from '../config/api';
import {validateVisitSummary,validateVisitSettings,type VisitAnalyticsDays,type VisitSettings} from '../utils/visitAnalyticsData';
const base=API_BASE_URL+'/api/v1/visit-analytics';
function config(signal?:AbortSignal){const token=getAuthToken();return{withCredentials:true,signal,headers:token?{Authorization:'Bearer '+token}:undefined};}
export async function readVisitSummary(days:VisitAnalyticsDays,signal?:AbortSignal,siteId=1){const result=await axios.get(base+'/summary',{...config(signal),params:{days,siteId}});return validateVisitSummary(result.data,days);}
export async function readVisitSettings(signal?:AbortSignal,siteId=1){const result=await axios.get(base+'/settings',{...config(signal),params:{siteId}});return validateVisitSettings(result.data);}
export async function writeVisitSettings(settings:VisitSettings,siteId=1){const result=await axios.patch(base+'/settings',validateVisitSettings(settings),{...config(),params:{siteId}});return validateVisitSettings(result.data);}

export interface VisitSite extends VisitSettings{id:number;name:string;origin:string;active:boolean}
export interface VisitEvent{key:string;count:number;sessions:number}
export interface FunnelStep{kind:'path'|'event';key:string}
export interface VisitFunnel{id:number;name:string;steps:FunnelStep[]}
export interface FunnelReport{steps:(FunnelStep&{count:number})[];converted:number;rate:number}
export interface VisitVitals{key:string;count:number;p50:number|null;p75:number|null}
const sitePath=(id:number)=>{if(!Number.isSafeInteger(id)||id<1)throw Error('Invalid site');return base+'/sites/'+id};
export async function readVisitSites(signal?:AbortSignal){const r=await axios.get<VisitSite[]>(base+'/sites',config(signal));if(!Array.isArray(r.data))throw Error('Invalid sites');return r.data;}
export async function createVisitSite(value:{name:string;origin:string}){return (await axios.post<VisitSite>(base+'/sites',value,config())).data}
export async function updateVisitSite(id:number,value:{name?:string;active?:boolean}){return (await axios.patch<VisitSite>(sitePath(id),value,config())).data}
export async function readEventKeys(id:number,signal?:AbortSignal){return (await axios.get<{keys:string[]}>(sitePath(id)+'/event-keys',config(signal))).data.keys}
export async function writeEventKeys(id:number,keys:string[]){return (await axios.put<{keys:string[]}>(sitePath(id)+'/event-keys',{keys},config())).data.keys}
export async function readVisitEvents(id:number,days:VisitAnalyticsDays,signal?:AbortSignal){return (await axios.get<{events:VisitEvent[]}>(sitePath(id)+'/events',{...config(signal),params:{days}})).data.events}
export async function readVisitFunnels(id:number,signal?:AbortSignal){return (await axios.get<{funnels:VisitFunnel[]}>(sitePath(id)+'/funnels',config(signal))).data.funnels}
export async function createVisitFunnel(id:number,value:Omit<VisitFunnel,'id'>){return (await axios.post<VisitFunnel>(sitePath(id)+'/funnels',value,config())).data}
export async function updateVisitFunnel(id:number,funnelId:number,value:Omit<VisitFunnel,'id'>){return (await axios.put<VisitFunnel>(sitePath(id)+'/funnels/'+funnelId,value,config())).data}
export async function deleteVisitFunnel(id:number,funnelId:number){await axios.delete(sitePath(id)+'/funnels/'+funnelId,config())}
export async function readFunnelReport(id:number,funnelId:number,days:VisitAnalyticsDays,signal?:AbortSignal){return (await axios.get<FunnelReport>(sitePath(id)+'/funnels/'+funnelId+'/report',{...config(signal),params:{days}})).data}
export async function readVisitPerformance(id:number,days:VisitAnalyticsDays,signal?:AbortSignal){return (await axios.get<{metrics:VisitVitals[]}>(sitePath(id)+'/performance',{...config(signal),params:{days}})).data.metrics}

export async function readVisitOnline(siteId:number,signal?:AbortSignal){
 const r=await axios.get<{online:number;asOf:string}>(base+'/online',{...config(signal),params:{siteId}});
 if(!Number.isSafeInteger(r.data?.online)||r.data.online<0||typeof r.data.asOf!=='string'||!Number.isFinite(Date.parse(r.data.asOf)))throw Error('Invalid online snapshot');
 return r.data;
}
