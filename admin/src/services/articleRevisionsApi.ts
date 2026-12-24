import { request } from './core/request';
import { OpenAPI } from './core/OpenAPI';
export interface ArticleRevisionSummary {
  id:number;file_id:number;title:string|null;created_at:string;
  source_updated_at?:string|null;source_etag?:string|null;
}
export interface ArticleRevisionList {revisions:ArticleRevisionSummary[];protected:boolean}
export interface ArticleRevisionDetail extends ArticleRevisionSummary {content:string}
const endpoint='/api/v1/md-files/{file_id}/revisions';
export function listArticleRevisions(fileId:number){
 return request<ArticleRevisionList>(OpenAPI,{method:'GET',url:endpoint,path:{file_id:fileId},query:{limit:20}});
}
export function readArticleRevision(fileId:number,revisionId:number){
 return request<ArticleRevisionDetail>(OpenAPI,{method:'GET',url:endpoint+'/{revision_id}',path:{file_id:fileId,revision_id:revisionId}});
}
