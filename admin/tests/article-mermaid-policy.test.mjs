import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSafeArticleMermaidSource } from '../src/utils/articleMermaidPolicy.ts';
test('common local diagram sources are accepted',()=>{
 for(const source of ['flowchart LR\n A[开始] --> B[结束]','sequenceDiagram\n Alice->>Bob: 你好','classDiagram\n class Person','pie\n "One" : 2','gantt\n title Plan\n dateFormat YYYY-MM-DD'])assert.equal(isSafeArticleMermaidSource(source),true,source);
});
test('configuration overrides and URL/HTML/interactive diagram injection are refused',()=>{
 for(const source of ['%%{init: {"securityLevel":"loose"}}%%\nflowchart LR\n A-->B','---\nconfig:\n securityLevel: loose\n---\ngraph LR\n A-->B','flowchart LR\n A[<img src=x>]','flowchart LR\n A-->B\n click A "https://example.invalid"','graph LR; A-->B; click A callback','flowchart LR\n A@{ img: "https://example.invalid/x.png" }','flowchart LR\n A[URL: javascript:alert(1)]','flowchart LR\n A["url(//example.invalid/x)"]','flowchart LR\n '+ 'A-->B\n'.repeat(500)])assert.equal(isSafeArticleMermaidSource(source),false,source.slice(0,50));
});

test('rendered SVG is inert, preserving local marker references while rejecting external resource elements',async()=>{
 const {JSDOM}=await import('jsdom');const dom=new JSDOM('');globalThis.DOMParser=dom.window.DOMParser;globalThis.XMLSerializer=dom.window.XMLSerializer;
 try{const {sanitizeArticleMermaidSvg}=await import('../src/utils/articleMermaidPolicy.ts');const safe=sanitizeArticleMermaidSvg('<svg xmlns="http://www.w3.org/2000/svg" onload="bad()"><style>.edge {stroke: red; marker-end:url(#arrow)}</style><style>@import "https://example.invalid/x";</style><defs><marker id="arrow"><path d="M0 0 L2 1"/></marker></defs><path marker-end="url(#arrow)" d="M0 0 L2 2"/><image href="https://example.invalid/x"/><foreignObject/><script>bad()</script><use href="https://example.invalid/x#part"/></svg>');assert.match(safe,/marker-end="url\(#arrow\)"/);assert.doesNotMatch(safe,/onload|<image|foreignObject|<script|example\.invalid|@import/);assert.equal(sanitizeArticleMermaidSvg('<svg xmlns="http://www.w3.org/2000/svg"><a></svg>'),null)} finally{delete globalThis.DOMParser;delete globalThis.XMLSerializer;dom.window.close()}
});
