import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {renderArticleMarkdown} from '../src/utils/articleMarkdownRenderer.ts';
const render=source=>new JSDOM(renderArticleMarkdown(source,{publicOrigin:'https://blog.eysnter.cn'}).html);
function check(doc){
 assert.equal(doc.querySelectorAll('iframe,video,audio,source,embed,object,script,button,a,[src],[href],[data-preview-src]').length,0);
}
test('all four valid leaf video directives are static title/metadata cards, line anchored',()=>{
 const source=['::bilibili{bvid="BV1xx411c7mD" title="哔哩哔哩示例" p="2" preload="auto"}','::youtube{id="abcdefghijk" title="YouTube 示例"}','::acfun{acid="AC12345" title="AcFun 示例" preload="none"}','::artplayer{src="/assets/synthetic-video.mp4" title="本地播放器示例"}'].join('\n\n');
 const dom=render(source);
 try{
 const d=dom.window.document,cards=[...d.querySelectorAll('.md-preview-video')];assert.equal(cards.length,4);check(d);
 assert.deepEqual(cards.map(c=>c.dataset.previewVideo),['bilibili','youtube','acfun','artplayer']);
 assert.ok(cards.every(c=>c.dataset.previewVideoValid==='true'&&!c.classList.contains('md-preview-video-invalid')));
 assert.deepEqual(cards.map(c=>c.getAttribute('data-source-start')),['1','3','5','7']);
 assert.deepEqual(cards.map(c=>c.querySelector('.md-preview-video-title').textContent),['哔哩哔哩示例','YouTube 示例','AcFun 示例','本地播放器示例']);
 assert.equal(cards[0].querySelector('.md-preview-video-message').textContent,'写作预览不加载视频');
 assert.doesNotMatch(d.body.innerHTML,/BV1xx411c7mD|abcdefghijk|AC12345|synthetic-video/);
 }finally{dom.window.close()}
});
test('missing/invalid ID, title, preload or Bilibili part never expose values or active media',()=>{
 const source=['::bilibili[BV123]','::bilibili{bvid="BAD_BVID" title="invalid" p="2"}','::bilibili{bvid="BV1xx411c7mD" title="bad part" p="0"}','::youtube{id="abcdefghijk" title="bad preload" preload="metadata"}','::youtube{id="abcdefghijk"}','::acfun{acid="ac0" title="bad id"}','::artplayer{src="javascript:alert(1)" title="bad src"}','::artplayer{src="//evil.invalid/video.mp4" title="bad src"}'].join('\n\n');
 const dom=render(source);
 try{const d=dom.window.document,cards=[...d.querySelectorAll('.md-preview-video.md-preview-video-invalid')];assert.equal(cards.length,8);check(d);assert.ok(cards.every(c=>c.dataset.previewVideoValid==='false'));assert.match(cards[0].textContent,/缺少/);assert.match(cards[1].textContent,/格式/);assert.doesNotMatch(d.body.innerHTML,/BAD_BVID|javascript:alert|evil\.invalid|BV123/)}finally{dom.window.close()}
});
test('author title only escaped text; generic media stays unchanged',()=>{
 const dom=render('::youtube{id="abcdefghijk" title="<img src=x onerror=alert(1)>"}\n\n::github{repo="example/demo"}');
 try{const d=dom.window.document;check(d);assert.equal(d.querySelector('.md-preview-video-title').textContent,'<img src=x onerror=alert(1)>');assert.ok(d.querySelector('.md-preview-extension'))}finally{dom.window.close()}
});
