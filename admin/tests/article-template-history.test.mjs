import test from 'node:test';
import assert from 'node:assert/strict';
import {ArticleEditorHistory} from '../src/utils/articleEditorHistory.ts';
const snap=(value,start=value.length)=>({value,start,end:start,direction:'none',scroll:0});
test('one template command restores body and only unchanged template metadata',()=>{
 const h=new ArticleEditorHistory('original');
 h.record(snap('original'),snap('template'),'command',1,{before:{title:'',category:''},after:{title:'Template',category:'Tech'}});
 const undone=h.undo(snap('template'),{title:'Template',category:'User changed'});
 assert.equal(undone.value,'original');
 assert.deepEqual(undone.metadataRestore,{title:''});
 const redone=h.redo(snap('original'),{title:'',category:'User changed'});
 assert.equal(redone.value,'template'); assert.deepEqual(redone.metadataRestore,{title:'Template'});
});
test('metadata only template operation is one undoable transaction, not unrelated document edits',()=>{
 const h=new ArticleEditorHistory('');
 h.record(snap(''),snap(''),'command',1,{before:{description:''},after:{description:'summary'}});
 assert.equal(h.canUndo,true);
 h.record(snap(''),snap('a'),'insertText',2);
 const typed=h.undo(snap('a'),{description:'summary'});assert.equal(typed.value,'');assert.equal(typed.metadataRestore,undefined);
 const metadata=h.undo(snap(''),{description:'summary'});assert.equal(metadata.value,'');assert.deepEqual(metadata.metadataRestore,{description:''});
});