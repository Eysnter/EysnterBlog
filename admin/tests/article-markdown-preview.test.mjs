import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import createDOMPurify from 'dompurify';
import {renderArticleMarkdown,articlePreviewSanitizerOptions} from '../src/utils/articleMarkdownRenderer.ts';
import {sanitizeInlineSpanStyle,resolveArticlePreviewImage,approvedArticleImageOrigin} from '../src/utils/articleMarkdownPreviewProtocol.ts';
import {collectExternalImageOrigins} from '../src/utils/articleImagePolicy.ts';

const local={publicOrigin:'http://127.0.0.1:13471',allowPublicImages:true};
const fixtures=[
 '# 你好博客','',
 '## 标题 **强调** 与 *斜体*','',
 '- [x] 已完成','- [ ] 待完成','  - 深层','',
 '| 项目 | 备注 |','| --- | :---: |','| A | **已完成** |','',
 '[站内标题](#你好博客) [外链](https://example.org/open) [恶意](javascript:alert\\(1\\))','',
 '![本地图片 w-50%](/assets/images/demo.webp "图注")','',
 '![跟踪图片](https://evil.example/beacon.png?token=x)','',
 '> [!NOTE]','> 这里是提醒','',
 '::: tip 提示标题','这里是 **提示**',':::','',
 '==高亮== 和 $x^2+1$','',
 '~~~ts','const x = 1 < 2;', '~~~','',
 '~~~mermaid','graph TD; A-->B','~~~','',
 '<script>alert(1)</script>','<iframe src="https://evil.example"></iframe>','<img src=x onerror=alert(1)>','',
 '@[include](C:\\Users\\example\\secrets.txt)','',
 '::bilibili[BV123]','',
 '脚注[^note]','', '[^note]: 附注'
].join('\n');
function sanitizedDocument(source,options=local){
 const window=new JSDOM('').window;
 const purify=createDOMPurify(window);
 const rendered=renderArticleMarkdown(source,options);
 const div=window.document.createElement('div');
 div.innerHTML=purify.sanitize(rendered.html,articlePreviewSanitizerOptions);
 return {div,window,rendered};
}
test('actual unified GFM + remark directives + KaTeX and inert rich previews',()=>{
 const {div,window}=sanitizedDocument(fixtures);
 try{
  assert.equal(div.querySelector('h1')?.id,'md-preview-heading-你好博客');
  assert.equal(div.querySelector('h2 strong')?.textContent,'强调');
  assert.equal(div.querySelectorAll('li.task-list-item > input').length,2);
  assert.equal(div.querySelector('input').checked,true);assert.equal(div.querySelector('input').disabled,true);
  assert.ok(div.querySelector('.md-preview-table-scroll table th'));assert.equal(div.querySelector('td strong')?.textContent,'已完成');
  assert.equal(div.querySelector('a[href^="https://example.org"]')?.target,'_blank');
  assert.match(div.querySelector('a[href^="https://example.org"]')?.rel||'',/noopener/);
  assert.ok(div.querySelector('a.md-preview-unsafe-link:not([href])'));
  const img=div.querySelector('img');assert.equal(img?.getAttribute('src'),'http://127.0.0.1:13471/assets/images/demo.webp');
  assert.equal(img?.style.width,'50%');assert.equal(div.querySelector('figcaption')?.textContent,'图注');
  assert.ok(div.querySelector('.md-preview-image-placeholder'));assert.equal(div.querySelectorAll('img').length,1);
  assert.ok(div.querySelector('.bdm-note'));assert.equal(div.querySelector('.bdm-tip .m3-admonition__header')?.textContent,'提示标题');
  assert.equal(div.querySelector('mark')?.textContent,'高亮');assert.ok(div.querySelector('.katex math'));
  assert.ok(div.querySelector('pre[data-preview-language="ts"] code'));assert.match(div.textContent,/graph TD; A-->B/);
  assert.ok(div.querySelector('.md-preview-video-invalid'));assert.ok(div.querySelector('.footnotes'));
  assert.ok(!div.querySelector('script,iframe,[onerror],a[href^="javascript:"]'));
  assert.match(div.textContent,/<script>alert\(1\)<\/script>/);
  assert.match(div.textContent,/@\[include\]/);
  assert.ok(!div.querySelector('[src*="evil.example"]'));
 }finally{window.close()}
});
test('production link origin never maps to loopback; cross-origin images stay inert',()=>{
 const source='[公开文章](/posts/article-1/) ![图](/assets/images/demo.webp) ![外部](http://127.0.0.1:13471/images/x.png)';
 const {div,window}=sanitizedDocument(source,{publicOrigin:'https://blog.eysnter.cn',allowPublicImages:false});
 try{assert.equal(div.querySelector('a')?.getAttribute('href'),'https://blog.eysnter.cn/posts/article-1/');assert.equal(div.querySelectorAll('img').length,0);assert.equal(div.querySelectorAll('.md-preview-image-placeholder').length,2)}finally{window.close()}
});
test('encoded traversal, authenticated asset URLs and dangerous math markup remain inert',()=>{
 const source='![1](/assets/images/%2e%2e/private.png) ![2](https://evil.example/secret.png?token=x) ![3](http://localhost:18001/api/v1/proxy/oss/private/key.png) $\\href{javascript:alert(1)}{x}$ $\\htmlStyle{background:url(https://evil.example)}{y}$';
 const {div,window}=sanitizedDocument(source);
 try{assert.equal(div.querySelectorAll('img').length,0);assert.equal(div.querySelectorAll('.md-preview-image-placeholder').length,3);assert.ok(!div.querySelector('[href^="javascript:"],[style*="evil.example"]'));}finally{window.close()}
});

