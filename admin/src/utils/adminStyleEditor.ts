import {
 DEFAULT_ADMIN_UI_STYLE, applyAdminUiStyle,cacheAdminUiStyle, fetchAdminUiStyleFromServer,
 getCachedAdminUiStyle, saveAdminUiStyleToServer, type AdminUiStyle,
} from './adminUiStyle';
import {applyTheme,getTheme,setTheme,THEME_PREFERENCE_EVENT,type Theme} from './theme';
import {applyHue,getHue,setHue,HUE_PREFERENCE_EVENT} from './hue';

type EditorState={
 saved:AdminUiStyle;draft:AdminUiStyle;savedTheme:Theme;draftTheme:Theme;
 savedHue:number;draftHue:number;loading:boolean;saving:boolean;
};
let state:EditorState|null=null, generation=0, load:Promise<void>|null=null;
const listeners=new Set<()=>void>();
let writingColors=false;
const inEditorRoute=()=>window.location.pathname.replace(/\/$/,'')==='/admin-style';
export function getAdminStyleEditorSnapshot():EditorState{
 if(!state){const saved=getCachedAdminUiStyle(),theme=getTheme(),hue=getHue();state={saved,draft:saved,savedTheme:theme,draftTheme:theme,savedHue:hue,draftHue:hue,loading:true,saving:false};}
 return state;
}
export function subscribeAdminStyleEditor(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
function publish(next:EditorState,render=false){
 state=next;if(render){applyTheme(next.draftTheme);applyHue(next.draftHue);applyAdminUiStyle(next.draft,{persistLocal:false});}
 for(const listener of listeners)listener();
}
export function adminStyleChanges(before:AdminUiStyle,after:AdminUiStyle):Partial<AdminUiStyle>{
 return Object.fromEntries((Object.keys(after) as (keyof AdminUiStyle)[]).filter(key=>before[key]!==after[key]).map(key=>[key,after[key]]));
}
export function isAdminStyleDirty(s:EditorState){return Object.keys(adminStyleChanges(s.saved,s.draft)).length>0||s.savedTheme!==s.draftTheme||s.savedHue!==s.draftHue;}
export function hasAdminStyleEditor(){return state!==null&&inEditorRoute();}
function rebase(saved:AdminUiStyle,s:EditorState,confirmed:Partial<AdminUiStyle>){
 const dirty=adminStyleChanges(s.saved,s.draft);
 for(const key of Object.keys(confirmed) as (keyof AdminUiStyle)[])delete dirty[key];
 return {...saved,...dirty};
}
export function connectAdminStyleEditor(){
 const onTheme=(e:Event)=>{if(!state||writingColors)return;const theme=(e as CustomEvent<Theme>).detail;publish({...state,savedTheme:theme,draftTheme:theme});};
 const onHue=(e:Event)=>{if(!state||writingColors)return;const hue=(e as CustomEvent<number>).detail;publish({...state,savedHue:hue,draftHue:hue});};
 window.addEventListener(THEME_PREFERENCE_EVENT,onTheme);window.addEventListener(HUE_PREFERENCE_EVENT,onHue);
 const current=getAdminStyleEditorSnapshot(), id=generation;
 if(current.loading&&!load){
  load=(async()=>{
   let saved=current.saved;
   try{saved=await fetchAdminUiStyleFromServer()}catch{/* cached confirmed style remains */}
   if(id!==generation||!state)return;
   cacheAdminUiStyle(saved);
   let theme=getTheme(),hue=getHue();
   writingColors=true;
   try{
    if(!localStorage.getItem('witchcat-theme')&&saved.defaultTheme!=='follow'){setTheme(saved.defaultTheme);theme=getTheme()}
    if(!localStorage.getItem('witchcat-hue')&&saved.defaultHue!==null){setHue(saved.defaultHue);hue=getHue()}
   }catch{/* private storage unavailable */}finally{writingColors=false}
   publish({...state,saved,draft:saved,savedTheme:theme,draftTheme:theme,savedHue:hue,draftHue:hue,loading:false},true);
  })().finally(()=>{if(id===generation)load=null});
 }
 return ()=>{
  window.removeEventListener(THEME_PREFERENCE_EVENT,onTheme);window.removeEventListener(HUE_PREFERENCE_EVENT,onHue);
  // React StrictMode and shell swaps both unmount this page without leaving its route.
  if(inEditorRoute()||!state)return;
  const confirmed=state;state=null;generation++;load=null;
  applyTheme(confirmed.savedTheme);applyHue(confirmed.savedHue);applyAdminUiStyle(confirmed.saved,{persistLocal:false});
 };
}
export function previewAdminStyle(patch:Partial<AdminUiStyle>,colors?:{theme?:Theme;hue?:number}){
 if(!state||state.saving||state.loading)return;
 publish({...state,draft:{...state.draft,...patch},draftTheme:colors?.theme??state.draftTheme,draftHue:colors?.hue??state.draftHue},true);
}
export function previewAdminTheme(mode:AdminUiStyle['defaultTheme']){
 if(state)previewAdminStyle({defaultTheme:mode},{theme:mode==='follow'?state.savedTheme:mode});
}
export function previewAdminHue(hue:number){previewAdminStyle({defaultHue:hue},{hue});}
export function discardAdminStyleDraft(){
 if(!state||state.saving)return;
 publish({...state,draft:state.saved,draftTheme:state.savedTheme,draftHue:state.savedHue},true);
}
export function resetAdminStyleDraft(){
 if(!state||state.saving)return;
 previewAdminStyle({...DEFAULT_ADMIN_UI_STYLE,layoutMode:state.draft.layoutMode},{theme:state.savedTheme,hue:state.savedHue});
}
export async function saveImmediateAdminStyle(patch:Partial<AdminUiStyle>):Promise<boolean>{
 const current=state;if(!current||current.saving||current.loading)return false;
 const id=generation;publish({...current,saving:true});
 try{
  const saved=await saveAdminUiStyleToServer(patch,{apply:false});
  if(id===generation&&state)publish({...state,saved,draft:rebase(saved,state,patch),saving:false},true);
  else applyAdminUiStyle(saved,{persistLocal:false});
  return true;
 }catch(error){
  if(id===generation&&state)publish({...state,saving:false},true);
  throw error;
 }
}
export async function saveAdminStyleDraft():Promise<boolean>{
 const current=state;if(!current||current.saving||current.loading||!isAdminStyleDirty(current))return false;
 const id=generation,patch=adminStyleChanges(current.saved,current.draft);
 publish({...current,saving:true});
 try{
  const saved=Object.keys(patch).length?await saveAdminUiStyleToServer(patch,{apply:false}):current.saved;
  // Persist chosen local color overrides only after the explicit save succeeds.
  // A newer explicit toolbar selection wins over the pending color save.
  writingColors=true;
  try{
   if(current.draftTheme!==current.savedTheme&&getTheme()===current.savedTheme)setTheme(current.draftTheme);
   if(current.draftHue!==current.savedHue&&getHue()===current.savedHue)setHue(current.draftHue);
  }finally{writingColors=false}
  const theme=getTheme(),hue=getHue();
  if(id===generation&&state)publish({...state,saved,draft:saved,savedTheme:theme,draftTheme:theme,savedHue:hue,draftHue:hue,saving:false},true);
  else {applyTheme(theme);applyHue(hue);applyAdminUiStyle(saved,{persistLocal:false});}
  return true;
 }catch(error){
  if(id===generation&&state)publish({...state,saving:false},true);
  throw error;
 }
}
