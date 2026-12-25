import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFrontmatter,serializeFrontmatter,mergeArticleServerMetadata} from '../src/utils/frontmatter.ts';

test('saved article metadata overrides stale YAML and explicit save reconciles only known fields',()=>{
  const content='---\ntitle: old title\ndescription: old summary\ncategory: old category\nsubcategory: old sub\ntags: [old-tag]\npublished: 2020-01-01\npinned: true\nimage: /cover.png\ncustom: {keep: true}\n---\nOriginal **body**.\n';
  const parsed=parseFrontmatter(content);
  const merged=mergeArticleServerMetadata(parsed.meta,{title:'new title',description:null,category:'new category',subcategory:null,tags:null,published:null,pinned:false});
  assert.equal(merged.title,'new title');
  assert.equal(merged.description,'');
  assert.equal(merged.category,'new category');
  assert.equal(merged.subcategory,'');
  assert.deepEqual(merged.tags,[]);
  assert.equal(merged.published,'');
  assert.equal(merged.pinned,false);
  assert.equal(merged.image,'/cover.png');
  const saved=serializeFrontmatter(merged,parsed.body,{content,meta:parsed.meta});
  const result=parseFrontmatter(saved);
  for(const key of ['title','description','category','subcategory','tags','published','pinned','image'])assert.deepEqual(result.meta[key],merged[key],key);
  assert.equal(result.body,parsed.body);
  assert.match(saved,/custom: \{ keep: true \}|custom: \{keep: true\}|custom:\s*\n\s+keep: true/);
});
test('legacy omitted fields retain raw metadata, encryption never weakens',()=>{
  const {meta}=parseFrontmatter('---\npublished: 2021-01-02\npinned: true\nencrypted: true\n---\nA');
  assert.equal(mergeArticleServerMetadata(meta,{}).pinned,true);
  assert.equal(mergeArticleServerMetadata(meta,{}).published,'2021-01-02');
  assert.equal(mergeArticleServerMetadata(meta,{encrypted:false}).encrypted,true);
  assert.equal(mergeArticleServerMetadata({...meta,encrypted:false},{encrypted:true}).encrypted,true);
});