import axios from 'axios';
import { API_BASE_URL,getAuthToken } from '../config/api';
const baseUrl=API_BASE_URL+'/api/v1/site-stats';
const config=()=>({withCredentials:true,headers:getAuthToken()?{Authorization:'Bearer '+getAuthToken()}:undefined});
export interface SiteStatsOverview{uptime_days:number;uptime_hours:number;start_time:string}
export interface LiveLogItem{id:number;ip:string;location:string;method:string;path:string;referrer:string|null;time:string}
export interface LiveLogsResponse{logs:LiveLogItem[];last_id:number}
/** Operations only. Visitor metrics, trends and rankings live in visitAnalyticsApi. */
export const siteStatsApi={
 getUptime:()=>axios.get<SiteStatsOverview>(baseUrl+'/',config()).then(r=>r.data),
 getLiveLogs:(afterId:number,limit=50)=>axios.get<LiveLogsResponse>(baseUrl+'/live-logs',{...config(),params:{after_id:afterId,limit}}).then(r=>r.data),
};
