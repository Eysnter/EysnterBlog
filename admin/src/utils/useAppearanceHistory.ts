import { useCallback, useReducer, type Dispatch, type SetStateAction } from 'react';

interface Group { key:string; at:number }
interface History<T> { value:T; baseline:T; past:T[]; future:T[]; group:Group|null }
interface Options { limit?:number; groupWindowMs?:number }
type Action<T> =
 | {type:'edit'; next:SetStateAction<T>; limit:number; group?:Group; windowMs:number}
 | {type:'undo'|'redo'|'break'}
 | {type:'replace'; value:T}
 | {type:'mark'; value?:T}
 | {type:'accept'; submitted:T; saved:T};

/** Immutable JSON-shaped appearance snapshots. Object key ordering is not an edit. */
export function equalAppearanceValue(a:unknown,b:unknown):boolean {
 if(Object.is(a,b))return true;
 if(typeof a!=='object'||typeof b!=='object'||a===null||b===null)return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((item,i)=>equalAppearanceValue(item,b[i]));
 const x=a as Record<string,unknown>,y=b as Record<string,unknown>,keys=Object.keys(x);
 return keys.length===Object.keys(y).length&&keys.every(k=>Object.hasOwn(y,k)&&equalAppearanceValue(x[k],y[k]));
}
function initial<T>(value:T):History<T>{return {value,baseline:value,past:[],future:[],group:null}}
function reduce<T>(state:History<T>,action:Action<T>):History<T>{
 switch(action.type){
  case 'replace':return initial(action.value);
  case 'mark':return {...state,baseline:action.value===undefined?state.value:action.value,group:null};
  case 'accept':{
   if(equalAppearanceValue(state.value,action.submitted)||equalAppearanceValue(state.value,action.saved))return initial(action.saved);
   return {value:state.value,baseline:action.saved,past:[action.saved],future:[],group:null};
  }
  case 'break':return state.group?{...state,group:null}:state;
  case 'undo':{
   if(!state.past.length)return state.group?{...state,group:null}:state;
   return {...state,value:state.past[state.past.length-1],past:state.past.slice(0,-1),future:[state.value,...state.future],group:null};
  }
  case 'redo':{
   if(!state.future.length)return state.group?{...state,group:null}:state;
   return {...state,value:state.future[0],past:[...state.past,state.value],future:state.future.slice(1),group:null};
  }
  case 'edit':{
   const value=typeof action.next==='function'?(action.next as (value:T)=>T)(state.value):action.next;
   if(equalAppearanceValue(value,state.value))return !action.group&&state.group?{...state,group:null}:state;
   const merge=!!action.group&&!!state.group&&state.past.length>0&&!state.future.length&&action.group.key===state.group.key&&action.group.at>=state.group.at&&action.group.at-state.group.at<=action.windowMs;
   const prior=state.past[state.past.length-1];
   if(merge&&equalAppearanceValue(value,prior))return {...state,value,past:state.past.slice(0,-1),future:[],group:null};
   const past=merge?state.past:[...state.past,state.value].slice(-action.limit);
   return {...state,value,past,future:[],group:action.group??null};
  }
 }
}

/** One bounded React history for an entire appearance draft. Callers must treat
 * snapshots immutably (the same contract as React state). Grouping is opt-in; it
 * must identify the specific continuous input owner/path, not a whole section. */
export function useAppearanceHistory<T>(initialValue:T,options:Options={}) {
 const limit=Math.min(200,Math.max(1,Math.floor(Number.isFinite(options.limit)?options.limit!:60)));
 const windowMs=Math.max(0,Number.isFinite(options.groupWindowMs)?options.groupWindowMs!:800);
 const [state,dispatch]=useReducer(reduce<T>,initialValue,initial<T>);
 const setValue:Dispatch<SetStateAction<T>>=useCallback(next=>dispatch({type:'edit',next,limit,windowMs}),[limit,windowMs]);
 const setGroupedValue=useCallback((next:SetStateAction<T>,groupKey:string)=>dispatch({type:'edit',next,limit,windowMs,group:groupKey?{key:groupKey,at:Date.now()}:undefined}),[limit,windowMs]);
 const undo=useCallback(()=>dispatch({type:'undo'}),[]);
 const redo=useCallback(()=>dispatch({type:'redo'}),[]);
 const breakGroup=useCallback(()=>dispatch({type:'break'}),[]);
 const replaceBaseline=useCallback((value:T)=>dispatch({type:'replace',value}),[]);
 const markSaved=useCallback((value?:T)=>dispatch({type:'mark',value}),[]);
 const acceptSave=useCallback((submitted:T,saved:T)=>dispatch({type:'accept',submitted,saved}),[]);
 return {value:state.value,baseline:state.baseline,setValue,setGroupedValue,undo,redo,breakGroup,replaceBaseline,markSaved,acceptSave,
  canUndo:state.past.length>0,canRedo:state.future.length>0,undoDepth:state.past.length,redoDepth:state.future.length,dirty:!equalAppearanceValue(state.value,state.baseline)};
}