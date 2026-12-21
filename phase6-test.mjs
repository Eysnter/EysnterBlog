import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const base='http://127.0.0.1:15173/api/v1/';
const response=await fetch(base+'auth/login',{method:'POST',body:new URLSearchParams({username:'preview',password:readFileSync('.local/admin.txt','utf8').trim()})});
assert.equal(response.status,200);
const headers={Authorization:'Bearer '+(await response.json()).access_token};
const failed=[];
for(const path of 'admin/dashboard admin/system-status admin/performance scheduler/tasks about/ site-stats/ site-stats/detailed site-stats/visitors system-logs/tail diaries/ links/ skills/ skills/stats projects/ projects/stats/platform projects/stats/language projects/stats/tag music-libraries/ albums/ anime-watchlist/statuses anime-watchlist/categories anime-watchlist/tags anime-watchlist/list game-showcase/list sponsors/all timelines/ timelines/my/timelines resource-links/ md-files/ md-file-archive/archives'.split(' ')){
 const r=await fetch(base+path,{headers});
 if(path==='scheduler/tasks') assert.equal((await r.clone().json()).total,3);
 const guest=await fetch(base+path);
 if(!r.ok||![401,403].includes(guest.status)) failed.push([path,r.status,guest.status]);
}
console.log('Failed [path, admin, guest]',failed);
assert.equal(failed.length,0);
