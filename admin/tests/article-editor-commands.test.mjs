import assert from 'node:assert/strict';
import test from 'node:test';
import {applyArticleEditorCommand as edit} from '../src/utils/articleEditorCommands.ts';
const sel=(start,end=start,direction='none')=>({start,end,direction});
test('inline formatting is reversible for selected text and complete wraps',()=>{
 for(const [id,prefix,suffix] of [['bold','**','**'],['italic','*','*'],['strike','~~','~~'],['highlight','==','=='],['underline','<span style="text-decoration:underline">','</span>']]){
  const a=edit('甲内容乙',sel(1,3,'backward'),id);assert.equal(a.value,'甲'+prefix+'内容'+suffix+'乙');assert.equal(a.value.slice(a.start,a.end),'内容');assert.equal(a.direction,'backward');
  const b=edit(a.value,a,id);assert.equal(b.value,'甲内容乙');assert.equal(b.value.slice(b.start,b.end),'内容');
  const c=edit(a.value,sel(1,a.value.length-1),id);assert.equal(c.value,'甲内容乙');
 }
 const a=edit('',sel(0),'bold');assert.match(a.value,/^\*\*.+\*\*$/);assert.ok(a.end>a.start);
 const b=edit('**word**',sel(2,6),'italic');assert.equal(b.value,'***word***'); assert.equal(edit(b.value,b,'italic').value,'**word**');
});
test('heading and list operations preserve blank lines and selected text direction',()=>{
 const s='先行\n甲\n\n乙\n终行';
 const a=edit(s,sel(3,8,'backward'),'unordered');assert.equal(a.value,'先行\n- 甲\n\n- 乙\n终行');assert.equal(a.direction,'backward');
 const b=edit(a.value,a,'unordered');assert.equal(b.value,s);
 assert.equal(edit('## 标题',sel(3,5),'heading','1').value,'# 标题');
 assert.equal(edit('# 标题',sel(2,4),'heading','0').value,'标题');
 assert.equal(edit('甲\n\n乙',sel(0,4),'ordered').value,'1. 甲\n\n2. 乙');
 assert.equal(edit('- 甲\n- 乙',sel(0,7),'task').value,'- [ ] 甲\n- [ ] 乙');
 assert.equal(edit('甲\n乙',sel(0,3),'quote').value,'> 甲\n> 乙');
});
test('indent/outdent, link/image/table/hr placeholders and validated style',()=>{
 const a=edit('甲\n乙',sel(0,3),'indent');assert.equal(a.value,'  甲\n  乙');assert.equal(edit(a.value,a,'outdent').value,'甲\n乙');
 const b=edit('文字',sel(0,2),'link');assert.equal(b.value,'[文字](https://)');assert.equal(b.value.slice(b.start,b.end),'https://');
 assert.equal(edit('',sel(0),'image').value,'![图片说明](https://)');
 assert.match(edit('',sel(0),'table').value,/\| --- \| --- \|/);
 assert.equal(edit('甲乙',sel(1),'hr').value,'甲\n\n---\n\n乙');
 const c=edit('文字',sel(0,2),'color','#FF6600');assert.equal(c.value,'<span style="color:#ff6600">文字</span>');assert.equal(edit(c.value,c,'color','#FF6600').value,'文字');
 assert.equal(edit('文字',sel(0,2),'color','red;position:fixed').value,'文字');
 assert.equal(edit('文字',sel(0,2),'background','#abc').value,'<span style="background-color:#abc">文字</span>');
 assert.equal(edit('**文字**',sel(0,6),'clear').value,'文字');
});
test('line commands preserve CRLF, boundary selections, and no-op unsafe options',()=>{
 const a=edit('\n正文',sel(0),'heading','2');assert.equal(a.value,'## \n正文');assert.equal(a.start,3);
 const b=edit('甲\r\n乙\r\n尾',sel(0,6),'unordered');assert.equal(b.value,'- 甲\r\n- 乙\r\n尾');
 assert.equal(edit(b.value,b,'unordered').value,'甲\r\n乙\r\n尾');
 assert.equal(edit('text',sel(-2,100),'unknown').value,'text');
 assert.equal(edit('x',sel(0,1),'link','javascript:alert(1)').value,'[x](https://)');
 const c=edit('文字',sel(0,2),'color','#123');const d=edit(c.value,c,'color','#abcdef');assert.equal(d.value,'<span style="color:#abcdef">文字</span>');
});
test('table and horizontal rule preserve selected user text',()=>{
 const a=edit('前面\n\n甲|乙\n下一行\n\n后面',sel(4,11),'table');
 assert.ok(a.value.includes('甲\\|乙 下一行'),'selection must become escaped first cell');assert.ok(a.value.includes('前面')&&a.value.includes('后面'));
 const b=edit('前面选中的文本后面',sel(2,7,'backward'),'hr');assert.equal(b.value,'前面选中的文本\n\n---\n\n后面');assert.ok(b.start===b.end);assert.equal(b.direction,'backward');
 const empty=edit('',sel(0),'table');assert.equal(empty.value,'| 列1 | 列2 |\n| --- | --- |\n| 内容 | 内容 |');
});
test('nested safe inline styles and emphasis actually render, and wavy toggles and clears',async()=>{
 const {renderArticleMarkdown}=await import('../src/utils/articleMarkdownRenderer.ts');
 const {JSDOM}=await import('jsdom');
 let a={value:'文字',...sel(0,2)};
 for(const [id,opt] of [['color','#c0392b'],['background','#ffeeaa'],['wavy',undefined],['bold',undefined],['italic',undefined]])a=edit(a.value,a,id,opt);
 const rendered=renderArticleMarkdown(a.value,{publicOrigin:'https://blog.eysnter.cn'});
 const window=new JSDOM(rendered.html).window;
 try{const d=window.document;assert.equal(d.body.textContent.trim(),'文字');assert.ok(d.querySelector('span[style*="color:#c0392b"]'));assert.ok(d.querySelector('span[style*="background-color:#ffeeaa"]'));assert.ok(d.querySelector('span[style*="text-decoration:underline wavy"]'));assert.equal(d.querySelector('strong em,em strong')?.textContent,'文字');}
 finally{window.close();}
 const wave=edit('文字',sel(0,2),'wavy');assert.equal(wave.value,'<span style="text-decoration:underline wavy">文字</span>');assert.equal(edit(wave.value,wave,'wavy').value,'文字');assert.equal(edit(wave.value,wave,'clear').value,'文字');
});