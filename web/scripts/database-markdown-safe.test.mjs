import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createDatabaseMarkdownProcessor, createSiteMarkdownProcessor } from "../src/utils/markdown-processor.mjs";
import { safeDatabaseCodeMeta } from "../src/utils/database-code-meta.mjs";
const fence=(info,code)=>"\x60\x60\x60"+info+"\n"+code+"\n\x60\x60\x60";
test("database chain does not read include or directory import files; static chain retains includes",async t=>{
 const dir=await fs.mkdtemp(path.join(process.cwd(),"db-md-test-"));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const relative=path.relative(process.cwd(),dir).replaceAll("\\","/");
 const sentinel="HARMLESS_TEST_SENTINEL_62bdbc";
 await fs.writeFile(path.join(dir,"demo.md"),sentinel);
 await fs.writeFile(path.join(dir,"demo.js"),"// "+sentinel);
 const source=[
 fence("markdown", "@[code-tree](sample-demo)"),
 "<!-- @include: "+relative+"/demo.md -->",
 "<!-- @include: "+relative+"/demo.md{1-1} -->",
 "@[code-tree]("+relative+")",
 '@[code-tree title="test"]('+relative+')',
 '::code-tree{dir="'+relative+'"}',
 ':::code-tree{dir="'+relative+'"}\n:::',
 ':::code-tree{title="inline"}\n'+fence('js title="demo.js" {1}','const INLINE_MARKER = 1;')+'\n:::'
 ].join("\n\n");
 const renderer=await createDatabaseMarkdownProcessor().createRenderer({syntaxHighlight:false});
 const html=(await renderer.render(source,{})).code;
 assert.doesNotMatch(html,new RegExp(sentinel));
 assert.match(html,/m3-code-tree/);assert.match(html,/INLINE_MARKER/);
 assert.match(html,/data-ec-meta=/);assert.match(html,/@\[code-tree\]\(sample-demo\)/);
 const trusted=await createSiteMarkdownProcessor().createRenderer({syntaxHighlight:false});
 assert.match((await trusted.render("<!-- @include: "+relative+"/demo.md -->",{})).code,new RegExp(sentinel));
});
test("allowlisted EC metadata and line ranges; reject dangerous regex and values",()=>{
 const code=Array.from({length:30},(_,i)=>"line "+i).join("\n");
 const supported='title="src/a.js" frame="code" {1, 4, 7-8} del={2} ins={3-4} {"1":5} del={"2":7-8} "given text" /ye[sp]/ /\\/ho.*\\// wrap preserveIndent=false showLineNumbers startLineNumber=5 collapse={1-5, 12-14} lang="js"';
 assert.equal(safeDatabaseCodeMeta(supported,code),supported);
 const hostile='/(a+)+$/ /a|b/ /a{1000000000}/ /a\\1/ /(?:x)/ {1-999999} startLineNumber=999999999 custom="unapproved" title="ok"';
 assert.equal(safeDatabaseCodeMeta(hostile,code),'title="ok"');
 assert.equal(safeDatabaseCodeMeta('/x.*/',"x".repeat(1025)),"");
 assert.equal(safeDatabaseCodeMeta("x".repeat(2049),code),"");
});

test("Expressive Code applies physical marks and independently offsets gutters",async()=>{
 const {createRenderer}=await import("astro-expressive-code");
 const {pluginLineNumbers}=await import("@expressive-code/plugin-line-numbers");
 const {toHtml}=await import("@expressive-code/core/hast");
 const code="const a=1;\nconst b=2;\nconst c=3;\nconst d=4;";
 const meta=safeDatabaseCodeMeta("{1} ins={2} del={3} startLineNumber=40 showLineNumbers",code);
 const {ec}=await createRenderer({themes:["github-light","github-dark"],plugins:[pluginLineNumbers()]});
 const html=toHtml((await ec.render({code,language:"javascript",meta})).renderedGroupAst);
 const rows=[...html.matchAll(/<div class="(ec-line[^"]*)"[^>]*><div class="gutter"><div class="ln" aria-hidden="true">(\d+)/g)].map(m=>[m[1],m[2]]);
 assert.deepEqual(rows,[["ec-line highlight mark","40"],["ec-line highlight ins","41"],["ec-line highlight del","42"],["ec-line","43"]]);
});
