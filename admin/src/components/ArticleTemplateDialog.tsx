import {useEffect,useLayoutEffect,useId,useRef,useState} from 'react';
import {FileText,FolderOpen,Plus,Pencil,Trash2,X,Copy} from 'lucide-react';
import {BUILTIN_ARTICLE_TEMPLATES,ARTICLE_TEMPLATE_MAX_BODY,ARTICLE_TEMPLATE_MAX_COUNT,ARTICLE_TEMPLATE_MAX_NAME,loadCustomArticleTemplates,saveCustomArticleTemplate,deleteCustomArticleTemplate,type ArticleTemplate,type ArticleTemplateMetadata} from '../utils/articleTemplates';
import './ArticleTemplateDialog.css';

export interface ArticleTemplateDialogProps{
 accountId:number|null;
 selectedSource?:string;
 onApply:(template:ArticleTemplate)=>void;
 onCancel:()=>void;
}
type Form={id?:string;name:string;description:string;body:string;metadata:ArticleTemplateMetadata;source:'manual'|'article'};
const blankForm=():Form=>({name:'',description:'',body:'',metadata:{},source:'manual'});
const storage=()=>{try{return window.localStorage}catch{return null}};
const fields:[keyof ArticleTemplateMetadata,string][]=[['title','文章标题'],['description','文章摘要'],['tags','标签'],['category','一级分类'],['subcategory','二级分类']];

