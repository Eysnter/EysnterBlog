import assert from 'node:assert/strict';
import test from 'node:test';
import {articleReadingStats} from '../src/utils/articleReadingStats.ts';
test('counts non-whitespace Unicode source characters including Markdown and code',()=>{
  assert.deepEqual(articleReadingStats('# 中文 Heading\n\n**加粗** `const x = 1;`\n\n😀 终'),{characters:29,minutes:1});
  assert.deepEqual(articleReadingStats('A\u0085B\uFEFFC😀'),{characters:4,minutes:1});
  assert.deepEqual(articleReadingStats(' \r\n\t'),{characters:0,minutes:1});
  assert.deepEqual(articleReadingStats('字'.repeat(251)),{characters:251,minutes:2});
});