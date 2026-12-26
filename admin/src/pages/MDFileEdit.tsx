import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, Sparkles, Loader2, Maximize2, Minimize2, Settings2, PanelLeft, PanelRight, Columns2, GripVertical, List, X, FileText, Tags, Image as ImageIcon, ShieldCheck, RotateCcw, Link2, Unlink2, LayoutTemplate, History, Ellipsis } from 'lucide-react';
import { MdService } from '../services';
import type { MDFileCreate, MDFileUpdate, MDFileWithContent } from '../services';
import { aiApi } from '../services/aiApi';
import { parseFrontmatter, serializeFrontmatter, mergeArticleServerMetadata, type FrontmatterMeta } from '../utils/frontmatter';
import { requestError } from '../utils/requestError';
import { articleServerFingerprint, savedArticleServerFingerprint } from '../utils/articleServerVersion';
import { useToast } from '../components/useToast';
import { getCurrentUser } from '../utils/auth';
import { emptyArticleForm, useArticleLocalDraft, type ArticleForm } from '../utils/articleLocalDraft';
import ArticleStudioPreview from '../components/ArticleStudioPreview';
import ArticleEditorToolbar, {type ArticleEditorAssists} from '../components/ArticleEditorToolbar';
import ArticleTableEditorDialog from '../components/ArticleTableEditorDialog';
import ArticleTemplateDialog from '../components/ArticleTemplateDialog';
import ArticleRevisionDialog, {type ArticleRevisionItem} from '../components/ArticleRevisionDialog';
import {renderArticleTemplate,type ArticleTemplate} from '../utils/articleTemplates';
import {listArticleRevisions,readArticleRevision} from '../services/articleRevisionsApi';
import {detectArticleTable,hasArticleTableContext,canInsertArticleTable,createArticleTable,serializeArticleTable,applyArticleTable,type ArticleTable,type ArticleTableMatch} from '../utils/articleTableEditor';
import { applyArticleEditorCommand } from '../utils/articleEditorCommands';
import { articleTemplate } from '../utils/articleEditorTemplates';
import { ArticleEditorHistory, type ArticleEditorSnapshot, type ArticleTemplateMetaValues } from '../utils/articleEditorHistory';
import { collectExternalImageOrigins } from '../utils/articleImagePolicy';
import { sourceLineAtPosition } from '../utils/articleEditorLineMap';
import ArticleMarkdownSourceEditor, { type ArticleSourceHandle } from '../components/ArticleMarkdownSourceEditor';
import ArticleSourceOutline from '../components/ArticleSourceOutline';
import { formatArticleMarkdown } from '../utils/articleEditorFormatter';
import {articleReadingStats} from '../utils/articleReadingStats';
import './MDFileEdit.css';
import './ArticleDraft.css';
import './ArticleWorkbench.css';

/** 正文标题大纲项：line 为正文行号（0 起），level 为 # 层级（1~6） */
interface HeadingItem {
  line: number;
  level: number;
  text: string;
}

/** 从 Markdown 正文解析标题大纲；跳过代码围栏内的 # 注释行 */
function parseHeadings(content: string): HeadingItem[] {
  const items: HeadingItem[] = [];
  let fence:{char:string;length:number}|null=null;
  content.split('\n').forEach((text,i)=>{
    const delimiter=text.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if(fence){if(delimiter&&delimiter[1][0]===fence.char&&delimiter[1].length>=fence.length&&!delimiter[2].trim())fence=null;return}
    if(delimiter){fence={char:delimiter[1][0],length:delimiter[1].length};return}
    const m=text.match(/^ {0,3}(#{1,6})\s+(.+?)\s*$/);
    if(m){
      const title=m[2].replace(/!\[[^\]]*\](?:\((?:[^()]|\([^()]*\))*\)|\[[^\]]*\])/g,'').replace(/\s+#+\s*$/,'').trim();
      if(!title)return;
      items.push({line:i,level:m[1].length,text:title});
    }
  });
  return items;
}

export default function MDFileEdit() {
  const { id } = useParams<{ id: string }>();
  const [account,setAccount]=useState<number|null>(null),[identityError,setIdentityError]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    async function verify(){try{const u=await getCurrentUser();if(!Number.isSafeInteger(u?.id)||u.id<1)throw Error('identity');if(active){setAccount(u.id);setIdentityError(false)}}catch{if(active)setIdentityError(true)}}
    void verify();const resume=()=>{if(document.visibilityState==='visible')void verify()};document.addEventListener('visibilitychange',resume);
    return()=>{active=false;document.removeEventListener('visibilitychange',resume)};
  },[retry]);
  if(account===null)return identityError?<div className="wc-alert" role="alert">未能确认当前账号，暂不读取本机草稿。 <button type="button" onClick={()=>setRetry(n=>n+1)}>重试</button></div>:<div className="wc-loading">正在确认编辑账号…</div>;
  return <ArticleEditor key={account+':'+(id??'new')} id={id} userId={account}/>;
}
const phoneWorkbenchQuery='(max-width:760px), (pointer:coarse) and (max-width:1024px)';
const isPhoneWorkbench=()=>window.matchMedia?.(phoneWorkbenchQuery)?.matches??(window.innerWidth<=760);
const revisionOf=(file:{updated_at?:string|null;etag?:string|null})=>[file.updated_at||'',file.etag||''].join('|');

function LeaveEditor({onStay,onLeave,saving,local}:{onStay:()=>void;onLeave:()=>void;saving:boolean;local:string}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const d=ref.current;if(!d)return;if(!d.open)d.showModal();return()=>d.close()},[]);
  return <dialog ref={ref} className="article-leave" aria-labelledby="ad-leave-title" onCancel={e=>{e.preventDefault();onStay()}}>
    <h2 id="ad-leave-title">离开文章编辑器？</h2><p>{saving?'正在保存到博客，请等待本次提交结束。':'还有修改没有保存到博客。'}</p><small>{local}</small>
    <footer><button type="button" autoFocus className="wc-btn wc-btn-primary" onClick={onStay}>继续编辑</button><button type="button" disabled={saving} className="wc-btn wc-btn-secondary" onClick={onLeave}>离开编辑器</button></footer>
  </dialog>;
}

