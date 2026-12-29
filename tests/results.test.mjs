import test from 'node:test';
import assert from 'node:assert/strict';
import { snipSummary, highlightQuote, sortEvidence, querySuggestions } from '../lib/results.ts';
import manifest from '../app/manifest.ts';
import { isVerification } from '../lib/history.ts';
import { verifyEvidence } from '../lib/verify.ts';
const evidence = (id, overrides = {}) => ({title:`Source ${id}`,url:`https://${id}.example/article`,quote:`Trees cool streets ${id}.\n\nAnother exact line.`,relevanceScore:1,tokens:20,publishedAt:null,freshness:'unknown',injectionFlags:[],...overrides});

test('summary selects three highest-ranked exact first lines with source citations', () => {
 const results = [evidence('a'), evidence('b',{relevanceScore:4}), evidence('c',{relevanceScore:3}), evidence('d',{relevanceScore:2})];
 const summary = snipSummary(results);
 assert.deepEqual(summary.map(line => line.citation), [1,2,3]);
 assert.deepEqual(summary.map(line => line.url), [results[1].url,results[2].url,results[3].url]);
 for (const line of summary) assert.ok(results.find(r => r.url === line.url).quote.includes(line.text));
 assert.deepEqual(summary, snipSummary(results));
});
test('summary handles empty or fewer passages without fabricated lines', () => {
 assert.deepEqual(snipSummary([]), []);
 assert.deepEqual(snipSummary([evidence('a',{quote:' \n'})]), []);
 assert.equal(snipSummary([evidence('a')]).length,1);
});
test('summary preserves punctuation, whitespace, HTML-like text and non-ASCII text', () => {
 const quote='\n  “Été & <script> — trees.”  \r\nSecond line.';
 assert.equal(snipSummary([evidence('a',{quote})])[0].text,'  “Été & <script> — trees.”  ');
});
test('summary citations remain independent of display sorting', () => {
 const results=[evidence('a',{publishedAt:'2026-01-01'}),evidence('b',{publishedAt:'2026-12-01',relevanceScore:0.5})];
 assert.deepEqual(snipSummary(sortEvidence(results,'freshest')),snipSummary(results));
});
test('highlight matches whole words case-insensitively and omits stop words', () => {
 const parts=highlightQuote('The TREES cool treestops and trees.','the trees');
 assert.deepEqual(parts.filter(p=>p.matched).map(p=>p.text),['TREES','trees']);
 assert.equal(parts.map(p=>p.text).join(''),'The TREES cool treestops and trees.');
});
test('highlight handles Unicode, numbers and repeated terms', () => {
 assert.deepEqual(highlightQuote('ÉTÉ 2026 été.','été 2026').filter(p=>p.matched).map(p=>p.text),['ÉTÉ','2026','été']);
});
test('highlight treats regex syntax and HTML as plain text with exact round trip', () => {
 const quote='<script>alert(1)</script> trees.* trees+';
 assert.equal(highlightQuote(quote,'trees.*').map(p=>p.text).join(''),quote);
 assert.deepEqual(highlightQuote(quote,'trees.*').filter(p=>p.matched).map(p=>p.text),['trees','trees']);
 assert.deepEqual(highlightQuote('','trees'),[]);
 assert.ok(highlightQuote('Something else','trees').every(p=>!p.matched));
});
test('relevance sort is descending, stable on ties, and does not mutate API order', () => {
 const results=[evidence('a'),evidence('b',{relevanceScore:3}),evidence('c')];const original=[...results];
 assert.deepEqual(sortEvidence(results,'relevance').map(r=>r.title),['Source b','Source a','Source c']);
 assert.deepEqual(results,original);
});
test('freshest sorts valid past dates descending with invalid, missing and future dates last', () => {
 const results=[evidence('missing'),evidence('old',{publishedAt:'2020-01-01'}),evidence('bad',{publishedAt:'invalid'}),evidence('new',{publishedAt:'2025-01-01'}),evidence('future',{publishedAt:'2999-01-01'})];
 assert.deepEqual(sortEvidence(results,'freshest').map(r=>r.title),['Source new','Source old','Source missing','Source bad','Source future']);
});
test('most sources interleaves domains while preserving relevance within each round', () => {
 const results=[evidence('a',{relevanceScore:5}),evidence('a',{relevanceScore:4,url:'https://www.a.example/other'}),evidence('b',{relevanceScore:3}),evidence('c',{relevanceScore:2}),evidence('b',{relevanceScore:1,url:'https://b.example/other'})];
 assert.deepEqual(sortEvidence(results,'sources').map(r=>r.relevanceScore),[5,3,2,4,1]);
 assert.equal(sortEvidence(results,'sources').length,results.length);
});
test('all sort modes handle empty packs', () => {
 for (const mode of ['relevance','freshest','sources']) assert.deepEqual(sortEvidence([],mode),[]);
});
test('autocomplete merges history and examples, deduplicates and ignores exact query', () => {
 assert.deepEqual(querySuggestions('tree',[{q:'Urban tree cooling'},{q:'urban TREE cooling'},{q:'Tree canopy'}]),['Urban tree cooling','Tree canopy']);
 assert.deepEqual(querySuggestions('Urban tree cooling',[]),[]);
 assert.deepEqual(querySuggestions(' ',[{q:'History'}]),[]);
 assert.deepEqual(querySuggestions('unmatched',[]),[]);
});
test('autocomplete caps suggestions at six with history first', () => {
 assert.equal(querySuggestions('trees',Array.from({length:10},(_,i)=>({q:`trees ${i}`}))).length,6);
 assert.equal(querySuggestions('heat',[{q:'Heat loss'}])[0],'Heat loss');
});
test('PWA manifest has standalone scope, cream theme and required sized icons', () => {
 const data=manifest();assert.equal(data.display,'standalone');assert.equal(data.start_url,'/');assert.equal(data.scope,'/');assert.equal(data.theme_color,'#faf6ed');
 assert.deepEqual(data.icons.map(icon=>icon.sizes),['192x192','512x512']);
});

test('shared snapshots reject missing or nonnumeric relevance before quote explanations render', () => {
 const row=evidence('a');const pack={query:'trees',budgetTokens:200,usedTokens:20,savedTokens:0,results:[row],warnings:[]};
 const verification=verifyEvidence('Trees cool streets.',pack);assert.equal(isVerification(verification),true);
 for(const relevanceScore of [undefined,null,'0.5',NaN,Infinity])assert.equal(isVerification({...verification,evidence:{...pack,results:[{...row,relevanceScore}]}}),false);
});
