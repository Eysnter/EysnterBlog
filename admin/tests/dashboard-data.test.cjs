const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");
const exportsObj={};
new Function("require","exports",ts.transpileModule(fs.readFileSync("src/utils/dashboardData.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(require,exportsObj);
const {localDayKey,shanghaiDayKey,countOrNull,articleDashboardCounts,publishPercentage,calendarMayBeIncomplete,dashboardNumber}=exportsObj;
test("global article stats are not derived from sample dates, public state, or the first page",()=>{
 const files=Array.from({length:80},(_,i)=>({published:"2026-01-01",is_public:i%2===0}));
 assert.deepEqual(articleDashboardCounts({files,total:350,stats:{total:350,public:219}}),{posts:350,publishedPosts:219});
 assert.equal(publishPercentage(350,219),63);
 assert.deepEqual(articleDashboardCounts({files,total:350}),{posts:350,publishedPosts:null});
 assert.deepEqual(articleDashboardCounts(null),{posts:null,publishedPosts:null});
 assert.deepEqual(articleDashboardCounts({total:1,stats:{public:3}}),{posts:1,publishedPosts:null});
 assert.equal(publishPercentage(0,0),0);
 assert.equal(publishPercentage(350,null),null);
});
test("zero and missing are distinguishable, invalid counts never become zero",()=>{
 for(const n of ["0",undefined,null,-1,1.5,NaN])assert.equal(countOrNull(n),null);
 assert.equal(countOrNull(0),0);
 assert.equal(dashboardNumber(null),"—");
 assert.equal(dashboardNumber(0),0);
});
test("calendar respects local timestamp offsets and analytics natural day is Shanghai",()=>{
 process.env.TZ="Asia/Shanghai";
 assert.equal(localDayKey("2026-12-25T23:50:00Z"),"2026-12-26");
 assert.equal(localDayKey("2026-12-26T00:05:00+08:00"),"2026-12-26");
 assert.equal(localDayKey("2026-12-26"),"2026-12-26");
 assert.equal(localDayKey("2026-02-31"),"");
 assert.equal(shanghaiDayKey(new Date("2026-12-25T16:00:01Z")),"2026-12-26");
 process.env.TZ="America/Los_Angeles";
 assert.equal(localDayKey("2026-12-26T00:05:00Z"),"2026-12-25");
 assert.equal(shanghaiDayKey(new Date("2026-12-26T00:05:00Z")),"2026-12-26");
});
test("bounded calendar does not claim complete absence beyond the loaded sample",()=>{
 assert.equal(calendarMayBeIncomplete("2026-12-23",["2026-12-26","2026-12-24"],100),true);
 assert.equal(calendarMayBeIncomplete("2026-12-24",["2026-12-26","2026-12-24"],100),true);
 assert.equal(calendarMayBeIncomplete("2026-12-25",["2026-12-26","2026-12-24"],100),false);
 assert.equal(calendarMayBeIncomplete("2026-01-01",[],0),false);
 assert.equal(calendarMayBeIncomplete("2026-01-01",null,0),true);
 assert.equal(calendarMayBeIncomplete("2026-01-01",[""],1),true);
});
