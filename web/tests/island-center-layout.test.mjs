import test from "node:test";
import assert from "node:assert/strict";
import { resolveIslandCenterItems, moveIslandCenterItem, normalizeIslandCenterItems } from "../src/utils/island-center-layout.ts";
const item=(id,extra={})=>({id,slot:"top",...extra});
test("legacy defaults preserve home order; explicit empty stays empty",()=>{
 assert.deepEqual(resolveIslandCenterItems({left:[],right:[]},"home").map(x=>x.id),["center-home-welcome","center-home-featured","center-home-posts"]);
 assert.deepEqual(resolveIslandCenterItems({left:[],right:[],center:[]},"home"),[]);
});
test("legacy dashboard section order, visibility, and portable item side placement remain authoritative",()=>{
 const ids=resolveIslandCenterItems({left:[item("dash-activity")],right:[]},"dashboard",[{id:"rhythm",visible:true},{id:"activity",visible:true},{id:"trend",visible:false}]).map(x=>x.id);
 assert.deepEqual(ids,["center-dashboard-hero","dash-rhythm","center-dashboard-popular","center-dashboard-footer"]);
});
test("move portable items between columns without duplicating their settings",()=>{
 const source={left:[item("dash-activity",{customTitle:"热力图",cardBg:{mode:"transparent"}})],right:[]};
 const center=moveIslandCenterItem(source,"home","dash-activity","center",1);
 assert.equal(center.left.length,0);assert.equal(center.center[1].customTitle,"热力图");
 const right=moveIslandCenterItem(center,"home","dash-activity","right",0);
 assert.deepEqual(right.right,source.left);assert.ok(!right.center.some(x=>x.id==="dash-activity"));
});
test("illegal center-only side placement and cross-page modules are blocked",()=>{
 const source={left:[],right:[]};
 assert.deepEqual(moveIslandCenterItem(source,"home","center-home-posts","left",0),source);
 assert.deepEqual(normalizeIslandCenterItems([item("center-skills-hero"),item("dash-activity"),item("dash-activity")],"home",new Set()),[item("dash-activity")]);
});
test("specialized pages can change center order without changing side settings",()=>{
 const source={left:[item("profile")],right:[]};
 const changed=moveIslandCenterItem(source,"friends","center-friends-apply","center",0);
 assert.deepEqual(changed.left,source.left);assert.equal(changed.center[0].id,"center-friends-apply");
});
