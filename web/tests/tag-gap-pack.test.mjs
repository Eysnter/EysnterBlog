import test from 'node:test';
import assert from 'node:assert/strict';
import {fillTagRows} from '../src/utils/tag-gap-pack.ts';
test('keeps the original tag rows and fills available gaps from all remaining tags',()=>{
 const primary=[{item:'a',width:50},{item:'b',width:85},{item:'c',width:50},{item:'d',width:100},{item:'e',width:85},{item:'f',width:95}];
 const candidates=[{item:'big',width:160},{item:'short-a',width:40},{item:'short-b',width:48},{item:'short-c',width:70},{item:'short-d',width:35}];
 const rows=fillTagRows(primary,candidates,252,8);assert.equal(rows.length,3);
 assert.deepEqual(rows.flat().filter(x=>'abcdef'.includes(x)),primary.map(x=>x.item));
 assert.ok(rows.flat().length>primary.length);
 assert.ok(rows[2].length>1);
 assert.equal(new Set(rows.flat()).size,rows.flat().length);
});
test('does not create an extra row or overflow if the remaining tags do not fit',()=>{
 assert.deepEqual(fillTagRows([{item:'full',width:220}],[{item:'too-wide',width:80}],240,8),[['full']]);
});
