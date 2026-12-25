import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePostListMode } from '../../src/types/postListConfig.ts';
test('rolled back aligned-grid preferences fall back to legacy masonry',()=>{
  for(const mode of ['grid','grid-2','grid-3']) assert.equal(normalizePostListMode(mode),'grid');
  assert.equal(normalizePostListMode('list'),'list');
  for(const mode of [null,3,'masonry','__proto__']) assert.equal(normalizePostListMode(mode),undefined);
});
