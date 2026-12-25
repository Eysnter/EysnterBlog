import assert from 'node:assert/strict';
import test from 'node:test';
import { previewFontDelivery, absoluteAppearancePreviewFonts } from '../src/utils/appearance-preview-fonts.ts';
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