import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanIslandDisplayPrefs, parseIslandDisplayPrefs } from '../src/components/island-journal/island-display-prefs.ts';

test('summer letter is an explicit persisted visitor card style', () => {
  assert.deepEqual(cleanIslandDisplayPrefs({cardStyle:'summer-letter'}), {cardStyle:'summer-letter'});
  assert.deepEqual(parseIslandDisplayPrefs(encodeURIComponent(JSON.stringify({cardStyle:'summer-letter'}))), {cardStyle:'summer-letter'});
});
test('existing card preferences remain compatible and unknown styles are rejected', () => {
  for (const cardStyle of ['glass','journal']) assert.deepEqual(cleanIslandDisplayPrefs({cardStyle}), {cardStyle});
  assert.deepEqual(cleanIslandDisplayPrefs({cardStyle:'bogus'}), {});
});