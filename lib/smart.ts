import { keywords } from './text.ts';

export type QuestionType = 'what' | 'how' | 'when' | 'who' | 'compare' | 'topic';
export function questionType(query: string): QuestionType {
  if (/\b(compare|versus|vs\.?|difference(?:s)? between)\b/i.test(query)) return 'compare';
  if (/^\s*(when\b|how\s+(?:many|much|long|often)\b)/i.test(query)) return 'when';
  if (/^\s*how\b/i.test(query)) return 'how';
  if (/^\s*what\b/i.test(query)) return 'what';
  if (/^\s*who\b/i.test(query)) return 'who';
  return 'topic';
}
export function queryTerms(query: string) {
  return keywords(query).filter(word => !/^(?:many|much|long|often|compare|versus|vs|difference|differences|between|explain|please)$/.test(word));
}
/** Shared light inflection matching for ranking and the weak-evidence check. */
export function normalizedTerms(text: string) {
  return queryTerms(text).map(word => word.length > 5 && word.endsWith('ed') ? word.slice(0, -2) : word)
    .map(word => word.length > 4 && word.endsWith('ies') ? word.slice(0, -3) + 'y' : word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word)
    .map(word => /^cool(?:ing|ed)?$/.test(word) ? 'cool' : word);
}
const forms = {
  what: /\b(?:is|are|means|refers to|defined as)\s+[^.!?]+/i,
  how: /\b(?:first|then|next|finally|step\s*\d+|start by|begin by|by\s+\w+ing|through|via)\b[^.!?]*/i,
  when: /\b(?:\d+(?:[.,]\d+)*(?:\s*(?:%|percent|years?|months?|days?|hours?|minutes?|degrees?))?|January|February|March|April|May|June|July|August|September|October|November|December)\b[^.!?]*/i,
  who: /(?:\b(?:by|named|founded by|invented by)\s+)?\b\p{Lu}[\p{L}’'-]+(?:\s+\p{Lu}[\p{L}’'-]+)+/u,
  compare: /\b(?:whereas|while|unlike|compared (?:to|with)|more than|less than|differs? from|but)\b[^.!?]*/i,
};
function answerPattern(query: string, kind: Exclude<QuestionType, 'topic'>) {
  if (kind === 'when' && /^\s*when\b/i.test(query)) return /\b(?:\d{4}|January|February|March|April|May|June|July|August|September|October|November|December)\b[^.!?]*/i;
  return forms[kind];
}
/** A small structural boost, applied only after topical lexical matching. */
export function answerBoost(query: string, quote: string) {
  const kind = questionType(query);
  return kind !== 'topic' && answerPattern(query, kind).test(quote) ? 1.45 : 1;
}

export type AnswerSpan = { start: number; end: number };
/** Offsets always refer to an exact substring, never generated answer text. */
export function answerSpan(text: string, query: string): AnswerSpan | null {
  const kind = questionType(query);
  if (kind === 'topic') return null;
  const sentences = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)];
  const candidates = sentences.map(sentence => {
    const words = normalizedTerms(sentence.segment);
    const overlap = normalizedTerms(query).filter(term => words.includes(term)).length;
    const match = sentence.segment.match(answerPattern(query, kind));
    return { sentence, overlap, match };
  }).filter(row => row.match && row.overlap > 0).sort((a, b) => b.overlap - a.overlap);
  const best = candidates[0];
  if (!best?.match) return null;
  let start = best.match.index!;
  let end = start + best.match[0].length;
  // A definition's predicate is the answer, rather than its copula.
  if (kind === 'what') start += best.match[0].match(/^(?:is|are|means|refers to|defined as)\s+/i)![0].length;
  if (kind === 'who') start += best.match[0].match(/^(?:(?:by|named|founded by|invented by)\s+)/)?.[0].length ?? 0;
  // Dates and quantities should highlight the value, not the rest of the sentence.
  if (kind === 'when') {
    const value = best.match[0].match(/^(?:\d+(?:[.,]\d+)*(?:\s*(?:%|percent|years?|months?|days?|hours?|minutes?|degrees?))?|(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+\d{1,2},?)?(?:\s+\d{4})?)/i);
    end = best.match.index! + (value?.[0].length ?? best.match[0].length);
  }
  return { start: best.sentence.index + start, end: best.sentence.index + end };
}

export const RELEVANCE_RATIO = 0.35;
export function relevantOnly<T>(rows: T[], score: (row: T) => number): T[] {
  const top = Math.max(0, ...rows.map(score).filter(Number.isFinite));
  return rows.filter(row => Number.isFinite(score(row)) && score(row) > 0 && score(row) >= top * RELEVANCE_RATIO);
}

export function similarQuote(a: string, b: string): boolean {
  const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (/\b(?:not|never|no)\b/i.test(a) !== /\b(?:not|never|no)\b/i.test(b)) return false;
  if (JSON.stringify(a.match(/\b\d+(?:\.\d+)?\b/g)) !== JSON.stringify(b.match(/\b\d+(?:\.\d+)?\b/g))) return false;
  const x = normalize(a), y = normalize(b);
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const grams = (s: string) => { const words = s.split(' '); return new Set(words.slice(0, -2).map((_, i) => words.slice(i, i + 3).join(' '))); };
  const left = grams(x), right = grams(y);
  return [...left].filter(word => right.has(word)).length / Math.max(1, Math.min(left.size, right.size)) >= 0.75;
}
