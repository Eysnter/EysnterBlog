/** Browser-safe structural subset of Shirone's real collapse/options/steps/fields
 * renderers. Operates only on parsed HAST; no filesystem, embedded script or URL. */
export interface ArticleBlockNode {type:string;tagName?:string;value?:string;children?:ArticleBlockNode[];properties?:Record<string,unknown>}
type N=ArticleBlockNode;
const el=(tagName:string,children:N[]=[],properties:Record<string,unknown>={}):N=>({type:'element',tagName,children,properties});
const txt=(value:string):N=>({type:'text',value});
const cls=(...className:string[])=>({className});
const visible=(nodes:N[]=[])=>nodes.filter(n=>n.type!=='text'||Boolean(n.value?.trim()));
const is=(n:N|undefined,tag:string)=>n?.type==='element'&&n.tagName===tag;
const content=(n:N|undefined):string=>n?.value??n?.children?.map(content).join('')??'';
const truth=(x:unknown)=>x===true||x===''||String(x).toLowerCase()==='true';
const str=(x:unknown)=>typeof x==='string'?x.slice(0,200):'';
const childText=(n:N,marker:RegExp)=>{const copy=structuredClone(n.children??[]);let found=false;const walk=(xs:N[])=>{for(const x of xs){if(found)return;if(x.type==='text'){x.value=(x.value??'').replace(marker,'');found=true;return}if(x.children)walk(x.children)}};walk(copy);return copy};
function disclosure(title:N[],body:N[],open:boolean,name:string,index:number):N {
 return el('details',[
  el('summary',[el('span',[el('span',[],cls('m3-collapse__chevron'))],{...cls('m3-disclosure__indicator'),ariaHidden:'true'}),el('span',title,cls('m3-collapse__title'))],cls('m3-disclosure__summary','m3-collapse__summary','m3-state-layer')),
  el('div',body,cls('m3-disclosure__content','m3-collapse__content')),
 ],{...cls('m3-disclosure','m3-collapse__item'),...(open?{open:true}:{}),...(name?{name}:{}),dataStudioDisclosure:String(index)});
}
function collapse(node:N,seq:number):N{
 const children=visible(node.children),list=children[0];
 if(children.length!==1||!is(list,'ul'))return el('div',children);
 const entries=visible(list.children);
 if(!entries.length||entries.length>100||entries.some(n=>!is(n,'li')))return el('div',children);
 const items=entries.map(n=>{const blocks=visible(n.children),first=blocks[0];if(blocks.length<2||!is(first,'p'))return null;
  const marker=content(first).match(/^:([+-])(?:\s+|$)/)?.[1],title=childText(first,/^:[+-](?:\s+|$)/);
  return title.map(content).join('').trim()?{title,marker,body:blocks.slice(1)}:null;
 });
 if(items.some(x=>!x))return el('div',children);
 const accordion=truth(node.properties?.dataPreviewAccordion),expand=truth(node.properties?.dataPreviewExpand),chosen=items.findIndex(x=>x?.marker==='+');
 return el('div',items.map((x,i)=>disclosure(x!.title,x!.body,accordion?i===(chosen>=0?chosen:expand?0:-1):x!.marker==='+'||(expand&&x!.marker!=='-'),accordion?'md-preview-collapse-'+seq:'',i)),{...cls('m3-collapse','not-prose'),dataCollapseMode:accordion?'accordion':'multiple',dataStudioCollapse:String(seq)});
}
function tabs(node:N,seq:number):N{
 const children=visible(node.children),items:{title:string;label:N[];key:string;active:boolean;body:N[]}[]=[];
 let current:{title:string;label:N[];key:string;active:boolean;body:N[]}|undefined;
 for(const child of children){
  const marker=is(child,'p')?content(child).match(/^@tab(:active)?(?:[\t ]+)([^\n]+)$/):null;
  if(marker){const key=marker[2].match(/#([a-z0-9][a-z0-9._-]*)$/i)?.[1]||'',title=marker[2].replace(/#[a-z0-9][a-z0-9._-]*$/i,'').trim().slice(0,200);if(!title)return el('div',children);
   const label=childText(child,/^@tab(?::active)?[\t ]+/);if(key){const trim=(xs:N[]):boolean=>{for(let i=xs.length-1;i>=0;i--){const x=xs[i];if(x.type==='text'){x.value=(x.value||'').replace(/#[a-z0-9][a-z0-9._-]*$/i,'');return true}if(x.children&&trim(x.children))return true}return false};trim(label)}
   current={title,label,key:key||title.toLowerCase(),active:Boolean(marker[1]),body:[]};items.push(current)}
  else if(current)current.body.push(child);else return el('div',children);
 }
 if(items.length<2||items.length>40||items.some(x=>!x.body.length))return el('div',children);
 const selected= Math.max(0,items.findIndex(x=>x.active)),id='md-preview-options-'+seq;
 return el('div',[
  el('div',items.map((item,i)=>el('button',[el('span',item.label,cls('m3-option-group__tab-label'))],{...cls('m3-option-group__tab','m3-state-layer',...(i===selected?['m3-option-group__tab--active']:[])),type:'button',role:'tab',tabIndex:i===selected?0:-1,ariaSelected:String(i===selected),id:id+'-tab-'+i,ariaControls:id+'-panel-'+i,dataStudioTab:String(i),dataStudioTabKey:item.key})),{...cls('m3-option-group__tablist'),role:'tablist',ariaOrientation:'horizontal'}),
  el('div',items.map((item,i)=>el('section',[el('div',[txt(item.title)],cls('m3-option-group__panel-title')),el('div',item.body,cls('m3-option-group__panel-content'))],{...cls('m3-option-group__panel',...(i===selected?['m3-option-group__panel--active']:[])),role:'tabpanel',id:id+'-panel-'+i,ariaLabelledBy:id+'-tab-'+i,dataStudioPanel:String(i),...(i===selected?{}:{hidden:true})})),cls('m3-option-group__panels'))
 ],{...cls('m3-option-group','not-prose'),dataStudioTabs:String(seq),dataInitialIndex:String(selected),...(/^[a-z0-9][a-z0-9._-]{0,79}$/i.test(str(node.properties?.dataPreviewSync))?{dataStudioSync:str(node.properties?.dataPreviewSync)}:{})});
}
function steps(node:N):N{
 const children=visible(node.children),list=children.find(n=>is(n,'ol'));
 if(!list||children.filter(n=>is(n,'ol')).length!==1)return el('div',children);
 const items=visible(list.children).filter(n=>is(n,'li'));if(!items.length)return el('div',children);
 const start=Math.max(1,Math.min(9999,Number(node.properties?.dataPreviewStart??list.properties?.start??1)||1));
 const title=str(node.properties?.dataPreviewTitle);
 return el('section',[...(title?[el('p',[txt(title)],cls('m3-steps__title'))]:[]),el('ol',items.map((n,i)=>el('li',[el('span',[txt(String(start+i))],{...cls('m3-steps__index'),ariaHidden:'true'}),el('div',n.children||[],cls('m3-steps__content'))],cls('m3-steps__item'))),{...cls('m3-steps__list'),start})],cls('m3-steps','not-prose'));
}
function field(node:N):N{
 const meta:Record<string,string>={name:str(node.properties?.dataPreviewName)},body:N[]=[];
 for(const child of visible(node.children)){const lines=content(child).split('\n').map(s=>s.trim()).filter(Boolean),parsed=lines.map(line=>line.match(/^@(name|type|default|required|optional|deprecated|description)(?:\s+(.+))?$/i));
  if(is(child,'p')&&parsed.length&&parsed.every(Boolean)){for(const m of parsed)meta[m![1].toLowerCase()]=(m![2]||'true').slice(0,200)}else body.push(child);
 }
 const status=meta.required?'required':meta.deprecated?'deprecated':meta.optional?'optional':'';
 return el('div',[el('div',[el('strong',[txt(meta.name||'参数')],cls('m3-field__name')),...(status?[el('span',[txt({required:'必填',deprecated:'已弃用',optional:'可选'}[status]||status)],cls('m3-field__status','m3-field__status--'+status))]:[]),...(meta.type?[el('code',[txt(meta.type)],cls('m3-field__type'))]:[])],cls('m3-field__meta')),...(meta.default?[el('code',[txt(meta.default)],cls('m3-field__default'))]:[]),...(meta.description?[el('p',[txt(meta.description)])]:[]),el('div',body,cls('m3-field__description'))],{...cls('m3-field'),dataField:'true'});
}
function grid(node:N):N{
 const aspect=str(node.properties?.dataPreviewAspect),fit=node.properties?.dataPreviewFit==='contain'?'contain':'cover';
 const safeAspect=/^[1-9][0-9]?\/[1-9][0-9]?$/.test(aspect)?aspect:'16/9';
 const cells:N[]=[];
 const image=(n:N):boolean=>n.tagName==='img'||Boolean(n.properties?.dataPreviewAlt)||((n.properties?.className as string[]|undefined)||[]).includes('md-preview-image-placeholder');
 const make=(n:N):N=>{const alt=str(n.properties?.alt||n.properties?.dataPreviewAlt||n.properties?.ariaLabel),title=str(n.properties?.title||n.properties?.dataPreviewCaption);return el('figure',[el('div',[n],cls('md-preview-grid-image')),el('figcaption',[txt(title||alt)])],{...cls('md-preview-grid-cell'),...((n.properties?.dataSourceStart)?{dataSourceStart:n.properties.dataSourceStart,dataSourceEnd:n.properties.dataSourceEnd}:{})})};
 for(const child of visible(node.children)){if(child.tagName==='figure'){const n=child.children?.find(image);if(n){cells.push(make(n));continue}}
 if(child.tagName==='p'){const imgs=visible(child.children);if(imgs.length&&imgs.every(image)){cells.push(...imgs.map(make));continue}}
 if(image(child))cells.push(make(child));else cells.push(child);}
 return el('div',cells,{...cls('m3-image-grid','md-preview-grid'),dataStudioGrid:String(Math.min(6,Math.max(1,Number(node.properties?.dataPreviewColumns)||3))),dataStudioAspect:safeAspect,dataStudioFit:fit});
}
export function renderAdvancedArticleBlock(node:N,seq:number):N{
 const kind=node.properties?.dataPreviewComponent;
 if(kind==='collapse')return collapse(node,seq);
 if(kind==='tabs')return tabs(node,seq);
 if(kind==='steps')return steps(node);
 if(kind==='field')return field(node);
 if(kind==='field-group')return el('div',node.children||[],{...cls('m3-field-group','not-prose'),dataFieldGroup:'true'});
 if(kind==='grid')return grid(node);
 return node;
}
