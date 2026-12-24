import assert from 'node:assert/strict';
import test from 'node:test';
import {diffArticleRevision as diff,restoreRevisionHunk as restore} from '../src/utils/articleRevisionDiff.ts';
const verify=(old,current)=>{
 const result=diff(old,current);
 assert.equal(result.limited,false);
 assert.equal(result.lines.filter(x=>x.kind!=='added').map(x=>x.text).join(''),old);
 assert.equal(result.lines.filter(x=>x.kind!=='removed').map(x=>x.text).join(''),current);
 for(const h of result.hunks){
  const next=restore(current,h);assert.equal(next,current.slice(0,h.from)+h.historicalText+current.slice(h.to));
  assert.equal(restore('changed\n'+current,h),null);
 }
 return result;
};
test('separate hunks preserve unrelated current lines; stale comparison refuses restore',()=>{
 const old='intro\nold one\ncommon\nold two\nend\n',current='intro\nnew one\ncommon\nnew two\nend\n';
 const result=verify(old,current);assert.equal(result.hunks.length,2);assert.equal(result.added,2);assert.equal(result.removed,2);
 const partial=restore(current,result.hunks[0]);assert.equal(partial,'intro\nold one\ncommon\nnew two\nend\n');
 assert.equal(restore(partial,result.hunks[1]),null);assert.equal(restore(partial,diff(old,partial).hunks[0]),old);
});
test('insert/delete beginning, ending, and empty body restoration',()=>{
 for(const [old,current] of [['','one\n'],['one\n',''],['first\ncommon','common'],['common','first\ncommon'],['common\nlast','common'],['common','common\nlast']]){
  const result=verify(old,current);assert.ok(result.hunks.length);let value=current;
  for(let i=0;i<10&&value!==old;i++)value=restore(value,diff(old,value).hunks[0]);assert.equal(value,old);
 }
});
test('CRLF, mixed terminators, blank lines, trailing no-newline, repeated text',()=>{
 for(const [old,current] of [['a\r\nx\r\nend','a\r\ny\r\nend'],['a\r\n\r\nb\n','a\r\nNEW\r\nb\n'],['a\n','a'],['a\r\na\r\nb\r\na','a\r\nb\r\na\r\na'],['\n\n','\n'],['a\rb\r','a\rc\r']]){
  const result=verify(old,current);assert.ok(result.hunks.length);let value=current;for(let i=0;i<20&&value!==old;i++)value=restore(value,diff(old,value).hunks[0]);assert.equal(value,old);
 }
});
test('identical, deterministic repeat behavior and bounded large diff',()=>{
 const same=diff('a\n','a\n');assert.equal(same.identical,true);assert.equal(same.hunks.length,0);
 const old=Array.from({length:2000},(_,i)=>'old '+i+'\n').join(''),current=Array.from({length:2000},(_,i)=>'new '+i+'\n').join('');
 const large=diff(old,current);assert.equal(large.limited,true);assert.equal(large.hunks.length,0);assert.ok(large.lines.length<=123);
 const repeat=diff('a\nb\na\nb\n','b\na\nb\na\n');assert.deepEqual(repeat,diff('a\nb\na\nb\n','b\na\nb\na\n'));
});
test('random bounded pairs reconstruct both exact documents',()=>{
 let s=17;const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s};
 const token=['a\n','b\r\n','a\n','\n','中文\n'];
 for(let i=0;i<150;i++){const mk=()=>Array.from({length:rand()%18},()=>token[rand()%token.length]).join('');verify(mk(),mk())}
});