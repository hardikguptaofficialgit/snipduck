import { keywords, tokens } from './text.ts';
import type { Source, EvidencePack } from './types.ts';

// Light inflection normalization improves lexical recall without adding generated text.
function rankTerms(text:string):string[] {
  return keywords(text).map(word=>word.length>4 && word.endsWith('ies') ? word.slice(0,-3)+'y' : word.length>3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0,-1) : word).map(word=>/^cool(?:ing|ed)?$/.test(word)?'cool':word);
}
// Keep exact, contiguous source excerpts. Headings and menu fragments never qualify.
export function passages(text: string, maxChars = 480): string[] {
  const out: string[] = [];
  const runs:string[]=[];
  let run='';
  for(const match of text.matchAll(/[^\n]+(?:\n+|$)/g)) {
    const line=match[0].trim();
    if (/[.!?](?:[”"')\]]|\[\d+\])*\s*$/.test(line) && !/^(?:explore|discover|browse|look up|see also|read more|learn more|sign in|log in|subscribe|jump to|navigation|contents|edit|references|external links)\b/i.test(line)) run+=match[0];
    else {if(run)runs.push(run.trim());run='';}
  }
  if(run)runs.push(run.trim());
  const segmenter=new Intl.Segmenter('en',{granularity:'sentence'});
  for (const line of runs) {
    const sentences=[...segmenter.segment(line)].map(s=>({text:s.segment.trim(),start:s.index+s.segment.indexOf(s.segment.trim())}));
    let start=-1, end=0;
    const flush=()=>{if(start>=0) {const quote=line.slice(start,end).trim();if(quote.length>=60 && /[.!?][”"')\]]*$/.test(quote)) out.push(quote);} start=-1;};
    for (const sentence of sentences) {
      if (!sentence.text) continue;
      if (sentence.text.length>maxChars) {flush();continue;}
      if (start>=0 && sentence.start+sentence.text.length-start>maxChars) flush();
      if(start<0) start=sentence.start;
      end=sentence.start+sentence.text.length;
      // Prefer 40–120 estimated tokens, without splitting a sentence.
      if(end-start>=160) flush();
    }
    flush();
  }
  return out;
}
export function rankPassages(query: string, sources: Source[]): {source: Source; quote: string; score: number}[] {
  const chunks = sources.flatMap(source=>passages(source.text).map(quote=>({source,quote,words:rankTerms(quote)})));
  const q = [...new Set(rankTerms(query))];
  if(!q.length || !chunks.length) return [];
  const avg = chunks.reduce((sum,c)=>sum+c.words.length,0)/chunks.length || 1;
  const df = new Map(q.map(word=>[word,chunks.filter(c=>c.words.includes(word)).length]));
  return chunks.map(c=>{
    let score=0, matched=0;
    for(const word of q) { const tf=c.words.filter(w=>w===word).length; if(tf) matched++; const idf=Math.log(1+(chunks.length-(df.get(word) ?? 0)+0.5)/((df.get(word) ?? 0)+0.5)); score += idf*(tf*2.2)/(tf+1.2*(0.25+0.75*c.words.length/avg)); }
    score *= (matched/q.length) * (c.source.freshness === 'recent' ? 1.12 : c.source.freshness === 'this-year' ? 1.06 : c.source.freshness === 'older' ? 0.94 : 1);
    return {source:c.source,quote:c.quote,score:matched>=Math.min(2,q.length) ? score : 0};
  }).filter(c=>c.score>0).sort((a,b)=>b.score-a.score || a.source.url.localeCompare(b.source.url));
}
function similar(a: string,b: string): boolean {
  const normalize=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  if(/\b(?:not|never|no)\b/i.test(a)!==/\b(?:not|never|no)\b/i.test(b)) return false;
  if(JSON.stringify(a.match(/\b\d+(?:\.\d+)?\b/g))!==JSON.stringify(b.match(/\b\d+(?:\.\d+)?\b/g))) return false;
  const x=normalize(a),y=normalize(b);
  if(x.includes(y) || y.includes(x)) return true;
  const grams=(s:string)=>{const words=s.split(' ');return new Set(words.slice(0,-2).map((_,i)=>words.slice(i,i+3).join(' ')));};
  const left=grams(x), right=grams(y);
  return [...left].filter(w=>right.has(w)).length/Math.max(1,Math.min(left.size,right.size))>=0.75;
}
export function packEvidence(query: string, budgetTokens: number, sources: Source[], warnings: string[] = []): EvidencePack {
  const ranked=rankPassages(query,sources);
  const unique: typeof ranked=[];
  for(const candidate of ranked) if(!unique.some(existing=>similar(existing.quote,candidate.quote))) unique.push(candidate);
  const sourceCount=new Set(unique.map(c=>c.source.url)).size;
  const cap=sourceCount>1 ? Math.floor(budgetTokens/2) : budgetTokens;
  type Choice={score:number;picks:EvidencePack['results']};
  const groups=new Map<string,typeof ranked>();
  for(const c of unique) {const group=groups.get(c.source.url) ?? [];group.push(c);groups.set(c.source.url,group);}
  const options: (Choice|undefined)[][]=[];
  for(const group of groups.values()) {
    let ways:(Choice|undefined)[]=Array(cap+1);ways[0]={score:0,picks:[]};
    for(const c of group) {
      // A passage can contribute once, either whole or as a complete sentence prefix.
      const variants=[...c.quote.matchAll(/[.!?][”"')\]]*(?=\s|$)/g)].map(m=>c.quote.slice(0,m.index!+m[0].length)).filter(q=>q.length>=60 && tokens(q)<=cap && new Set(rankTerms(query).filter(word=>rankTerms(q).includes(word))).size>=Math.min(2,new Set(rankTerms(query)).size));
      const next=ways.slice();
      for(let cost=0;cost<=cap;cost++) {
        const previous=ways[cost];if(!previous) continue;
        for(const quote of variants) {
          const size=tokens(quote),total=cost+size;if(total>cap) continue;
          const score=previous.score+c.score*quote.length/c.quote.length;
          if(!next[total] || score>next[total]!.score) {
            const {title,url,publishedAt,freshness,injectionFlags}=c.source;
            next[total]={score,picks:[...previous.picks,{title,url,publishedAt,freshness,injectionFlags,quote,tokens:size,relevanceScore:Math.round(c.score*1000)/1000}]};
          }
        }
      }
      ways=next;
    }
    options.push(ways);
  }
  // Combine source bundles by token cost. Minimum peak source cost preserves
  // feasibility of the actual 50% pack limit as later sources are added.
  type Bundle=Choice & {peak:number};
  let bundles:(Bundle|undefined)[]=Array(budgetTokens+1);bundles[0]={score:0,picks:[],peak:0};
  for(const ways of options) {
    const next:(Bundle|undefined)[]=Array(budgetTokens+1);
    for(let total=0;total<=budgetTokens;total++) {
      const previous=bundles[total];if(!previous) continue;
      for(let cost=0;cost<ways.length && total+cost<=budgetTokens;cost++) {
        const way=ways[cost];if(!way) continue;
        const size=total+cost,peak=Math.max(previous.peak,cost),score=previous.score+way.score,existing=next[size];
        if(!existing || peak<existing.peak || (peak===existing.peak && score>existing.score)) next[size]={peak,score,picks:[...previous.picks,...way.picks]};
      }
    }
    bundles=next;
  }
  let usedTokens=budgetTokens;
  while(usedTokens>0 && (!bundles[usedTokens] || (sourceCount>1 && bundles[usedTokens]!.peak>usedTokens/2))) usedTokens--;
  const results=(bundles[usedTokens]?.picks ?? []).sort((a,b)=>b.relevanceScore-a.relevanceScore);
  const full=sources.reduce((sum,s)=>sum+s.fullTokens,0);
  const messages=[...warnings];
  if(!results.length) messages.push('No complete, relevant passages fit this budget and source balance. Try a broader query or a larger budget.');
  return {query,budgetTokens,usedTokens,savedTokens:Math.max(0,full-usedTokens),results,warnings:messages};
}
