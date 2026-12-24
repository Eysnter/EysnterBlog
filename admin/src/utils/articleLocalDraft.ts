import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** The editor's complete editable form (not raw API credentials or file objects). */
export interface ArticleForm {
  title: string; description: string; content: string; filename: string;
  tags: string; published: string; category: string; subcategory: string; image: string;
  showCover: boolean; pinned: boolean; encrypted: boolean; is_public: boolean;
}

export function emptyArticleForm(): ArticleForm {
  return { title:'', description:'', content:'', filename:'', tags:'', published:'',
    category:'', subcategory:'', image:'', showCover:true, pinned:false, encrypted:false, is_public:false };
}

const PREFIX='eysnter:article-draft:v1:';
const MAX_CHARS=1_400_000;
const STRINGS=['title','description','content','filename','tags','published','category','subcategory','image'] as const;
const BOOLS=['showCover','pinned','encrypted','is_public'] as const;
type StoredDraft={version:1; at:number; revision:string; form:ArticleForm; writer:string};
type Candidate={record:StoredDraft; raw:string; conflict:boolean};
type DraftArgs={userId:number|null; articleKey:string; ready:boolean; serverProtected?:boolean; form:ArticleForm; baseline:ArticleForm; revision:string; onRestore:(x:ArticleForm)=>void};
export function articleDraftStorageKey(userId:number|null, articleKey:string):string|null {
  if(userId===null||!Number.isSafeInteger(userId)||userId<1||! /^(?:new|[1-9]\d{0,14})$/.test(articleKey))return null;
  return PREFIX+userId+':'+articleKey;
}
function normalized(form:ArticleForm):ArticleForm {
  const result=emptyArticleForm();
  for(const k of STRINGS)result[k]=form[k];
  for(const k of BOOLS)result[k]=form[k];
  return result;
}
function signature(form:ArticleForm){return JSON.stringify(normalized(form))}
function readDraft(raw:string|null):StoredDraft|null {
  if(!raw||raw.length>MAX_CHARS)return null;
  try{
    const d=JSON.parse(raw) as Partial<StoredDraft>;
    if(d.version!==1||typeof d.writer!=='string'||typeof d.revision!=='string'||typeof d.at!=='number'||!Number.isFinite(d.at)||!d.form)return null;
    for(const k of STRINGS)if(typeof d.form[k]!=='string')return null;
    for(const k of BOOLS)if(typeof d.form[k]!=='boolean')return null;
    if(d.form.encrypted)return null;
    return {version:1,at:d.at,writer:d.writer,revision:d.revision,form:normalized(d.form)};
  }catch{return null}
}
const clock=(at:number)=>new Date(at).toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
const STORAGE_ERROR='本地草稿保存不可用，请手动保存文章后再离开。';
const BLOCKED='另一标签页的草稿已更新，本页不能覆盖它；请手动保存或复制正文后再离开。';
const PROTECTED='加密文章不在浏览器缓存正文，请手动保存后再离开。';

/** Local recovery intentionally never writes the article API. The caller owns the
 * server baseline and save action. Compare current storage against the last
 * observed value to avoid deleting or overwriting changes from another tab. */
