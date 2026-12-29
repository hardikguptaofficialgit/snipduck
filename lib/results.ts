import type { Evidence } from './types.ts';
import { keywords } from './text.ts';

export type ResultSort = 'relevance' | 'freshest' | 'sources';
export const exampleQueries = ['Urban tree cooling', 'Retrieval augmented generation', 'Heat pump efficiency'];

/** Preserve source text exactly; only select the first evidence line. */
export function snipSummary(results: Evidence[]) {
  return sortEvidence(results, 'relevance').filter(r => r.quote.trim()).slice(0, 3).map((result, index) => ({
    text: result.quote.split(/\r?\n/).find(line => line.trim())!,
    url: result.url, title: result.title, citation: index + 1,
  }));
}

/** Token segments are rendered as React text, never HTML. */
export function highlightQuote(quote: string, query: string) {
  const matched = new Set(keywords(query));
  return (quote.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu) ?? []).map(text => ({text, matched: matched.has(text.toLowerCase())}));
}

/** Source diversity is observable provenance, not an inferred trust score. */
export function sortEvidence(results: Evidence[], sort: ResultSort): Evidence[] {
  const ranked = results.map((result, index) => ({result, index})).sort((a, b) => b.result.relevanceScore - a.result.relevanceScore || a.index - b.index);
  if (sort === 'freshest') {
    const timestamp = (value: string | null) => {
      const time = value ? Date.parse(value) : NaN;
      return Number.isFinite(time) && time <= Date.now() ? time : -Infinity;
    };
    ranked.sort((a, b) => {
      const aTime = timestamp(a.result.publishedAt), bTime = timestamp(b.result.publishedAt);
      return aTime === bTime ? 0 : aTime > bTime ? -1 : 1;
    });
  }
  if (sort === 'sources') {
    const counts = new Map<string, number>();
    return ranked.map(row => {
      const domain = new URL(row.result.url).hostname.replace(/^www\./, '');
      const turn = counts.get(domain) ?? 0;
      counts.set(domain, turn + 1);
      return {...row, turn};
    }).sort((a, b) => a.turn - b.turn).map(row => row.result);
  }
  return ranked.map(row => row.result);
}

export function querySuggestions(query: string, history: {q: string}[]) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const seen = new Set<string>();
  return [...history.map(row => row.q), ...exampleQueries].filter(value => {
    const normalized = value.trim().toLowerCase();
    if (seen.has(normalized) || normalized === needle || !normalized.includes(needle)) return false;
    seen.add(normalized); return true;
  }).slice(0, 6);
}
