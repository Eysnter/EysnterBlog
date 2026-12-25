import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeVisitArticleIds, validateArticleVisits } from '../src/utils/article-visit-metrics.ts';
test('only bounded unique IDs already supplied by the public article renderer',()=>{
 assert.deepEqual(normalizeVisitArticleIds([1,1,2,-1,0,3.2,10000000000,'4',...Array.from({length:60},(_,i)=>i+6)]),[1,2,...Array.from({length:28},(_,i)=>i+6)]);
});
test('requires three explicit publication flags, exact canonical path, valid counts and requested IDs',()=>{
 const response={enabled:true,publicEnabled:true,articlePublicEnabled:true,days:30,articles:[{id:1,path:'/posts/article-1/',pageviews:12,visitors:5},{id:2,path:'/posts/article-2/',pageviews:0,visitors:0},{id:3,path:'/posts/article-3/',pageviews:7,visitors:2,title:'not requested'},{id:4,path:'/posts/article-44/',pageviews:22,visitors:1},{id:5,path:'/posts/article-5/',pageviews:-1,visitors:1},{id:6,path:'/posts/article-6/',pageviews:2,visitors:9}]};
 assert.deepEqual([...validateArticleVisits(response,[1,2,4,5,6])],[[1,{pageviews:12,visitors:5}],[2,{pageviews:0,visitors:0}]]);
 for(const key of ['enabled','publicEnabled','articlePublicEnabled'])assert.equal(validateArticleVisits({...response,[key]:false},[1]).size,0);
 assert.equal(validateArticleVisits({...response,days:90},[1]).size,0);
 assert.equal(validateArticleVisits({...response,articles:[]},[1]).size,0);
});