export function useArticleLocalDraft(args:DraftArgs){
  const key=args.ready?articleDraftStorageKey(args.userId,args.articleKey):null;
  const dirty=STRINGS.some(k=>args.form[k]!==args.baseline[k])||BOOLS.some(k=>args.form[k]!==args.baseline[k]);
  const protectedForm=Boolean(args.serverProtected||args.form.encrypted||args.baseline.encrypted);
  const [candidate,setCandidate]=useState<Candidate|null>(null);
  const [status,setStatus]=useState('尚未编辑');
  const [loadedKey,setLoadedKey]=useState<string|null>(null);
  const [lastAutosaveAt,setLastAutosaveAt]=useState<number|null>(null);
  const observed=useRef<string|null>(null);
  const activeKey=useRef<string|null>(null);
  const candidateRef=useRef<Candidate|null>(null);
  const lastWrittenForm=useRef<string|null>(null);
  const suppressed=useRef(false);
  const blocked=useRef(false);
  const writer=useRef(globalThis.crypto?.randomUUID?.()?? String(Math.random()));
  const latest=useRef({...args,key,dirty,protectedForm});
  useLayoutEffect(()=>{latest.current={...args,key,dirty,protectedForm};},[args,key,dirty,protectedForm]);

  const updateCandidate=useCallback((next:Candidate|null)=>{
    candidateRef.current=next;setCandidate(next);
  },[]);
  const flush=useCallback(()=>{
    const a=latest.current;
    if(!a.dirty)return true;
    if(!a.key||activeKey.current!==a.key){setStatus(STORAGE_ERROR);return false}
    if(candidateRef.current){setStatus('请先选择恢复或放弃上次的草稿。');return false}
    try{
      const raw=localStorage.getItem(a.key);
      if(a.protectedForm){
        if(raw===observed.current&&raw!==null){localStorage.removeItem(a.key);observed.current=null}
        lastWrittenForm.current=null;
        setLastAutosaveAt(null);setStatus(PROTECTED);return false;
      }
      if(suppressed.current)return false;
      if(raw!==observed.current){blocked.current=true;setStatus(BLOCKED);return false}
      if(blocked.current){setStatus(BLOCKED);return false}
      const sig=signature(a.form);
      if(sig===lastWrittenForm.current&&raw!==null)return true;
      const at=Date.now();
      const record:StoredDraft={version:1,revision:a.revision,form:normalized(a.form),writer:writer.current,at};
      const payload=JSON.stringify(record);
      if(payload.length>MAX_CHARS){setStatus('文章过长，无法自动暂存，请手动保存。');return false}
      localStorage.setItem(a.key,payload);
      observed.current=payload;lastWrittenForm.current=sig;
      setLastAutosaveAt(at);setStatus('本地草稿已暂存 '+clock(at));return true;
    }catch{setStatus(STORAGE_ERROR);return false}
  },[]);

  // Scope change: only look up a draft after server load and account verification.
  useEffect(()=>{
    activeKey.current=key;setLoadedKey(null);updateCandidate(null);observed.current=null;
    lastWrittenForm.current=null;setLastAutosaveAt(null);suppressed.current=false;blocked.current=false;
    if(!key){setStatus(args.ready?'身份未确认，暂时无法自动暂存。':'正在加载文章…');return}
    const a=latest.current;
    try{
      const raw=localStorage.getItem(key);observed.current=raw;
      const stored=readDraft(raw);
      if(a.protectedForm){
        // Do not expose a historical unencrypted cache of an article now protected.
        if(raw!==null&&localStorage.getItem(key)===raw){localStorage.removeItem(key);observed.current=null}
        setStatus(PROTECTED);
      }else if(stored&&raw&&signature(stored.form)!==signature(a.baseline)){
        const next={record:stored,raw,conflict:stored.revision!==a.revision};
        updateCandidate(next);setStatus('检测到本地草稿 '+clock(stored.at));
      }else{
        if(raw!==null&&stored&&localStorage.getItem(key)===raw){localStorage.removeItem(key);observed.current=null}
        setStatus('本地自动暂存已启用');
      }
    }catch{setStatus(STORAGE_ERROR)}
    setLoadedKey(key);
  },[key,updateCandidate]); // baseline/revision updates after explicit save are not a scope change

  // A successfully saved baseline releases the suppression against writing a stale
  // dirty render. If a user types again while saving, the caller supplies the saved
  // snapshot as baseline, so their newer changes will still be cached.
  useLayoutEffect(()=>{suppressed.current=false;},[args.baseline,args.form,args.revision]);

  useEffect(()=>{
    if(!key||loadedKey!==key||candidate)return;
    if(!dirty){
      // Returning the form to its server baseline leaves nothing to restore.
      if(lastWrittenForm.current!==null){
        try{
          if(localStorage.getItem(key)===observed.current){
            localStorage.removeItem(key);observed.current=null;lastWrittenForm.current=null;
            setLastAutosaveAt(null);setStatus('本地自动暂存已启用');
          }
        }catch{setStatus(STORAGE_ERROR)}
      }
      if(protectedForm)setStatus(PROTECTED);
      return;
    }
    if(protectedForm){flush();return}
    if(!blocked.current)setStatus('正在暂存本地草稿…');
    const timer=window.setTimeout(flush,550);
    return()=>window.clearTimeout(timer);
  },[key,loadedKey,candidate,dirty,protectedForm,args.form,args.revision,flush]);

  useEffect(()=>{
    const hide=()=>{if(document.visibilityState==='hidden')flush()};
    const depart=()=>{flush()};
    const storage=(event:StorageEvent)=>{
      const a=latest.current;
      if(event.storageArea!==localStorage||event.key!==a.key||!a.key||event.newValue===observed.current)return;
      if(a.protectedForm)return;
      if(a.dirty){blocked.current=true;setStatus(BLOCKED);return}
      observed.current=event.newValue;
      const incoming=readDraft(event.newValue);
      if(incoming&&event.newValue&&signature(incoming.form)!==signature(a.baseline)){
        updateCandidate({record:incoming,raw:event.newValue,conflict:incoming.revision!==a.revision});
        setStatus('另一标签页留下了可恢复的本地草稿 '+clock(incoming.at));
      }else{updateCandidate(null);blocked.current=false;setStatus('本地自动暂存已启用')}
    };
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',depart);window.addEventListener('beforeunload',depart);
    window.addEventListener('storage',storage);
    return()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',depart);window.removeEventListener('beforeunload',depart);window.removeEventListener('storage',storage);};
  },[flush,updateCandidate]);

  const restore=useCallback(()=>{
    const c=candidateRef.current,a=latest.current;
    if(!c||!a.key||a.protectedForm)return;
    try{
      if(localStorage.getItem(a.key)!==c.raw){setStatus(BLOCKED);return}
      observed.current=c.raw;lastWrittenForm.current=signature(c.record.form);
      blocked.current=false;updateCandidate(null);
      a.onRestore(normalized(c.record.form));
      setLastAutosaveAt(c.record.at);setStatus('已恢复本地草稿 '+clock(c.record.at)+'，尚未保存到服务器');
    }catch{setStatus(STORAGE_ERROR)}
  },[updateCandidate]);

  const discard=useCallback(()=>{
    const a=latest.current,c=candidateRef.current;
    if(!a.key)return;
    try{
      if(localStorage.getItem(a.key)!==(c?.raw??observed.current)){setStatus(BLOCKED);return}
      localStorage.removeItem(a.key);observed.current=null;lastWrittenForm.current=null;
      blocked.current=false;updateCandidate(null);setLastAutosaveAt(null);
      setStatus('本地草稿已放弃');
    }catch{setStatus(STORAGE_ERROR)}
  },[updateCandidate]);

  const markSaved=useCallback(()=>{
    const a=latest.current;
    suppressed.current=true;
    if(a.key&&activeKey.current===a.key){
      try{
        if(localStorage.getItem(a.key)===observed.current){
          localStorage.removeItem(a.key);observed.current=null;blocked.current=false;
        }
      }catch{/* server save already succeeded; preserve any inaccessible cache */}
    }
    lastWrittenForm.current=null;setLastAutosaveAt(null);updateCandidate(null);setStatus('文章已保存 '+clock(Date.now()));
  },[updateCandidate]);

  const publicCandidate=key&&loadedKey===key&&candidate?{at:candidate.record.at,conflict:candidate.conflict}:null;
  return {dirty,candidate:publicCandidate,restore,discard,flush,markSaved,status,lastAutosaveAt};
}