function ArticleEditor({ id,userId }: { id?: string;userId:number }) {
  const isEdit = !!id;
  const pending = useRef(false);
  const serverFingerprint=useRef<string|null>(null);
  const toast=useToast();
  const original = useRef<{ content: string; meta: FrontmatterMeta } | undefined>(undefined);
  const [ready, setReady] = useState(!isEdit);
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();

  const [formData,setFormData]=useState<ArticleForm>(emptyArticleForm);
  const [baseline,setBaseline]=useState<ArticleForm>(emptyArticleForm);
  const [revision,setRevision]=useState('');
  const [compareLatest,setCompareLatest]=useState(false);
  const [serverProtected,setServerProtected]=useState(false);
  const [lastSaved,setLastSaved]=useState(()=>{const s=window.history.state?.usr;return s?.savedArticleId===Number(id)&&typeof s?.articleSavedAt==='number'?new Date(s.articleSavedAt).toLocaleTimeString('zh-CN'):''}),[serverChanged,setServerChanged]=useState(false),[unlocated,setUnlocated]=useState(false);
  const bypass=useRef(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [aiTagging, setAiTagging] = useState(false);
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>(()=>isPhoneWorkbench()?'edit':'split');
  const workbench=useRef<HTMLDivElement>(null), splitRoot=useRef<HTMLDivElement>(null);
  const [full,setFull]=useState(false),[immersiveFallback,setImmersiveFallback]=useState(false);
  const [metadata,setMetadata]=useState(false),[outline,setOutline]=useState(false);
  const [mobileMore,setMobileMore]=useState(false);
  const mobileMoreButton=useRef<HTMLButtonElement>(null),mobileMoreMenu=useRef<HTMLDivElement>(null);
  const metadataDialog=useRef<HTMLDialogElement>(null);
  const [settingsForm,setSettingsForm]=useState<ArticleForm|null>(null);
  const settings=settingsForm??formData, settingsSession=useRef(0);
  const [settingsTab,setSettingsTab]=useState<'basic'|'cover'|'publish'|'advanced'>('basic');
  const [taxonomy,setTaxonomy]=useState<{categories:string[];subcategories:string[];tags:string[]}>({categories:[],subcategories:[],tags:[]});
  const [newTag,setNewTag]=useState('');
  function openSettings(){settingsSession.current++;setSettingsForm({...formData});setSettingsTab('basic');setNewTag('');setMetadata(true)}
  function closeSettings(){settingsSession.current++;setMetadata(false);setSettingsForm(null)}
  function updateSettings(edit:(prev:ArticleForm)=>ArticleForm){setSettingsForm(prev=>prev?edit(prev):prev)}
  function applySettings(){if(!settingsForm||aiTagging)return;setFormData(prev=>({...settingsForm,content:prev.content}));closeSettings()}
  function addTag(raw:string){const items=[...new Set(raw.split(/[,，]/).map(x=>x.trim()).filter(Boolean))];if(!items.length)return;updateSettings(prev=>({...prev,tags:[...new Set([...prev.tags.split(/[,，]/).map(x=>x.trim()).filter(Boolean),...items])].join(', ')}));setNewTag('')}
  useEffect(()=>{if(!metadata)return;let active=true;const req=MdService.listMdFilesApiV1MdFilesGet(0,100);void req.then(result=>{if(!active)return;const values=(input:(string|null|undefined)[])=>[...new Set(input.map(x=>(x??'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN')).slice(0,100);setTaxonomy({categories:values(result.files.map(f=>f.category)),subcategories:values(result.files.map(f=>f.subcategory)),tags:values(result.files.flatMap(f=>(f.tags??'').split(/[,，]/)))})}).catch(()=>{});return()=>{active=false;req.cancel()}},[metadata]);
  const [sourceFont,setSourceFont]=useState(()=>{try{const n=Number(localStorage.getItem('eysnter:article-editor-font:v1'));return n>=12&&n<=24?n:15}catch{return 15}});
  function changeSourceFont(n:number){setSourceFont(n);try{localStorage.setItem('eysnter:article-editor-font:v1',String(n))}catch{/* optional browser preference */}}
  const previewSurface=useRef<HTMLDivElement>(null);
  const [previewWidth,setPreviewWidth]=useState(0),[surfaceWidth,setSurfaceWidth]=useState(720);
  const [approvedOrigins,setApprovedOrigins]=useState<string[]>([]),[imageNotice,setImageNotice]=useState('');
  useLayoutEffect(()=>{
    const dialog=metadataDialog.current;if(!dialog)return;
    if(metadata&&!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','')}
    else if(!metadata&&dialog.open){if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open')}
  },[metadata]);
  useLayoutEffect(()=>{
    const el=previewSurface.current;if(!el)return;
    const measure=()=>{if(el.clientWidth>0)setSurfaceWidth(el.clientWidth)};
    measure();if(typeof ResizeObserver==='undefined')return;
    const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()
  },[ready,loading]);
  const [split,setSplit]=useState(42),[resizing,setResizing]=useState(false),[narrow,setNarrow]=useState(()=>isPhoneWorkbench());
  const [device,setDevice]=useState<'desktop'|'tablet'|'mobile'>(()=>isPhoneWorkbench()?'mobile':'desktop');
  const [previewTheme,setPreviewTheme]=useState<'admin'|'auto'|'light'|'dark'>('admin');
  const [zoom,setZoom]=useState<'fit'|'device'|'1'>('fit');
  const deviceWidth={desktop:1440,tablet:820,mobile:390}[device];
  const maxPreviewWidth=Math.max(220,Math.min(deviceWidth,Math.floor(surfaceWidth)));
  const minPreviewWidth=Math.min(320,Math.max(200,maxPreviewWidth-40));
  const effectivePreviewWidth=previewWidth?Math.min(maxPreviewWidth,Math.max(minPreviewWidth,previewWidth)):0;
  function toggleExternalImages(){
    if(approvedOrigins.length){setApprovedOrigins([]);setImageNotice('外站图片已停止加载');return}
    const origins=collectExternalImageOrigins(formData.content,formData.showCover?formData.image:undefined);
    if(!origins.length){setImageNotice('当前没有可授权的外站图片');return}
    if(window.confirm('本次仅允许从以下图床读取图片：\n'+origins.join('\n')+'\n\n图床可获知你的网络地址；不发送草稿正文、标题或登录凭证。关闭或重新打开文章后自动恢复禁止。')){setApprovedOrigins(origins);setImageNotice('已允许 '+origins.length+' 个图床 · 仅本次')}
  }
  const effectiveMode=narrow&&viewMode==='split'?'edit':viewMode;
  const snapshot=useRef<{start:number;end:number;scroll:number;line:number;width:number;direction:'forward'|'backward'|'none'|null}|null>(null);
  const fullscreen=full||immersiveFallback;
  useEffect(()=>{
    const sync=()=>setFull(document.fullscreenElement===workbench.current);
    document.addEventListener('fullscreenchange',sync);
    return()=>document.removeEventListener('fullscreenchange',sync);
  },[]);
  useLayoutEffect(()=>{
    const root=workbench.current;if(!root)return;
    const media=window.matchMedia?.(phoneWorkbenchQuery);
    const measure=()=>setNarrow((root.clientWidth>0&&root.clientWidth<=760)||(media?.matches??(window.innerWidth<=760)));
    measure();const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):null;ro?.observe(root);media?.addEventListener?.('change',measure);return()=>{ro?.disconnect();media?.removeEventListener?.('change',measure)};
  },[]);
  // The keyboard can resize the visual viewport without updating layout viewport units.
  // Keep the current editor DOM mounted and let its own scrolling own the writing area.
  useLayoutEffect(()=>{
    const root=workbench.current;if(!root)return;
    const media=window.matchMedia?.(phoneWorkbenchQuery),viewport=window.visualViewport;
    let frame=0;
    const updateVisibleHeight=()=>{
      if(!(media?.matches??(window.innerWidth<=760))){root.style.removeProperty('--aw-visible-height');return}
      const bottom=viewport?viewport.height+viewport.offsetTop:window.innerHeight;
      const available=Math.max(0,Math.floor(bottom-root.getBoundingClientRect().top));
      root.style.setProperty('--aw-visible-height',available+'px');
    };
    const measure=()=>{window.cancelAnimationFrame?.(frame);if(window.requestAnimationFrame)frame=window.requestAnimationFrame(updateVisibleHeight);else updateVisibleHeight()};
    measure();window.addEventListener('resize',measure);viewport?.addEventListener('resize',measure);viewport?.addEventListener('scroll',measure);media?.addEventListener?.('change',measure);
    return()=>{window.cancelAnimationFrame?.(frame);window.removeEventListener('resize',measure);viewport?.removeEventListener('resize',measure);viewport?.removeEventListener('scroll',measure);media?.removeEventListener?.('change',measure);root.style.removeProperty('--aw-visible-height')}
  },[fullscreen]);
  useEffect(()=>{
    if(!mobileMore)return;
    const outside=(e:PointerEvent)=>{if(!mobileMoreMenu.current?.contains(e.target as Node)&&!mobileMoreButton.current?.contains(e.target as Node))setMobileMore(false)};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setMobileMore(false);mobileMoreButton.current?.focus({preventScroll:true})}};
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);
    const frame=requestAnimationFrame(()=>mobileMoreMenu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true}));
    return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);cancelAnimationFrame(frame)}
  },[mobileMore]);
  useEffect(()=>{if(!narrow)setMobileMore(false)},[narrow]);
  const focusFeature=(ref:{current:HTMLButtonElement|null})=>{const el=ref.current;if(el?.getClientRects().length)el.focus({preventScroll:true});else mobileMoreButton.current?.focus({preventScroll:true})};
  useEffect(()=>{
    if(!fullscreen)return;
    const previous=document.body.style.overflow;
    if(immersiveFallback)document.body.style.overflow='hidden';
    const key=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog[open]'))return;
      e.preventDefault();
      if(immersiveFallback)setImmersiveFallback(false);
      else if(document.fullscreenElement===workbench.current)void document.exitFullscreen().catch(()=>{});
    };
    document.addEventListener('keydown',key);return()=>{if(immersiveFallback)document.body.style.overflow=previous;document.removeEventListener('keydown',key)};
  },[fullscreen,immersiveFallback]);
  async function toggleWorkbenchFullscreen(){
    rememberEditor();
    if(immersiveFallback){setImmersiveFallback(false);return}
    if(document.fullscreenElement===workbench.current){await document.exitFullscreen();return}
    closeSettings();
    try{if(!workbench.current?.requestFullscreen)throw Error('unsupported');await workbench.current.requestFullscreen()}
    catch{setImmersiveFallback(true)}
  }
  const adjustSplit=(value:number)=>setSplit(Math.max(28,Math.min(68,value)));
  const dragPointer=useRef<number|null>(null);
  useEffect(()=>{
    if(!resizing)return;
    const move=(e:PointerEvent)=>{if(e.pointerId!==dragPointer.current)return;const rect=splitRoot.current?.getBoundingClientRect();if(rect?.width)adjustSplit(Math.round((e.clientX-rect.left)/rect.width*100));};
    const stop=(e:PointerEvent)=>{if(e.pointerId===dragPointer.current){dragPointer.current=null;setResizing(false)}};
    const blur=()=>{dragPointer.current=null;setResizing(false)};
    window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',stop,true);window.addEventListener('pointercancel',stop,true);window.addEventListener('blur',blur);
    return()=>{window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',stop,true);window.removeEventListener('pointercancel',stop,true);window.removeEventListener('blur',blur)};
  },[resizing]);



  const draft=useArticleLocalDraft({userId,articleKey:id??'new',ready:ready&&!loading,serverProtected:serverProtected||!!settingsForm?.encrypted,form:formData,baseline,revision,onRestore:setFormData});
  const blocker=useBlocker(({currentLocation,nextLocation})=>!bypass.current&&(draft.dirty||pending.current)&&
    (currentLocation.pathname!==nextLocation.pathname||currentLocation.search!==nextLocation.search));
  useEffect(()=>{
    if(!draft.dirty&&!saving)return;
    const unload=(e:BeforeUnloadEvent)=>{draft.flush();e.preventDefault();e.returnValue=''};
    window.addEventListener('beforeunload',unload);return()=>window.removeEventListener('beforeunload',unload);
  },[draft.dirty,draft.flush,saving]);

  // The one source editor owns text, exact selection and scroll geometry.
  const sourceEditorRef=useRef<ArticleSourceHandle>(null);
  const [editorAssists,setEditorAssists]=useState<ArticleEditorAssists>({smartInput:true,folding:true,highlight:true});
  const [tableSession,setTableSession]=useState<{before:ArticleEditorSnapshot;existing:ArticleTableMatch|null;table:ArticleTable}|null>(null);
  const [editorNotice,setEditorNotice]=useState('');
  const [templateSession,setTemplateSession]=useState<{before:ArticleEditorSnapshot;accountId:number|null;selectedSource?:string}|null>(null);
  const [revisionDialogOpen,setRevisionDialogOpen]=useState(false),[revisionItems,setRevisionItems]=useState<ArticleRevisionItem[]>([]);
  const [revisionSelected,setRevisionSelected]=useState<string|number|null>(null),[revisionBody,setRevisionBody]=useState<string|null>(null);
  const [revisionLoading,setRevisionLoading]=useState(false),[revisionError,setRevisionError]=useState(''),[revisionNotice,setRevisionNotice]=useState('');
  const [revisionProtected,setRevisionProtected]=useState(false);
  const revisionsRequest=useRef(0),revisionChangedDraft=useRef(false),featureOpening=useRef(false);
  const historyButton=useRef<HTMLButtonElement>(null),templateButton=useRef<HTMLButtonElement>(null);
  const protectedArticle=serverProtected||baseline.encrypted||formData.encrypted;
  const revisionBaseNotice='已保存基线为本次编辑加载的服务器版本；历史仅从功能启用后的成功保存开始生成，不会补造旧版本。';

  const [scrollSync,setScrollSync]=useState(true);
  const [syncTarget,setSyncTarget]=useState<{line:number;sequence:number}>();
  const syncSequence=useRef(0),lastSentLine=useRef<number|null>(null);
  const editorScrollFrame=useRef(0),editorCursorUntil=useRef(0),previewFollowFrame=useRef(0);
  const expectedEditorScroll=useRef<{top:number;until:number}|null>(null);
  const composing=useRef(false),compositionBase=useRef<ArticleEditorSnapshot|null>(null);
  const editHistory=useRef(new ArticleEditorHistory(formData.content));
  const selectionAfterCommand=useRef<{snapshot:ArticleEditorSnapshot;restoreScroll:boolean}|null>(null);
  const [,refreshHistory]=useState(0);
  const [sourceProgress,setSourceProgress]=useState(0);
  const directoryButton=useRef<HTMLButtonElement>(null);
  function editorSnapshot(editor:ArticleSourceHandle):ArticleEditorSnapshot{
    return {value:editor.getValue(),...editor.getSelection(),scroll:editor.getScrollTop()};
  }
  function placeEditorSnapshot(next:ArticleEditorSnapshot,restoreScroll:boolean){
    const editor=sourceEditorRef.current;if(!editor)return;
    if(!editor.isVisible()){editor.setSelection(next.start,next.end,next.direction);snapshot.current={start:next.start,end:next.end,direction:next.direction,line:sourceLineAtPosition(next.value,next.start),scroll:next.scroll,width:0};return}
    if(!document.querySelector('dialog[open]'))editor.focus();
    editor.setSelection(next.start,next.end,next.direction);
    let target=next.scroll;
    if(!restoreScroll){
      const line=sourceLineAtPosition(next.value,next.direction==='backward'?next.start:next.end);
      const anchorTop=editor.scrollTopForLine(line);
      if(anchorTop<target-80||anchorTop>target+Math.max(0,editor.getViewportHeight()-110))target=anchorTop;
    }
    setEditorScroll(editor,target);
    followCursor(editor,true);
  }
  function applyEditorSnapshot(next:ArticleEditorSnapshot,restoreScroll:boolean,metadataRestore?:ArticleTemplateMetaValues){
    const editor=sourceEditorRef.current;if(!editor)return;
    if(editor.getValue()===next.value){if(metadataRestore&&Object.keys(metadataRestore).length)setFormData(prev=>({...prev,...metadataRestore}));placeEditorSnapshot(next,restoreScroll);refreshHistory(n=>n+1);return}
    selectionAfterCommand.current={snapshot:next,restoreScroll};
    setFormData(prev=>({...prev,...metadataRestore,content:next.value}));
    refreshHistory(n=>n+1);
  }
  function closeTemplateDialog(){
    const session=templateSession;setTemplateSession(null);
    requestAnimationFrame(()=>{const editor=sourceEditorRef.current;if(editor?.isVisible()&&session&&editor.getValue()===session.before.value){editor.focus();editor.setSelection(session.before.start,session.before.end,session.before.direction);setEditorScroll(editor,session.before.scroll)}else focusFeature(templateButton)});
  }
  async function openTemplateDialog(){
    if(isEdit||!ready||saving||draft.candidate||featureOpening.current||tableSession)return;
    featureOpening.current=true;setEditorNotice('');
    try{
      const identity=await getCurrentUser();if(identity?.id!==userId)throw Error('identity');
      const editor=sourceEditorRef.current;if(!editor)return;
      const before=editorSnapshot(editor);
      setTemplateSession({before,accountId:protectedArticle?null:userId,selectedSource:!protectedArticle&&before.end>before.start?before.value.slice(before.start,before.end):undefined});
    }catch{setEditorNotice('无法确认当前账号，暂不读取自定义模板。')}
    finally{featureOpening.current=false}
  }
  function applyArticleTemplate(template:ArticleTemplate){
    const session=templateSession,editor=sourceEditorRef.current;
    if(!session||!editor||isEdit||saving||draft.candidate)return;
    if(editor.getValue()!==session.before.value){setTemplateSession(null);setEditorNotice('正文已经改变，请重新打开模板以免覆盖其他编辑。');return}
    const localDate=new Date(),date=[localDate.getFullYear(),String(localDate.getMonth()+1).padStart(2,'0'),String(localDate.getDate()).padStart(2,'0')].join('-');
    const resolved=renderArticleTemplate(template,{title:formData.title,date});
    if(session.before.value.trim()&&resolved.body!==session.before.value&&!window.confirm('当前新稿已有正文。应用模板会替换正文（可撤销），已有文章信息保留。确定应用？'))return;
    const beforeMeta:ArticleTemplateMetaValues={},afterMeta:ArticleTemplateMetaValues={};
    for(const key of ['title','description','tags','category','subcategory'] as const){
      const value=resolved.metadata[key];
      if(typeof value==='string'&&value.trim()&&!formData[key].trim()){
        beforeMeta[key]=formData[key];afterMeta[key]=value;
      }
    }
    const next:ArticleEditorSnapshot={...session.before,value:resolved.body,start:0,end:0,direction:'none',scroll:0};
    editHistory.current.record(session.before,next,'command',performance.now(),{before:beforeMeta,after:afterMeta});
    setTemplateSession(null);setEditorNotice('模板已应用于草稿，可撤销；未保存文章');
    applyEditorSnapshot(next,true,afterMeta);
    requestAnimationFrame(()=>{const source=sourceEditorRef.current;if(source?.isVisible()&&source.getValue()===next.value&&!document.querySelector('dialog[open]'))source.focus()});
  }
  function clearRevisionDialog(){
    revisionsRequest.current++;setRevisionDialogOpen(false);setRevisionItems([]);setRevisionSelected(null);setRevisionBody(null);setRevisionError('');setRevisionNotice('');setRevisionLoading(false);setRevisionProtected(false);
  }
  function closeRevisionDialog(){
    clearRevisionDialog();
    requestAnimationFrame(()=>{const editor=sourceEditorRef.current;if(revisionChangedDraft.current&&editor?.isVisible())editor.focus();else focusFeature(historyButton);revisionChangedDraft.current=false});
  }
  async function openRevisionDialog(){
    if(!isEdit||!id||!ready||loading||saving||draft.candidate||serverChanged||protectedArticle||featureOpening.current||tableSession)return;
    featureOpening.current=true;const sequence=++revisionsRequest.current;
    revisionChangedDraft.current=false;setRevisionDialogOpen(true);setRevisionLoading(true);setRevisionItems([]);setRevisionBody(null);setRevisionSelected(null);setRevisionProtected(false);setRevisionError('');setRevisionNotice(revisionBaseNotice);
    try{
      const identity=await getCurrentUser();if(identity?.id!==userId)throw Error('identity');
      const result=await listArticleRevisions(Number(id));
      if(sequence!==revisionsRequest.current)return;
      if(result.protected===true){setRevisionProtected(true);return}
      if(!Array.isArray(result.revisions))throw Error('revisions');
      const items:ArticleRevisionItem[]=result.revisions.slice(0,20).filter(r=>Number.isSafeInteger(r.id)&&r.id>0&&r.file_id===Number(id)).map(r=>({id:r.id,date:r.created_at,title:typeof r.title==='string'?r.title.slice(0,200):undefined}));
      setRevisionItems([{id:'saved',label:'当前已保存版本',title:baseline.title},...items]);
      setRevisionSelected('saved');setRevisionBody(baseline.content);
    }catch{
      if(sequence===revisionsRequest.current){setRevisionItems([]);setRevisionBody(null);setRevisionError('无法读取授权版本记录，请检查登录及服务后重新打开。')}
    }finally{
      featureOpening.current=false;
      if(sequence===revisionsRequest.current)setRevisionLoading(false);
    }
  }
  async function selectRevision(idToRead:string|number){
    if(!id||!revisionDialogOpen||protectedArticle||revisionProtected||!revisionItems.some(r=>r.id===idToRead))return;
    const sequence=++revisionsRequest.current;
    setRevisionSelected(idToRead);setRevisionBody(null);setRevisionError('');setRevisionNotice(revisionBaseNotice);
    if(idToRead==='saved'){setRevisionBody(baseline.content);setRevisionLoading(false);return}
    if(typeof idToRead!=='number'||!Number.isSafeInteger(idToRead)||idToRead<1)return;
    setRevisionLoading(true);
    try{
      const result=await readArticleRevision(Number(id),idToRead);
      if(sequence!==revisionsRequest.current)return;
      if(result.id!==idToRead||result.file_id!==Number(id)||typeof result.content!=='string'||result.content.length>1_400_000)throw Error('revision');
      const parsed=parseFrontmatter(result.content);
      if(parsed.meta.encrypted){setRevisionProtected(true);setRevisionItems([]);return}
      setRevisionBody(parsed.body);
    }catch{
      if(sequence===revisionsRequest.current){setRevisionBody(null);setRevisionItems([]);setRevisionSelected(null);setRevisionError('该版本已不可读取（权限、保护状态或历史可能已变更），请关闭重试。')}
    }finally{if(sequence===revisionsRequest.current)setRevisionLoading(false)}
  }
  function restoreArticleRevision(body:string,all:boolean){
    const editor=sourceEditorRef.current;
    if(!editor||!revisionDialogOpen||protectedArticle||revisionProtected||revisionLoading||revisionError||revisionBody===null||serverChanged||saving||draft.candidate||typeof body!=='string'||body.length>1_400_000)return;
    const before=editorSnapshot(editor);
    if(before.value!==formData.content){setRevisionNotice('草稿已更新，请重新查看差异，未应用恢复。');return}
    if(body===before.value)return;
    let first=0;while(first<before.value.length&&first<body.length&&before.value.charCodeAt(first)===body.charCodeAt(first))first++;
    const next:ArticleEditorSnapshot={...before,value:body,start:first,end:first,direction:'none'};
    editHistory.current.record(before,next,'command');
    revisionChangedDraft.current=true;
    if(all)closeRevisionDialog();else setRevisionNotice('已恢复本变化块到当前草稿。关闭对比后可撤销；没有保存至服务器。');
    setEditorNotice(all?'已恢复历史正文到当前草稿，可撤销；未保存文章':'已恢复历史变化块到当前草稿，可撤销');
    applyEditorSnapshot(next,false);
  }
  function closeTableEditor(){
    const session=tableSession;setTableSession(null);
    requestAnimationFrame(()=>{const editor=sourceEditorRef.current;if(!editor||!session||editor.getValue()!==session.before.value)return;editor.focus();editor.setSelection(session.before.start,session.before.end,session.before.direction);setEditorScroll(editor,session.before.scroll)});
  }
  function applyTableEditor(model:ArticleTable):string|void{
    const session=tableSession,editor=sourceEditorRef.current;
    if(!session||!editor)return '表格会话已结束，请重新打开。';
    if(editor.getValue()!==session.before.value)return '正文已改变，请取消后重新打开，避免覆盖其他编辑。';
    if(session.existing&&JSON.stringify(model)===JSON.stringify(session.table)){closeTableEditor();return}
    if(serializeArticleTable(model,session.existing?.eol??'\n')===null)return '此表格无法安全转换为 Markdown，请检查内容或大小。';
    const edited=applyArticleTable(session.before.value,session.before,model,session.existing);
    if(edited.value===session.before.value)return '未修改正文：当前表格范围或格式不能安全应用。';
    const next:ArticleEditorSnapshot={...session.before,...edited,direction:edited.direction??session.before.direction};
    editHistory.current.record(session.before,next,'command');
    setTableSession(null);setEditorNotice('表格已应用，可撤销');
    applyEditorSnapshot(next,false);
  }
  function runEditorCommand(command:string,option?:string){
    const editor=sourceEditorRef.current;
    if(!editor||effectiveMode==='preview'||composing.current||saving||draft.candidate||unlocated||tableSession||templateSession||revisionDialogOpen)return;
    setEditorNotice('');
    const before=editorSnapshot(editor),history=editHistory.current;
    if(command==='undo'||command==='redo'){
      const next=command==='undo'?history.undo(before,formData):history.redo(before,formData);
      if(next)applyEditorSnapshot(next,true,next.metadataRestore);
      return;
    }
    if(command==='table'){
      const existing=detectArticleTable(before.value,before);
      if(!existing&&(hasArticleTableContext(before.value,before)||!canInsertArticleTable(before.value,before))){
        setEditorNotice('此选区位于复杂表格、代码或扩展块内，无法安全打开网格；请保留原 Markdown，或在普通段落插入新表。');
        editor.focus();return;
      }
      setTableSession({before,existing,table:existing?.table??createArticleTable()});return;
    }
    let templateCommand=command,templateOption=option,templateSelection=before.value.slice(before.start,before.end),insertionStart=before.start;
    if(command==='paste-code'){
      try{
        if(!option||option.length>750000)throw Error('paste');
        const parsed=JSON.parse(option);
        if(!parsed||typeof parsed.paste!=='string'||!parsed.paste.length||parsed.paste.length>120000)throw Error('paste');
        templateCommand='code';templateOption=JSON.stringify({language:parsed.language,title:parsed.title,highlight:parsed.highlight,lineNumbers:parsed.lineNumbers});
        templateSelection=parsed.paste;insertionStart=before.end;
      }catch{setEditorNotice('无法安全插入这段代码，请缩短内容或直接编辑 Markdown。');editor.focus();return}
    }
    const advanced=command!=='format-markdown'?articleTemplate(templateCommand,templateOption,templateSelection):undefined;
    if(command==='paste-code'&&!advanced){setEditorNotice('这段代码超过模板安全范围，请直接编辑 Markdown。');editor.focus();return}
    let next:ArticleEditorSnapshot;
    if(advanced){
      const left=before.value.slice(0,insertionStart),right=before.value.slice(before.end);
      const prefix=!left||left.endsWith('\n\n')?'':left.endsWith('\n')?'\n':'\n\n';
      const suffix=!right||right.startsWith('\n\n')?'':right.startsWith('\n')?'\n':'\n\n';
      next={...before,value:left+prefix+advanced.text+suffix+right,start:left.length+prefix.length+advanced.selectStart,end:left.length+prefix.length+advanced.selectEnd};
    }else{
      const edited=command==='format-markdown'?formatArticleMarkdown(before.value,before):applyArticleEditorCommand(before.value,before,command,option);
      next={...before,...edited,direction:edited.direction??before.direction};
    }
    if(next.value===before.value&&next.start===before.start&&next.end===before.end){editor.focus();return}
    history.record(before,next,'command');
    applyEditorSnapshot(next,false);
  }
  function handleEditorChange(value:string,before:ArticleEditorSnapshot,after:ArticleEditorSnapshot,inputType:string){
    if(!composing.current)editHistory.current.record(before,after,inputType);
    else if(!compositionBase.current)compositionBase.current=before;
    setFormData(prev=>({...prev,content:value}));
    const editor=sourceEditorRef.current;if(editor)followCursor(editor);
  }
  function handleComposition(active:boolean){
    const editor=sourceEditorRef.current;
    if(active){cancelPreviewFollow();composing.current=true;compositionBase.current=editor?editorSnapshot(editor):null;editHistory.current.breakGroup();return}
    composing.current=false;
    if(editor&&compositionBase.current){
      editHistory.current.record(compositionBase.current,editorSnapshot(editor),'composition');
      refreshHistory(n=>n+1);
    }
    compositionBase.current=null;
    if(editor)followCursor(editor,true);
  }
  function handleEditorSelection(reason:'cursor'|'pointer'){
    const editor=sourceEditorRef.current;if(!editor||composing.current)return;
    if(reason==='pointer')editHistory.current.breakGroup();
    followCursor(editor);
  }
  function handleEditorKeyDown(e:KeyboardEvent){
    if(e.isComposing||composing.current)return;
    if(e.ctrlKey||e.metaKey){
      const key=e.key.toLowerCase();
      const command=e.altKey?undefined:key==='z'?(e.shiftKey?'redo':'undo'):key==='y'?'redo':!e.shiftKey?({b:'bold',i:'italic',u:'underline',k:'link'} as Record<string,string>)[key]:undefined;
      if(command){e.preventDefault();runEditorCommand(command);return}
    }
    if(e.key==='Tab'){
      const source=sourceEditorRef.current;if(source){const {value,start,end}=editorSnapshot(source),lineStart=value.lastIndexOf('\n',Math.max(0,start-1))+1,line=value.slice(lineStart,value.indexOf('\n',lineStart)<0?undefined:value.indexOf('\n',lineStart));
      if(value.slice(start,end).includes('\n')||/^\s*(?:[-+*]|\d+[.)])\s+/.test(line)){e.preventDefault();runEditorCommand(e.shiftKey?'outdent':'indent');return}}
    }
    if(['PageUp','PageDown'].includes(e.key))markEditorScrollIntent();
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.key))editHistory.current.breakGroup();
  }
  useLayoutEffect(()=>{
    const pendingSelection=selectionAfterCommand.current;
    if(pendingSelection&&pendingSelection.snapshot.value===formData.content){
      const editor=sourceEditorRef.current;
      if(editor?.getValue()===formData.content){selectionAfterCommand.current=null;placeEditorSnapshot(pendingSelection.snapshot,pendingSelection.restoreScroll)}
      else{
        const raf=requestAnimationFrame(()=>{const current=sourceEditorRef.current;if(selectionAfterCommand.current===pendingSelection&&current?.getValue()===pendingSelection.snapshot.value){selectionAfterCommand.current=null;placeEditorSnapshot(pendingSelection.snapshot,pendingSelection.restoreScroll)}});return()=>cancelAnimationFrame(raf);
      }
    }else if(!composing.current&&editHistory.current.value!==formData.content){
      selectionAfterCommand.current=null;editHistory.current.reset(formData.content);compositionBase.current=null;
      refreshHistory(n=>n+1);
    }
  },[formData.content]);
  const syncActive=effectiveMode==='split'&&scrollSync&&ready&&!loading;
  const syncActiveRef=useRef(syncActive);syncActiveRef.current=syncActive;
  function sendEditorLine(line:number,force=false){
    if(!syncActiveRef.current||!Number.isFinite(line)||line<1||line>1000000)return;
    if(!force&&lastSentLine.current!==null&&Math.abs(lastSentLine.current-line)<.04)return;
    lastSentLine.current=line;
    setSyncTarget({line,sequence:++syncSequence.current});
  }
  function setEditorScroll(editor:ArticleSourceHandle,top:number){
    const expected=Math.max(0,Math.min(editor.getScrollHeight()-editor.getViewportHeight(),top));
    expectedEditorScroll.current={top:expected,until:performance.now()+500};
    editor.setScrollTop(expected);
    expectedEditorScroll.current.top=editor.getScrollTop();
    updateProgress(editor);
  }
  function updateProgress(editor:ArticleSourceHandle){
    setSourceProgress(Math.round(100*editor.getScrollTop()/Math.max(1,editor.getScrollHeight()-editor.getViewportHeight())));
  }
  function cancelPreviewFollow(){if(previewFollowFrame.current)cancelAnimationFrame(previewFollowFrame.current);previewFollowFrame.current=0;}
  function markEditorScrollIntent(){
    cancelPreviewFollow();
    expectedEditorScroll.current=null;editorCursorUntil.current=0;
  }
  function followPreview(line:number,explicitDirectory=false){
    if((!syncActiveRef.current&&!(explicitDirectory&&effectiveMode==='split'))||composing.current)return;
    const editor=sourceEditorRef.current;if(!editor?.isVisible())return;
    if(editorScrollFrame.current){cancelAnimationFrame(editorScrollFrame.current);editorScrollFrame.current=0;}
    lastSentLine.current=null;
    cancelPreviewFollow();
    // CodeMirror estimates offscreen wrapped blocks; after a long jump its
    // measured geometry may settle a few frames later. Align again without
    // changing selection or feeding programmatic scroll back to preview.
    let passes=0;
    const settle=()=>{
      if(!editor.isVisible()||composing.current||(!syncActiveRef.current&&!explicitDirectory)){previewFollowFrame.current=0;return}
      const desired=Math.max(0,Math.min(editor.getScrollHeight()-editor.getViewportHeight(),editor.scrollTopForLine(line)));
      if(Math.abs(editor.getScrollTop()-desired)>1)setEditorScroll(editor,desired);
      previewFollowFrame.current=++passes<5?requestAnimationFrame(settle):0;
    };
    previewFollowFrame.current=requestAnimationFrame(settle);
    setEditorScroll(editor,editor.scrollTopForLine(line));
    updateHeading(Math.floor(line)-1);
  }
  function followCursor(editor:ArticleSourceHandle,force=false){
    cancelPreviewFollow();
    if(composing.current)return;
    expectedEditorScroll.current=null;
    editorCursorUntil.current=performance.now()+220;
    if(editorScrollFrame.current){cancelAnimationFrame(editorScrollFrame.current);editorScrollFrame.current=0;}
    const selection=editor.getSelection(),position=selection.direction==='backward'?selection.start:selection.end;
    const line=sourceLineAtPosition(editor.getValue(),position);
    updateHeading(line-1);updateProgress(editor);
    sendEditorLine(line,force);
  }
  function rememberEditor(){
    cancelPreviewFollow();
    const editor=sourceEditorRef.current;
    if(editor?.isVisible())snapshot.current={...editor.getSelection(),scroll:editor.getScrollTop(),line:editor.getVisibleSourceLine(),width:editor.getViewportWidth()};
  }
  function changeView(mode:'split'|'edit'|'preview'){
    rememberEditor();setViewMode(mode);
  }
  useLayoutEffect(()=>{
    const editor=sourceEditorRef.current,prev=snapshot.current;if(effectiveMode==='preview'||!editor||!prev)return;
    const raf=requestAnimationFrame(()=>{editor.setSelection(prev.start,prev.end,prev.direction??'none');setEditorScroll(editor,editor.getViewportWidth()===prev.width?prev.scroll:editor.scrollTopForLine(prev.line));if(snapshot.current===prev)snapshot.current=null;});
    return()=>cancelAnimationFrame(raf);
  },[effectiveMode,fullscreen]);

  const [activeHeadingLine, setActiveHeadingLine] = useState<number | null>(null);
  const headings = useMemo(() => parseHeadings(formData.content), [formData.content]);
  function updateHeading(line:number){
    let current:number|null=null;
    for(const heading of headings){if(heading.line<=line)current=heading.line;else break;}
    setActiveHeadingLine(current);
  }
  function closeSourceDirectory(){
    setOutline(false);focusFeature(directoryButton);
  }
  const jumpToHeading = (heading: HeadingItem) => {
    cancelPreviewFollow();
    const editor=sourceEditorRef.current;if(!editor)return;
    let position=0;
    const lines=editor.getValue().split('\n');
    for(let i=0;i<heading.line;i++)position+=lines[i].length+1;
    editor.focus();editor.setSelection(position,position);
    setEditorScroll(editor,editor.scrollTopForLine(heading.line+1));
    setActiveHeadingLine(heading.line);
    if(narrow)setOutline(false);
    sendEditorLine(heading.line+1,true);
  };
  const handleEditorScroll = () => {
    if(previewFollowFrame.current)return;
    const editor=sourceEditorRef.current;if(!editor?.isVisible())return;
    const expected=expectedEditorScroll.current;
    if(expected&&performance.now()<expected.until&&Math.abs(editor.getScrollTop()-expected.top)<2)return;
    expectedEditorScroll.current=null;
    if(editorScrollFrame.current)return;
    editorScrollFrame.current=requestAnimationFrame(()=>{
      editorScrollFrame.current=0;
      if(!editor.isVisible())return;
      const line=editor.getVisibleSourceLine();
      updateHeading(Math.floor(line)-1);updateProgress(editor);
      if(!resizing&&!composing.current&&performance.now()>=editorCursorUntil.current)sendEditorLine(line);
    });
  };
  useLayoutEffect(()=>{
    if(!syncActive||!sourceEditorRef.current?.isVisible())return;
    const raf=requestAnimationFrame(()=>{
      const editor=sourceEditorRef.current;
      if(editor?.isVisible())sendEditorLine(editor.getVisibleSourceLine(),true);
    });
    return()=>cancelAnimationFrame(raf);
  },[syncActive,fullscreen]);
  useEffect(()=>()=>{if(editorScrollFrame.current)cancelAnimationFrame(editorScrollFrame.current);if(previewFollowFrame.current)cancelAnimationFrame(previewFollowFrame.current)},[]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const load = async () => {
      try {
        const file: MDFileWithContent = await MdService.getMdFileContentApiV1MdFilesFileIdContentGet(Number(id));
        if (!active) return;
        if (file.id !== Number(id) || typeof file.content !== 'string') throw new Error('返回的文章内容不完整');
        const { meta, body } = parseFrontmatter(file.content);
        const initial = mergeArticleServerMetadata(meta,file);
        original.current = { content: file.content, meta };
        serverFingerprint.current=articleServerFingerprint(file);
        const next={...initial,tags:initial.tags.join(', '),content:body,filename:file.original_filename||'',is_public:!!file.is_public};
        setFormData(next);setBaseline(next);setRevision(revisionOf(file));setServerProtected(!!file.encrypted);setServerChanged(false);
        setReady(true);
      } catch (error) {
        if (active) setError(error instanceof Error ? error.message : '加载文件失败');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [id, attempt]);

  const handleGenerateMeta = async () => {
    if (aiTagging||!settingsForm) return; const session=settingsSession.current;
    const hasExisting =
      settings.title.trim() ||
      settings.description.trim() ||
      settings.category.trim() ||
      settings.subcategory.trim() ||
      settings.tags.trim();
    // AI 生成基于正文，结果应完整覆盖元数据字段；已有内容时需用户确认，避免误覆盖手填值
    if (hasExisting && !confirm('将根据正文重新生成标题、描述、分类、二级目录、标签并覆盖现有内容，确定？')) {
      return;
    }
    setAiTagging(true);
    setError('');
    try {
      const meta = await aiApi.generateMeta(settings.title, settings.content);
      if(session!==settingsSession.current)return; updateSettings((prev) => ({
        ...prev,
        title: meta.title || prev.title,
        description: meta.description || prev.description,
        category: meta.category || prev.category,
        subcategory: meta.subcategory || prev.subcategory,
        tags: meta.tags || prev.tags,
        filename: prev.filename.trim() || !meta.filename ? prev.filename : `${meta.filename}.md`,
      }));
    } catch (err: unknown) {
      console.error('AI 生成元数据失败:', err);
      if(session===settingsSession.current)setError('AI 生成失败,请稍后重试');
    } finally {
      setAiTagging(false);
    }
  };

  const buildMeta = (): FrontmatterMeta => ({
    title: formData.title,
    published: formData.published.trim(),
    description: formData.description,
    tags: formData.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
    category: formData.category.trim(),
    subcategory: formData.subcategory.trim(),
    image: formData.image.trim(),
    showCover: formData.showCover,
    pinned: formData.pinned,
    encrypted: formData.encrypted,
  });

  // 表单提交与 Ctrl+S 快捷键都会触发：只依赖 preventDefault，兼容两类事件
  const handleSubmit = async (e: { preventDefault(): void }) => {
    if(metadata||tableSession||templateSession||revisionDialogOpen){e.preventDefault();return}
    e.preventDefault();
    if (!ready || loading || draft.candidate || unlocated || serverChanged || pending.current || aiTagging || (isEdit && !original.current)) return;
    if (!formData.title.trim() || formData.title.length > 200) {
      setError('请输入 1 至 200 个字符的标题');
      return;
    }
    if(formData.is_public&&!baseline.is_public&&!window.confirm('保存后此文章将向访客公开。确定发布？'))return;
    pending.current = true;
    setError('');
    setSaving(true);

    try {
      const identity=await getCurrentUser();if(identity?.id!==userId)throw new Error('当前登录账号已改变，请刷新后使用自己的编辑器。');
      const meta=buildMeta(),content = serializeFrontmatter(meta, formData.content, original.current);

      if (isEdit && id) {
        // Preserve the newer server version if it changed while this tab was editing.
        const latest=await MdService.getMdFileContentApiV1MdFilesFileIdContentGet(Number(id));
        if(latest.id!==Number(id)||latest.content!==original.current?.content||serverFingerprint.current!==articleServerFingerprint(latest)){
          draft.flush();setServerChanged(true);setError('服务器版本已更新，本次没有覆盖。请先核对最新版本。');return;
        }
        const updateData: MDFileUpdate = {
          title: formData.title || null,
          description: formData.description || null,
          content,
          tags: formData.tags || null,
          published: formData.published || null,
          category: formData.category.trim() || null,
          subcategory: formData.subcategory.trim() || null,
          pinned: formData.pinned,
          encrypted: formData.encrypted,
          is_public: formData.is_public,
        };
        const saved=await MdService.updateMdFileApiV1MdFilesFileIdPut(Number(id), updateData);
        original.current={content,meta};serverFingerprint.current=savedArticleServerFingerprint(latest,updateData,saved);setCompareLatest(false);draft.markSaved();setBaseline({...formData});setRevision(saved?revisionOf(saved):'|');setServerProtected(saved?.encrypted??formData.encrypted);
        setLastSaved(new Date().toLocaleTimeString('zh-CN'));toast.success(formData.is_public?'文章已保存':'私有草稿已保存');
      } else {
        const createData: MDFileCreate = {
          title: formData.title,
          description: formData.description || null,
          content,
          filename: formData.filename || `${formData.title}.md`,
          tags: formData.tags || null,
          published: formData.published || null,
          category: formData.category.trim() || null,
          subcategory: formData.subcategory.trim() || null,
          pinned: formData.pinned,
          encrypted: formData.encrypted,
          is_public: formData.is_public,
        };
        const saved=await MdService.createMdFileApiV1MdFilesPost(createData);
        if(!saved||!Number.isSafeInteger(saved.id)||saved.id<1){setUnlocated(true);setError('已收到创建成功响应，但缺少文章编号；请到文章列表核对，勿重复创建。');return}
        draft.markSaved();bypass.current=true;toast.success(formData.is_public?'文章已发布':'私有草稿已创建，已进入编辑页');
        navigate('/md-files/'+saved.id+'/edit',{replace:true,state:{savedArticleId:saved.id,articleSavedAt:Date.now()}});
      }

    } catch (error) {
      console.error('保存失败:', error);
      setError(requestError(error).message || '保存失败');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const saveFromKeyboard = useEffectEvent((event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      if(tableSession||templateSession||revisionDialogOpen){event.preventDefault();return}
      void handleSubmit(event);
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => saveFromKeyboard(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  useEffect(()=>{if(protectedArticle&&revisionDialogOpen)clearRevisionDialog()},[protectedArticle,revisionDialogOpen]);
  useEffect(()=>()=>{revisionsRequest.current++},[]);

  const {characters:wordCount,minutes:readTimeMin}=useMemo(()=>articleReadingStats(formData.content),[formData.content]);


  return (
    <div ref={workbench} className={`wc-page md-file-edit-page article-workbench${immersiveFallback?' aw-fallback-fullscreen':''}`} data-article-workbench data-fullscreen={fullscreen} data-view-mode={effectiveMode}>
      <div className="wc-page-header sticky-edit-header">
        <div className="wc-page-heading">
          <span className="wc-accent-bar" />
          <button
            type="button"
            className="wc-btn wc-btn-ghost aw-back-button" aria-label="返回"
            onClick={() => navigate(-1)}
          >
            <ChevronLeft size={18} /><span>返回</span>
          </button>
          <div>
            <h1 className="wc-page-title">{isEdit ? '编辑文章' : '新建文章'}</h1>
          </div>
        </div>

        <div className="wc-page-actions md-header-right">
          <div className="md-stats-pills">
            <span className="md-stat-pill" title="正文源字符（不含空白，包含 Markdown 语法及代码）" data-article-source-count={wordCount}>
              {wordCount} 字符
            </span>
            <span className="md-stat-pill" title="预计阅读时长，按每分钟 250 字符估算" data-article-read-minutes={readTimeMin}>
              约 {readTimeMin} 分钟
            </span>

          </div>

          {!isEdit?<button type="button" ref={templateButton} className="wc-btn wc-btn-secondary aw-feature-button" aria-label="文章模板" title="文章模板" disabled={!ready||loading||saving||!!draft.candidate} onClick={()=>void openTemplateDialog()}><LayoutTemplate size={16}/><span>文章模板</span></button>:!protectedArticle?<button type="button" ref={historyButton} className="wc-btn wc-btn-secondary aw-feature-button" aria-label="版本历史" title={protectedArticle?'受保护文章不开放版本比较':'版本历史'} disabled={!ready||loading||saving||!!draft.candidate||serverChanged||protectedArticle} onClick={()=>void openRevisionDialog()}><History size={16}/><span>版本历史</span></button>:null}
          <div className="wc-tabs view-mode-tabs" role="group" aria-label="写作视图">
            <button type="button" className={`wc-tab ${effectiveMode==='edit'?'wc-tab-active':''}`} aria-pressed={effectiveMode==='edit'} onClick={()=>changeView('edit')}><PanelLeft size={15}/><span>纯编辑</span></button>
            {!narrow&&<button type="button" className={`wc-tab ${effectiveMode==='split'?'wc-tab-active':''}`} aria-pressed={effectiveMode==='split'} onClick={()=>changeView('split')}><Columns2 size={15}/>分屏预览</button>}
            <button type="button" className={`wc-tab ${effectiveMode==='preview'?'wc-tab-active':''}`} aria-pressed={effectiveMode==='preview'} onClick={()=>changeView('preview')}><PanelRight size={15}/><span>仅预览</span></button>
          </div>
          <button type="button" className="wc-btn wc-btn-secondary aw-full-toggle" onClick={()=>void toggleWorkbenchFullscreen()} aria-label={fullscreen?'退出全屏写作':'全屏写作'} title={fullscreen?'退出全屏写作':'全屏写作'} aria-pressed={fullscreen}>{fullscreen?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span>{fullscreen?'退出全屏':'全屏写作'}</span></button>

          <div className="aw-mobile-actions">
            <button ref={mobileMoreButton} className="wc-btn wc-btn-secondary aw-mobile-more" type="button" aria-label="写作更多操作" aria-haspopup="dialog" aria-expanded={mobileMore} aria-controls="aw-mobile-actions-menu" onClick={()=>setMobileMore(v=>!v)}><Ellipsis size={20}/></button>
            {mobileMore&&<div ref={mobileMoreMenu} id="aw-mobile-actions-menu" className="aw-mobile-action-menu" role="dialog" aria-label="写作更多操作">
              {!isEdit?<button type="button" disabled={!ready||loading||saving||!!draft.candidate} onClick={()=>{setMobileMore(false);void openTemplateDialog()}}><LayoutTemplate size={18}/>文章模板</button>:!protectedArticle?<button type="button" disabled={!ready||loading||saving||!!draft.candidate||serverChanged} onClick={()=>{setMobileMore(false);void openRevisionDialog()}}><History size={18}/>版本历史</button>:null}
              <button type="button" onClick={()=>{setMobileMore(false);void toggleWorkbenchFullscreen()}} aria-label={fullscreen?'退出全屏写作':'全屏写作'}>{fullscreen?<Minimize2 size={18}/>:<Maximize2 size={18}/>} {fullscreen?'退出全屏写作':'全屏写作'}</button>
              {effectiveMode==='preview'&&<button type="button" aria-pressed={approvedOrigins.length>0} onClick={()=>{setMobileMore(false);toggleExternalImages()}}><ImageIcon size={18}/>{approvedOrigins.length?'关闭外站图片':'加载外站图片'}</button>}<button type="button" aria-label="文章目录开关" aria-pressed={outline} onClick={()=>{setMobileMore(false);setOutline(v=>!v)}}><List size={18}/>{outline?'关闭文章目录':'打开文章目录'}</button>
            </div>}
          </div>

          <button
            type="button"
            className="wc-btn wc-btn-primary aw-save-button" aria-label="保存文章"
            onClick={handleSubmit}
            disabled={!ready || loading || saving || aiTagging || !!draft.candidate || unlocated || serverChanged}
          >
            {saving ? '保存中...' : formData.is_public&&!baseline.is_public?'发布文章':'保存文章'}
          </button>
        </div>
      </div>

      {blocker.state==='blocked'&&<LeaveEditor saving={saving} local={draft.status} onStay={()=>blocker.reset()} onLeave={()=>{draft.flush();blocker.proceed()}}/>}
      {ready&&!loading&&<div className="article-draft-line" data-article-draft-status role="status"><span>{lastSaved&&!draft.dirty&&!draft.candidate?'已保存到博客 · '+lastSaved:draft.status}</span><span className="aw-mobile-visibility">{formData.is_public?'保存后公开':'私有文章'}{formData.encrypted?' · 加密':''}{formData.pinned?' · 置顶':''}</span></div>}
      {draft.candidate&&<aside className="article-recovery" data-article-draft-recovery role="region" aria-label="恢复文章草稿">
        <strong>{draft.candidate.conflict?'服务器版本已更新 · 发现较早的本机草稿':'有一份尚未保存到博客的本机草稿'}</strong>
        <p>{new Date(draft.candidate.at).toLocaleString('zh-CN')}。下方显示{isEdit?'服务器正文':'空白新稿'}；恢复只载入编辑器，不会修改博客。</p>
        <button type="button" className="wc-btn wc-btn-primary" onClick={()=>{if(!draft.candidate?.conflict||window.confirm('本机草稿基于旧版本。恢复后可对照下方服务器版本；只有再次保存才会覆盖博客。继续？')){setCompareLatest(!!draft.candidate?.conflict);draft.restore()}}}>恢复本机草稿</button>
        <button type="button" className="wc-btn wc-btn-secondary" onClick={()=>{if(window.confirm('丢弃这份本机草稿？此操作无法撤销，服务器上的文章不变。'))draft.discard()}}>丢弃本机草稿</button></aside>}
      {compareLatest&&<details className="article-recovery"><summary>对照服务器版本（只读）</summary><strong>{baseline.title}</strong><pre>{baseline.content}</pre></details>}
      {serverChanged&&<aside className="article-recovery" role="alert"><strong>服务器版本已更新，本次没有提交。</strong><button type="button" className="wc-btn wc-btn-secondary" onClick={()=>{if(!draft.flush()&&draft.dirty){setError('此草稿未能暂存，请先手动复制内容，再重新打开文章。');return}setError('');setLoading(true);setReady(false);setAttempt(n=>n+1)}}>保留本机草稿并重新加载</button></aside>}
      {loading ? (
        <div className="wc-loading" style={{ minHeight: '12rem' }}><Loader2 size={18} className="wc-spinner" /> 加载中...</div>
      ) : !ready ? (
        <div role="alert" className="wc-alert wc-alert-error">
          {error}
          <button type="button" className="wc-btn wc-btn-secondary" onClick={() => {
            setError(''); setLoading(true); setAttempt(value => value + 1);
          }}>重新加载</button>
        </div>
      ) : (
        <section className="wc-card edit-card-wrap">
          <div className="md-file-edit-body">
            <form onSubmit={e=>e.preventDefault()} className="wc-form">
              {error && <div className="wc-alert wc-alert-error">{error}</div>}

              <fieldset className="article-draft-fields" disabled={saving||!!draft.candidate||unlocated}>
                <div className="aw-titlebar">
                    <div className="aw-title-field wc-field">
                      <label className="wc-label" htmlFor="title">标题<span className="wc-required">*</span></label>
                      <input
                        id="title"
                        className="wc-input"
                        type="text"
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        required
                        placeholder="请输入文章标题"
                      />
                    </div>

                  <button type="button" className="wc-btn wc-btn-secondary aw-meta-toggle" aria-expanded={metadata} aria-controls="aw-article-settings" aria-label="文章设置" title="文章设置" onClick={openSettings}><Settings2 size={16}/><span>文章设置</span></button>
                  <span className="aw-visibility">{formData.is_public?'保存后公开':'私有文章'}{formData.encrypted?' · 加密':''}{formData.pinned?' · 置顶':''}</span>
                </div>
                <dialog ref={metadataDialog} id="aw-article-settings" className="aw-metadata" aria-labelledby="aw-settings-title"
                  onCancel={e=>{e.preventDefault();closeSettings()}} onClose={()=>closeSettings()} onClick={e=>{if(e.target===e.currentTarget)closeSettings()}}>
                  <div className="aw-settings-sheet">
                    <header className="aw-settings-header"><div><h2 id="aw-settings-title">文章设置</h2><p>应用到当前草稿，不会立即保存到博客</p></div><button type="button" className="aw-icon-button aw-settings-close" aria-label="关闭文章设置" onClick={()=>closeSettings()}><X size={19}/></button></header>
                    <nav className="aw-settings-tabs" aria-label="文章设置分类">{([{id:'basic',label:'基本信息'},{id:'cover',label:'封面与排版'},{id:'publish',label:'发布设置'},{id:'advanced',label:'高级设置'}] as const).map(({id,label})=><button type="button" key={id} aria-pressed={settingsTab===id} onClick={()=>setSettingsTab(id)}>{label}</button>)}</nav><div className="aw-settings-body">
                      {error&&<div className="wc-alert wc-alert-error" role="alert">{error}</div>}
                      {settingsTab==='basic'&&<><section className="aw-settings-group" aria-labelledby="aw-basic"><h3 id="aw-basic"><FileText size={16}/>基本信息</h3>
                        <div className="wc-field"><label className="wc-label" htmlFor="settings-title">文章标题</label><input id="settings-title" className="wc-input" value={settings.title} onChange={e=>updateSettings(prev=>({...prev,title:e.target.value}))} maxLength={200}/></div>
                        <div className="wc-field"><label className="wc-label" htmlFor="description">文章摘要</label><textarea id="description" className="wc-textarea" value={settings.description} onChange={e=>updateSettings(prev=>({...prev,description:e.target.value}))} rows={3} placeholder="用于文章列表的简短介绍"/></div>
                      </section>
                      <section className="aw-settings-group" aria-labelledby="aw-taxonomy"><h3 id="aw-taxonomy"><Tags size={16}/>分类与标签</h3>
                        <div className="aw-settings-grid"><div className="wc-field"><label className="wc-label" htmlFor="category">分类</label><input id="category" list="aw-category-options" className="wc-input" value={settings.category} onChange={e=>updateSettings(prev=>({...prev,category:e.target.value}))} placeholder="例如：技术"/></div>
                          <div className="wc-field"><label className="wc-label" htmlFor="subcategory">二级目录</label><input id="subcategory" list="aw-subcategory-options" className="wc-input" value={settings.subcategory} onChange={e=>updateSettings(prev=>({...prev,subcategory:e.target.value}))} placeholder="例如：前端"/></div></div>
                        <div className="wc-field"><label className="wc-label" htmlFor="tags">标签</label><input id="tags" className="wc-input" value={settings.tags} onChange={e=>updateSettings(prev=>({...prev,tags:e.target.value}))} placeholder="多个标签用逗号分隔"/></div>
                        <datalist id="aw-category-options">{taxonomy.categories.map(value=><option key={value} value={value}/>)}</datalist><datalist id="aw-subcategory-options">{taxonomy.subcategories.map(value=><option key={value} value={value}/>)}</datalist><div className="aw-add-tag"><input aria-label="添加标签" className="wc-input" list="aw-tag-options" value={newTag} onChange={e=>setNewTag(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addTag(newTag)}}} placeholder="选择或输入新标签"/><datalist id="aw-tag-options">{taxonomy.tags.map(value=><option key={value} value={value}/>)}</datalist><button type="button" className="wc-btn wc-btn-secondary" disabled={!newTag.trim()} onClick={()=>addTag(newTag)}>添加</button></div><div className="aw-settings-ai"><small>根据正文生成标题、摘要和分类标签，需手动确认。</small><button type="button" className="wc-btn wc-btn-secondary" onClick={handleGenerateMeta} disabled={aiTagging||!settings.content.trim()}><Sparkles size={15}/>{aiTagging?'生成中...':'AI 生成'}</button></div>
                      </section>
                      </>}{settingsTab==='cover'&&<section className="aw-settings-group" aria-labelledby="aw-cover"><h3 id="aw-cover"><ImageIcon size={16}/>封面与排版</h3>
                        <div className="wc-field"><label htmlFor="image" className="wc-label">封面图片 URL（可选）</label><input id="image" className="wc-input" type="text" value={settings.image} onChange={e=>updateSettings(prev=>({...prev,image:e.target.value}))} placeholder="https://img.eysnter.cn/... 或留空"/></div>
                        <label className="wc-check aw-settings-check"><span><strong>显示封面</strong><small>按文章设置显示封面图</small></span><input type="checkbox" aria-label="显示封面" checked={settings.showCover} onChange={e=>updateSettings(prev=>({...prev,showCover:e.target.checked}))}/></label>
                      </section>
                      }{settingsTab==='publish'&&<section className="aw-settings-group" aria-labelledby="aw-publish"><h3 id="aw-publish"><ShieldCheck size={16}/>发布设置</h3><div className="wc-field"><label htmlFor="published" className="wc-label">发布日期</label><input id="published" className="wc-input" type="date" value={settings.published} onChange={e=>updateSettings(prev=>({...prev,published:e.target.value}))}/></div>
                        <label className="wc-check aw-settings-check"><span><strong>公开发布</strong><small>保存公开文章前会再次确认</small></span><input type="checkbox" aria-label="公开发布" checked={settings.is_public} onChange={e=>updateSettings(prev=>({...prev,is_public:e.target.checked}))}/></label>
                        <label className="wc-check aw-settings-check"><span><strong>首页置顶</strong><small>公开文章可优先显示</small></span><input type="checkbox" aria-label="首页置顶" checked={settings.pinned} onChange={e=>updateSettings(prev=>({...prev,pinned:e.target.checked}))}/></label>
                        </section>}{settingsTab==='advanced'&&<section className="aw-settings-group"><h3><Settings2 size={16}/>高级设置</h3><div className="wc-field"><label className="wc-label" htmlFor="filename">文件名</label><input id="filename" className="wc-input" value={settings.filename} readOnly={isEdit} onChange={e=>updateSettings(prev=>({...prev,filename:e.target.value}))} placeholder="留空时使用文章标题"/></div><label className="wc-check aw-settings-check"><span><strong>加密存储</strong><small>加密正文不暂存在本机浏览器；不等同于私有可见性</small></span><input type="checkbox" aria-label="加密存储" checked={settings.encrypted} onChange={e=>updateSettings(prev=>({...prev,encrypted:e.target.checked}))}/></label>
                      </section>}
                    </div>
                    <footer className="aw-settings-footer"><span>仅应用草稿</span><button type="button" className="wc-btn wc-btn-secondary" onClick={closeSettings}>取消</button><button type="button" className="wc-btn wc-btn-primary" disabled={aiTagging} onClick={applySettings}>应用设置</button></footer>
                  </div>
                </dialog>
                  <div className="aw-workspace" ref={splitRoot} data-mode={effectiveMode} data-resizing={resizing} style={{'--aw-split':split+'%'} as CSSProperties}>
                    <section className="aw-pane aw-editor" aria-label="Markdown 编辑" hidden={effectiveMode==='preview'}>
                      <header className="aw-pane-header"><span><strong>Markdown</strong><small>正文写作</small></span><div className="aw-editor-controls">{effectiveMode==='split'&&<button type="button" className="aw-icon-button aw-scroll-sync" aria-label="滚动同步" aria-pressed={scrollSync} title={scrollSync?'滚动同步已开启，编辑区优先':'滚动同步已关闭，点击开启'} onClick={()=>setScrollSync(v=>!v)}>{scrollSync?<Link2 size={16}/>:<Unlink2 size={16}/>}滚动同步</button>}<button type="button" className="aw-icon-button" ref={directoryButton} aria-label="文章目录开关" aria-expanded={outline} onClick={()=>setOutline(v=>!v)}><List size={16}/>目录</button></div></header>
                      <ArticleEditorToolbar onCommand={runEditorCommand} canUndo={editHistory.current.canUndo} canRedo={editHistory.current.canRedo} disabled={saving||!!draft.candidate||unlocated} assists={editorAssists} onAssistChange={(key,enabled)=>setEditorAssists(prev=>({...prev,[key]:enabled}))}/>
                      <div className="aw-editor-content" style={{'--aw-source-font-size':sourceFont+'px'} as CSSProperties}>
                        <ArticleMarkdownSourceEditor ref={sourceEditorRef} value={formData.content} disabled={saving||!!draft.candidate||unlocated} smartInput={editorAssists.smartInput} folding={editorAssists.folding} selectionHighlight={editorAssists.highlight} onFoldChange={()=>{markEditorScrollIntent();handleEditorScroll()}} onChange={handleEditorChange} onScroll={handleEditorScroll} onScrollIntent={markEditorScrollIntent} onSelection={handleEditorSelection} onComposition={handleComposition} onKeyDown={handleEditorKeyDown} onHistoryUndo={()=>runEditorCommand('undo')} onHistoryRedo={()=>runEditorCommand('redo')}/>
                        {effectiveMode==='edit'&&outline&&<ArticleSourceOutline headings={headings} activeLine={activeHeadingLine} progress={sourceProgress} onJump={jumpToHeading} onClose={closeSourceDirectory}/>}
                      </div>
                      <footer className="aw-pane-footer"><label className="aw-source-font">编辑字号 <input type="range" aria-label="编辑字号" min={12} max={24} step={1} value={sourceFont} onChange={e=>changeSourceFont(Number(e.target.value))}/><output>{sourceFont}px</output></label>{editorNotice&&<span className="aw-source-notice" role="status">{editorNotice}</span>}<span>Ctrl+S 保存</span></footer>
                    </section>
                    {effectiveMode==='split'&&<div className="aw-divider" role="separator" tabIndex={0} aria-label="调整编辑与预览宽度" aria-orientation="vertical" aria-valuemin={28} aria-valuemax={68} aria-valuenow={split}
                      onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();adjustSplit(e.key==='Home'?28:e.key==='End'?68:split+(e.key==='ArrowLeft'?-3:3))}}
                      onPointerDown={e=>{if(e.button!==0)return;dragPointer.current=e.pointerId;setResizing(true);try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}e.preventDefault()}}
                      onLostPointerCapture={()=>{dragPointer.current=null;setResizing(false)}}><GripVertical size={17}/></div>}
                    <section className="aw-pane aw-preview" aria-label="博客实时预览" hidden={effectiveMode==='edit'}>
                      <header className="aw-pane-header aw-preview-toolbar"><span><strong>博客实时预览</strong><small>仅本机草稿</small></span>
                        <div className="aw-preview-controls">
                          <select aria-label="预览设备" value={device} onChange={e=>setDevice(e.target.value as typeof device)}><option value="desktop">桌面</option><option value="tablet">平板</option><option value="mobile">手机</option></select>
                          <select aria-label="预览明暗" value={previewTheme} onChange={e=>setPreviewTheme(e.target.value as typeof previewTheme)}><option value="admin">跟随后台</option><option value="auto">跟随博客</option><option value="light">博客浅色</option><option value="dark">博客深色</option></select>
                          <select aria-label="预览缩放" value={zoom} onChange={e=>setZoom(e.target.value as typeof zoom)}><option value="fit">自动适配</option><option value="device">跟随分辨率</option><option value="1">原寸 100%</option></select>
                        </div>
                      </header>
                      <div className="aw-preview-surface" ref={previewSurface}><ArticleStudioPreview title={formData.title} body={formData.content} description={formData.description} category={formData.category} tags={formData.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean)} date={formData.published} cover={formData.showCover?formData.image:undefined} device={device} followAdminTheme={previewTheme==='admin'} theme={previewTheme==='auto'||previewTheme==='admin'?undefined:previewTheme} zoom={zoom} previewWidth={effectiveMode==='preview'?effectivePreviewWidth:0} approvedImageOrigins={approvedOrigins} active={effectiveMode!=='edit'} syncEnabled={syncActive} syncTarget={syncTarget} onSyncLocation={followPreview} tocOpen={outline} onTocOpenChange={open=>{if(effectiveMode!=='edit')setOutline(open)}} onTocNavigate={line=>followPreview(line,true)} onSaveShortcut={()=>{if(effectiveMode!=='edit')void handleSubmit({preventDefault(){}})}} onEscapeShortcut={()=>{if(!fullscreen||document.querySelector('dialog[open]'))return;if(immersiveFallback)setImmersiveFallback(false);else if(document.fullscreenElement===workbench.current)void document.exitFullscreen().catch(()=>{})}}/></div>
                      <footer className="aw-pane-footer aw-preview-footer">
                        {effectiveMode==='preview'&&<div className="aw-preview-width"><label htmlFor="aw-preview-width">预览宽度</label><input id="aw-preview-width" type="range" aria-label="预览宽度" min={minPreviewWidth} max={maxPreviewWidth} step={1} value={effectivePreviewWidth||maxPreviewWidth} onChange={e=>setPreviewWidth(Number(e.target.value))}/><output htmlFor="aw-preview-width" aria-live="off">{effectivePreviewWidth?effectivePreviewWidth+' px':'自动 · '+maxPreviewWidth+' px'}</output><button type="button" className="aw-icon-button aw-width-reset" title="恢复自动宽度" aria-label="恢复自动宽度" disabled={!previewWidth} onClick={()=>setPreviewWidth(0)}><RotateCcw size={13}/></button></div>}
                        <div className="aw-preview-footer-status"><span role="status"><span className="aw-preview-dot"/>{imageNotice||'本地实时预览'}</span><button type="button" className="aw-icon-button aw-image-policy" aria-pressed={approvedOrigins.length>0} title="本站图床默认显示；外站图像仅本次确认后加载，不发送草稿正文。" onClick={toggleExternalImages}>{approvedOrigins.length?'关闭外站图片':'加载外站图片'}</button></div>
                      </footer>
                    </section>
                  </div>
                  {tableSession&&<ArticleTableEditorDialog session={tableSession} onApply={applyTableEditor} onCancel={closeTableEditor}/>}
                  {templateSession&&<ArticleTemplateDialog accountId={protectedArticle?null:templateSession.accountId} selectedSource={protectedArticle?undefined:templateSession.selectedSource} onApply={applyArticleTemplate} onCancel={closeTemplateDialog}/>}
                  {revisionDialogOpen&&<ArticleRevisionDialog revisions={revisionItems} selectedId={revisionSelected} selectedBody={protectedArticle?null:revisionBody} currentBody={protectedArticle?'':formData.content} loading={revisionLoading} error={revisionError||undefined} notice={revisionNotice||undefined} protected={protectedArticle||revisionProtected} disabled={saving||serverChanged||!!draft.candidate} onSelect={id=>void selectRevision(id)} onRestoreBody={body=>restoreArticleRevision(body,true)} onRestoreHunk={body=>restoreArticleRevision(body,false)} onClose={closeRevisionDialog}/>}
                </fieldset>
              </form>
          </div>
        </section>
      )}
    </div>
  );
}
