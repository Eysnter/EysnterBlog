const assert=require('node:assert/strict');const {test}=require('node:test');const ts=require('typescript'),fs=require('node:fs');
const out={};new Function('exports',ts.transpileModule(fs.readFileSync('src/utils/studioCanvasDrag.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(out);
const col=(id,left,right,rows=[])=>({id,left,right,rows});
const row=(id,top,bottom)=>({id,top,bottom});
const cols=[col('left',0,250,[row('profile',0,120)]),col('center',260,750,[row('welcome',0,150),row('activity',170,600),row('posts',620,1800)]),col('right',760,1000,[])];
test('drag target considers actual visible CSS-pixel boundaries and accepts empty side band',()=>{
 assert.deepEqual(out.pickStudioDrop(cols,400,160,2000),{col:'center',index:1,before:true,id:'activity'});
 assert.deepEqual(out.pickStudioDrop(cols,400,590,2000),{col:'center',index:2,before:false,id:'activity'});
 assert.deepEqual(out.pickStudioDrop(cols,900,1100,2000),{col:'right',index:0,before:false,id:null});
 assert.equal(out.pickStudioDrop(cols,755,1100,2000),null);
});
test('wheel normalizes pixel, line, page scroll without multiplying zoom twice',()=>{
 assert.deepEqual(out.studioWheelDelta(3,2,1,500),{left:48,top:32});
 assert.deepEqual(out.studioWheelDelta(0,1,2,500),{left:0,top:500});
 assert.deepEqual(out.studioWheelDelta(0,120,0,500),{left:0,top:120});
});
