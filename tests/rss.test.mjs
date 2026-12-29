import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { discover, parseSearchResults } from '../lib/search.ts';

const fixture=readFileSync(new URL('./fixtures/bing-rss.xml',import.meta.url),'utf8');
const rss=items=>`<?xml version="1.0"?><rss version="2.0"><channel><title>Channel</title>${items}</channel></rss>`;
const item=(title,link='https://example.com/trees',description='')=>`<item><title>${title}</title><link>${link}</link><description>${description}</description></item>`;

test('Bing RSS fixture parses item fields, XML entities, numeric Unicode and encoded HTML',()=>{
 const hits=parseSearchResults(fixture,'bing-rss');
 assert.equal(hits.length,3);
 assert.deepEqual(hits[0],{title:'Urban trees & cooling — cities 🌳',url:'https://example.com/trees?a=1&b=2',snippet:'Shade & transpiration cool cities. "Trees" \'help\'.'});
});
test('Bing RSS CDATA, mixed text and comments cannot introduce fake items',()=>{
 const hits=parseSearchResults(fixture,'bing-rss');
 assert.deepEqual(hits[1],{title:'Urban trees cool cities & shade',url:'https://example.org/cooling?a=1&b=2',snippet:'Urban trees provide cooling . Literal and cannot create results.'});
 assert.deepEqual(hits[2],{title:'Urban trees & cooling',url:'https://example.net/mixed?literal=&amp;',snippet:'Shade & cooling — in cities.'});
});
test('Bing RSS skips incomplete items, empty titles and unsafe/provider URLs',()=>{
 const invalid=['javascript:alert(1)','mailto:a@example.com','https://u:p@example.com','https://www.bing.com/about','https://duckduckgo.com/about','https://search.brave.com/about'];
 const xml=rss(invalid.map(url=>item('Trees',url)).join('')+'<item><title>Missing link</title></item>'+item('')+'<item><link>https://example.com/missing-title</link></item>'+item('Trees','https://example.com/valid'));
 assert.deepEqual(parseSearchResults(xml,'bing-rss'),[{title:'Trees',url:'https://example.com/valid',snippet:''}]);
});
test('Bing RSS deduplicates fragment variants and caps results at six',()=>{
 const xml=rss(item('Trees','https://example.com/0#one')+Array.from({length:9},(_,i)=>item('Trees',`https://example.com/${i}#two`)).join(''));
 const hits=parseSearchResults(xml,'bing-rss');assert.equal(hits.length,6);assert.equal(hits[0].url,'https://example.com/0');
});
test('Bing RSS handles self-closing fields and nested markup with quoted attributes',()=>{
 const xml=rss('<item /><item><title>Urban <b data-label="trees > shrubs">trees</b> cooling</title><link>https://example.com/nested</link><description /></item>');
 assert.deepEqual(parseSearchResults(xml,'bing-rss'),[{title:'Urban trees cooling',url:'https://example.com/nested',snippet:''}]);
});
test('Bing RSS rejects malformed XML and DTDs without expanding entities',()=>{
 for(const xml of [fixture.replace('</channel>','</wrong>'),fixture.replace('</rss>',''),'<html>Challenge</html>',`<!DOCTYPE rss [<!ENTITY external SYSTEM "file:///etc/passwd">]>${rss(item('&external;'))}`]) {
  assert.deepEqual(parseSearchResults(xml,'bing-rss'),[]);
 }
});
test('Bing RSS runs first with encoded query and returns fixture results without HTML requests',async()=>{
 const calls=[];const result=await discover('urban trees & cooling',async url=>{calls.push(url);return {url,html:fixture};});
 assert.deepEqual(calls,['https://www.bing.com/search?q=urban%20trees%20%26%20cooling&format=rss']);
 assert.equal(result.hits.length,3);assert.deepEqual(result.warnings,[]);
});
test('Bing RSS uses title and description overlap and rejects a lone generic match',async()=>{
 const result=await discover('urban trees cooling cities',async url=>({url,html:rss(item('Trees','https://example.com/generic','Gardening advice')+item('Urban','https://example.com/relevant','Cooling through shade'))}));
 assert.deepEqual(result.hits.map(hit=>hit.url),['https://example.com/relevant']);assert.equal(result.warnings.length,5);
});
test('empty, unrelated, malformed and HTTP-failing RSS falls through to Brave with warnings',async()=>{
 for(const first of [rss(''),rss(item('Trees','https://example.com/unrelated','Gardening')),'<rss><channel>',new Error('HTTP 503')]) {
  const calls=[];const result=await discover('urban trees cooling cities',async url=>{
   calls.push(url);
   if(url.includes('format=rss')) {if(first instanceof Error) throw first;return {url,html:first};}
   if(!url.includes('brave.com')) return {url,html:'{}'};
   return {url,html:'<div class="snippet"><a class="result-header" href="https://example.com/brave"><div class="title">Urban trees cooling cities</div></a></div>'};
  });
  assert.equal(calls.length,6);assert.ok(calls[3].includes('search.brave.com'));assert.equal(result.hits[0].url,'https://example.com/brave');
  assert.equal(result.warnings.length,5);assert.match(result.warnings[0],first instanceof Error?/bing-rss: HTTP 503/:/bing-rss: no parseable results matching query terms/);
 }
});
