import test from "node:test";
import assert from "node:assert/strict";
import {resolveIslandSidebarPlan,isIslandNativeWidget} from "../src/components/island-journal/island-sidebar-plan.ts";
const options={design:false,enabled:true,arrangement:"dual",side:"left",collapseEmpty:true,headings:true};
const item=(id,slot="top",extra={})=>({id,slot,...extra});
test("keeps cross-page dedicated/custom items, order, slots, settings; never fills empty slots",()=>{
 const left=[item("music-player","sticky",{collapseAfter:9,cardBg:{mode:"transparent"}}),item("dash-popular"),item("custom:special")],right=[];
 const plan=resolveIslandSidebarPlan({left,right},"home",options);
 assert.deepEqual(plan.left,left);assert.deepEqual(plan.right,[]);assert.equal(plan.hasRight,false);
 assert.equal(isIslandNativeWidget("music-player"),true);assert.equal(isIslandNativeWidget("dash-popular"),true);assert.equal(isIslandNativeWidget("friend-site-card"),true);assert.equal(isIslandNativeWidget("custom:special"),true);
});
test("suppress only original widgets already represented by page content outside design mode",()=>{
 const layout={left:[item("music-player"),item("tags"),item("tags-copy-0123456789abcdef")],right:[item("friend-site-card")]};
 const represented=["music-player","tags","friend-site-card"];
 const plan=resolveIslandSidebarPlan(layout,"music",{...options,represented});
 assert.deepEqual(plan.left,[layout.left[2]]);
 assert.equal(plan.hasRight,false);
 assert.deepEqual(resolveIslandSidebarPlan(layout,"music",{...options,represented,design:true}).left,layout.left);
 assert.deepEqual(resolveIslandSidebarPlan(layout,"music",options).right,layout.right);
});
test("TOC belongs only to a real article and isn't force-inserted",()=>{
 assert.deepEqual(resolveIslandSidebarPlan({left:[],right:[item("toc")]}, "home",options).right,[]);
 assert.deepEqual(resolveIslandSidebarPlan({left:[],right:[]}, "post",options).right,[]);
 assert.deepEqual(resolveIslandSidebarPlan({left:[],right:[item("toc","sticky")]}, "post",{...options,headings:false}).right,[]);
 const chosen=item("toc","top",{customTitle:"目录"});
 assert.deepEqual(resolveIslandSidebarPlan({left:[chosen],right:[]}, "post",options).left,[chosen]);
});
test("public side toggle applies across all Island pages and editor extraction stays complete",()=>{
 const layout={left:[item("profile")],right:[item("tags")]};
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",{...options,enabled:false}),{left:[],right:[],hasLeft:false,hasRight:false});
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",{...options,arrangement:"single",side:"right"}),{left:[],right:layout.right,hasLeft:false,hasRight:true});
 assert.deepEqual(resolveIslandSidebarPlan(layout,"home",{...options,design:true,enabled:false,arrangement:"single"}),{...layout,hasLeft:true,hasRight:true});
 assert.deepEqual(resolveIslandSidebarPlan(layout,"friends",{...options,enabled:false}),{left:[],right:[],hasLeft:false,hasRight:false});
});
test("Clock is an ordinary explicit widget on either enabled sidebar, never auto inserted",()=>{
 const layout={left:[item('island-clock','top',{clockStyle:'analog'})],right:[]};
 assert.deepEqual(resolveIslandSidebarPlan({left:[],right:[]},'home',options).right,[]);
 assert.deepEqual(resolveIslandSidebarPlan(layout,'home',options).left,layout.left);
 assert.deepEqual(resolveIslandSidebarPlan(layout,'home',{...options,enabled:false}).left,[]);
 assert.deepEqual(resolveIslandSidebarPlan({left:[],right:layout.left},'home',options).right,layout.left);
});
