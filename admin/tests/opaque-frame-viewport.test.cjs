const assert=require('node:assert/strict');const {test}=require('node:test');const ts=require('typescript'),fs=require('node:fs');
const c={};const source=ts.transpileModule(fs.readFileSync('src/utils/opaqueFrameViewport.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
new Function('exports','require',source)(c,require);
const local={protocol:'http:',hostname:'127.0.0.1',port:'15173',origin:'http://127.0.0.1:15173'};
test('trusted rendering requires supported credentialless high DPR, exact same-site different local port',()=>{
 assert.equal(c.trustedWorkbenchOrigin(local,true,2.75,394,true),'http://127.0.0.1:13471');
 assert.equal(c.trustedWorkbenchOrigin({...local,hostname:'localhost',origin:'http://localhost:15173'},true,3,412,true),'http://localhost:13471');
 for(const [loc,supported,dpr,width,coarse] of [[local,false,3,394,true],[local,true,1,394,true],[local,true,2,1600,false],[{...local,port:'13471',origin:'http://127.0.0.1:13471'},true,3,394,true],[{...local,hostname:'public.example',origin:'http://public.example:15173'},true,3,394,true],[{...local,protocol:'https:',origin:'https://127.0.0.1:15173'},true,3,394,true]])assert.equal(c.trustedWorkbenchOrigin(loc,supported,dpr,width,coarse),null);
});
test('only the single known CSP nonce and script nonce change; uncertain documents fail closed',()=>{
 const a='a'.repeat(48),b='b'.repeat(48);const html='<!doctype html><head><meta http-equiv="Content-Security-Policy" content="script-src \'nonce-'+a+'\'; script-src-attr \'none\';"></head><body>example '+a+'<script nonce="'+a+'">/* fixed */</script></body>';
 const replaced=c.rewriteWorkbenchNonce(html,a,b);assert.ok(replaced.includes("script-src 'nonce-"+b+"';"));assert.ok(replaced.includes('nonce="'+b+'"'));assert.ok(replaced.includes('example '+a));
 assert.equal(c.rewriteWorkbenchNonce(html,a,'bad'),null);assert.equal(c.rewriteWorkbenchNonce(html.replace('nonce="'+a+'"',''),a,b),null);
 assert.equal(c.rewriteWorkbenchNonce(html+'<script nonce="'+a+'"></script>',a,b),null);
});
