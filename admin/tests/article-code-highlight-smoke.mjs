import assert from 'node:assert/strict';
import {highlightArticleCode as highlight} from '../src/utils/articleCodeHighlight.ts';
const visit=(n,p)=>p(n)||n.children?.some(c=>visit(c,p));
const string=n=>n.type==='text'?n.value:n.children?.map(string).join('')||'';
for(const [lang,code] of Object.entries({ts:'const v: number = 1;\nconsole.log(v);',js:'function greet(name) { return "Hi " + name; }',py:'def greet(name):\n    return "Hi " + name',json:'{"name": "demo", "count": 2}',css:'.test { color: red; }',html:'<span class="warning">note</span>',bash:'echo "$HOME"',sql:'SELECT * FROM users WHERE id = 1;',yaml:'name: test\ncount: 42',tsx:'const x = <div>Hello</div>;'})){
 const result=highlight(code,lang)[0];assert.equal(string(result),code);assert.ok(visit(result,n=>n.properties?.className?.includes('md-code-token')),lang+' tokens missing');
}
const escaped='<script>alert(1)</script>\n<img src=x onerror=alert(1)>';
const html=highlight(escaped,'html')[0];assert.equal(string(html),escaped);assert.ok(!visit(html,n=>['script','img'].includes(n.tagName)));
assert.ok(!visit(highlight('const x = 1','unsupported-lang')[0],n=>n.properties?.className?.includes('md-code-token')));
assert.ok(visit(highlight('one\ntwo\nthree','text','{2-3} hideLineNumbers')[0],n=>n.properties?.className?.includes('md-code-line-marked')));
assert.equal(highlight('one','text','hideLineNumbers')[0].properties.dataNumberMode,'hide');
console.log('PASS 10 languages; preserved text, literal markup, line metadata and plain fallback');
