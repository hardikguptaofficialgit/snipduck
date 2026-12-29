import { createQueryCache } from './cache.ts';
import { fetchHtml } from './http.ts';
import { attribute, plainText, keywords, decodeHtml } from './text.ts';
import { extractPage } from './extract.ts';
import { packEvidence } from './rank.ts';
import { DEMO_HTML, isDemoUrl } from './demo.ts';
import type { EvidencePack, Source } from './types.ts';
export type SearchHit = {title:string;url:string;snippet:string};
type SearchProvider = 'bing-rss'|'wikipedia'|'hn-algolia'|'brave'|'bing'|'duckduckgo';
function unwrapLink(href: string, provider: SearchProvider): string | null {
  try {
    let url=new URL(href,provider.startsWith('bing') ? 'https://www.bing.com' : provider==='brave' ? 'https://search.brave.com' : 'https://lite.duckduckgo.com');
    if(provider==='duckduckgo' && url.searchParams.has('uddg')) url=new URL(url.searchParams.get('uddg')!);
    if(provider.startsWith('bing') && url.pathname.startsWith('/ck/') && url.searchParams.has('u')) {
      const encoded=url.searchParams.get('u')!; url=new URL(encoded.startsWith('a1') ? Buffer.from(encoded.slice(2),'base64url').toString() : encoded);
    }
    if(!['http:','https:'].includes(url.protocol) || url.username || url.password || /(^|\.)(?:bing\.com|duckduckgo\.com|microsoft\.com|brave\.com)\.?$/.test(url.hostname)) return null;
    url.hash='';
    return url.href;
  } catch {return null;}
}
// Match balanced elements: Brave nests divs inside both result cards and descriptions.
function elements(html: string, select: (tag:string, attrs:string)=>boolean): {attrs:string;html:string}[] {
  const found: {attrs:string;html:string}[]=[];
  const stack: {tag:string;attrs:string;start:number;selected:boolean}[]=[];
  for(const token of html.matchAll(/<!--[\s\S]*?-->|<\/?([a-z][\w:-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    if(!token[1]) continue;
    const tag=token[1].toLowerCase();
    if(token[0].startsWith('</')) {
      const index=stack.findLastIndex(node=>node.tag===tag);
      if(index<0) continue;
      const node=stack[index];stack.length=index;
      if(node.selected) found.push({attrs:node.attrs,html:html.slice(node.start,token.index)});
    } else if(!/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag) && !token[0].endsWith('/>')) {
      stack.push({tag,attrs:token[2],start:token.index+token[0].length,selected:select(tag,token[2])});
    }
  }
  return found;
}
function hasClass(attrs:string, name:string): boolean {return (attribute(attrs,'class') ?? '').split(/\s+/).includes(name);}
function parseBrave(html:string): SearchHit[] {
  // Ignore serialized application data, scripts, styles and comments, including fake cards in them.
  html=html.replace(/<!--([\s\S]*?)-->|<(script|style)\b[^>]*>[\s\S]*?<\/\2\s*>/gi,'');
  const hits: SearchHit[]=[];
  for(const card of elements(html,(_,attrs)=>hasClass(attrs,'snippet') && (attribute(attrs,'data-type') ?? 'web')==='web')) {
    for(const link of elements(card.html,(tag)=>tag==='a')) {
      const title=elements(link.html,(_,attrs)=>hasClass(attrs,'title') || hasClass(attrs,'search-snippet-title'))[0];
      if(!title && !hasClass(link.attrs,'result-header')) continue;
      const href=attribute(link.attrs,'href');const url=href && unwrapLink(href,'brave');
      const text=plainText(title?.html ?? link.html);
      if(!url || !text) continue;
      const description=elements(card.html,(_,attrs)=>hasClass(attrs,'generic-snippet') || hasClass(attrs,'snippet-description'))[0];
      hits.push({url,title:text,snippet:plainText(description?.html ?? '')});
      break;
    }
  }
  return hits;
}
// Small RSS reader: tokenize CDATA/comments before tags so their contents cannot
// create fake items or close fields. No DTDs or external entity expansion.
function parseBingRss(xml:string): SearchHit[] {
  if(/<!DOCTYPE\b|<!ENTITY\b/i.test(xml)) return [];
  const hits: SearchHit[]=[];
  const stack: string[]=[];
  let item: Record<string,string> | null=null;
  const append=(text:string)=>{
    if(item && stack.length>=4 && ['title','link','description'].includes(stack[3])) item[stack[3]]=(item[stack[3]] ?? '')+text;
  };
  for(const token of xml.matchAll(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+/g)) {
    const value=token[0];
    if(value.startsWith('<!--') || value.startsWith('<?')) continue;
    if(value.startsWith('<![CDATA[')) {append(value.slice(9,-3));continue;}
    if(!value.startsWith('<')) {append(decodeHtml(value));continue;}
    const tag=value.match(/^<(\/)?([a-z_][\w:.-]*)(?:\s[\s\S]*?)?\s*\/?>$/i);
    if(!tag) return [];
    const name=tag[2];
    // Preserve word boundaries in the occasional nested XML markup as well.
    if(stack.length>=4) append(' ');
    if(tag[1]) {
      if(stack.pop()!==name) return [];
      if(name==='item' && stack.join('/')==='rss/channel' && item) {
        const title=plainText(item.title ?? '');
        // Link content is XML text, not HTML: decode once, preserving URL data.
        const url=item.link?.trim() && unwrapLink(item.link.trim(),'bing-rss');
        if(title && url) hits.push({title,url,snippet:plainText(item.description ?? '')});
        item=null;
      }
    } else {
      stack.push(name);
      if(stack.join('/')==='rss/channel/item') item={};
      if(value.endsWith('/>')) stack.pop();
    }
  }
  return stack.length ? [] : hits;
}
function parseApiResults(json:string, provider:'wikipedia'|'hn-algolia'): SearchHit[] {
  const data=JSON.parse(json);
  const rows=provider==='wikipedia' ? data?.query?.search : data?.hits;
  if(!Array.isArray(rows)) return [];
  const hits: SearchHit[]=[];
  for(const row of rows) {
    if(!row || typeof row!=='object' || typeof row.title!=='string') continue;
    const title=plainText(row.title);
    if(!title) continue;
    let href:string;
    if(provider==='wikipedia') href=`https://en.wikipedia.org/wiki/${encodeURIComponent(row.title.replace(/ /g,'_'))}`;
    else if(typeof row.url==='string' && row.url.trim()) href=row.url;
    else if(typeof row.objectID==='string' && /^\d+$/.test(row.objectID)) href=`https://news.ycombinator.com/item?id=${row.objectID}`;
    else continue;
    // API URLs must be absolute; navigation/unsafe URLs use the common filter.
    if(!/^https?:\/\//i.test(href)) continue;
    const url=unwrapLink(href,provider);
    if(url) hits.push({title,url,snippet:plainText(typeof row.snippet==='string' ? row.snippet : typeof row.story_text==='string' ? row.story_text : '')});
  }
  return hits;
}
export function parseSearchResults(html: string, provider: SearchProvider): SearchHit[] {
  const results: SearchHit[]=[];
  if(provider==='wikipedia' || provider==='hn-algolia') {
    results.push(...parseApiResults(html,provider));
  } else if(provider==='bing-rss') {
    results.push(...parseBingRss(html));
  } else if(provider==='bing') {
    for(const block of html.matchAll(/<li\b[^>]*class\s*=\s*["'][^"']*\bb_algo\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi)) {
      const h2=block[1].match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ?? '';
      const a=h2.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
      const href=a && attribute(a[1],'href'); const url=href && unwrapLink(href,provider);
      if(url && a) results.push({url,title:plainText(a[2]),snippet:plainText(block[1].match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '')});
    }
  } else if(provider==='brave') {
    results.push(...parseBrave(html));
  } else {
    for(const a of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      if(!/\b(?:result-link|result__a)\b/.test(attribute(a[1],'class') ?? '')) continue;
      const href=attribute(a[1],'href');const url=href && unwrapLink(href,provider);
      if(url) results.push({url,title:plainText(a[2]),snippet:''});
    }
  }
  return results.filter((r,i,all)=>all.findIndex(x=>x.url===r.url)===i).slice(0,6);
}
export async function discover(query: string, load: typeof fetchHtml = fetchHtml): Promise<{hits:SearchHit[];warnings:string[]}> {
  const warnings: string[]=[];
  const merged: SearchHit[]=[];
  const queryTerms=[...new Set(keywords(query.replace(/\bsite:[^\s]+/g,'')))];
  const domain = query.match(/\bsite:([^\s]+)/)?.[1] ?? '';
  const deadline=Date.now()+20000;
  for(const provider of ['bing-rss','wikipedia','hn-algolia','brave','bing','duckduckgo'] as const) {
    try {
      const endpoint=provider==='bing-rss' ? `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss` : provider==='wikipedia' ? `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=6&format=json` : provider==='hn-algolia' ? `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&hitsPerPage=6` : provider==='brave' ? `https://search.brave.com/search?q=${encodeURIComponent(query)}&source=web` : provider==='bing' ? `https://www.bing.com/search?q=${encodeURIComponent(query)}&count=6` : `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`;
      if(Date.now()>=deadline) {warnings.push('Search providers took too long; try again in a moment.');break;}
      const {html}=await load(endpoint,0,Math.min(deadline,Date.now()+5000));
      const hits=parseSearchResults(html,provider).filter(hit=>{
        if (domain && !matchesSite(hit.url,domain)) return false;
        const words=new Set(keywords(`${hit.title} ${hit.snippet}`));
        return queryTerms.filter(term=>words.has(term)).length>=Math.min(2,Math.ceil(queryTerms.length/2));
      });
      for(const hit of hits) {
        if(!merged.some(existing=>existing.url===hit.url) && merged.length<6) merged.push(hit);
      }
      if(merged.length===6 || hits.length>=3) return {hits:merged,warnings};
      if(!hits.length) warnings.push(`${provider}: no parseable results matching query terms; the provider may be blocking or rewriting the query.`);
    } catch(error) {warnings.push(`${provider}: ${error instanceof Error ? error.message : 'Search unavailable.'}`);}
  }
  return {hits:merged,warnings};
}
export async function fetchSource(url: string, title=''): Promise<Source> {
  const parsed=new URL(url);
  // The local demonstration uses the exact shared route fixture, never arbitrary local requests.
  if(isDemoUrl(parsed)) return extractPage(DEMO_HTML,url);
  const response=await fetchHtml(url,0,Date.now()+7000);
  return extractPage(response.html,response.url,title);
}
export function validateQuery(query: unknown): string {
  if(typeof query!=='string' || !query.trim() || query.trim().length>500) throw new Error('Enter a query between 1 and 500 characters.');
  return query.trim();
}
export function validateBudget(value: unknown = 800): number {
  if(!['number','string'].includes(typeof value) || (typeof value==='string' && !/^\d+$/.test(value))) throw new Error('Budget must be a whole number between 1 and 4000.');
  const budget=Number(value);
  if(!Number.isInteger(budget) || budget<1 || budget>4000) throw new Error('Budget must be a whole number between 1 and 4000.');
  return budget;
}
export type SearchFilters = { fresh: 'any' | 'recent'; site: string };
export function validateFilters(fresh: unknown = 'any', site: unknown = ''): SearchFilters {
  if (fresh !== 'any' && fresh !== 'recent') throw new Error('Freshness must be any or recent.');
  if (typeof site !== 'string') throw new Error('Site must be a domain such as example.com.');
  const domain = site.trim().toLowerCase();
  if (domain && (domain.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain))) throw new Error('Site must be a domain such as example.com, without a URL or path.');
  return { fresh, site: domain };
}
function matchesSite(url: string, site: string) {
  const host = new URL(url).hostname.toLowerCase();
  return !site || host === site || host.endsWith('.' + site);
}
async function searchUncached(query: string, budgetTokens=800, io: {discover: typeof discover; fetchSource: typeof fetchSource} = {discover,fetchSource}, filters: SearchFilters = {fresh:'any',site:''}): Promise<EvidencePack> {
  query=validateQuery(query);budgetTokens=validateBudget(budgetTokens);
  const {hits,warnings}=await io.discover(filters.site ? `${query} site:${filters.site}` : query);
  const sources=await Promise.all(hits.filter(hit=>matchesSite(hit.url,filters.site)).slice(0,6).map(async hit=>{
    try {const source=await io.fetchSource(hit.url,hit.title); if(!source.text) warnings.push(`${hit.url}: no readable text after filtering.`);return source;}
    catch(error){warnings.push(`${hit.url}: ${error instanceof Error ? error.message : 'Page unavailable.'}`);return null;}
  }));
  return packEvidence(query,budgetTokens,sources.filter((s):s is Source=>s!==null && matchesSite(s.url,filters.site) && (filters.fresh==='any' || s.freshness==='recent')), [...warnings, ...(filters.fresh==='recent' ? ['Recent filter: only sources dated within the last 30 days; undated sources excluded.'] : [])]);
}
export async function fetchEvidence(url: string, query: string, budgetTokens=800): Promise<EvidencePack> {
  query=validateQuery(query);budgetTokens=validateBudget(budgetTokens);
  const source=await fetchSource(url);
  return packEvidence(query,budgetTokens,[source]);
}

// Test transports remain isolated from the live, per-process query cache.
const cachedSearch=createQueryCache((query,budget,filters)=>searchUncached(query,budget,undefined,JSON.parse(filters || '{}')));
export async function search(query:string,budgetTokens=800,io?:{discover:typeof discover;fetchSource:typeof fetchSource}, filters: SearchFilters = {fresh:'any',site:''}):Promise<EvidencePack> {
  query=validateQuery(query);budgetTokens=validateBudget(budgetTokens);
  filters=validateFilters(filters.fresh,filters.site);
  return io ? searchUncached(query,budgetTokens,io,filters) : cachedSearch(query,budgetTokens,JSON.stringify(filters));
}
