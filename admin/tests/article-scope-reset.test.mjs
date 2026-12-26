import assert from 'node:assert/strict';
import test from 'node:test';
import { resetArticleScope } from '../src/utils/articleScopeReset.ts';

const defaults = {
 fonts:{baseFontSize:16}, island:{fonts:{baseFontSize:15.5}, pageWidthDual:1360},
 article:{entranceMotion:'float',tocDepth:4,codeLightTheme:'github-light',relatedCount:4,randomCount:4},
};
const current = {
 fonts:{baseFontSize:18}, island:{fonts:{baseFontSize:19},pageWidthDual:1600},
 article:{entranceMotion:'none',tocDepth:6,codeLightTheme:'other',relatedCount:7,randomCount:6},
 layout:{pageWidthDual:1600},
};
test('reset article settings only within selected theme and shared scope',()=>{
 const island=resetArticleScope(current,defaults,'island');
 assert.deepEqual(island.fonts,current.fonts);assert.equal(island.island.fonts.baseFontSize,15.5);assert.deepEqual(island.article,current.article);
 const shirone=resetArticleScope(current,defaults,'shirone');
 assert.equal(shirone.fonts.baseFontSize,16);assert.deepEqual(shirone.island,current.island);
 assert.equal(shirone.article.entranceMotion,'float');assert.equal(shirone.article.tocDepth,4);assert.equal(shirone.article.relatedCount,7);
 const shared=resetArticleScope(current,defaults,'shared');
 assert.deepEqual(shared.fonts,current.fonts);assert.deepEqual(shared.island,current.island);
 assert.equal(shared.article.relatedCount,4);assert.equal(shared.article.codeLightTheme,'github-light');assert.equal(shared.article.tocDepth,6);
 const all=resetArticleScope(current,defaults,'all');
 assert.deepEqual(all.article,defaults.article);assert.deepEqual(all.fonts,defaults.fonts);
 assert.equal(all.island.fonts.baseFontSize,15.5);assert.equal(all.island.pageWidthDual,1600);
 assert.deepEqual(all.layout,current.layout);
});
