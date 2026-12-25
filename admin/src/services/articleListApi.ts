import axios from 'axios';
import { API_BASE_URL, getAuthToken } from '../config/api';
import type { MDFile } from './models/MDFile';

export type ArticleListStatus = 'all'|'public'|'private'|'draft';
export type ArticleListSort = 'default'|'published-desc'|'published-asc'|'created-desc'|'created-asc'|'updated-desc'|'updated-asc';
export interface ArticleListParams {
  skip?:number; limit?:number; search?:string; is_public?:boolean;
  category?:string; subcategory?:string; tag?:string; status?:ArticleListStatus;
  pinned?:boolean; sort?:ArticleListSort; year?:number; date_from?:string; date_to?:string;
}
export interface ArticleListStats {total:number; public:number; private:number; draft:number; pinned:number}
export interface ArticleListOptions {categories:{name:string;subcategories:string[]}[]; tags:string[]; years:number[]}
export interface ArticleListResult {files:MDFile[]; total:number; stats?:ArticleListStats; options?:ArticleListOptions}
export async function listAdminArticles(params:ArticleListParams={}, signal?:AbortSignal):Promise<ArticleListResult> {
  const token=getAuthToken();
  const response=await axios.get<ArticleListResult>(API_BASE_URL+'/api/v1/md-files/',{
    params,signal,withCredentials:true,headers:token?{Authorization:'Bearer '+token}:undefined,
  });
  return response.data;
}
