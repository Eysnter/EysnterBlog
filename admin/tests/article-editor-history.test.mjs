import test from 'node:test';
import assert from 'node:assert/strict';
import { ArticleEditorHistory } from '../src/utils/articleEditorHistory.ts';
const snap=(value,start=value.length,end=start,direction='none',scroll=0)=>({value,start,end,direction,scroll});
test('typing groups contiguous input, while each toolbar transaction stays independent',()=>{
 const history=new ArticleEditorHistory('');
 history.record(snap(''),snap('a'),'insertText',1);
 history.record(snap('a'),snap('ab'),'insertText',80);
 history.record(snap('ab',0,2,'backward',120),snap('**ab**',2,4,'backward',120),'command',90);
 assert.deepEqual(history.undo(snap('**ab**',2,4,'backward',120)),snap('ab',0,2,'backward',120));
 assert.deepEqual(history.undo(snap('ab',0,2,'backward',120)),snap(''));
 assert.deepEqual(history.redo(snap('')),snap('ab',0,2,'backward',120));
 assert.deepEqual(history.redo(snap('ab',0,2,'backward',120)),snap('**ab**',2,4,'backward',120));
});
test('replacement and caret discontinuity separate edits; branching clears redo',()=>{
 const h=new ArticleEditorHistory('abc');
 h.record(snap('abc',2),snap('abXc',3),'insertText',1);
 h.record(snap('abXc',0),snap('YabXc',1),'insertText',50);
 assert.equal(h.undo(snap('YabXc',1)).value,'abXc');
 h.record(snap('abXc',1,3),snap('aZc',2),'insertText',100);
 assert.equal(h.canRedo,false);
 assert.deepEqual(h.undo(snap('aZc',2)),snap('abXc',1,3));
 assert.equal(h.undo(snap('abXc',1,3)).value,'abc');
});
test('external article or recovery load establishes new baseline; history is bounded',()=>{
 const h=new ArticleEditorHistory('old',3);
 h.record(snap('old'),snap('older'),'command',1);
 h.reset('recovered');assert.equal(h.canUndo,false);assert.equal(h.canRedo,false);
 let value='recovered';
 for(let i=0;i<8;i++){let next=value+'!';h.record(snap(value),snap(next),'command',i);value=next;}
 let count=0;
 while(h.canUndo){const x=h.undo(snap(value));value=x.value;count++;}
 assert.equal(count,3);
});
