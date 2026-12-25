import test from 'node:test';
import assert from 'node:assert/strict';
import {articleTemplate} from '../src/utils/articleEditorTemplates.ts';
import {applyArticleEditorCommand} from '../src/utils/articleEditorCommands.ts';
test('inline richer syntax preserves surrounding text',()=>{
 const value='A test B',s={start:2,end:6};
 for(const [cmd,option,expected] of [['semantic-marker','tip','A ==test=={.tip} B'],['math-inline',undefined,'A $test$ B'],['spoiler',undefined,'A :spoiler[test] B']]){
  assert.equal(applyArticleEditorCommand(value,s,cmd,option).value,expected);
 }
});
test('annotations and abbreviation preserve selected prose and create definitions',()=>{
 const val='ABC text';const s={start:0,end:3};
 let r=applyArticleEditorCommand(val,s,'abbreviation');
 assert.ok(r.value.startsWith(val));assert.match(r.value,/\*\[ABC\]: /);
 r=applyArticleEditorCommand(val,s,'annotation');
 assert.ok(r.value.includes('ABC [+note] text'));assert.match(r.value,/\[\+note\]:/);
});
test('block templates allow meaningful local parameters only',()=>{
 assert.match(articleTemplate('math-block',undefined,'x^2').text,/\$\$\nx\^2\n\$\$/);
 assert.match(articleTemplate('mermaid','sequence').text,/sequenceDiagram/);
 assert.match(articleTemplate('grid',JSON.stringify({columns:3,aspect:'16/9',fit:'cover'})).text,/columns="3" aspect="16\/9" fit="cover"/);
 for(const type of ['github','youtube','bilibili','acfun','artplayer','audio-reader']){
  const out=articleTemplate(type);
  assert.ok(out && out.selectEnd>out.selectStart);
  assert.doesNotMatch(out.text,/https?:\/\/|<iframe|autoplay/);
 }
});
