import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePublicBlogOrigin, publicBlogHref } from '../src/utils/publicBlogNavigation.ts';

test('explicit configured public origin beats local and production heuristics',()=>{
  assert.equal(resolvePublicBlogOrigin('http://localhost:15173','https://preview.example.net/'),'https://preview.example.net');
  assert.equal(resolvePublicBlogOrigin('https://admin.eysnter.cn','https://blog.example.net'),'https://blog.example.net');
});
test('development, release candidate, production and community hosts resolve appropriately',()=>{
  assert.equal(resolvePublicBlogOrigin('http://127.0.0.1:15173'),'http://127.0.0.1:13471');
  assert.equal(resolvePublicBlogOrigin('http://localhost:18373'),'http://localhost:18371');
  assert.equal(resolvePublicBlogOrigin('https://admin.eysnter.cn'),'https://blog.eysnter.cn');
  assert.equal(resolvePublicBlogOrigin('https://admin.example.com'),'https://blog.example.com');
  assert.equal(resolvePublicBlogOrigin('https://example.com'),'https://example.com');
});
test('reject unsafe configured origins and cross-origin navigation paths',()=>{
  for(const origin of ['javascript:alert(1)','https://user:secret@example.net','https://example.net/subdir','https://example.net/#fragment']) {
    assert.equal(resolvePublicBlogOrigin('https://admin.example.com',origin),'https://blog.example.com');
  }
  assert.equal(publicBlogHref('/guestbook/','https://admin.example.com'),'https://blog.example.com/guestbook/');
  assert.equal(publicBlogHref('/posts/article-1/','https://admin.example.com'),'https://blog.example.com/posts/article-1/');
  for(const path of ['//outside.example/path','/\\outside.example/','https://outside.example/','javascript:x']) {
    assert.equal(publicBlogHref(path,'https://admin.example.com'),'https://blog.example.com/');
  }
});
