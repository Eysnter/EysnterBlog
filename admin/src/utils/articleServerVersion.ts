/** Compare author-editable server fields, not storage URL housekeeping timestamps. */
type ArticleServerFields={id?:number|null;owner_id?:number|null;title?:string|null;description?:string|null;tags?:string|null;published?:string|null;category?:string|null;subcategory?:string|null;pinned?:boolean|null;encrypted?:boolean|null;is_public?:boolean|null;author?:string|null;original_filename?:string|null;etag?:string|null;updated_at?:string|null;file_url?:string|null;proxy_url?:string|null};
const text=(value:unknown)=>typeof value==='string'?value:'';
const tags=(value:unknown)=>text(value).split(/[,，]/).map(t=>t.trim()).filter(Boolean);
export function articleServerFingerprint(file:ArticleServerFields):string{
 return JSON.stringify([file.id??null,file.owner_id??null,text(file.title),text(file.description),tags(file.tags),text(file.published).slice(0,10),text(file.category).trim(),text(file.subcategory).trim(),!!file.pinned,!!file.encrypted,!!file.is_public,text(file.author),text(file.original_filename),text(file.etag)]);
}
/** The update response normally contains full server metadata; for a partial
 * response retain fields known from the preceding read and the explicit save. */
export function savedArticleServerFingerprint(previous:ArticleServerFields,update:ArticleServerFields,response?:ArticleServerFields|null):string{
 const known=Object.fromEntries(Object.entries(response??{}).filter(([,value])=>value!==undefined));
 return articleServerFingerprint({...previous,...update,...known});
}
