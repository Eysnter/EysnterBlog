import assert from 'node:assert/strict';
import test from 'node:test';
import { runArticleBatch, mergeArticleTags, canReorderArticles } from '../src/utils/articleListActions.ts';
test('batch reports each outcome and retries failed IDs only',async()=>{
 const calls=[];const run=id=>{calls.push(id);if(id===2)throw Error('synthetic');return Promise.resolve()};
 const result=await runArticleBatch([1,2,2,3],run);
 assert.deepEqual(result,{succeeded:[1,3],failed:[2]});assert.deepEqual(calls,[1,2,3]);
 await runArticleBatch(result.failed,async id=>calls.push(id));assert.deepEqual(calls,[1,2,3,2]);
});
test('add and replace explicit semantics deduplicate trimmed tags',()=>{
 assert.equal(mergeArticleTags('a,b, a','b，c','add'),'a,b,c');
 assert.equal(mergeArticleTags('a,b','c；c','replace'),'c');
 assert.equal(mergeArticleTags('a,b','','replace'),'');
});
test('reorder only unfiltered default ordering',()=>{
 assert.equal(canReorderArticles({sort:'default',status:'all'}),true);
 for(const filter of [{search:'x'},{category:'a'},{tag:'t'},{year:2026},{date_from:'2026-01-01'},{date_to:'2026-01-02'},{pinned:false},{status:'private'},{sort:'published-desc'}])assert.equal(canReorderArticles({sort:'default',status:'all',...filter}),false);
});
