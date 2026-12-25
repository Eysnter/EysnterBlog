import test from 'node:test';import assert from 'node:assert/strict';
import {validateVisitSummary,validateVisitSettings,formatVisitDuration} from '../src/utils/visitAnalyticsData.ts';
const sample={enabled:false,publicEnabled:false,days:7,timezone:'Asia/Shanghai',pageviews:0,visitors:0,sessions:0,averageDuration:0,trend:[],pages:[],sources:[],devices:[],browsers:[]};
test('disabled/empty summary is genuine zeros and not fabricated; period mismatch or invalid metrics fail',()=>{
 assert.deepEqual(validateVisitSummary(sample,7),sample);
 assert.throws(()=>validateVisitSummary({...sample,pageviews:-1},7));
 assert.throws(()=>validateVisitSummary({...sample,days:30},7));
 assert.throws(()=>validateVisitSummary({...sample,trend:[{date:'2026-99-99',pageviews:1,visitors:1,sessions:1}]},7));
 assert.throws(()=>validateVisitSummary({...sample,pages:[{name:'test',count:NaN}]},7));
});
test('settings require explicit booleans and duration is seconds',()=>{
 assert.deepEqual(validateVisitSettings({enabled:false,publicEnabled:false}),{enabled:false,publicEnabled:false});
 assert.throws(()=>validateVisitSettings({enabled:'true',publicEnabled:false}));
 assert.throws(()=>validateVisitSettings({enabled:false,publicEnabled:true}));
 assert.equal(formatVisitDuration(90),'1\u520630\u79d2');
 assert.equal(formatVisitDuration(0),'0\u79d2');
});
test('advanced summary preserves server aggregates and nullable bounce rate',()=>{
 const v={...sample,enabled:true,publicEnabled:true,performanceEnabled:true,articlePublicEnabled:true,online:3,bounceRate:null,completedSessions:0,geoAvailable:false,entries:[{name:'/',count:8}],exits:[{name:'/posts/article-1/',count:3}],countries:[{name:'unknown',count:8}],provinces:[],pathTransitions:[{from:'/',to:'/posts/article-1/',count:3}],articles:[{id:1,path:'/posts/article-1/',title:'Fixture',pageviews:3,visitors:2}]};
 const result=validateVisitSummary(v,7);
 assert.equal(result.online,3);assert.equal(result.bounceRate,null);assert.equal(result.geoAvailable,false);assert.equal(result.pathTransitions[0].count,3);assert.equal(result.articles[0].visitors,2);assert.equal(result.articlePublicEnabled,true);
 assert.throws(()=>validateVisitSummary({...v,bounceRate:101},7));
 assert.throws(()=>validateVisitSettings({enabled:true,publicEnabled:false,articlePublicEnabled:true}));
});
