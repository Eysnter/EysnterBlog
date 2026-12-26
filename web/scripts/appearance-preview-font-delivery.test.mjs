import assert from 'node:assert/strict';
import test from 'node:test';
import { previewFontDelivery, absoluteAppearancePreviewFonts, workbenchAppearancePreviewFonts, rewriteWorkbenchFontStyles, serveWorkbenchFont, serveWorkbenchStylesheet } from '../src/utils/appearance-preview-fonts.ts';
const front='https://blog.eysnter.cn';
const env={BLOG_PUBLIC_ORIGIN:front,BLOG_WORKBENCH_PARENT_ORIGIN:'https://admin.eysnter.cn',BLOG_WORKBENCH_EXTERNAL_FONTS:'1'};
test('public font delivery is explicit, exact production pair only',()=>{
 assert.equal(previewFontDelivery(front,env),'public');
 assert.equal(previewFontDelivery(front,{...env,BLOG_WORKBENCH_EXTERNAL_FONTS:'0'}),'inline');
 assert.equal(previewFontDelivery(front,{...env,BLOG_WORKBENCH_PARENT_ORIGIN:'https://else.example.com'}),'inline');
 assert.equal(previewFontDelivery('http://127.0.0.1:13471',env),'inline');
 assert.equal(previewFontDelivery(front,{}),'inline');
});

test('only verified public font-face URLs and font preloads become absolute',()=>{
 const local='/fonts/ZenMaruGothic-Medium.ttf',hashed='/_astro/fonts/154a8c2b1d198a68.woff2';
 const input='<style>@font-face{src:url('+local+')}@font-face{src:url("'+hashed+'")}@font-face{src:url(/fonts/private.ttf)}@font-face{src:url(/_astro/fonts/0123456789abcdef.woff2)}p{background:url('+local+')}</style><link rel="preload" as="font" href="'+local+'"><link rel="stylesheet" href="'+local+'">';
 const result=absoluteAppearancePreviewFonts(input,p=>p===local||p===hashed);
 assert.ok(result.includes('url("'+front+local+'")'));assert.ok(result.includes('url("'+front+hashed+'")'));
 assert.ok(result.includes('href="'+front+local+'"'));
 for(const untouched of ['src:url(/fonts/private.ttf)','src:url(/_astro/fonts/0123456789abcdef.woff2)','background:url('+local+')','rel="stylesheet" href="'+local+'"'])assert.ok(result.includes(untouched),untouched);
 assert.equal(absoluteAppearancePreviewFonts(input,()=>false),input);
});
test('linked public site font CSS takes the isolated route, and only approved compiled font faces are rewritten',()=>{
 const origin='http://127.0.0.1:13471';
 const noto='/_astro/noto-sans-sc-chinese-simplified-400-normal.e25467c8.Ba7eOkfT.woff2';
 const katex='/_astro/KaTeX_Main-Regular.B22Nviop.woff2';
 const css='@font-face{font-family:Noto;src:url('+noto+')}@font-face{font-family:Math;src:url("'+katex+'")}@font-face{src:url(/_astro/private.12345678.woff2)}p{background:url('+noto+')}';
 const result=rewriteWorkbenchFontStyles(css,origin,()=>true);
 assert.ok(result.includes(origin+'/fonts/workbench/compiled/'+noto.split('/').pop()+'/'));
 assert.ok(result.includes(origin+'/fonts/workbench/compiled/'+katex.split('/').pop()+'/'));
 assert.ok(result.includes('url(/_astro/private.12345678.woff2)'));
 assert.ok(result.includes('p{background:url('+noto+')}'));
 const html='<link rel="stylesheet" href="/_astro/site-theme.ZPjmy2UU.css"><link rel="stylesheet" href="/_astro/_slug_.CQlRs0BK.css"><link rel="stylesheet" href="/_astro/private.12345678.css"><link rel="stylesheet" href="https://evil.invalid/x.css">';
 const output=workbenchAppearancePreviewFonts(html,origin,()=>true,()=>true);
 assert.ok(output.includes(origin+'/shell-styles/workbench-site-theme.ZPjmy2UU.css'));
 assert.ok(output.includes(origin+'/shell-styles/workbench-_slug_.CQlRs0BK.css'));
 assert.ok(output.includes('/_astro/private.12345678.css'));
 assert.ok(output.includes('https://evil.invalid/x.css'));
 assert.equal(serveWorkbenchFont('/fonts/workbench/compiled/private.12345678.woff2/','GET').status,404);
 assert.equal(serveWorkbenchFont('/fonts/workbench/compiled/'+noto.split('/').pop()+'/','POST').status,404);
 assert.equal(serveWorkbenchStylesheet('/shell-styles/workbench-private.12345678.css','GET',origin).status,404);
 assert.equal(serveWorkbenchStylesheet('/shell-styles/workbench-site-theme.ZPjmy2UU.css','POST',origin).status,404);
});