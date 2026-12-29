import type { Evidence } from './types.ts';
import { keywords } from './text.ts';
import { answerSpan, normalizedTerms, queryTerms, questionType, relevantOnly, similarQuote } from './smart.ts';

export type ResultSort = 'relevance' | 'freshest' | 'sources';
export const exampleQueries = ['Urban tree cooling', 'Retrieval augmented generation', 'Heat pump efficiency'];

/** One card per canonical source URL; related passages stay behind its disclosure. */
export function groupEvidence(results: Evidence[]) {
  const unique: Evidence[] = [];
  for (const row of relevantOnly(sortEvidence(results, 'relevance'), row => row.relevanceScore)) {
    if (row.quote.trim() && !unique.some(other => similarQuote(other.quote, row.quote))) unique.push(row);
  }
  const groups = new Map<string, { source: Evidence; more: Evidence[] }>();
  for (const row of unique) {
    const url = new URL(row.url); url.hash = ''; url.hostname = url.hostname.replace(/^www\./, '');
    const key = url.href;
    const group = groups.get(key);
    if (group) group.more.push(row);
    else groups.set(key, { source: row, more: [] });
  }
  return [...groups.values()];
}

/** With a query, select concise, answer-bearing sentences from distinct sources. */
export function snipSummary(results: Evidence[], query?: string) {
  const rows = query === undefined ? sortEvidence(results, 'relevance').map(source => ({source, more: [] as Evidence[]})) : groupEvidence(results);
  return rows.filter(group => group.source.quote.trim()).slice(0, 3).map(({source: result, more}, index) => {
    let text = result.quote.split(/\r?\n/).find(line => line.trim())!;
    if (query !== undefined) {
      const terms = normalizedTerms(query);
      const sentences = [result, ...more].flatMap(row => [...new Intl.Segmenter('en', {granularity: 'sentence'}).segment(row.quote)].map(part => part.segment.trim()));
      text = sentences.map((sentence, i) => ({sentence, i, score: terms.filter(term => normalizedTerms(sentence).includes(term)).length + (answerSpan(sentence, query) ? 3 : 0) - (/\?|\b(?:aim to|insufficiently|not well understood|research questions|study|studies|modelling|parameterisation|grid sensitivity)\b/i.test(sentence) ? 4 : 0)})).sort((a,b) => b.score-a.score || a.i-b.i)[0]?.sentence ?? text;
    }
    return { text, url: result.url, title: result.title, citation: index + 1, ...(query !== undefined ? {answer: answerSpan(text, query)} : {}) };
  });
}

/** Relative ranking alone cannot establish strength; require topical coverage too. */
export function weakEvidence(results: Evidence[], query: string) {
  const groups = groupEvidence(results);
  const terms = normalizedTerms(query);
  if (!groups.length || !terms.length) return true;
  return !groups.some(({source, more}) => {
    return [source, ...more].some(row => {
      const words = normalizedTerms(row.quote);
      return terms.filter(term => words.includes(term)).length / terms.length >= 0.6 && (questionType(query) === 'topic' || answerSpan(row.quote, query) !== null);
    });
  });
}

export function betterQueries(query: string) {
  const topic = queryTerms(query).join(' ').slice(0, 180) || 'urban tree cooling';
  return [`What is ${topic}?`, `How does ${topic} work?`, `${topic} research findings`];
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
