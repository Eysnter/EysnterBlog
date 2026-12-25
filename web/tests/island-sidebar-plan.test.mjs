import test from "node:test";
import assert from "node:assert/strict";
import {resolveIslandSidebarPlan,isIslandNativeWidget} from "../src/components/island-journal/island-sidebar-plan.ts";
const options={design:false,enabled:true,arrangement:"dual",side:"left",collapseEmpty:true,clock:false,headings:true};
const item=(id,slot="top",extra={})=>({id,slot,...extra});
test("keeps cross-page dedicated/custom items, order, slots, settings; never fills empty slots",()=>{
 const left=[item("music-player","sticky",{collapseAfter:9,cardBg:{mode:"transparent"}}),item("dash-popular"),item("custom:special")],right=[];
 const plan=resolveIslandSidebarPlan({left,right},"home",options);
 assert.deepEqual(plan.left,left);assert.deepEqual(plan.right,[]);assert.equal(plan.hasRight,false);
 assert.equal(isIslandNativeWidget("music-player"),true);assert.equal(isIslandNativeWidget("dash-popular"),true);assert.equal(isIslandNativeWidget("friend-site-card"),true);assert.equal(isIslandNativeWidget("custom:special"),true);
});
test("TOC belongs only to a real article and isn't force-inserted",()=>{
 assert.deepEqual(resolveIslandSidebarPlan({left:[],right:[item("toc")]}, "home",options).right,[]);
 assert.deepEqual(resolveIslandSidebarPlan({left:[],right:[]}, "post",options).right,[]);
 assert.deepEqual(resolveIslandSidebarPlan({left:[],right:[item("toc","sticky")]}, "post",{...options,headings:false}).right,[]);
 const chosen=item("toc","top",{customTitle:"目录"});
 assert.deepEqual(resolveIslandSidebarPlan({left:[chosen],right:[]}, "post",options).left,[chosen]);
});
test("regular public side toggle respects chosen column and hidden editor extraction stays complete",()=>{
 const layout={left:[item("profile")],right:[item("tags")]};
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",{...options,enabled:false}),{left:[],right:[],hasLeft:false,hasRight:false});
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",{...options,arrangement:"single",side:"right"}),{left:[],right:layout.right,hasLeft:false,hasRight:true});
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",{...options,design:true,enabled:false,arrangement:"single"}),{...layout,hasLeft:true,hasRight:true});
 assert.deepEqual(resolveIslandSidebarPlan(layout,"friends",{...options,enabled:false}),{...layout,hasLeft:true,hasRight:true});
});
test("Clock is only an explicit theme setting, on enabled right column",()=>{
 const layout={left:[],right:[]};
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",options).right,[]);
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",{...options,clock:true}).right,[item("island-clock")]);
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",{...options,clock:true,enabled:false}).right,[]);
});
