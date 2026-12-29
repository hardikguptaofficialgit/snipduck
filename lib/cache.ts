import type { EvidencePack } from './types.ts';

// Per-process, bounded TTL cache. Copy values so callers cannot mutate shared evidence.
export function createQueryCache(run:(query:string,budget:number,filters:string)=>Promise<EvidencePack>,now=Date.now) {
  const cache=new Map<string,{expires:number;value:EvidencePack}>();
  const pending=new Map<string,Promise<EvidencePack>>();
  return async (query:string,budget:number,filters=''):Promise<EvidencePack>=>{
    const key=JSON.stringify([query.toLowerCase().replace(/\s+/g,' ').trim(),budget,filters]);
    const hit=cache.get(key);
    if(hit && hit.expires>now()) return {...structuredClone(hit.value),query};
    cache.delete(key);
    let request=pending.get(key);
    if(!request) {
      request=run(query,budget,filters).then(value=>{
        if(value.results.length) {
          if(cache.size>=100) cache.delete(cache.keys().next().value!);
          cache.set(key,{expires:now()+300000,value:structuredClone(value)});
        }
        return value;
      }).finally(()=>pending.delete(key));
      pending.set(key,request);
    }
    return {...structuredClone(await request),query};
  };
}
