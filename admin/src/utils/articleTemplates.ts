/** Article templates are an explicit browser-local library, not an article
 * API. No executable template language, network access, or implicit copy. */
export interface ArticleTemplateMetadata {title?:string;description?:string;tags?:string;category?:string;subcategory?:string}
export interface ArticleTemplate {id:string;name:string;description:string;body:string;metadata?:ArticleTemplateMetadata;builtin?:boolean}
export interface ArticleTemplateInput {id?:string;name:string;description?:string;body:string;metadata?:ArticleTemplateMetadata}
export interface ArticleTemplateSaveContext {source:'manual'|'article';encrypted?:boolean;serverProtected?:boolean}
export interface ArticleTemplateVariables {title?:string;date?:string}
export type ArticleTemplateMutation={ok:true;templates:ArticleTemplate[];template?:ArticleTemplate}|{ok:false;error:string};
export type ArticleTemplateStorage=Pick<Storage,'getItem'|'setItem'>;
export const ARTICLE_TEMPLATE_MAX_BODY=50_000;
export const ARTICLE_TEMPLATE_MAX_COUNT=24;
export const ARTICLE_TEMPLATE_MAX_NAME=80;
const MAX_DESCRIPTION=500,MAX_STORAGE=600_000;
const PREFIX='eysnter:article-templates:v1:';
const KEYS=['title','description','tags','category','subcategory'] as const;
const LIMITS:Record<(typeof KEYS)[number],number>={title:500,description:2000,tags:1000,category:100,subcategory:100};
const customId=/^custom-[a-zA-Z0-9-]{6,80}$/;
const controls=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const built=(id:string,name:string,description:string,body:string):ArticleTemplate=>Object.freeze({id:'builtin-'+id,name,description,body,builtin:true});
export const BUILTIN_ARTICLE_TEMPLATES:readonly ArticleTemplate[]=Object.freeze([
 built('blank','空白文章','从空白开始自由创作。',''),
 built('tutorial','技术教程','适合记录可复现的技术步骤和实践。',['## 背景与目标','','介绍 {{title}} 的目标、读者和前置知识。','','## 准备工作','','- 环境与版本','- 所需材料','','## 实现步骤','','### 第一步','','### 第二步','','## 验证结果','','## 常见问题','','## 总结',''].join('\n')),
 built('project','项目实战','适合软件项目、功能实现及过程复盘。',['## 项目简介','','## 需求与目标','','## 技术选型','','| 技术 | 用途 |','| --- | --- |','|  |  |','','## 系统设计','','## 核心实现','','## 测试与成果','','## 遇到的问题与改进',''].join('\n')),
 built('notes','学习笔记','适合课程、读书或技术知识梳理。',['## 学习主题：{{title}}','','## 核心概念','','- ','','## 示例与实践','','## 容易混淆的知识点','','## 小结与待复习',''].join('\n')),
 built('diary','日常随笔','适合生活记录、日记和阶段感想。',['## {{date}}','','## 今天发生的事','','## 我的感想','','## 值得记住的事','','## 下一步计划',''].join('\n')),
]);
export function articleTemplateStorageKey(userId:number|null):string|null{
 return Number.isSafeInteger(userId)&&typeof userId==='number'&&userId>0?PREFIX+userId:null;
}
function normalizeMetadata(raw:unknown):ArticleTemplateMetadata|undefined|null{
 if(raw===undefined)return undefined;
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const source=raw as Record<string,unknown>,result:ArticleTemplateMetadata={};
 for(const key of KEYS){if(!Object.hasOwn(source,key))continue;const v=source[key];if(typeof v!=='string'||v.length>LIMITS[key]||controls.test(v))return null;result[key]=v;}
 return Object.keys(result).length?result:undefined;
}
function normalizeInput(raw:unknown,id:string):ArticleTemplate|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||!customId.test(id))return null;
 const input=raw as Record<string,unknown>;
 if(typeof input.name!=='string'||!input.name.trim()||input.name.trim().length>ARTICLE_TEMPLATE_MAX_NAME||/[\r\n]/.test(input.name)||controls.test(input.name))return null;
 const description=input.description===undefined?'':input.description;
 if(typeof description!=='string'||description.length>MAX_DESCRIPTION||controls.test(description))return null;
 if(typeof input.body!=='string'||input.body.length>ARTICLE_TEMPLATE_MAX_BODY||controls.test(input.body))return null;
 const metadata=normalizeMetadata(input.metadata);if(metadata===null)return null;
 return {id,name:input.name.trim(),description:description.trim(),body:input.body,...(metadata?{metadata}:{}),builtin:false};
}
/** Only exact, explicitly supported tokens; replacement values are treated as
 * text and substituted once, never reparsed as a second template. */
