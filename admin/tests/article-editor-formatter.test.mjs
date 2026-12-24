import assert from 'node:assert/strict';
import test from 'node:test';
import {formatArticleMarkdown as format} from '../src/utils/articleEditorFormatter.ts';
import {renderArticleMarkdown} from '../src/utils/articleMarkdownRenderer.ts';
import {JSDOM} from 'jsdom';
function meaning(s){const w=new JSDOM(renderArticleMarkdown(s,{publicOrigin:'https://blog.eysnter.cn'}).html).window;try{w.document.querySelectorAll('[data-source-start],[data-source-end]').forEach(n=>{n.removeAttribute('data-source-start');n.removeAttribute('data-source-end')});return w.document.body.innerHTML}finally{w.close()}}
test('explicit formatting aligns a complete GFM table and keeps escaped pipes/inline code and actual rendering',()=>{
 const v='|名字|说明|\n|:---|---:|\n|甲|a\\|b|\n|较长中文| \x60x\\|y\x60 |\n';
 const fixed=format(v,{start:0,end:0});
 assert.notEqual(fixed.value,v);assert.match(fixed.value,/\| 名字\s+\| 说明\s+\|/);assert.ok(fixed.value.includes('a\\|b'));assert.ok(fixed.value.includes('\x60x\\|y\x60'));assert.equal(meaning(fixed.value),meaning(v));assert.equal(format(fixed.value,{start:0,end:0}).value,fixed.value);
});
test('formatting protects fenced code, advanced directives, HTML, indentation and hard breaks',()=>{
 const code=['~~~md','|A|B|','|-|-|','|x|y|','hard  ','~~~','', '::: tip Demo','|A|B|','|-|-|','|x|y|',':::','', '<div>','|A|B|','|-|-|','</div>','', '    indent ', '', 'hard  ','soft ','line'].join('\n');
 const fixed=format(code,{start:0,end:0});
 assert.equal(fixed.value,code.replace('soft \n','soft\n'));assert.equal(meaning(fixed.value),meaning(code));
});
test('selected lines constrain formatting, partial table skipped, CRLF and direction preserved',()=>{
 const first='|A|B|\r\n|-|-|\r\n|x|y|',second='|C|D|\r\n|-|-|\r\n|p|q|',v=first+'\r\n\r\n'+second;
 assert.equal(format(v,{start:0,end:5}).value,v);
 const start=first.length+4,selected=format(v,{start,end:v.length,direction:'backward'});
 assert.equal(selected.value.slice(0,start),v.slice(0,start));assert.ok(selected.value.slice(start).startsWith('| C'));assert.equal(selected.direction,'backward');assert.equal(selected.end,selected.value.length);assert.equal(selected.value.replace(/\r\n/g,'').includes('\n'),false);assert.equal(meaning(selected.value),meaning(v));
});
test('ragged rows, unsupported syntax and empty input fail closed',()=>{
 const ragged='| A | B |\n| --- | --- |\n| only |\n| c | d | hidden |';assert.equal(format(ragged,{start:0,end:0}).value,ragged);
 assert.deepEqual(format('',{start:0,end:0}),{value:'',start:0,end:0,direction:undefined});
});