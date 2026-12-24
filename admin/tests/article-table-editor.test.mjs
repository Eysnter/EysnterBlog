import assert from 'node:assert/strict';
import test from 'node:test';
import {detectArticleTable,serializeArticleTable,applyArticleTable,parseClipboardTable,hasArticleTableContext,canInsertArticleTable,createArticleTable} from '../src/utils/articleTableEditor.ts';
import {renderArticleMarkdown} from '../src/utils/articleMarkdownRenderer.ts';
import {JSDOM} from 'jsdom';
const sel=(start,end=start)=>({start,end,direction:'none'});
const table='| 甲 | \x60a\\|b\x60 |\r\n| :--- | ---: |\r\n| A\\|B | **内容** |';
function html(v){const w=new JSDOM(renderArticleMarkdown(v,{publicOrigin:'https://blog.eysnter.cn'}).html).window;try{return w.document.querySelector('table')?.outerHTML.replace(/ data-source-(?:start|end)="\d+"/g,'')}finally{w.close()}}
test('detect valid current top-level GFM table preserves raw Markdown cells/align/CRLF',()=>{
 const v='前文\r\n\r\n'+table+'\r\n\r\n后文';
 const at=v.indexOf('内容');
 const m=detectArticleTable(v,sel(at));assert.ok(m);assert.equal(m.start,6);assert.equal(v.slice(m.start,m.end),table);
 assert.deepEqual(m.table.headers,['甲','\x60a\\|b\x60']);assert.deepEqual(m.table.rows,[['A\\|B','**内容**']]);assert.deepEqual(m.table.align,['left','right']);assert.equal(m.eol,'\r\n');
 assert.equal(html(serializeArticleTable(m.table,m.eol)),html(table));
 assert.equal(detectArticleTable(v,sel(0)),null);assert.equal(detectArticleTable(v,sel(0,v.length)),null);
});
test('unsupported, fenced, directives, HTML, nested and ragged table never converted',()=>{
 for(const prefix of ['~~~md\n','::: tip note\n','<div>\n','> ']){
  const body=prefix==='> '?table.split('\r\n').map(x=>'> '+x).join('\n'):prefix+table+'\n'+(prefix.startsWith('~~~')?'~~~':prefix.startsWith(':::')?':::':'</div>');
  assert.equal(detectArticleTable(body,sel(body.indexOf('内容'))),null);
 }
 const ragged='| A | B |\n| --- | --- |\n| one |\n| a | b | c |';assert.equal(detectArticleTable(ragged,sel(4)),null);
});
test('single replacement preserves surroundings and rejects stale range; new table does not delete selection',()=>{
 const v='前文\n\n'+table+'\n\n后文',m=detectArticleTable(v,sel(v.indexOf('内容')));assert.ok(m);
 const edited={...m.table,headers:['新列','第二列'],rows:[['新的|管道','\x60code\x60']],align:['center',null]};
 const a=applyArticleTable(v,sel(m.start),edited,m);assert.equal(a.value.slice(0,m.start),'前文\n\n');assert.ok(a.value.endsWith('\n\n后文'));assert.ok(a.value.includes('新的\\|管道'));assert.equal(a.value.slice(a.start,a.end),serializeArticleTable(edited,m.eol));
 const changed=v.replace('A\\|B','changed');assert.equal(applyArticleTable(changed,sel(m.start),edited,m).value,changed);
 const n=applyArticleTable('第一行文字\n下一行',sel(1,4),edited,null);assert.ok(n.value.startsWith('第一行文字\n\n|'));assert.ok(n.value.endsWith('\n\n下一行'));
 const f='~~~md\ncode\n~~~';assert.equal(applyArticleTable(f,sel(f.indexOf('code')),edited,null).value,f);
});
test('bounded local CSV/TSV import supports quoted delimiters, escaped quotes, multiline and rejects ragged',()=>{
 const csv=parseClipboardTable('Name,Note\r\n"甲,乙","line1\r\nline2"\r\n"quote ""x""","a|b"');assert.ok(csv);assert.deepEqual(csv.headers,['Name','Note']);assert.equal(csv.rows[0][0],'甲,乙');assert.equal(csv.rows[0][1],'line1\nline2');assert.equal(csv.rows[1][0],'quote "x"');assert.equal(csv.rows[1][1],'a\\|b');assert.ok(serializeArticleTable(csv).includes('line1 line2'));
 const tsv=parseClipboardTable('列1\t列2\nA\t"带\t符号"\n');assert.deepEqual(tsv.rows,[['A','带\t符号']]);
 assert.equal(parseClipboardTable('A,B\nx'),null);assert.equal(parseClipboardTable('A,B\n"x,y'),null);assert.equal(parseClipboardTable('a'),null);
});
test('distinguish unsupported table context from safe empty insertion and enforce bounds',()=>{
 const nested='> | A | B |\n> | --- | --- |\n> | a | b |';assert.equal(hasArticleTableContext(nested,sel(nested.indexOf('a |'))),true);assert.equal(canInsertArticleTable(nested,sel(5)),false);
 const ragged='|A|B|\n|---|---|\n|a|';assert.equal(hasArticleTableContext(ragged,sel(ragged.length)),true);assert.equal(detectArticleTable(ragged,sel(4)),null);
 assert.equal(canInsertArticleTable('::: tip test\ntext\n:::',sel(15)),false);
 assert.equal(canInsertArticleTable('普通段落',sel(2)),true);assert.equal(canInsertArticleTable('',sel(0)),true);
 assert.ok(serializeArticleTable(createArticleTable()));assert.equal(createArticleTable(100,500).headers.length,40);assert.equal(createArticleTable(100,500).rows.length,200);
 assert.equal(serializeArticleTable({headers:['a'],rows:[['b','c']],align:[null]}),null);
 const large=Array(41).fill('x').join(',');assert.equal(parseClipboardTable(large+'\n'+large),null);
});