export default function ArticleTemplateDialog({accountId,selectedSource,onApply,onCancel}:ArticleTemplateDialogProps){
 const id=useId(),dialog=useRef<HTMLDialogElement>(null);
 const canManage=typeof accountId==='number'&&Number.isSafeInteger(accountId)&&accountId>0;
 const [customState,setCustomState]=useState(()=>({account:accountId,templates:canManage?loadCustomArticleTemplates(storage(),accountId):[]}));
 const custom=canManage&&customState.account===accountId?customState.templates:[];
 const [selectedId,setSelectedId]=useState<string>(BUILTIN_ARTICLE_TEMPLATES[0]?.id??'');
 const [editing,setEditing]=useState<Form|null>(null);
 const [error,setError]=useState(''),[deleting,setDeleting]=useState(false),[notice,setNotice]=useState('');
 const chosen=[...BUILTIN_ARTICLE_TEMPLATES,...custom].find(t=>t.id===selectedId)??BUILTIN_ARTICLE_TEMPLATES[0];
 const isCustom=!!chosen&&custom.some(t=>t.id===chosen.id);
 useEffect(()=>{setCustomState({account:accountId,templates:canManage?loadCustomArticleTemplates(storage(),accountId):[]});setEditing(null);setDeleting(false);setSelectedId(BUILTIN_ARTICLE_TEMPLATES[0]?.id??'');setError('');setNotice('')},[accountId,canManage]);
 useLayoutEffect(()=>{const el=dialog.current;el?.showModal();return()=>{if(el?.open)el.close()}},[]);
 const select=(template:ArticleTemplate)=>{setSelectedId(template.id);setEditing(null);setDeleting(false);setError('');setNotice('')};
 const startEdit=(template?:ArticleTemplate,fromArticle=false)=>{if(!canManage)return;setDeleting(false);setError('');setNotice('');if(template)setEditing({id:template.id,name:template.name,description:template.description,body:template.body,metadata:{...template.metadata},source:'manual'});else setEditing({...blankForm(),body:fromArticle?selectedSource??'':'',source:fromArticle?'article':'manual'})};
 const save=()=>{if(!editing||!canManage||customState.account!==accountId)return;const {source,...input}=editing;const result=saveCustomArticleTemplate(storage(),accountId,input,source==='article'?{source,encrypted:false,serverProtected:false}:{source});if(!result.ok){setError(result.error);return}setCustomState({account:accountId,templates:result.templates});if(result.template)setSelectedId(result.template.id);setEditing(null);setError('');setNotice('模板已保存到当前账号在本机的模板库。')};
 const remove=()=>{if(!chosen||!isCustom||!canManage)return;const result=deleteCustomArticleTemplate(storage(),accountId,chosen.id);if(!result.ok){setError(result.error);return}setCustomState({account:accountId,templates:result.templates});setSelectedId(BUILTIN_ARTICLE_TEMPLATES[0]?.id??'');setDeleting(false);setError('');setNotice('模板已删除。')};
 useEffect(()=>{if(editing){const frame=requestAnimationFrame(()=>dialog.current?.querySelector<HTMLInputElement>('input[aria-label="模板名称"]')?.focus({preventScroll:true}));return()=>cancelAnimationFrame(frame)}},[!!editing]);
 const setField=(key:keyof ArticleTemplateMetadata,value:string)=>setEditing(t=>t?{...t,metadata:{...t.metadata,[key]:value}}:null);
 return <dialog className="atd-dialog" ref={dialog} aria-labelledby={id+'-title'} onCancel={e=>{e.preventDefault();if(editing){setEditing(null);setError('')}else if(deleting){setDeleting(false)}else onCancel()}}>
  <header className="atd-header"><div><h2 id={id+'-title'}>文章模板</h2><p>从结构开始创作，不会直接发布或保存文章。</p></div><button className="atd-icon" type="button" aria-label="关闭文章模板" onClick={onCancel}><X size={20}/></button></header>
  <div className={"atd-layout"+(editing?" atd-editing":"")}>
   <aside className="atd-library" aria-label="模板库">
    <section><h3><FolderOpen size={15}/>内置模板</h3><div className="atd-list">{BUILTIN_ARTICLE_TEMPLATES.map(t=><button type="button" key={t.id} aria-pressed={!editing&&chosen?.id===t.id} onClick={()=>select(t)}><FileText size={16}/><span>{t.name}</span></button>)}</div></section>
    {canManage&&<section><h3><FolderOpen size={15}/>本机自定义 <small>{custom.length}/{ARTICLE_TEMPLATE_MAX_COUNT}</small></h3><div className="atd-list">{custom.map(t=><button type="button" key={t.id} aria-pressed={!editing&&chosen?.id===t.id} onClick={()=>select(t)}><FileText size={16}/><span>{t.name}</span></button>)}</div>{!custom.length&&<p>还没有自定义模板。</p>}<div className="atd-create"><button type="button" onClick={()=>startEdit()} disabled={custom.length>=ARTICLE_TEMPLATE_MAX_COUNT}><Plus size={15}/>新建模板</button>{selectedSource!==undefined&&selectedSource.length>0&&<button type="button" onClick={()=>startEdit(undefined,true)} disabled={custom.length>=ARTICLE_TEMPLATE_MAX_COUNT}><Copy size={15}/>用选中文字新建</button>}</div></section>}
   </aside>
   <section className="atd-detail" aria-label={editing?'编辑自定义模板':'模板预览'}>
    {editing?<>
     <h3>{editing.id?'编辑自定义模板':'新建自定义模板'}</h3>
     <label>名称<input aria-label="模板名称" value={editing.name} maxLength={ARTICLE_TEMPLATE_MAX_NAME} onChange={e=>setEditing(t=>t?{...t,name:e.target.value}:null)} placeholder="例如 每周学习笔记"/></label>
     <label>简介（可选）<input aria-label="模板简介" value={editing.description} maxLength={240} onChange={e=>setEditing(t=>t?{...t,description:e.target.value}:null)} placeholder="说明使用场景"/></label>
     <label>Markdown 正文<textarea aria-label="模板正文" value={editing.body} maxLength={ARTICLE_TEMPLATE_MAX_BODY} onChange={e=>setEditing(t=>t?{...t,body:e.target.value}:null)} placeholder="# {{title}}"/></label>
     <details className="atd-meta"><summary>预填文章信息（可选）</summary>{fields.map(([key,label])=><label key={key}>{label}<input value={editing.metadata[key]??''} maxLength={500} onChange={e=>setField(key,e.target.value)}/></label>)}</details>
     <p className="atd-help">变量：<code>{'{{title}}'}</code> 文章标题，<code>{'{{date}}'}</code> 当前日期。其他标记保持原样，不执行脚本。</p>
     <p className="atd-help">自定义模板保存在当前账号的本浏览器中。请勿保存密码、密钥或隐私正文。</p>
    </>:chosen?<><div className="atd-detail-title"><h3>{chosen.name}</h3>{isCustom&&<div><button type="button" onClick={()=>startEdit(chosen)} aria-label="编辑模板"><Pencil size={15}/>编辑</button><button type="button" onClick={()=>setDeleting(true)} aria-label="删除模板"><Trash2 size={15}/>删除</button></div>}</div><p className="atd-description">{chosen.description}</p>
     {deleting&&<div className="atd-confirm" role="alert">确定删除“{chosen.name}”？<button type="button" onClick={()=>setDeleting(false)}>返回</button><button type="button" onClick={remove}>确认删除</button></div>}
     <div className="atd-preview"><small>MARKDOWN 结构预览</small><pre>{chosen.body||'（空白正文）'}</pre></div>
     {chosen.metadata&&fields.some(([key])=>!!chosen.metadata?.[key])&&<div className="atd-meta-preview"><strong>预填文章信息</strong>{fields.map(([key,label])=>chosen.metadata?.[key]&&<p key={key}>{label}：{chosen.metadata[key]}</p>)}</div>}
     <p className="atd-help">变量：<code>{'{{title}}'}</code> 文章标题，<code>{'{{date}}'}</code> 当前日期。</p>
    </>:<p>没有可用模板。</p>}
    {error&&<p className="atd-error" role="alert">{error}</p>}{notice&&<p className="atd-notice" role="status">{notice}</p>}
   </section>
  </div>
  <footer className="atd-footer">{editing?<><button type="button" onClick={()=>{setEditing(null);setError('')}}>返回模板库</button><button type="button" className="atd-primary" onClick={save} disabled={!editing.name.trim()||!canManage}>保存模板</button></>:<><button type="button" onClick={onCancel}>取消</button><button type="button" className="atd-primary" disabled={!chosen||deleting} onClick={()=>chosen&&onApply(chosen)}>使用模板</button></>}</footer>
 </dialog>
}
