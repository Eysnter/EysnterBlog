import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {fileURLToPath} from 'node:url';
import {normalizeIslandArticleCardSettings} from '../src/components/island-journal/island-article-card-settings.ts';

const req=createRequire(import.meta.url),dir=fileURLToPath(new URL('..',import.meta.url));
const bundled=await build({absWorkingDir:dir,entryPoints:['src/components/island-journal/IslandArticleCard.tsx'],bundle:true,platform:'node',format:'cjs',packages:'external',loader:{'.css':'empty'},write:false,logLevel:'silent'});
const module={exports:{}};new Function('require','exports','module',bundled.outputFiles[0].text)(req,module.exports,module);
const {IslandArticleCard}=module.exports;
const post={id:1,slug:'sample',url:'/posts/sample/',title:'Title X',description:'Excerpt X',published:'2026-12-26',category:'CATEGORY X',tags:['TAG A','TAG B','TAG C'],pinned:false,image:'/images/example.webp',words:800,views:7};
const render=(raw={},p=post)=>renderToStaticMarkup(React.createElement(IslandArticleCard,{post:p,index:0,instanceId:'home-post-card--0123456789abcdef01234567',settings:normalizeIslandArticleCardSettings(raw),t:k=>k}));
test('metadata modes put actual information in the intended vertical position',()=>{
 const journal=render();assert.ok(journal.indexOf('2026-12-26')<journal.indexOf('ij-post-title'));assert.ok(journal.indexOf('800')>journal.indexOf('Excerpt X'));
 const icons=render({postCardMetaStyle:'icons'});assert.match(icons,/data-island-card-meta="icons"/);assert.ok(icons.indexOf('Title X',icons.indexOf('ij-post-title'))<icons.indexOf('2026-12-26'));assert.ok(icons.indexOf('800')<icons.indexOf('Excerpt X'));
 const top=render({postCardMetaStyle:'top-text'});assert.match(top,/data-island-card-meta="top-text"/);assert.ok(top.indexOf('800')<top.indexOf('Excerpt X'));assert.doesNotMatch(top,/class="ij-post-date"/);
 const bottom=render({postCardMetaStyle:'bottom-text'});assert.ok(bottom.indexOf('2026-12-26')>bottom.indexOf('Excerpt X'));assert.ok(bottom.indexOf('800')>bottom.indexOf('TAG A'));
});
test('selected article identity, exposed preferences and data visibility survive rendering',()=>{
 const html=render({postCardShowDate:false,postCardShowCategory:false,postCardShowStats:false,postCardTagLimit:1,postCardCoverFit:'contain',postCardCoverRatio:'4:3',postCardDensity:'comfortable',postCardCoverWidth:45,postCardExcerptLines:5});
 assert.match(html,/data-center-card="home-post-card"/);assert.match(html,/data-center-card-instance="home-post-card--0123456789abcdef01234567"/);
 assert.match(html,/data-island-card-density="comfortable"/);assert.match(html,/--ij-post-cover-width:45%/);assert.match(html,/--ij-post-cover-ratio:4 \/ 3/);assert.match(html,/--ij-post-cover-fit:contain/);assert.match(html,/--ij-post-excerpt-lines:5/);
 assert.match(html,/TAG A/);assert.doesNotMatch(html,/TAG B|TAG C|2026-12-26|CATEGORY X|800 字/);
 const uncovered=render({postCardShowTags:false},{...post,image:''});assert.doesNotMatch(uncovered,/ij-post-cover-wrap|TAG A|TAG B|TAG C/);
});