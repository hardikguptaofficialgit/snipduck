import test from 'node:test';
import assert from 'node:assert/strict';
import { search, discover, validateFilters } from '../lib/search.ts';
import { GET } from '../app/api/search/route.ts';
import { evidenceJSON, evidenceMarkdown } from '../lib/export.ts';
import { createQueryCache } from '../lib/cache.ts';
import { verifyEvidence } from '../lib/verify.ts';
import { isVerification } from '../lib/history.ts';
const source=(url,freshness='recent')=>({url,title:'Urban trees',text:'Urban trees cool streets by providing shade and releasing water through their leaves. These trees reduce the heat experienced by people walking along the streets.',publishedAt:null,freshness,injectionFlags:[],fullTokens:1000});
const io={discover:async()=>({hits:['https://example.com/a','https://sub.example.com/b','https://example.com.evil.org/c','https://other.org/d'].map(url=>({url,title:'Urban trees',snippet:''})),warnings:[]}),fetchSource:async url=>source(url)};
test('fresh and site defaults and normalized domain validation',()=>{
 assert.deepEqual(validateFilters(),{fresh:'any',site:''}); assert.deepEqual(validateFilters('recent',' EXAMPLE.COM '),{fresh:'recent',site:'example.com'});
 for(const fresh of ['today',true,1,null])assert.throws(()=>validateFilters(fresh));
 for(const site of ['https://example.com','example.com/a','*.example.com','a..com','example.com:80','-a.com',[],null])assert.throws(()=>validateFilters('any',site));
});
test('search API rejects malformed filters and budget before retrieval',async()=>{
 for(const params of ['fresh=today','site=https://example.com','site=a..com','budget=200.5']){const res=await GET(new Request(`http://localhost/api/search?q=trees&${params}`));assert.equal(res.status,400);assert.equal(res.headers.get('cache-control'),'no-store');}
});
test('search domain filter admits exact/subdomains and rechecks redirect destination',async()=>{
 const fetched=[];let discovered;
 await search('urban trees',200,{...io,discover:async q=>{discovered=q;return io.discover();},fetchSource:async url=>{fetched.push(url);return source('https://outside.org/redirect');}},{fresh:'any',site:'example.com'}).then(pack=>assert.equal(pack.results.length,0));
 assert.equal(discovered,'urban trees site:example.com');assert.deepEqual(fetched,['https://example.com/a','https://sub.example.com/b']);
});
test('recent excludes old and undated sources, preserves budget and original query',async()=>{
 for(const fresh of ['any','recent']){const pack=await search('urban trees',200,{...io,fetchSource:async url=>source(url,'unknown')},{fresh,site:''});assert.equal(pack.query,'urban trees');assert.equal(pack.budgetTokens,200);assert.ok(pack.usedTokens<=200);assert.equal(pack.results.length>0,fresh==='any');}
 const pack=await search('urban trees',200,io,{fresh:'recent',site:'example.com'});assert.ok(pack.results.length);assert.ok(pack.results.every(r=>r.freshness==='recent'));
});
test('cache separates fresh and site variants while sharing identical requests',async()=>{
 let calls=0;const cache=createQueryCache(async(q,b)=>{calls++;return {query:q,budgetTokens:b,usedTokens:1,savedTokens:1,results:[{}],warnings:[]};});
 await cache('trees',800,'any');await cache('trees',800,'recent');await cache('trees',800,'site');await cache('trees',800,'any');assert.equal(calls,3);
});
test('export JSON preserves all evidence fields and Markdown includes provenance, warnings and quotes',async()=>{
 const pack=await search('urban trees',200,io);pack.warnings=['One provider failed.'];
 assert.deepEqual(JSON.parse(evidenceJSON(pack)),pack);
 const markdown=evidenceMarkdown(pack);assert.match(markdown,/^# SnipDuck evidence pack/);assert.match(markdown,/Tokens: /);assert.ok(markdown.includes(`Source: <${pack.results[0].url}>`));assert.match(markdown,/> Urban trees cool/);assert.match(markdown,/Date: unknown/);assert.match(markdown,/- One provider failed/);
 const verification=verifyEvidence('Urban trees cool streets by providing shade.',pack);assert.equal(isVerification(verification),true);assert.equal(isVerification({...verification,confidence:20}),false);assert.match(evidenceMarkdown(verification),/Verdict: supported/);assert.deepEqual(JSON.parse(evidenceJSON(verification)),verification);
});
test('Markdown escapes source-controlled formatting and handles empty evidence',()=>{
 const pack={query:'[unsafe](x)',budgetTokens:200,usedTokens:0,savedTokens:0,results:[],warnings:[]};assert.match(evidenceMarkdown(pack),/\\\[unsafe\\\]/);assert.ok(!evidenceMarkdown(pack).includes('undefined'));
});

test('scoped discovery matches content terms and rejects off-domain results before stopping fallback',async()=>{
 const rows=urls=>`<rss><channel>${urls.map(url=>`<item><title>Urban trees cooling</title><link>${url}</link></item>`).join('')}</channel></rss>`;
 let calls=0;const result=await discover('urban trees cooling site:example.com',async url=>{calls++;if(calls===1)return {url,html:rows(['https://outside.com/a','https://outside.com/b','https://outside.com/c'])};if(url.includes('wikipedia'))return {url,html:'{}'};if(url.includes('hn.algolia'))return {url,html:JSON.stringify({hits:[{title:'Urban trees cooling',url:'https://sub.example.com/a'}]})};throw new Error('Unavailable');});
 assert.ok(calls>1);assert.deepEqual(result.hits.map(r=>r.url),['https://sub.example.com/a']);
});
test('shared claim snapshots reject malformed evidence and unsafe links',async()=>{
 const pack=await search('urban trees',200,io);const value=verifyEvidence('Urban trees cool streets.',pack);
 for(const result of [null,{...pack.results[0],url:'javascript:alert(1)'},{...pack.results[0],url:'http://'},{...pack.results[0],freshness:{}},{...pack.results[0],injectionFlags:[null]}])assert.equal(isVerification({...value,evidence:{...pack,results:[result]}}),false);
});
