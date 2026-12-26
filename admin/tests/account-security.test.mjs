import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAccountChange} from '../src/utils/accountSecurity.ts';
const old='fixture-long-password', next='fixture-new-password';
test('requires current password and at least one changed value',()=>{
 assert.equal(buildAccountChange('alice','bob','',next,next).ok,false);
 assert.equal(buildAccountChange('alice','alice',old,'','').ok,false);
 assert.deepEqual(buildAccountChange('alice','新用户名',old,'',''),{ok:true,payload:{current_password:old,username:'新用户名'}});
});
test('validates new password confirmation and does not transmit the confirmation itself',()=>{
 assert.equal(buildAccountChange('alice','alice',old,'short','short').ok,false);
 assert.equal(buildAccountChange('alice','alice',old,next,'different').ok,false);
 assert.equal(buildAccountChange('alice','alice',old,old,old).ok,false);
 const valid=buildAccountChange('alice','alice',old,next,next);
 assert.deepEqual(valid,{ok:true,payload:{current_password:old,new_password:next}});
});
test('rejects malformed username and control characters',()=>{
 assert.equal(buildAccountChange('alice',' space ',old,'','').ok,false);
 assert.equal(buildAccountChange('alice','alice',old,'abc\u0000fixture-long','abc\u0000fixture-long').ok,false);
});
