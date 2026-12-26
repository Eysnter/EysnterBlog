import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_ISLAND_ARTICLE_CARD_SETTINGS, normalizeIslandArticleCardSettings, islandArticleCardVariables} from '../src/components/island-journal/island-article-card-settings.ts';

test('existing Island cards preserve native journal metadata and geometry by default',()=>{
 const normalized=normalizeIslandArticleCardSettings({});
 assert.deepEqual(normalized,DEFAULT_ISLAND_ARTICLE_CARD_SETTINGS);
 assert.equal(normalized.postCardMetaStyle,'journal');
 assert.equal(normalized.postCardDensity,'auto');
 assert.equal(normalized.postCardCoverWidth,36);
 assert.equal(normalized.postCardCoverRatio,'auto');
 assert.equal(normalized.postCardExcerptLines,3);
 assert.equal(normalized.postCardTagLimit,2);
});
test('normalizes independent card controls, bounds inputs and rejects malformed tokens',()=>{
 let normalized=normalizeIslandArticleCardSettings({postCardMetaStyle:'icons',postCardDensity:'comfortable',postCardCoverFit:'contain',postCardCoverRatio:'4:3',postCardCoverWidth:44,postCardExcerptLines:5,postCardTagLimit:8,postCardShowTags:false,postCardShowDate:false,postCardShowCategory:false,postCardShowStats:false});
 assert.deepEqual(normalized,{postCardMetaStyle:'icons',postCardDensity:'comfortable',postCardCoverFit:'contain',postCardCoverRatio:'4:3',postCardCoverWidth:44,postCardExcerptLines:5,postCardTagLimit:8,postCardShowTags:false,postCardShowDate:false,postCardShowCategory:false,postCardShowStats:false});
 normalized=normalizeIslandArticleCardSettings({postCardMetaStyle:'invalid',postCardCoverFit:'url(evil)',postCardCoverRatio:'bad',postCardCoverWidth:999,postCardExcerptLines:-5,postCardTagLimit:-1,postCardShowTags:'false'});
 assert.equal(normalized.postCardMetaStyle,'journal');
 assert.equal(normalized.postCardCoverFit,'cover');
 assert.equal(normalized.postCardCoverRatio,'auto');
 assert.equal(normalized.postCardCoverWidth,50);
 assert.equal(normalized.postCardExcerptLines,1);
 assert.equal(normalized.postCardTagLimit,0);
 assert.equal(normalized.postCardShowTags,true);
});
test('safe variables preserve right-card default while providing selected cover ratio',()=>{
 assert.deepEqual(islandArticleCardVariables(normalizeIslandArticleCardSettings({postCardCoverWidth:40,postCardCoverRatio:'3:2',postCardCoverFit:'contain',postCardExcerptLines:4})), {'--ij-post-cover-width':'40%','--ij-post-cover-ratio':'3 / 2','--ij-post-cover-fit':'contain','--ij-post-excerpt-lines':4});
 assert.equal(normalizeIslandArticleCardSettings({postCardMetaStyle:'bottom-text'}).postCardMetaStyle,'bottom-text');
 assert.equal(normalizeIslandArticleCardSettings({postCardMetaStyle:'top-text'}).postCardMetaStyle,'top-text');
});