test('private studio preview never includes authored fetchable image or link URLs even for local approved paths',()=>{
 const source='![本地](/assets/images/private-name.png) ![远程](https://secret.example/image.png) ![数据](data:image/png;base64,AA) [本站](/posts/private-draft/) [外部](https://secret.example/path?q=private) [邮件](mailto:secret@example.org) [标题](#本节)\n\n# 本节\n\n<img src="https://secret.example/raw.png" onerror="alert(1)">';
 const {div,window}=sanitizedDocument(source,{publicOrigin:'http://127.0.0.1:13471',allowPublicImages:false,allowExternalLinks:false});
 try{assert.equal(div.querySelectorAll('img').length,0);assert.equal(div.querySelectorAll('.md-preview-image-placeholder').length,3);assert.ok(!div.querySelector('a[href]:not([href^="#"])'));assert.equal(div.querySelector('a[href]')?.getAttribute('href'),'#md-preview-heading-本节');assert.ok(!div.querySelector('[src],[srcset],[poster],[ping],[onerror]'));assert.ok(div.querySelectorAll('.md-preview-unsafe-link').length>=3)}finally{window.close()}
});
test('public extension syntax: abbreviations, inline annotations, spaced fields/collapse/tabs and fenced literal examples',()=>{
 const source=['*[HTML]: Hyper Text Markup Language','[+hint]: 一句注释','  第二行','','HTML 和 [+hint]，`HTML` 不变。','',':::: field-group','::: field 参数名称','参数说明',':::','::::','','::: collapse accordion expand','折叠内容',':::','','::: tabs#demo','@tab Alpha','标签页内容',':::','','~~~md','*[FENCED]: literal definition','::: field literal','~~~'].join('\n');
 const {div,window}=sanitizedDocument(source);
 try{assert.equal(div.querySelector('abbr.m3-abbreviation')?.textContent,'HTML');assert.equal(div.querySelector('abbr')?.title,'Hyper Text Markup Language');assert.equal(div.querySelector('.md-preview-content-note')?.title,'一句注释\n第二行');assert.ok(div.querySelector('code')?.textContent.includes('HTML'));assert.match(div.textContent,/参数名称/);assert.match(div.textContent,/折叠内容/);assert.match(div.textContent,/标签页内容/);assert.equal(div.querySelectorAll(".m3-collapse,.m3-option-group").length,0,"malformed public components retain literal readable content");assert.match(div.querySelector('pre code')?.textContent||'',/\*\[FENCED\]: literal definition/);assert.match(div.querySelector('pre code')?.textContent||'',/::: field literal/);assert.ok(!div.querySelector('iframe,script,object,embed'))}finally{window.close()}
});
test('bounded inline span formatting matches published HTML and wave underline without admitting arbitrary HTML or CSS',()=>{
 const source='前文 <span style="color:#ef4444;font-weight:700;background-color:rgba(255,0,0,.15);padding:2px 6px;border-radius:4px;text-decoration:underline;text-decoration-style:wavy;text-decoration-color:rgb(255,0,0);text-decoration-thickness:2px;text-underline-offset:3px;font-size:1.25em;font-style:italic">红色 **加粗** 波浪线</span> 后文。\n\n<span style="color:blue">外 <span style="background:#eee">内</span> 外</span>\n\n==重点=={.tip}';
 const {div,window}=sanitizedDocument(source,{publicOrigin:'http://127.0.0.1:13471',allowPublicImages:false,allowExternalLinks:false});
 try{const spans=div.querySelectorAll('.md-preview-inline-span');assert.equal(spans.length,3);const style=spans[0].getAttribute('style');assert.match(style,/color:#ef4444/);assert.match(style,/font-weight:700/);assert.match(style,/padding:2px 6px/);assert.match(style,/text-decoration-style:wavy/);assert.match(style,/text-decoration-color:rgb\(255,0,0\)/);assert.match(style,/font-size:1.25em/);assert.match(style,/background-color:rgba\(255,0,0,.15\)/);assert.equal(spans[0].querySelector('strong')?.textContent,'加粗');assert.equal(spans[1].querySelector('.md-preview-inline-span')?.getAttribute('style'),'background-color:#eee');assert.ok(div.querySelector('mark.m3-marker.m3-marker--tip[data-marker="tip"]'))}finally{window.close()}
});
test('invalid inline spans remain literal and cannot execute scripts, fetch or escape preview layout',()=>{
 const source=['<span style="color:red;background-image:url(https://evil.example/track)">url</span>','<span onclick="alert(1)" style="color:red">event</span>','<span style="color:rgb(999,0,0)">bad color</span>','<span style="position:fixed;inset:0">overlay</span>','<span style="font-size:999px">huge</span>','<span style="color:var(--remote)">var</span>','<span style="color:red !important">priority</span>','<span style="padding:999px">huge pad</span>','<span style="color:red">unclosed','<iframe src="https://evil.example"></iframe>','<script>alert(1)</script>','~~~html','<span style="color:red">literal</span>','~~~'].join('\n\n');
 const {div,window}=sanitizedDocument(source,{publicOrigin:'http://127.0.0.1:13471',allowPublicImages:false,allowExternalLinks:false});
 try{assert.equal(div.querySelectorAll('.md-preview-inline-span').length,0);assert.ok(!div.querySelector('[onclick],iframe,script,[style*="url"],[style*="fixed"],[style*="999"],[style*="var("]'));assert.ok(div.textContent.includes('background-image:url'));assert.ok(div.textContent.includes('onclick'));assert.ok(div.textContent.includes('<iframe'));assert.match(div.querySelector('pre:last-of-type code').textContent,/style="color:red"/)}finally{window.close()}
});
test('safe CSS text-decoration shorthand may include wave, validated color and bounded thickness',()=>{
 const {div,window}=sanitizedDocument('<span style="text-decoration:underline wavy rgb(255, 0, 0) 2px">波浪下划线</span>');
 try{assert.equal(div.querySelector('.md-preview-inline-span')?.getAttribute('style'),'text-decoration:underline wavy rgb(255, 0, 0) 2px')}finally{window.close()}
});
test('style validator rejects escaped CSS and adversarial shorthand tokens',()=>{
 for(const attack of [String.raw`color:r\65 d`,String.raw`text-decoration:underline wavy r\67 b(255,0,0)`,String.raw`background-color:\75 rl(https://evil.example)`, 'text-decoration:underline wavy url(https://evil.example)', 'text-decoration:underline wavy rgb(10000,0,0)', 'text-decoration:underline wavy rgba(0,0,0,5)', 'text-decoration:underline wavy red !important','text-decoration:underline wavy red;position:absolute','text-decoration:underline wavy red/* hidden */']) assert.equal(sanitizeInlineSpanStyle(attack),null,attack);
 assert.equal(sanitizeInlineSpanStyle('text-decoration:none'),'text-decoration:none');
 assert.equal(sanitizeInlineSpanStyle('text-decoration:underline wavy #ef4444'),'text-decoration:underline wavy #ef4444');
});
test('owned public images and validated local assets stay inert descriptors until private receiver opens them',()=>{
 const options={publicOrigin:'http://127.0.0.1:13471',allowOwnedImages:true,allowPublicImages:true,allowExternalLinks:false,deferImageLoads:true};
 const source='![Owned](/assets/images/sample.webp "本地图注")\n\n![Public w-50%](https://img.eysnter.cn/file/public-demo.png "图片标题")\n\n![Remote](https://images.example.com/test.png "远程图注")';
 const {div,window}=sanitizedDocument(source,options);
 try{const images=div.querySelectorAll('img.md-preview-safe-image');assert.equal(images.length,2);assert.equal(images[0].dataset.previewSrc,'http://127.0.0.1:13471/assets/images/sample.webp');assert.equal(images[0].dataset.previewImageKind,'local');assert.equal(images[1].dataset.previewSrc,'https://img.eysnter.cn/file/public-demo.png');assert.equal(images[1].dataset.previewImageKind,'owned');assert.equal(images[1].style.width,'50%');assert.ok(!div.querySelector('[src],[srcset]'));assert.equal(images[1].getAttribute('referrerpolicy'),'no-referrer');assert.equal(images[1].getAttribute('loading'),'lazy');assert.deepEqual([...div.querySelectorAll('figcaption')].map(e=>e.textContent),['本地图注','图片标题','远程图注']);assert.ok(div.querySelector('.md-preview-image-placeholder'))}finally{window.close()}
});
test('explicit origin approval is bounded, no credentials, query, private/internal/IP/redirect-style hosts or unauthorized source',()=>{
 const options={publicOrigin:'http://127.0.0.1:13471',allowOwnedImages:true,allowPublicImages:true,approvedImageOrigins:['https://images.example.com','https://evil.local','http://127.0.0.1','https://169.254.169.254','https://internal.example.invalid']};
 assert.equal(resolveArticlePreviewImage('https://images.example.com/x.webp',options)?.kind,'third-party');
 for(const url of ['https://another.example.com/x.png','https://user:pass@images.example.com/x.png','https://images.example.com/x.png?token=secret','https://images.example.com/x.png#hash','https://images.example.com:8443/x.png','http://127.0.0.1/admin.png','http://169.254.169.254/x.png','https://evil.local/x.png','https://internal.example.invalid/x.png','https://img.eysnter.cn/x.png?token=secret','https://img.eysnter.cn.evil.example/x.png','https://img.eysnter.cn/%2e%2e/x.png','https://img.eysnter.cn/%252e%252e/x.png','data:image/png;base64,AA','http://localhost:18001/api/v1/proxy/oss/private/x.png','http://127.0.0.1:13471/media/assets/private/x.png']) assert.equal(resolveArticlePreviewImage(url,options),null,url);
 for(const raw of ['http://localhost','http://10.0.0.1','https://foo.nip.io','https://foo.sslip.io','http://127.0.0.1','https://[::1]','https://foo.local','https://foo.home.arpa','https://images.example.com/path','https://images.example.com?x=1','https://user@images.example.com'])assert.equal(approvedArticleImageOrigin(raw),null,raw);
 assert.equal(approvedArticleImageOrigin('https://images.example.com'),'https://images.example.com');
 const origins=collectExternalImageOrigins('![Own](https://img.eysnter.cn/file/a.png) ![External](https://images.example.com/a.png) [Link](https://link.example.com/a.png) `![Code](https://code.example.com/a.png)`\n\n![Ref][asset]\n\n[asset]: https://other.example.com/figure.jpg\n\n~~~md\n![Fenced](https://fenced.example.com/a.png)\n~~~\n<img src="https://raw.example.com/x.png">','https://cover.example.com/cover.jpg');
 assert.deepEqual(origins,['https://images.example.com','https://other.example.com','https://cover.example.com']);
});
test('real file/code trees, valid accordion and nested option group produce inert local structures',()=>{
 const source=['~~~file-tree','src/','  - index.ts','  - styles.css','~~~','','::::code-tree{title="Demo"}','~~~ts title="src/index.ts" {2}','const n = 1;','console.log(n);','~~~','~~~css title="styles.css"','.a { color: red; }','~~~','::::','',':::: collapse accordion expand','- :+ 第一项','','  内容','', '- 第二项','','  ::: tabs#runtime','  @tab Alpha','','  A body','','  @tab:active Beta','','  B body','  :::','::::'].join('\n');
 const {html}=renderArticleMarkdown(source,local);const window=new JSDOM('').window;try{const doc=window.document.createElement('div');doc.innerHTML=html;assert.ok(doc.querySelector('.m3-file-tree,.m3-code-tree'));assert.ok(doc.querySelector('.m3-code-tree__file-btn[data-file-target]'));assert.ok(doc.querySelector('.md-code-token.md-code-keyword'));assert.ok(doc.querySelector('.m3-collapse details[open]'));assert.ok(doc.querySelector('.m3-option-group [role=tab]'));assert.equal(doc.querySelectorAll('script,iframe,object,embed').length,0);}finally{window.close()}
});

test('source ranges preserve original textarea lines through normalization and generated blocks',()=>{
 const source=['# Intro','','[+note]: First detail','  continued','  next','','Paragraph [+note]','','- top','  - nested','','| key | value |','| --- | --- |','| a | b |','','~~~js','const f = 3;','~~~','','::: tip Heading','inside note',':::','','~~~file-tree','src/','    index.ts','~~~','','![caption](/assets/images/demo.webp "caption")','','<div data-source-start="999" data-source-end="999">spoof</div>','','## Final'].join('\r\n');
 const {div,window}=sanitizedDocument(source);
 const range=(selector,expected)=>{const n=div.querySelector(selector);assert.ok(n,selector);assert.deepEqual([Number(n.dataset.sourceStart),Number(n.dataset.sourceEnd)],expected,selector);};
 try{
  range('h1',[1,1]);range('p',[7,7]);range('ul > li',[9,10]);range('li li',[10,10]);
  range('.md-preview-table-scroll',[12,14]);range('tbody tr',[14,14]);range('pre',[16,18]);
  range('.bdm-tip',[20,22]);range('.bdm-tip .m3-admonition__body p',[21,21]);
  range('.m3-file-tree',[24,27]);range('.m3-file-tree__node',[25,25]);range('.m3-file-tree__node .m3-file-tree__node',[26,26]);range('figure',[29,29]);range('h2',[33,33]);
  assert.equal(div.querySelector('[data-source-start="999"]'),null);
  for(const n of div.querySelectorAll('[data-source-start],[data-source-end]')){assert.match(n.dataset.sourceStart,/^\d+$/);assert.match(n.dataset.sourceEnd,/^\d+$/);assert.ok(Number(n.dataset.sourceEnd)>=Number(n.dataset.sourceStart));}
 }finally{window.close()}
});
test('code tree files and nested directive paragraphs keep independently usable source coordinates',()=>{
 const source=[':::code-tree','~~~js title=one.js','let a=1','~~~','~~~ts title=two.ts','let b=2','~~~',':::','',':::field-group','',':::field field1','nested source',':::',':::'].join('\n');
 const {div,window}=sanitizedDocument(source);
 try{const r=n=>[Number(n.dataset.sourceStart),Number(n.dataset.sourceEnd)];assert.deepEqual(r(div.querySelector('.m3-code-tree')),[1,8]);assert.deepEqual([...div.querySelectorAll('.m3-code-tree__panel')].map(r),[[2,4],[5,7]]);assert.ok([...div.querySelectorAll('[data-source-start="13"]')].some(n=>n.textContent.includes('nested source')));}finally{window.close();}
});