import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceLineAtOffset, offsetAtSourceLine, sourceLineAtPosition, readingAnchor } from '../src/utils/articleEditorLineMap.ts';
test('maps visually wrapped Markdown line heights, not document percentages', () => {
  const offsets=[0,24,120,144,216];
  assert.equal(sourceLineAtOffset(offsets,72),2.5);
  assert.equal(offsetAtSourceLine(offsets,2.5),72);
  assert.equal(sourceLineAtOffset(offsets,144),4);
  assert.equal(offsetAtSourceLine(offsets,1),0);
});
test('clamps positions and locates Unicode line content', () => {
  assert.equal(sourceLineAtPosition('第一行\n第二行\nthird',5),2);
  assert.equal(sourceLineAtPosition('a\nb\n',3),2);
  assert.equal(sourceLineAtOffset([0,24,48],100),2);
  assert.equal(offsetAtSourceLine([0,24,48],-1),0);
  assert.equal(readingAnchor(400),80);
  assert.equal(readingAnchor(200),40);
});
