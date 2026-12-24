import assert from 'node:assert/strict';
import test from 'node:test';
import {
 BUILTIN_ARTICLE_TEMPLATES,renderArticleTemplate,loadCustomArticleTemplates,saveCustomArticleTemplate,renameCustomArticleTemplate,deleteCustomArticleTemplate,articleTemplateStorageKey,
 ARTICLE_TEMPLATE_MAX_BODY,ARTICLE_TEMPLATE_MAX_COUNT,
} from '../src/utils/articleTemplates.ts';
class MemoryStorage{data=new Map;writes=0;getItem(key){return this.data.get(key)??null}setItem(key,value){this.writes++;this.data.set(key,value)}}
const manual={source:'manual'};
const draft={name:'自己的模板',description:'说明',body:'# {{title}}\n\n{{date}}\n\n{{unknown}}',metadata:{title:'{{title}}',category:'笔记'}};
test('built-in templates contain blank/tutorial/project/notes/diary, explicit safe literal variables only',()=>{
 assert.equal(BUILTIN_ARTICLE_TEMPLATES.length,5);assert.ok(BUILTIN_ARTICLE_TEMPLATES.some(x=>x.body===''));
 const template={...draft,id:'custom-sample',metadata:{title:'{{title}}',description:'{{date}}',encrypted:true,is_public:true,filename:'secret',pinned:true}};
 const r=renderArticleTemplate(template,{title:'**标题**\n<script>x</script>',date:'2026-12-23'});
 assert.equal(r.body,'# \\*\\*标题\\*\\* \\<script\\>x\\</script\\>\n\n2026-12-23\n\n{{unknown}}');
 assert.deepEqual(r.metadata,{title:'**标题** <script>x</script>',description:'2026-12-23'});
 assert.match(renderArticleTemplate(template,{title:'{{date}}',date:'2026-12-23'}).body,/\{\{date\}\}/,'replacement must not recursively evaluate');
 assert.ok(renderArticleTemplate(template,{}).body.includes('{{title}}'));
});
test('local custom templates are explicit, isolated by numeric user and whitelist metadata',()=>{
 const storage=new MemoryStorage();
 assert.deepEqual(loadCustomArticleTemplates(storage,7),[]);assert.equal(storage.writes,0);
 const made=saveCustomArticleTemplate(storage,7,{...draft,metadata:{...draft.metadata,encrypted:false,pinned:true,is_public:true,image:'private'}},manual);assert.equal(made.ok,true);assert.equal(made.templates.length,1);
 const id=made.template.id;assert.deepEqual(made.template.metadata,{title:'{{title}}',category:'笔记'});assert.ok(storage.getItem(articleTemplateStorageKey(7)).includes('自己的模板'));assert.equal(loadCustomArticleTemplates(storage,9).length,0);
 assert.equal(renameCustomArticleTemplate(storage,9,id,'偷改').ok,false);
 assert.equal(renameCustomArticleTemplate(storage,7,id,'新名').template.name,'新名');
 assert.equal(saveCustomArticleTemplate(storage,7,{...draft,id,body:'新正文'},manual).template.body,'新正文');
 assert.equal(deleteCustomArticleTemplate(storage,7,id).ok,true);assert.deepEqual(loadCustomArticleTemplates(storage,7),[]);
 assert.equal(saveCustomArticleTemplate(storage,null,draft,manual).ok,false);assert.equal(saveCustomArticleTemplate(storage,0,draft,manual).ok,false);
});
test('protected article content, malformed storage, invalid or oversized input rejected without writes',()=>{
 const storage=new MemoryStorage();
 for(const source of [{source:'article'},{source:'article',encrypted:true,serverProtected:false},{source:'article',encrypted:false,serverProtected:true},{source:'manual',encrypted:true}])assert.equal(saveCustomArticleTemplate(storage,7,draft,source).ok,false);
 assert.equal(storage.writes,0);
 assert.equal(saveCustomArticleTemplate(storage,7,draft,{source:'article',encrypted:false,serverProtected:false}).ok,true);
 assert.equal(saveCustomArticleTemplate(storage,7,{...draft,body:'x'.repeat(ARTICLE_TEMPLATE_MAX_BODY+1)},manual).ok,false);
 assert.equal(saveCustomArticleTemplate(storage,7,{...draft,name:' '},manual).ok,false);
 storage.setItem(articleTemplateStorageKey(8),'invalid');const writes=storage.writes;assert.deepEqual(loadCustomArticleTemplates(storage,8),[]);assert.equal(saveCustomArticleTemplate(storage,8,draft,manual).ok,false);assert.equal(storage.writes,writes);
 const broken={getItem(){throw new Error('forbidden')},setItem(){throw new Error('forbidden')}};assert.deepEqual(loadCustomArticleTemplates(broken,7),[]);assert.equal(saveCustomArticleTemplate(broken,7,draft,manual).ok,false);
});
test('maximum count and built-in IDs cannot be overwritten',()=>{
 const storage=new MemoryStorage();for(let i=0;i<ARTICLE_TEMPLATE_MAX_COUNT;i++)assert.equal(saveCustomArticleTemplate(storage,11,{...draft,name:'模板'+i},manual).ok,true);
 assert.equal(saveCustomArticleTemplate(storage,11,draft,manual).ok,false);
 assert.equal(saveCustomArticleTemplate(storage,11,{...draft,id:BUILTIN_ARTICLE_TEMPLATES[0].id},manual).ok,false);
 assert.equal(deleteCustomArticleTemplate(storage,11,BUILTIN_ARTICLE_TEMPLATES[0].id).ok,false);
});