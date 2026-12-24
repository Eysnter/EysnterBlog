/** Extract only explicit SSR design widget markers. Layout order is not a
 * content identity: cross-page reuse can reorder or skip empty native cards. */
export function designWidgetElements<Id extends string>(root:ParentNode,requested:readonly Id[]):Partial<Record<Id,Element>>{
 const ids=new Set<string>(requested),result:Partial<Record<Id,Element>>={};
 for(const element of root.querySelectorAll('[data-design-widget]')){
  const id=element.getAttribute('data-design-widget');
  if(!id||!ids.has(id)||!element.childElementCount||Object.hasOwn(result,id))continue;
  result[id as Id]=element;
 }
 return result;
}
/** Public design-only profile metrics supplied independently from selected
 * card variant. Never fabricate stats from missing or malformed metadata. */
export function designProfileStats(root:ParentNode):string[]{
 const profile=root.querySelector('[data-design-profile-posts][data-design-profile-moments][data-design-profile-days]');
 if(!profile)return [];
 const values=['posts','moments','days'].map(key=>profile.getAttribute('data-design-profile-'+key));
 if(values.some(value=>value===null||!/^\d{1,9}$/.test(value)))return [];
 return values.map((value,i)=>String(Number(value))+[' 文章',' 动态',' 天'][i]);
}