import assert from 'node:assert/strict';
import {test} from 'node:test';
import {highlightArticleCode as highlight,articleCodePresentation as presentation} from '../src/utils/articleCodeHighlight.ts';
const all=(n)=>[n,...(n.children||[]).flatMap(all)];
const string=n=>n.type==='text'?n.value:(n.children||[]).map(string).join('');
const cls=(n,k)=>n.properties?.className?.includes(k);
const rows=n=>all(n).filter(x=>cls(x,'md-code-line'));
test('EC frame/title, line numbering, start, wrap and indent options',()=>{
 const meta='title="hello.ts" frame="code" showLineNumbers=false startLineNumber=12 wrap=false preserveIndent=false';
 assert.deepEqual(presentation('ts',meta),{dataCodeTitle:'hello.ts',dataCodeFrame:'code',dataCodeWrap:'false',dataCodePreserveIndent:'false'});
 const n=highlight(' const x=1;\n return x;','ts',meta)[0];
 assert.equal(n.properties.dataNumberMode,'hide');assert.deepEqual(rows(n).map(r=>r.properties.dataLine),['12','13']);
 assert.equal(presentation('bash','').dataCodeFrame,'terminal');
 assert.equal(presentation('bash','title="run.sh"').dataCodeFrame,'code');
 assert.equal(presentation('ts','frame="none"').dataCodeFrame,'none');
 assert.equal(highlight('one','text','showLineNumbers=true')[0].properties.dataNumberMode,'show');
 assert.equal(highlight('one','shellsession')[0].properties.dataNumberMode,'hide');
});
test('line mark/insert/delete, ranges and labels distinct',()=>{
 const code='alpha\nbeta\ngamma\ndelta\nepsilon';
 const n=highlight(code,'text','{"first":1-2} ins={3} del={4-5}')[0],r=rows(n);
 assert.equal(string(n),code);
 assert.deepEqual(r.map(x=>x.properties.className.at(-1)),['md-code-line-mark','md-code-line-mark','md-code-line-ins','md-code-line-del','md-code-line-del']);
 assert.equal(r[0].properties.dataCodeLabel,'first');assert.equal(r[1].properties.dataCodeLabel,undefined);
});
test('inline literal and restricted regex split tokens while preserving text',()=>{
 const code='const value123 = "hello";\nconst value456 = "hello";';
 const n=highlight(code,'js','mark="hello" ins=/value\d+/ del="const"')[0];
 assert.equal(string(n),code);
 // Backslash is escaped in the JS test string below for actual regex metadata.
 const m=highlight(code,'js',String.raw`mark="hello" ins=/value\d+/ del="const"`)[0];
 assert.ok(all(m).some(x=>cls(x,'md-code-inline-mark')&&string(x)==='hello'));
 assert.ok(all(m).some(x=>cls(x,'md-code-inline-ins')&&string(x)==='value123'));
 assert.ok(all(m).some(x=>cls(x,'md-code-inline-del')&&string(x)==='const'));
 assert.equal(string(m),code);
});
test('folds remain native local details and retain exact source',()=>{
 const n=highlight('one\ntwo\nthree\nfour','text','collapse={2-3} collapseStyle="collapsible-auto"')[0];
 const fold=all(n).find(x=>x.tagName==='details');
 assert.equal(fold.properties.dataCodeCollapseStyle,'collapsible-auto');
 assert.equal(fold.children[0].tagName,'summary');
 assert.equal(fold.children[0].properties.dataCodeCollapseLabel,'2 行已折叠');
 assert.equal(string(n),'one\ntwo\nthree\nfour');
});
test('ANSI basic SGR colors only, never executable markup',()=>{
 const n=highlight('\x1b[31mred\x1b[0m\n\x1b[1;44mblue background\x1b[0m <script>bad</script>','ansi')[0];
 assert.equal(string(n),'red\nblue background <script>bad</script>');
 assert.ok(all(n).some(x=>cls(x,'md-code-ansi-fg-31')));
 assert.ok(all(n).some(x=>cls(x,'md-code-ansi-bg-44')&&cls(x,'md-code-ansi-bold')));
 assert.equal(all(n).some(x=>x.tagName==='script'),false);
});
test('hostile regex and authored HTML never execute or create DOM nodes',()=>{
 const code='a'.repeat(1000)+'!\n<script>bad</script>';
 const n=highlight(code,'text','mark=/(a+)+$/ ins=/(?=a)/ del=/a|aa/ title="<script>bad</script>"')[0];
 assert.equal(string(n),code);assert.equal(all(n).some(x=>String(x.properties?.className).includes('md-code-inline-')),false);
 assert.equal(all(n).some(x=>x.tagName==='script'),false);
 assert.equal(n.properties.dataCodeTitle,'<script>bad</script>');
});
