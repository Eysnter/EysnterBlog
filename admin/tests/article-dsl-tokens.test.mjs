import test from 'node:test';
import assert from 'node:assert/strict';
import {articleDslTokens} from '../src/utils/articleDslTokens.ts';
test('directive, annotation, math and inline definitions are tokenized without changing text',()=>{
 for(const [source,kind] of [['::: tabs#group','directive'],['@tab:active 示例','directive'],['@type string','directive'],['[+note]: detail','annotation'],['*[SSR]: full term','annotation'],['$x^2$','math'],['::youtube{id="VIDEO"}','directive'],[':spoiler[detail]','directive']]){
  const tokens=articleDslTokens(source,()=>false);
  assert.ok(tokens.some(t=>t.kind===kind),source);
  assert.ok(tokens.every(t=>t.from>=0&&t.to<=source.length&&t.to>t.from));
  assert.deepEqual(articleDslTokens(source,()=>true),[]);
 }
 assert.deepEqual(articleDslTokens('\\$literal$',()=>false),[]);
});
