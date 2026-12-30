import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(readFileSync(new URL('../components/SearchEvidence.tsx', import.meta.url), 'utf8'), {compilerOptions: {jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS}}).outputText;
const exports = {};
vm.runInNewContext(compiled, {exports, URL, require: name => name === './ExportActions' ? {ExportActions: () => null} : require(name)});
const row = (i, extra = {}) => ({title:`Source ${i}`,url:'https://www.example.org/article',quote:`Exact passage ${i}.\nSecond line.`,tokens:20,relevanceScore:10-i,publishedAt:'2026-12-01',injectionFlags:[],freshness:'recent',...extra});
const pack = results => ({query:'test',budgetTokens:800,usedTokens:160,savedTokens:2000,results,warnings:[]});
const render = value => renderToStaticMarkup(createElement(exports.SearchEvidence, {pack:value}));
// Raw JSON is deliberately excluded when checking visible evidence.
const visible = html => html.split('<details class="pack-tools">')[0];
test('simple results render every same-source passage in API order, including low and zero scores', () => {
 const rows = Array.from({length:8},(_,i)=>row(i,{relevanceScore:i===0?0:0.001*i}));
 const html = visible(render(pack(rows)));
 assert.equal((html.match(/class="search-result"/g)??[]).length,8);
 let previous=-1;
 for (const r of rows) {const at=html.indexOf(`<blockquote>${r.quote}</blockquote>`);assert.ok(at>previous);previous=at;}
 assert.ok(html.indexOf('token-summary')<html.indexOf('search-result'));
 assert.doesNotMatch(html,/<mark|snip-summary|best-evidence|show-evidence|source-quotes|sources-checked|Why this quote|35%/);
});
test('each evidence card shows exact quote, linked title, domain, date, tokens and optional injection flag', () => {
 const html=visible(render(pack([row(0,{injectionFlags:[{reason:'untrusted'}]}),row(1,{publishedAt:null,tokens:123})])));
 assert.match(html,/<a href="https:\/\/www.example.org\/article"[^>]*>Source 0<\/a>/);
 assert.match(html,/example.org/);assert.match(html,/<time dateTime="2026-12-01">2026-12-01<\/time>/);
 assert.match(html,/Date unknown/);assert.match(html,/123 tokens/);
 assert.equal((html.match(/Injection filtered/g)??[]).length,1);
});
test('source text stays escaped and invalid dates render as unknown', () => {
 const html=visible(render(pack([row(0,{quote:'<script>alert("x")</script> & proof.',title:'<unsafe>',publishedAt:'invalid'})])));
 assert.match(html,/&lt;script&gt;/);assert.match(html,/&lt;unsafe&gt;/);assert.match(html,/Date unknown/);assert.doesNotMatch(html,/<script|<mark/);
});
test('empty evidence is clear and retrieval warnings plus export remain available', () => {
 const html=render({...pack([]),warnings:['One provider timed out.']});
 assert.match(html,/No evidence found/);assert.match(html,/adjust the filters/);assert.match(html,/One provider timed out/);assert.match(html,/Export evidence/);
 assert.doesNotMatch(visible(html),/search-result|No strong evidence|Snip summary/);
});
