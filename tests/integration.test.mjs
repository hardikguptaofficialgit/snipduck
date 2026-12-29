import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { GET as searchGET } from '../app/api/search/route.ts';
import { GET as fetchGET } from '../app/api/fetch/route.ts';
import { POST as verifyPOST } from '../app/api/verify/route.ts';

test('search API validates query and budget before a network request',async()=>{
 for(const path of ['http://localhost/api/search','http://localhost/api/search?q=trees&budget=NaN']){const response=await searchGET(new Request(path));assert.equal(response.status,400);assert.ok((await response.json()).error);}
});
test('fetch API yields complete agent JSON from the poisoned route fixture',async()=>{
 const response=await fetchGET(new Request('http://localhost/api/fetch?url=http://localhost:3000/demo/poisoned&q=urban+trees&budget=100'));
 assert.equal(response.status,200);const json=await response.json();for(const field of ['query','budgetTokens','usedTokens','savedTokens','results','warnings'])assert.ok(field in json);assert.ok(json.usedTokens<=100);assert.ok(json.results.length);
});
test('fetch API rejects missing and unsafe URLs',async()=>{
 for(const url of ['','http://169.254.169.254/latest/meta-data/','file:///etc/passwd']){const response=await fetchGET(new Request(`http://localhost/api/fetch?q=trees&url=${encodeURIComponent(url)}`));assert.equal(response.status,400);}
});
test('verification API supports a claim against the local fixture',async()=>{
 const response=await verifyPOST(new Request('http://localhost/api/verify',{method:'POST',body:JSON.stringify({claim:'Urban trees cool streets by providing shade.',url:'http://localhost:3000/demo/poisoned'})}));
 assert.equal(response.status,200);const json=await response.json();assert.equal(json.verdict,'supported');assert.match(json.quote,/shade/);assert.equal(json.method,'deterministic-lexical');
});
test('verification API rejects invalid JSON, missing claims, unsafe URLs and oversized bodies',async()=>{
 for(const body of ['{','[]','null','{}',JSON.stringify({claim:'trees',url:'http://10.0.0.1'})]){const response=await verifyPOST(new Request('http://localhost/api/verify',{method:'POST',body}));assert.equal(response.status,400);}
 const response=await verifyPOST(new Request('http://localhost/api/verify',{method:'POST',body:'x'.repeat(10001)}));assert.equal(response.status,413);
});
test('stdio MCP initializes, lists tools, verifies, and reports protocol and input errors',async()=>{
 const child=spawn(process.execPath,['--experimental-strip-types','mcp/server.mjs'],{cwd:process.cwd(),stdio:['pipe','pipe','pipe']});
 let stdout='',stderr='';child.stdout.on('data',d=>stdout+=d);child.stderr.on('data',d=>stderr+=d);
 const messages=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2024-11-05'}},{jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/list'},{jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'snipduck_verify',arguments:{claim:'Urban trees cool streets by providing shade.',url:'http://localhost:3000/demo/poisoned'}}},{jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'snipduck_search',arguments:{q:''}}},{jsonrpc:'2.0',id:5,method:'unknown'},{jsonrpc:'2.0',id:6,method:'tools/call',params:{name:'not_a_tool'}},{jsonrpc:'2.0',id:7,method:'ping'}];
 child.stdin.end(messages.map(m=>JSON.stringify(m)).join('\n')+'\nnot-json\n');
 const exit=await new Promise((resolve,reject)=>{child.on('close',resolve);child.on('error',reject);});assert.equal(exit,0,stderr);
 const responses=stdout.trim().split('\n').map(line=>JSON.parse(line));assert.equal(responses.length,8);
 assert.equal(responses[0].result.serverInfo.name,'snipduck');assert.deepEqual(responses[1].result.tools.map(t=>t.name),['snipduck_search','snipduck_verify']);
 assert.deepEqual(responses[1].result.tools[0].inputSchema.properties.fresh.enum,['any','recent']);assert.equal(responses[1].result.tools[0].inputSchema.properties.site.type,'string');
 assert.equal(JSON.parse(responses[2].result.content[0].text).verdict,'supported');assert.equal(responses[3].result.isError,true);assert.equal(responses[4].error.code,-32601);assert.equal(responses[5].error.code,-32602);assert.deepEqual(responses[6].result,{});assert.equal(responses[7].error.code,-32700);
});
