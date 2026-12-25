const assert = require('node:assert/strict');
const {test} = require('node:test');
const {studioPreviewGeometry} = require('../src/utils/studioPreviewGeometry.ts');
const desktop = {logicalWidth:2048,logicalHeight:1049,contentWidth:1568,viewportWidth:1588,viewportHeight:739,device:'desktop'};
test('original auto fit crops only outer margins; device follows full logical viewport', () => {
 const a=studioPreviewGeometry({...desktop,zoom:'readable'}), b=studioPreviewGeometry({...desktop,zoom:'device'});
 assert.equal(a.visibleLogicalWidth,1568); assert.equal(b.visibleLogicalWidth,2048);
 assert.ok(a.scale>b.scale); assert.equal(a.shownWidth,1588); assert.equal(b.shownWidth,1588);
});
test('island auto fit uses its native content width, never resizes logical device', () => {
 const a=studioPreviewGeometry({...desktop,contentWidth:1392,zoom:'readable'});
 const b=studioPreviewGeometry({...desktop,contentWidth:1392,zoom:'device'});
 assert.ok(a.scale>b.scale); assert.equal(a.visibleLogicalWidth,1392); assert.equal(b.visibleLogicalWidth,2048);
});
test('actual remaining drawer width and viewport height drive recomputation', () => {
 const a=studioPreviewGeometry({...desktop,viewportWidth:892,zoom:'readable'});
 const b=studioPreviewGeometry({...desktop,viewportWidth:892,viewportHeight:600,zoom:'fit'});
 assert.equal(a.shownWidth,892); assert.ok(b.shownWidth<=892); assert.ok(b.scale*desktop.logicalHeight<=600);
});
test('mobile preserves exact logical width and original size can overflow for scrolling', () => {
 const mobile={logicalWidth:320,logicalHeight:720,contentWidth:1392,viewportWidth:272,viewportHeight:390,device:'mobile'};
 const a=studioPreviewGeometry({...mobile,zoom:'readable'}), b=studioPreviewGeometry({...mobile,zoom:'device'}), c=studioPreviewGeometry({...mobile,zoom:'1'});
 assert.equal(a.visibleLogicalWidth,320); assert.equal(a.scale,b.scale); assert.equal(a.shownWidth,272);
 assert.equal(c.shownWidth,320); assert.equal(c.scale,1);
});
