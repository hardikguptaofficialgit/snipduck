import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { discover, parseSearchResults, search } from '../lib/search.ts';

const fixture=name=>readFileSync(new URL(`./fixtures/${name}-search.json`,import.meta.url),'utf8');
const wiki=fixture('wikipedia');
const hn=fixture('hn-algolia');
const api=rows=>JSON.stringify({hits:rows});
const wikiRows=rows=>JSON.stringify({query:{search:rows}});
const row=(id,title='Urban trees cooling')=>({title,url:`https://example.com/${id}`});
const rss=ids=>`<rss><channel>${ids.map(id=>`<item><title>Urban trees cooling</title><link>https://example.com/${id}</link></item>`).join('')}</channel></rss>`;

test('Wikipedia JSON fixture builds encoded underscored titles and cleans snippets',()=>{
 assert.deepEqual(parseSearchResults(wiki,'wikipedia'),[
  {title:'Urban forest',url:'https://en.wikipedia.org/wiki/Urban_forest',snippet:'Urban trees provide cooling & shade in cities.'},
  {title:'Tree (plant)',url:'https://en.wikipedia.org/wiki/Tree_(plant)',snippet:'Urban trees reduce heat.'},
  {title:'Café & trees',url:'https://en.wikipedia.org/wiki/Caf%C3%A9_%26_trees',snippet:'Cooling in cities.'}
 ]);
});
test('HN Algolia fixture prefers external URLs, falls back to item IDs, filters unsafe URLs and deduplicates',()=>{
 const hits=parseSearchResults(hn,'hn-algolia');
 assert.equal(hits.length,4);
 assert.deepEqual(hits[0],{title:'Urban trees & cooling',url:'https://example.com/trees',snippet:''});
 assert.deepEqual(hits[1],{title:'Ask HN: Urban trees',url:'https://news.ycombinator.com/item?id=102',snippet:'Trees provide cooling in cities.'});
 assert.deepEqual(hits.slice(2).map(hit=>hit.url),['https://news.ycombinator.com/item?id=103','https://news.ycombinator.com/item?id=104']);
});
test('API parsers handle missing result arrays and enforce six-result cap',()=>{
 for(const provider of ['wikipedia','hn-algolia']) {
  for(const json of ['null','{}','[]','{"query":{"search":{}}}','{"hits":{}}']) assert.deepEqual(parseSearchResults(json,provider),[]);
  const rows=Array.from({length:9},(_,i)=>row(i,`Urban trees ${i}`));
  assert.equal(parseSearchResults(provider==='wikipedia'?wikiRows(rows):api(rows),provider).length,6);
 }
});
test('Wikipedia follows Bing RSS, encodes query, and stops at three matching fixture results',async()=>{
 const calls=[];
 const found=await discover('urban trees & cooling',async url=>{
  calls.push(url);return {url,html:url.includes('format=rss')?'<rss><channel /></rss>':wiki};
 });
 assert.deepEqual(calls,[
  'https://www.bing.com/search?q=urban%20trees%20%26%20cooling&format=rss',
  'https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=urban%20trees%20%26%20cooling&srlimit=6&format=json'
 ]);
 assert.equal(found.hits.length,3);assert.equal(found.warnings.length,1);assert.match(found.warnings[0],/^bing-rss:/);
});
test('HN Algolia follows Wikipedia failure with encoded query and retains earlier warnings',async()=>{
 const calls=[];
 const found=await discover('urban trees & cooling',async url=>{
  calls.push(url);
  if(!url.includes('hn.algolia.com')) throw new Error('HTTP 403');
  return {url,html:hn};
 });
 assert.equal(calls[2],'https://hn.algolia.com/api/v1/search?query=urban%20trees%20%26%20cooling&hitsPerPage=6');
 assert.equal(found.hits.length,4);assert.deepEqual(found.warnings,['bing-rss: HTTP 403','wikipedia: HTTP 403']);
});
test('both APIs apply shared title/snippet overlap and continue after fewer than three matches',async()=>{
 const calls=[];
 const found=await discover('urban trees cooling cities',async url=>{
  calls.push(url);
  if(url.includes('wikipedia.org')) return {url,html:wikiRows([{title:'Trees',snippet:'Gardening'}, {title:'Urban',snippet:'Cooling'}])};
  if(url.includes('hn.algolia.com')) return {url,html:api([row('generic','Trees'), {...row('hn','Urban'),story_text:'Cooling cities'}])};
  throw new Error('HTTP 429');
 });
 assert.equal(calls.length,6);
 assert.deepEqual(found.hits.map(hit=>hit.url),['https://en.wikipedia.org/wiki/Urban','https://example.com/hn']);
 assert.deepEqual(found.warnings,['bing-rss: HTTP 429','brave: HTTP 429','bing: HTTP 429','duckduckgo: HTTP 429']);
});
test('malformed, empty and unrelated JSON retains provider warnings through HTML fallback',async()=>{
 for(const json of ['{','{}',api([row('irrelevant','Gardening')])]) {
  const found=await discover('urban trees cooling',async url=>{
   if(url.includes('wikipedia.org') || url.includes('hn.algolia.com')) return {url,html:json};
   if(url.includes('brave.com')) return {url,html:'<div class="snippet"><a class="result-header" href="https://example.com/brave"><div class="title">Urban trees cooling</div></a></div>'};
   throw new Error('HTTP 403');
  });
  assert.equal(found.hits[0].url,'https://example.com/brave');
  assert.match(found.warnings[1],/^wikipedia:/);assert.match(found.warnings[2],/^hn-algolia:/);
 }
});
test('sparse providers merge unique URLs in order through six sources',async()=>{
 const calls=[];
 const found=await discover('urban trees',async url=>{
  calls.push(url);
  if(url.includes('format=rss')) return {url,html:rss(['a','b'])};
  if(url.includes('wikipedia.org')) return {url,html:'{}'};
  if(url.includes('hn.algolia.com')) return {url,html:api([row('a#duplicate'),row('c')])};
  if(url.includes('brave.com')) return {url,html:['c','d'].map(id=>`<div class="snippet"><a class="result-header" href="https://example.com/${id}"><div class="title">Urban trees</div></a></div>`).join('')};
  if(url.includes('bing.com')) return {url,html:['e','f'].map(id=>`<li class="b_algo"><h2><a href="https://example.com/${id}">Urban trees</a></h2></li>`).join('')};
  throw new Error('Should stop at six');
 });
 assert.equal(calls.length,5);assert.deepEqual(found.hits.map(hit=>hit.url),'abcdef'.split('').map(id=>`https://example.com/${id}`));
});
test('merge caps at six when a later provider returns six matching hits',async()=>{
 const found=await discover('urban trees',async url=>({url,html:url.includes('format=rss')?rss(['first','second']):wikiRows(Array.from({length:6},(_,i)=>({title:`Urban trees ${i}`})))}));
 assert.equal(found.hits.length,6);assert.equal(found.hits[0].url,'https://example.com/first');assert.equal(found.hits[5].title,'Urban trees 3');
});
test('three usable provider results stop fallback even with URLs already merged',async()=>{
 let calls=0;
 const found=await discover('urban trees',async url=>{
  calls++;
  if(calls===1) return {url,html:rss(['a','b'])};
  if(calls===2) return {url,html:'{}'};
  if(calls===3) return {url,html:api(['a','b','c'].map(id=>row(id)))};
  throw new Error('Unexpected fallback');
 });
 assert.equal(calls,3);assert.equal(found.hits.length,3);
});
test('search fetches all six merged sources and preserves discovery warnings',async()=>{
 const fetched=[];
 const found=await search('urban trees',800,{
  discover:async()=>({hits:Array.from({length:6},(_,i)=>row(i)),warnings:['bing-rss: unavailable']}),
  fetchSource:async url=>{fetched.push(url);return {url,title:'Trees',text:`Urban trees improve cooling at site ${url.at(-1)} through shade and water evaporation. Each site ${url.at(-1)} reports a different measured temperature of ${20+Number(url.at(-1))} degrees with its own observations.`,publishedAt:null,freshness:'unknown',injectionFlags:[],fullTokens:50};}
 });
 assert.equal(fetched.length,6);assert.equal(new Set(found.results.map(hit=>hit.url)).size,6);assert.deepEqual(found.warnings,['bing-rss: unavailable']);
});
