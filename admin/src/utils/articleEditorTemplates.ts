/** Local editor insertion templates matching supported Shirone Markdown DSL.
 * No authored content is executed; all offsets refer only to the returned text.
 */
export interface ArticleEditorTemplate {text:string;selectStart:number;selectEnd:number}
type CodeOptions={language?:string;title?:string;highlight?:string;lineNumbers?:boolean};
const MAX_SELECTION=120_000;
const ADMONITIONS:Record<string,string>={note:'备注',info:'说明',tip:'提示',important:'重要',warning:'警告',caution:'注意',details:'展开详细内容'};
const samples:Record<string,string>={
 ts:'const message: string = "你好，Markdown！";\nconsole.log(message);',
 typescript:'const message: string = "你好，Markdown！";\nconsole.log(message);',
 js:'const message = "你好，Markdown！";\nconsole.log(message);',
 javascript:'const message = "你好，Markdown！";\nconsole.log(message);',
 python:'message = "你好，Markdown！"\nprint(message)',py:'message = "你好，Markdown！"\nprint(message)',
 json:'{\n  "title": "我的写作笔记",\n  "show": true\n}',css:'.card {\n  color: #73548c;\n  padding: 12px;\n}',
 html:'<article>\n  <h2>我的写作笔记</h2>\n</article>',bash:'echo "你好，Markdown！"',sh:'echo "你好，Markdown！"',
 sql:"SELECT '你好，Markdown！' AS message;",yaml:'title: 我的写作笔记\nshow: true',yml:'title: 我的写作笔记\nshow: true',
 java:'String message = "你好，Markdown！";\nSystem.out.println(message);',
 markdown:'# 我的写作笔记\n\n在这里填写正文。',md:'# 我的写作笔记\n\n在这里填写正文。',
 text:'在这里填写代码或示例文本。',txt:'在这里填写代码或示例文本。'
};
const codeLanguage=(v:unknown)=>typeof v==='string'&&/^[a-z0-9_+-]{1,32}$/i.test(v)?v.toLowerCase():'text';
function codeOptions(option?:string):CodeOptions {
 if(!option||option.length>1200)return {language:'typescript'};
 if(!option.startsWith('{'))return {language:codeLanguage(option)};
 try {
  const parsed=JSON.parse(option);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return {language:'typescript'};
  return {language:parsed.language===undefined?'typescript':codeLanguage(parsed.language),title:typeof parsed.title==='string'?parsed.title.slice(0,160).replace(/["\\\r\n\u0000-\u001f]/g,''):undefined,
   highlight:typeof parsed.highlight==='string'&&/^\d{1,5}(?:-\d{1,5})?(?:,\s*\d{1,5}(?:-\d{1,5})?)*$/.test(parsed.highlight)&&parsed.highlight.length<=100?parsed.highlight:undefined,
   lineNumbers:typeof parsed.lineNumbers==='boolean'?parsed.lineNumbers:undefined};
 }catch{return {language:'typescript'}}
}
function maximumRun(value:string,char:string){let max=0,count=0;for(const c of value){count=c===char?count+1:0;max=Math.max(count,max)}return max}
const tick=String.fromCharCode(96);
const fence=(value:string)=>tick.repeat(Math.max(3,maximumRun(value,tick)+1));
const directive=(value:string,min=3)=>':'.repeat(Math.max(min,maximumRun(value,':')+1));
const normalize=(value:string)=>value.replace(/\r\n?/g,'\n');
function located(prefix:string,body:string,suffix:string):ArticleEditorTemplate{return {text:prefix+body+suffix,selectStart:prefix.length,selectEnd:prefix.length+body.length}}
function selectionInside(text:string,target:string):ArticleEditorTemplate {
 const start=text.indexOf(target);
 return {text,selectStart:start<0?text.length:start,selectEnd:start<0?text.length:start+target.length};
}
function indent(value:string,spaces:number){return normalize(value).split('\n').map(line=>line?' '.repeat(spaces)+line:'').join('\n')}
function selectedOr(selected:string,fallback:string){return selected.length?selected:fallback}
function codeBlock(language:string,body:string,meta=''){const f=fence(body);return f+language+(meta?' '+meta:'')+'\n'+body+'\n'+f}
function templateCode(option:string|undefined,selected:string):ArticleEditorTemplate{
 const opts=codeOptions(option),lang=opts.language||'typescript',body=selectedOr(selected,samples[lang]||samples.text);
 const metadata=[opts.title?'title="'+opts.title+'"':'',opts.highlight?'{'+opts.highlight+'}':'',opts.lineNumbers===true?'showLineNumbers':opts.lineNumbers===false?'hideLineNumbers':''].filter(Boolean).join(' ');
 const f=fence(body);return located(f+lang+(metadata?' '+metadata:'')+'\n',body,'\n'+f);
}
/** Insert at editor selection, then select the editable sample/body. A null
 * result requests no mutation, including selections exceeding the safety bound. */
export function articleTemplate(command:string,option?:string,selected=''):ArticleEditorTemplate|undefined{
 if(typeof selected!=='string'||selected.length>MAX_SELECTION||maximumRun(selected,tick)>256||maximumRun(selected,':')>256)return undefined;
 selected=normalize(selected);
 if(command==='code')return templateCode(option,selected);
 if(command==='file-tree'){
  if(option==='fence'||option==='unicode'||(selected&&!/^\s*[-+*]\s+/m.test(selected))){
   const tree=selectedOr(selected,'src/\n├── components/\n│   ├── Header.tsx\n│   └── Footer.tsx\n└── index.ts');
   const f=fence(tree);const full=located(f+'file-tree title="项目目录"\n',tree,'\n'+f);return selected?full:selectionInside(full.text,'Header.tsx')
  }
  const tree=selectedOr(selected,'- src/\n  - components/\n    - **Header.tsx**\n    - ++ Footer.tsx # 新增组件\n  - index.ts\n- README.md');
  const d=directive(tree);const full=located(d+'file-tree{title="项目目录"}\n',tree,'\n'+d);return selected?full:selectionInside(full.text,'Header.tsx')
 }
 if(command==='code-tree'){
  const opts=codeOptions(option),lang=opts.language||'typescript',body=selectedOr(selected,samples[lang]||samples.text);
  const ext:Record<string,string>={typescript:'ts',javascript:'js',python:'py',markdown:'md',bash:'sh',text:'txt',txt:'txt'};
  const filename='src/main.'+(ext[lang]||lang.replace(/[^a-z0-9]/g,'')||'txt'),d=directive(body),f=fence(body);
  const second=codeBlock('json','{\n  "name": "writing-demo",\n  "private": true\n}','title="package.json"');
  return located(d+'code-tree{title="示例项目" height="360px" entry="'+filename+'"}\n'+f+lang+' title="'+filename+'"\n',body,'\n'+f+'\n\n'+second+'\n'+d);
 }
 if(command==='collapse'){
  const body=selectedOr(selected,'这里填写展开后显示的内容。'),d=directive(body),opt=option==='accordion'||option==='expand'||option==='accordion expand'?option:'accordion';
  const value=indent(body,2).replace(/^  /,'');
  return located(d+' collapse '+opt+'\n- :+ 第一项\n\n  ',value,'\n\n- :- 第二项\n\n  在这里补充详细说明。\n'+d);
 }
 if(command==='tabs'){
  const body=selectedOr(selected,'这里填写第一个选项卡的内容。'),d=directive(body,4);
  return located(d+' tabs\n\n@tab:active 示例一\n\n',body,'\n\n@tab 示例二\n\n这里填写第二个选项卡的内容。\n\n'+d);
 }
 if(command==='steps'){
  const body=selectedOr(selected,'填写第一步的操作说明。'),d=directive(body);
  const step=indent(body,3).replace(/^   /,'');
  return located(d+'steps{title="操作步骤"}\n\n1. ',step,'\n\n2. 确认结果是否正确。\n\n3. 完成并检查。\n\n'+d);
 }
 if(command==='fields'||command==='field-group'||command==='field'){
  const body=selectedOr(selected,'在这里解释参数的用途。'),inner=directive(body,3),outer=inner+':';
  return located(outer+'field-group\n'+inner+'field{name="title"}\n\n@type string\n\n@required\n\n',body,'\n\n'+inner+'\n'+inner+'field{name="description"}\n\n@type string\n\n@optional\n\n填写第二个参数的说明。\n\n'+inner+'\n'+outer);
 }
 if(command==='admonition'||Object.hasOwn(ADMONITIONS,command)){
  const type=Object.hasOwn(ADMONITIONS,command)?command:option&&Object.hasOwn(ADMONITIONS,option)?option:'tip';
  const body=selectedOr(selected,'在这里填写需要读者留意的内容。'),d=directive(body);
  return located(d+type+'['+ADMONITIONS[type]+']\n',body,'\n'+d);
 }
 if(command==='math-block'){
  const body=selectedOr(selected,'\\frac{a}{b} = c');
  if(/^\s*\$\$/m.test(body))return undefined;
  return located('$$\n',body,'\n$$');
 }
 if(command==='mermaid'){
  const diagrams:Record<string,string>={
   flowchart:'flowchart TD\n    A[开始] --> B[处理内容]\n    B --> C[完成]',
   sequence:'sequenceDiagram\n    participant U as 用户\n    participant S as 服务\n    U->>S: 请求\n    S-->>U: 响应',
   class:'classDiagram\n    class User {\n        +String name\n    }',
   state:'stateDiagram-v2\n    [*] --> 待处理\n    待处理 --> 已完成',
   er:'erDiagram\n    USER ||--o{ POST : writes',
   pie:'pie title 分类统计\n    "分类一" : 60\n    "分类二" : 40',
   gantt:'gantt\n    title 项目计划\n    dateFormat YYYY-MM-DD\n    section 开发\n    任务 :2026-01-01, 3d',
   mindmap:'mindmap\n  root((主题))\n    分支一\n    分支二'
  };
  const body=selectedOr(selected,diagrams[option||'flowchart']||diagrams.flowchart);
  const f=fence(body);return located(f+'mermaid\n',body,'\n'+f);
 }
 if(command==='grid'){
  if(!option&&!selected.trim())return undefined;
  let columns=2,aspect='',fit='';
  try{if(option){const o=JSON.parse(option);if(Number.isInteger(o.columns)&&o.columns>=1&&o.columns<=6)columns=o.columns;if(['1/1','4/3','3/4','16/9','9/16','auto'].includes(o.aspect))aspect=o.aspect;if(['cover','contain'].includes(o.fit))fit=o.fit}}catch{return undefined}
  const body=selectedOr(selected,'![图片说明一]()\n![图片说明二]()');
  const d=directive(body);
  return located(d+'grid{columns="'+columns+'"'+(aspect?' aspect="'+aspect+'"':'')+(fit?' fit="'+fit+'"':'')+'}\n\n',body,'\n\n'+d);
 }
 const video:Record<string,{key:string;placeholder:string;valid:(value:string)=>boolean;part?:string}>={
  bilibili:{key:'bvid',placeholder:'VIDEO_ID',valid:v=>/^BV[1-9A-HJ-NP-Za-km-z]{10}$/.test(v),part:' p=1'},
  youtube:{key:'id',placeholder:'VIDEO_ID',valid:v=>/^[A-Za-z0-9_-]{11}$/.test(v)},
  acfun:{key:'acid',placeholder:'VIDEO_ID',valid:v=>/^ac[1-9]\d*$/i.test(v)},
  artplayer:{key:'src',placeholder:'VIDEO_URL',valid:v=>{
   if(!/^[^\s"<>\r\n{}\\]{1,1000}$/.test(v))return false;
   if(/^\/(?!\/)/.test(v))return v.length>1;
   try{const u=new URL(v);return /^https:\/\//i.test(v)&&u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname;}catch{return false}
  }}
 };
 if(Object.hasOwn(video,command)){
  const m=video[command],value=selected.trim();
  if(value&&(value.length>1000||!m.valid(value)))return undefined;
  return located('::'+command+'{'+m.key+'="',value||m.placeholder,'" title="示例"'+(m.part||'')+' preload="auto"}');
 }
 const media:Record<string,{key:string;placeholder:string;prefix?:string}>={github:{key:'repo',placeholder:'owner/repository'},'audio-reader':{key:'src',placeholder:'填写音频地址',prefix:':audio-reader[播放音频]'}};
 if(Object.hasOwn(media,command)){
  const m=media[command],body=selected.trim()||m.placeholder;
  if(selected&&(!/^[^"<>\r\n{}\\]{1,1000}$/.test(body)|| (m.key==='src'&&!/^(?:https:\/\/|\/(?!\/))/.test(body)) || (m.key!=='src'&&!/^[A-Za-z0-9_./-]+$/.test(body))))return undefined;
  return located((m.prefix||'::'+command)+'{'+m.key+'="',body,'"}');
 }
 if(command==='table') {
  const body=selectedOr(selected,'第一行内容'),text='| 标题一 | 标题二 |\n| --- | --- |\n| '+body.replace(/[|\n]/g,' ')+' | 示例 |';
  return selectionInside(text,body.replace(/[|\n]/g,' '));
 }
 return undefined;
}


