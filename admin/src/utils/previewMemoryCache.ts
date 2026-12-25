/** Presentation data only; never persist, share credentials, or cache live private drafts. */
type Entry<T>={data:T;expires:number;bytes:number;timer:ReturnType<typeof setTimeout>};
type Flight<T>={promise:Promise<T>;controller:AbortController;refs:number;orphan?:ReturnType<typeof setTimeout>};
export class PreviewMemoryCache<T>{
 private entries=new Map<string,Entry<T>>();
 private flights=new Map<string,Flight<T>>();
 private epoch=0;
 private listeners=new Set<(retainSnapshot:boolean)=>void>();
 private options:{ttl:number;limit:number;maxBytes:number;now?:()=>number};
 constructor(options:{ttl:number;limit:number;maxBytes:number;now?:()=>number}){this.options=options}
 private now(){return this.options.now?.()??Date.now()}
 get generation(){return this.epoch}
 subscribe(listener:(retainSnapshot:boolean)=>void){this.listeners.add(listener);return()=>{this.listeners.delete(listener)}}
 private remove(key:string){const e=this.entries.get(key);if(e)clearTimeout(e.timer);this.entries.delete(key)}
 peek(key:string){const e=this.entries.get(key);if(!e)return;if(e.expires<=this.now()){this.remove(key);return}return e}
 clear(retainSnapshot=false){
  this.epoch++;
  for(const key of this.entries.keys())this.remove(key);
  for(const f of this.flights.values()){clearTimeout(f.orphan);f.controller.abort()}
  this.flights.clear();
  for(const listener of this.listeners)listener(retainSnapshot);
 }
 acquire(key:string,load:(signal:AbortSignal)=>Promise<T>,refresh=false){
  const cached=this.peek(key);
  if(cached&&!refresh)return {promise:Promise.resolve(cached.data),release:()=>{}};
  let f=this.flights.get(key);
  if(!f){
   const controller=new AbortController(),generation=this.epoch;
   const deadline=setTimeout(()=>controller.abort(),15000);
   const flight:Flight<T>={controller,refs:0,promise:Promise.resolve().then(()=>load(controller.signal)).then(data=>{
    if(controller.signal.aborted||this.epoch!==generation)throw Error('preview invalidated');
    const encoded=JSON.stringify(data);
    const bytes=2*(key.length+encoded.length);
    const previous=this.peek(key);
    if(previous&&JSON.stringify(previous.data)===encoded)data=previous.data;
    if(bytes<=this.options.maxBytes){
     this.remove(key);
     while(this.entries.size>=this.options.limit||[...this.entries.values()].reduce((n,e)=>n+e.bytes,0)+bytes>this.options.maxBytes){
      const oldest=this.entries.keys().next().value;if(oldest===undefined)break;this.remove(oldest)
     }
     const entry:Entry<T>={data,expires:this.now()+this.options.ttl,bytes,timer:setTimeout(()=>this.remove(key),this.options.ttl)};
     this.entries.set(key,entry);
    }
    return data;
   }).finally(()=>{clearTimeout(deadline);if(this.flights.get(key)===flight)this.flights.delete(key)})};
   f=flight;this.flights.set(key,f);
  }
  clearTimeout(f.orphan);f.refs++;const flight=f;let released=false;
  return {promise:flight.promise,release:()=>{if(released)return;released=true;if(--flight.refs===0&&this.flights.get(key)===flight){flight.orphan=setTimeout(()=>{if(!flight.refs&&this.flights.get(key)===flight){this.flights.delete(key);flight.controller.abort()}},350)}}};
 }
}
export const PUBLIC_PREVIEW_INVALIDATED='eysnter:public-preview-invalidated';
export function invalidatePublicPreview(reason:'mutation'|'auth'='auth'){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent(PUBLIC_PREVIEW_INVALIDATED,{detail:{reason}}))}



