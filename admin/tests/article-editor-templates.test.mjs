import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {articleTemplate} from '../src/utils/articleEditorTemplates.ts';
import {renderArticleMarkdown} from '../src/utils/articleMarkdownRenderer.ts';

const docFor=(markdown)=>new JSDOM(renderArticleMarkdown(markdown,{publicOrigin:'http://127.0.0.1:13471',allowExternalLinks:false,deferImageLoads:true}).html).window.document;
test('advanced insertion templates render actual public-style component structure',()=>{
 const variants=[
  ['code','.md-code-token',JSON.stringify({language:'typescript',highlight:'2',lineNumbers:true,title:'src/main.ts'})],
  ['file-tree','.m3-file-tree','fence'],['file-tree','.m3-file-tree'],
  ['code-tree','.m3-code-tree'],['collapse','.m3-collapse'],['tabs','.m3-option-group'],
  ['steps','.m3-steps'],['fields','.m3-field-group'],['admonition','.m3-admonition','warning']
 ];
 for(const [id,selector,option] of variants){
  const result=articleTemplate(id,option);
  assert.ok(result,id);assert.ok(docFor(result.text).querySelector(selector),id);
  assert.ok(result.selectStart>=0&&result.selectEnd>result.selectStart&&result.selectEnd<=result.text.length,id);
  assert.doesNotMatch(result.text,/https?:\/\//,id);
 }
});
test('code selection stays text and nested fences remain valid',()=>{
 const selected='const text = "<svg onload=alert(1)>";\n'+String.fromCharCode(96).repeat(3)+'\nexample';
 const result=articleTemplate('code','typescript',selected),doc=docFor(result.text);
 assert.equal(result.text.slice(result.selectStart,result.selectEnd),selected);
 assert.ok(doc.querySelector('code').textContent.includes('<svg onload=alert(1)>'));
 assert.equal(doc.querySelector('svg'),null);
});
test('collapse selection remains safely inside list body after replacement',()=>{
 const t=articleTemplate('collapse','accordion','原说明');
 const replaced=t.text.slice(0,t.selectStart)+'替换说明'+t.text.slice(t.selectEnd);
 assert.match(replaced, /\n  替换说明\n/);
 assert.ok(docFor(replaced).querySelector('.m3-collapse'));
});
test('unknown commands, oversized selections and empty gallery do not mutate editor',()=>{
 assert.equal(articleTemplate('unsupported'),undefined);
 assert.equal(articleTemplate('code','ts','a'.repeat(120001)),undefined);
 assert.equal(articleTemplate('grid'),undefined);
});
test('video insertion includes complete preload-auto DSL and selects the editable placeholder',()=>{
 const variants=[['bilibili','bvid','VIDEO_ID',' p=1'],['youtube','id','VIDEO_ID',''],['acfun','acid','VIDEO_ID',''],['artplayer','src','VIDEO_URL','']];
 for(const [command,key,placeholder,part] of variants){
  const result=articleTemplate(command);
  assert.equal(result.text,`::${command}{${key}="${placeholder}" title="\u793a\u4f8b"${part} preload="auto"}`);
  assert.equal(result.text.slice(result.selectStart,result.selectEnd),placeholder);
 }
});
test('video selected identifiers match the actual provider grammar and unsafe input is rejected',()=>{
 for(const [command,value] of [['bilibili','BV1fK4y1s7Qf'],['youtube','AbCdEfGhI_2'],['acfun','ac12345'],['artplayer','https://example.invalid/demo.mp4'],['artplayer','/assets/demo.mp4']]){
  const result=articleTemplate(command,undefined,value);assert.ok(result,command);assert.equal(result.text.slice(result.selectStart,result.selectEnd),value);assert.match(result.text,/preload="auto"/);
 }
 for(const [command,value] of [['bilibili','BV_bad'],['youtube','short'],['acfun','not-acfun'],['artplayer','javascript:alert(1)'],['artplayer','https://'],['artplayer','//bad.invalid/test'],['artplayer','https://user:password@example.invalid/'],['youtube','abc" preload="auto'],['bilibili','BV1fK4y1s7Qf\n::github{}']])assert.equal(articleTemplate(command,undefined,value),undefined,command+' '+value);
});
