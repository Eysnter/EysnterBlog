export type ArticleEditorDirection = 'forward'|'backward'|'none';
export interface ArticleEditorSnapshot {
  value:string;
  start:number;
  end:number;
  direction:ArticleEditorDirection;
  scroll:number;
}
export type ArticleTemplateMetaKey='title'|'description'|'tags'|'category'|'subcategory';
export type ArticleTemplateMetaValues=Partial<Record<ArticleTemplateMetaKey,string>>;
type MetaChange={before:ArticleTemplateMetaValues;after:ArticleTemplateMetaValues};
type Entry={snapshot:ArticleEditorSnapshot;meta?:MetaChange};
type HistoryResult=ArticleEditorSnapshot&{metadataRestore?:ArticleTemplateMetaValues};
type Group = {type:string; at:number; end:number; value:string};
const grouped = new Set(['insertText','insertCompositionText','deleteContentBackward','deleteContentForward']);
const metaKeys=['title','description','tags','category','subcategory'] as const;
function validMeta(meta?:MetaChange):MetaChange|undefined{
  if(!meta)return undefined;
  const before:ArticleTemplateMetaValues={},after:ArticleTemplateMetaValues={};
  for(const key of metaKeys){
    const a=meta.before[key],b=meta.after[key];
    if(typeof a==='string'&&typeof b==='string'&&a!==b){before[key]=a;after[key]=b}
  }
  return Object.keys(before).length?{before,after}:undefined;
}
function safeMetaForRestore(meta:MetaChange|undefined,current:ArticleTemplateMetaValues|undefined,direction:'undo'|'redo'){
  if(!meta||!current)return undefined;
  const before:ArticleTemplateMetaValues={},after:ArticleTemplateMetaValues={};
  for(const key of metaKeys){
    const expected=direction==='undo'?meta.after[key]:meta.before[key];
    if(typeof expected==='string'&&current[key]===expected){
      before[key]=meta.before[key];after[key]=meta.after[key];
    }
  }
  return Object.keys(before).length?{before,after}:undefined;
}

/** One mounted article/account owns this bounded RAM history. Template metadata
 * travels only with its own transaction; manually edited fields are never
 * overwritten by a later undo/redo. Never persist the history. */
export class ArticleEditorHistory {
  private past:Entry[]=[];
  private future:Entry[]=[];
  private group:Group|null=null;
  private total=0;
  value:string; private readonly limit:number;private readonly chars:number;
  constructor(value:string,limit=80,chars=8_000_000){this.value=value;this.limit=limit;this.chars=chars;}
  get canUndo(){return this.past.length>0}
  get canRedo(){return this.future.length>0}
  reset(value:string){this.value=value;this.past=[];this.future=[];this.group=null;this.total=0}
  breakGroup(){this.group=null}
  private prune(){
    while(this.past.length+this.future.length>this.limit ||
      (this.total>this.chars&&this.past.length+this.future.length>1)){
      const old=this.past.shift()??this.future.shift();
      if(!old)break;
      this.total-=old.snapshot.value.length;
    }
  }
  record(before:ArticleEditorSnapshot,after:ArticleEditorSnapshot,type:string,at=performance.now(),metadata?:MetaChange){
    const meta=validMeta(metadata);
    if(before.value===after.value&&!meta)return;
    if(before.value!==this.value)this.reset(before.value);
    const merge=!meta&&grouped.has(type)&&this.group?.type===type&&at-this.group.at<850&&
      before.start===before.end&&before.start===this.group.end&&before.value===this.group.value;
    this.total-=this.future.reduce((n,s)=>n+s.snapshot.value.length,0);this.future=[];
    if(!merge){this.past.push({snapshot:before,meta});this.total+=before.value.length;}
    this.value=after.value;
    this.group=!meta&&grouped.has(type)&&after.start===after.end?{type,at,end:after.end,value:after.value}:null;
    this.prune();
  }
  undo(current:ArticleEditorSnapshot,currentMeta?:ArticleTemplateMetaValues):HistoryResult|undefined{
    if(current.value!==this.value){this.reset(current.value);return undefined}
    const prior=this.past.pop();if(!prior)return undefined;
    const meta=safeMetaForRestore(prior.meta,currentMeta,'undo');
    this.total+=current.value.length-prior.snapshot.value.length;
    this.future.push({snapshot:current,meta});this.value=prior.snapshot.value;this.group=null;this.prune();
    return meta?{...prior.snapshot,metadataRestore:meta.before}:prior.snapshot;
  }
  redo(current:ArticleEditorSnapshot,currentMeta?:ArticleTemplateMetaValues):HistoryResult|undefined{
    if(current.value!==this.value){this.reset(current.value);return undefined}
    const next=this.future.pop();if(!next)return undefined;
    const meta=safeMetaForRestore(next.meta,currentMeta,'redo');
    this.total+=current.value.length-next.snapshot.value.length;
    this.past.push({snapshot:current,meta});this.value=next.snapshot.value;this.group=null;this.prune();
    return meta?{...next.snapshot,metadataRestore:meta.after}:next.snapshot;
  }
}
