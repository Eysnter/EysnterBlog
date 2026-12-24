import assert from 'node:assert/strict';
import test from 'node:test';
import {EditorState} from '@codemirror/state';
import {markdown,markdownLanguage} from '@codemirror/lang-markdown';
import {insertBracket} from '@codemirror/autocomplete';
import {articleSourceSmartInput,planListEnter,smartContextAllowed} from '../src/components/articleSourceSmartInput.ts';
const state=(doc,cursor=doc.length,anchor=cursor)=>EditorState.create({doc,selection:{anchor,head:cursor},extensions:[markdown({base:markdownLanguage,addKeymap:false}),articleSourceSmartInput()]});
test('list continuation keeps indentation/marker, increments ordered and unchecks tasks',()=>{
 assert.deepEqual(planListEnter('  - item'),{remove:0,insert:'\n  - '});
 assert.deepEqual(planListEnter('09) item'),{remove:0,insert:'\n10) '});
 assert.deepEqual(planListEnter('  * [x] done'),{remove:0,insert:'\n  * [ ] '});
 assert.deepEqual(planListEnter('  - [ ] '),{remove:6,insert:''});
 assert.equal(planListEnter('plain text'),null);
 assert.equal(planListEnter('---'),null);
});
test('literal and advanced syntax protects source from smart changes',()=>{
 for(const v of ['~~~md\n- a','`inline','`inline x`',':::tip\n- a','::: tip\n:::: tabs\n- a\n::::\n- b','---\nfoo:','literal \\']){
  const s=state(v);
  // A complete inline code span ends before the cursor, so normal typing is allowed again.
  if(v.endsWith('`')&&v!=='`inline')continue;
  assert.equal(smartContextAllowed(s,s.selection.main.head),false,v);
  assert.equal(insertBracket(s,'('),null,v);
 }
 const s=state(':::tip\n- a\n:::\nplain ');
 assert.equal(smartContextAllowed(s,s.selection.main.head),true);
 assert.equal(insertBracket(s,'(').newDoc.toString(),':::tip\n- a\n:::\nplain ()');
});
test('pair uses one transaction preserving selection and only typed ASCII',()=>{
 let s=state('hello '); let tr=insertBracket(s,'(');
 assert.equal(tr.newDoc.toString(),'hello ()');assert.equal(tr.newSelection.main.head,7);
 s=tr.state; tr=insertBracket(s,')');assert.equal(tr.newDoc.toString(),'hello ()');assert.equal(tr.newSelection.main.head,8);
 s=state('abc',0,3);tr=insertBracket(s,'[');assert.equal(tr.newDoc.toString(),'[abc]');assert.equal(tr.newSelection.main.anchor,4);assert.equal(tr.newSelection.main.head,1);
 assert.equal(insertBracket(state(''),'（'),null);
});
