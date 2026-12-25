import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {renderArticleMarkdown} from '../src/utils/articleMarkdownRenderer.ts';
const render=s=>new JSDOM(renderArticleMarkdown(s,{publicOrigin:'https://example.org',allowPublicImages:false}).html).window.document;
test('nested marker retains bold and selected semantic color',()=>{
 const d=render('==nested **bold**=={.tip}');
 assert.equal(d.querySelector('mark strong')?.textContent,'bold');
 assert.equal(d.querySelector('mark')?.dataset.marker,'tip');
});
test('tab groups preserve sync key and formatted label key',()=>{
 const d=render('::: tabs#install\n@tab One\n\nA\n\n@tab:active **Two**#two\n\nB\n:::');
 assert.equal(d.querySelector('.m3-option-group')?.dataset.studioSync,'install');
 assert.equal(d.querySelector('[aria-selected=true]')?.dataset.studioTabKey,'two');
 assert.equal(d.querySelector('[aria-selected=true] strong')?.textContent,'Two');
});
test('spoiler content initially hidden, eligible for local toggle',()=>{
 const d=render(':spoiler[**hidden**]');
 assert.equal(d.querySelector('.md-preview-spoiler button')?.getAttribute('aria-expanded'),'false');
 assert.equal(d.querySelector('.md-preview-spoiler [hidden] strong')?.textContent,'hidden');
});
test('multiple rich annotations preserve content but no executable HTML',()=>{
 const d=render('Note [+r].\n\n[+r]: **First**\n[+r]: Second\n    - item\n    <script>alert(1)</script>');
 assert.equal(d.querySelector('.md-preview-content-note button')?.getAttribute('aria-expanded'),'false');
 assert.equal(d.querySelector('.md-preview-content-note strong')?.textContent,'First');
 assert.match(d.querySelector('.md-preview-content-note')?.textContent,/Second/);
 assert.equal(d.querySelector('.md-preview-content-note script'),null);
});
test('grid preserves validated aspect fit and caption fallback',()=>{
 const d=render(':::grid{columns="2" aspect="16/9" fit="contain"}\n![Alt](/assets/images/a.webp)\n![Alt2](/assets/images/b.webp "Title")\n:::');
 const grid=d.querySelector('.md-preview-grid');
 assert.equal(grid?.dataset.studioAspect,'16/9');assert.equal(grid?.dataset.studioFit,'contain');
 assert.deepEqual([...grid.querySelectorAll('figcaption')].map(e=>e.textContent),['Alt','Title']);
});
