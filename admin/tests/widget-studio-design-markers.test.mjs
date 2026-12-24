import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {designWidgetElements,designProfileStats} from '../src/utils/widgetStudioDesignMarkers.ts';
test('cross-page native cards retain marker identity despite reordered/omitted elements',()=>{
 const doc=new JSDOM('<main><div class="wc3-left"><div><article>unmarked foreign card</article></div><div data-design-widget="skill-projects"><article>skills demo</article></div><div data-design-widget="friend-status"><article>friend status demo</article></div></div><div class="wc3-right"><div data-design-widget="profile"><article>profile variant</article></div><div data-design-widget="music-player"></div><div data-design-widget="toc"><article>unrequested article TOC</article></div><div data-design-widget="profile"><article>duplicate</article></div></div></main>').window.document;
 const map=designWidgetElements(doc,['profile','friend-status','music-player','skill-projects']);
 assert.deepEqual(Object.keys(map).sort(),['friend-status','profile','skill-projects']);
 assert.equal(map.profile.textContent,'profile variant');assert.equal(map['friend-status'].textContent,'friend status demo');assert.equal(map['skill-projects'].textContent,'skills demo');
 assert.equal(map['music-player'],undefined);assert.equal(map.toc,undefined);
});
test('profile metrics are variant-independent and absent rather than fabricated if invalid',()=>{
 const dom=new JSDOM('<div data-design-profile-posts="12" data-design-profile-moments="4" data-design-profile-days="250"><div class="m3-profile m3-profile--minimal"></div></div>');
 assert.deepEqual(designProfileStats(dom.window.document),['12 文章','4 动态','250 天']);
 const root=dom.window.document.querySelector('[data-design-profile-posts]');
 root.querySelector('.m3-profile').className='m3-profile m3-profile--witchcat';
 assert.deepEqual(designProfileStats(dom.window.document),['12 文章','4 动态','250 天']);
 root.setAttribute('data-design-profile-days','unknown');assert.deepEqual(designProfileStats(dom.window.document),[]);
 dom.window.close();
});