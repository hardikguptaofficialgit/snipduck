import { keywords, tokens } from './text.ts';
import type { Source, EvidencePack } from './types.ts';
export function passages(text: string, maxChars = 900): string[] {
  const out: string[] = [];
  for(const line of text.split(/\n+/).map(s=>s.trim()).filter(Boolean)) {
    if(line.length <= maxChars) { out.push(line); continue; }
    let remaining = line;
    while(remaining.length > maxChars) { const slice = remaining.slice(0,maxChars); const sentenceEnd = Math.max(slice.lastIndexOf('. '),slice.lastIndexOf('! '),slice.lastIndexOf('? ')); const end = sentenceEnd > maxChars/3 ? sentenceEnd+1 : Math.max(slice.lastIndexOf(' '),1); out.push(remaining.slice(0,end)); remaining=remaining.slice(end).trimStart(); }
    if(remaining) out.push(remaining);
  }
  return out;
}
export function rankPassages(query: string, sources: Source[]): {source: Source; quote: string; score: number}[] {
  const chunks = sources.flatMap(source=>passages(source.text).map(quote=>({source,quote,words:keywords(quote)})));
  const q = [...new Set(keywords(query))];
  if(!q.length || !chunks.length) return [];
  const avg = chunks.reduce((sum,c)=>sum+c.words.length,0)/chunks.length || 1;
  const df = new Map(q.map(word=>[word,chunks.filter(c=>c.words.includes(word)).length]));
  return chunks.map(c=>{
    let score=0;
    for(const word of q) { const tf=c.words.filter(w=>w===word).length; const idf=Math.log(1+(chunks.length-(df.get(word) ?? 0)+0.5)/((df.get(word) ?? 0)+0.5)); score += idf*(tf*2.2)/(tf+1.2*(0.25+0.75*c.words.length/avg)); }
    // Relevance dominates. Freshness nudges otherwise comparable passages.
    score *= c.source.freshness === 'recent' ? 1.12 : c.source.freshness === 'older' ? 0.94 : 1;
    return {source:c.source,quote:c.quote,score};
  }).filter(c=>c.score>0).sort((a,b)=>b.score-a.score || a.source.url.localeCompare(b.source.url));
}
export function packEvidence(query: string, budgetTokens: number, sources: Source[], warnings: string[] = []): EvidencePack {
  let usedTokens=0;
  const seen = new Set<string>();
  const results: EvidencePack['results'] = [];
  for(const c of rankPassages(query,sources)) {
    const key=c.quote.toLowerCase();
    if(seen.has(key)) continue;
    let quote=c.quote;
    const remaining=budgetTokens-usedTokens;
    if(tokens(quote)>remaining) {
      // A contiguous word-boundary excerpt remains an exact quote.
      const prefix=quote.slice(0,remaining*4); const boundary=prefix.lastIndexOf(' ');
      quote=(boundary>0 ? prefix.slice(0,boundary) : prefix).trim();
      if(quote.length<24 || !keywords(query).some(word=>keywords(quote).includes(word))) continue;
    }
    if(!quote || tokens(quote)>remaining) continue;
    const {title,url,publishedAt,freshness,injectionFlags}=c.source;
    const cost=tokens(quote); results.push({title,url,publishedAt,freshness,quote,tokens:cost,injectionFlags}); usedTokens+=cost; seen.add(key);
    if(usedTokens>=budgetTokens) break;
  }
  const full=sources.reduce((sum,s)=>sum+s.fullTokens,0);
  const messages=[...warnings];
  if(!results.length && !messages.length) messages.push('No relevant passages found. Try a more specific query.');
  return {query,budgetTokens,usedTokens,savedTokens:Math.max(0,full-usedTokens),results,warnings:messages};
}
