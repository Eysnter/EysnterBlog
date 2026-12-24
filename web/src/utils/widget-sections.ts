import {section} from "./sections";
type SectionKey=Parameters<typeof section>[0];
const requestSections=new WeakMap<Request,Map<SectionKey,Promise<unknown>>>();
export function sectionForWidget<K extends SectionKey>(request:Request,key:K):ReturnType<typeof section<K>>{
 let cache=requestSections.get(request);
 if(!cache){cache=new Map();requestSections.set(request,cache)}
 let result=cache.get(key);
 if(!result){result=section(key);cache.set(key,result)}
 return result as ReturnType<typeof section<K>>;
}
