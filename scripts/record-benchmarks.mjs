import {search} from '../lib/search.ts';
import {writeFileSync,readFileSync} from 'node:fs';
const prior=JSON.parse(readFileSync('evidence/quality-live-search.json'));
const rows=[{query:prior.query,recordedAt:prior.recordedAt,pack:prior.pack,source:'Preserved live retrieval: quality-live-search.json'}];
for(const query of ['retrieval augmented generation','heat pump efficiency']) {const pack=await search(query,800);if(!pack.results.length)throw new Error(`No evidence for ${query}; keeping existing recordings.`);rows.push({query,recordedAt:new Date().toISOString(),pack,source:'Live web retrieval'});console.log(query,pack.usedTokens,pack.savedTokens,pack.warnings);}
writeFileSync('evidence/product-benchmarks.json',JSON.stringify(rows,null,2));
writeFileSync('lib/benchmarks.ts','// Recorded live retrievals; full packs and provenance: evidence/product-benchmarks.json.\nexport const benchmarks = '+JSON.stringify(rows.map(r=>({query:r.query,recordedAt:r.recordedAt,usedTokens:r.pack.usedTokens,fullTokens:r.pack.usedTokens+r.pack.savedTokens,source:r.source})),null,2)+';\n');