function plain(v:string|undefined,max:number){return typeof v==='string'?v.replace(/[\r\n\t]+/g,' ').replace(/[\x00-\x1f\x7f]/g,'').slice(0,max):undefined}
function markdownLiteral(v:string){return v.replace(/[\\\x60*_~\[\]<>#!|:+.-]/g,'\\$&')}
function replaceTokens(value:string,variables:ArticleTemplateVariables,markdown:boolean){
 const title=plain(variables.title,500),date=typeof variables.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(variables.date)?variables.date:undefined;
 return value.replace(/\{\{(title|date)\}\}/g,(whole,key:string)=>{
  const v=key==='title'?title:date;if(v===undefined)return whole;
  return markdown&&key==='title'?markdownLiteral(v):v;
 });
}
export function renderArticleTemplate(template:ArticleTemplate,variables:ArticleTemplateVariables={}):{body:string;metadata:ArticleTemplateMetadata}{
 const body=typeof template?.body==='string'?template.body:'';
 const metadata:ArticleTemplateMetadata={},valid=normalizeMetadata(template?.metadata);
 if(valid)for(const key of KEYS){const v=valid[key];if(v!==undefined){const resolved=replaceTokens(v,variables,false);metadata[key]=resolved.slice(0,LIMITS[key]);}}
 return {body:replaceTokens(body,variables,true),metadata};
}
type RecordV1={version:1;templates:ArticleTemplate[]};
function read(storage:ArticleTemplateStorage,key:string):RecordV1|null{
 try{
  const raw=storage.getItem(key);if(raw===null)return {version:1,templates:[]};if(!raw||raw.length>MAX_STORAGE)return null;
  const value=JSON.parse(raw) as {version?:unknown;templates?:unknown};
  if(value?.version!==1||!Array.isArray(value.templates)||value.templates.length>ARTICLE_TEMPLATE_MAX_COUNT)return null;
  const templates:ArticleTemplate[]=[],ids=new Set<string>();
  for(const rawTemplate of value.templates){if(!rawTemplate||typeof rawTemplate!=='object'||typeof rawTemplate.id!=='string'||ids.has(rawTemplate.id)||rawTemplate.builtin===true||rawTemplate.encrypted===true||rawTemplate.serverProtected===true)return null;
   const normalized=normalizeInput(rawTemplate,rawTemplate.id);if(!normalized)return null;ids.add(normalized.id);templates.push(normalized);}
  return {version:1,templates};
 }catch{return null}
}
export function loadCustomArticleTemplates(storage:ArticleTemplateStorage|null,userId:number|null):ArticleTemplate[]{
 const key=articleTemplateStorageKey(userId);return storage&&key?read(storage,key)?.templates??[]:[];
}
const error=(message:string):ArticleTemplateMutation=>({ok:false,error:message});
function mutate(storage:ArticleTemplateStorage|null,userId:number|null,fn:(templates:ArticleTemplate[])=>ArticleTemplateMutation):ArticleTemplateMutation{
 const key=articleTemplateStorageKey(userId);
 if(!storage||!key)return error('请先登录，或检查浏览器本地存储是否可用。');
 const current=read(storage,key);if(!current)return error('本地模板数据异常或不可读取，为避免覆盖原数据，本次操作未保存。');
 try{
  const changed=fn(current.templates);if(!changed.ok)return changed;
  const payload=JSON.stringify({version:1,templates:changed.templates});if(payload.length>MAX_STORAGE)return error('本地模板总容量已达上限，请先删除不需要的模板。');
  storage.setItem(key,payload);return changed;
 }catch{return error('本地模板保存失败，请检查浏览器存储空间。')}
}
function uniqueId(templates:ArticleTemplate[]){
 for(let i=0;i<10;i++){
  const id='custom-'+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
  if(customId.test(id)&&!templates.some(t=>t.id===id))return id;
 }
 return null;
}
export function saveCustomArticleTemplate(storage:ArticleTemplateStorage|null,userId:number|null,input:ArticleTemplateInput,context:ArticleTemplateSaveContext):ArticleTemplateMutation{
 // The caller must explicitly identify copied article text, and both
 // protection flags must have been resolved to false. Never cache protected
 // article content, even if its current form happens to show encrypted=false.
 if(!context||!['manual','article'].includes(context.source)||context.encrypted===true||context.serverProtected===true||
  context.source==='article'&&(context.encrypted!==false||context.serverProtected!==false))return error('加密或受保护文章的内容不能保存到本地模板。');
 return mutate(storage,userId,templates=>{
  const id=input?.id,index=id===undefined?-1:templates.findIndex(t=>t.id===id);
  if(id!==undefined&&index<0)return error('该自定义模板不存在或不可修改。');
  if(index<0&&templates.length>=ARTICLE_TEMPLATE_MAX_COUNT)return error('自定义模板已达到数量上限。');
  const nextId=id??uniqueId(templates);if(!nextId)return error('无法创建模板标识，请重试。');
  const template=normalizeInput(input,nextId);if(!template)return error('请检查模板名称、正文长度和元数据格式。');
  const next=[...templates];if(index<0)next.push(template);else next[index]=template;
  return {ok:true,templates:next,template};
 });
}
export function renameCustomArticleTemplate(storage:ArticleTemplateStorage|null,userId:number|null,id:string,name:string):ArticleTemplateMutation{
 return mutate(storage,userId,templates=>{
  const index=templates.findIndex(t=>t.id===id);if(index<0)return error('该自定义模板不存在或不可修改。');
  const template=normalizeInput({...templates[index],name},id);if(!template)return error('模板名称无效或过长。');
  const next=[...templates];next[index]=template;return {ok:true,templates:next,template};
 });
}
export function deleteCustomArticleTemplate(storage:ArticleTemplateStorage|null,userId:number|null,id:string):ArticleTemplateMutation{
 return mutate(storage,userId,templates=>{
  if(!templates.some(t=>t.id===id))return error('该自定义模板不存在或不可删除。');
  return {ok:true,templates:templates.filter(t=>t.id!==id)};
 });
}