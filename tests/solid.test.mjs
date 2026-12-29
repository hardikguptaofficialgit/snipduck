import test from 'node:test';
import assert from 'node:assert/strict';
import { GET as health } from '../app/api/health/route.ts';
import { POST as verify } from '../app/api/verify/route.ts';
import { GET as fetchEvidence } from '../app/api/fetch/route.ts';
import { validateBudget } from '../lib/search.ts';
import { withTimeout, RequestTimeoutError, evidenceResponse, readJsonBody } from '../lib/api.ts';

test('health is a non-cached JSON liveness response without environment details',async()=>{
 const response=health();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(await response.json(),{status:'ok',service:'snipduck',version:'1.0.0'});
});
test('invalid JSON has actionable friendly validation and is never cached',async()=>{
 const response=await verify(new Request('http://localhost/api/verify',{method:'POST',body:'{'}));
 assert.equal(response.status,400);assert.match((await response.json()).error,/JSON.*claim/);assert.equal(response.headers.get('cache-control'),'no-store');
});
test('body size limit counts UTF-8 bytes rather than characters',async()=>{
 const response=await verify(new Request('http://localhost/api/verify',{method:'POST',body:JSON.stringify({claim:'🦆'.repeat(2600)})}));
 assert.equal(response.status,413);assert.match((await response.json()).error,/10 KB/);
});
test('body reader rejects oversized streams without relying on content-length',async()=>{
 let cancelled=false;const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(6000));c.enqueue(new Uint8Array(5000));},cancel(){cancelled=true;}});
 await assert.rejects(readJsonBody(new Request('http://localhost/api/verify',{method:'POST',body,duplex:'half'})),RangeError);assert.equal(cancelled,true);
});
test('budgets reject coercible objects, booleans, scientific notation and decimals',()=>{
 for(const value of [true,false,[],[100],{},'1e3','1.0','0x10',null]) assert.throws(()=>validateBudget(value),/whole number/);
 for(const value of [1,'800',4000]) assert.equal(validateBudget(value),Number(value));
});
test('request deadline rejects stalls and permits timely responses',async()=>{
 await assert.rejects(withTimeout(new Promise(()=>{}),5),RequestTimeoutError);
 assert.equal(await withTimeout(Promise.resolve('ready'),100),'ready');
});
test('nonempty evidence uses private caching while empty provider responses retry',()=>{
 assert.equal(evidenceResponse({results:[{}]}).headers.get('cache-control'),'private, max-age=60, stale-while-revalidate=240');
 assert.equal(evidenceResponse({results:[]}).headers.get('cache-control'),'no-store');
});
test('fetch responses carry cache headers and verification stays private',async()=>{
 const source='http://localhost:3000/demo/poisoned';
 const response=await fetchEvidence(new Request(`http://localhost/api/fetch?q=urban+trees&url=${encodeURIComponent(source)}`));
 assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/private/);
 const result=await verify(new Request('http://localhost/api/verify',{method:'POST',body:JSON.stringify({claim:'Urban trees cool streets by providing shade.',url:source})}));
 assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');
});
