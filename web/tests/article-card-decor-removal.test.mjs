import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../src/',import.meta.url);
test('all default card watermarks are absent; article identity and custom background remain',()=>{
 const card=readFileSync(new URL('components/atoms/blog/PostCard.astro',root),'utf8');
 const layout=readFileSync(new URL('layouts/MainGridLayout.astro',root),'utf8');
 assert.equal(card.includes('data-card-decor'),false);
 assert.equal(existsSync(new URL('styles/card-decor.css',root)),false);
 assert.doesNotMatch(layout,/card-decor\.css|cardDecorMode|cardDecorOpacity/);
 assert.match(card,/data-center-card="home-post-card"/);
 assert.match(layout,/centerCardBackgroundCss/);
});
