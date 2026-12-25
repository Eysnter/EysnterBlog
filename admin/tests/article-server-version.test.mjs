import {test} from 'node:test';
import assert from 'node:assert/strict';
import {articleServerFingerprint,savedArticleServerFingerprint} from '../src/utils/articleServerVersion.ts';
const loaded={id:41,owner_id:1,title:'隔离测试',description:'',tags:'甲, 乙',published:null,category:'示例',subcategory:null,pinned:false,encrypted:false,is_public:false,author:'',original_filename:'fixture.md',etag:'body-v1',updated_at:'2026-12-24T13:00:00',file_url:'old-signed',proxy_url:'proxy-41'};
test('private URL regeneration and timestamp-only maintenance do not reject an unchanged draft',()=>{
 assert.equal(articleServerFingerprint(loaded),articleServerFingerprint({...loaded,file_url:'new-signed',proxy_url:'repaired',updated_at:'2026-12-24T13:01:00'}));
});
test('real article and permission metadata changes still create a save conflict',()=>{
 for(const change of [{etag:'body-v2'},{title:'new title'},{description:'new desc'},{is_public:true},{encrypted:true},{pinned:true},{owner_id:2},{category:'其他'},{subcategory:'子类'},{published:'2026-12-24'},{tags:'甲,丙'},{author:'作者'},{original_filename:'new.md'}]) assert.notEqual(articleServerFingerprint(loaded),articleServerFingerprint({...loaded,...change}),JSON.stringify(change));
});
test('save response uses the new server version or falls back to explicitly saved metadata',()=>{
 const update={title:'已保存',tags:'甲，乙',description:null};const result={id:41,etag:'body-v2',updated_at:'2026-12-24T13:02:00'};
 assert.equal(savedArticleServerFingerprint(loaded,update,result),articleServerFingerprint({...loaded,...update,...result}));
 assert.equal(articleServerFingerprint(loaded),articleServerFingerprint({...loaded,tags:'甲,乙',description:null,subcategory:''}));
});
