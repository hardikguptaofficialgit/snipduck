import type { Verification } from './types.ts';
export type SearchEntry = { q: string; budget: number; fresh: 'any' | 'recent'; site: string };
export function readHistory<T>(key: string): T[] {
  try { const value = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.slice(0, 6) : []; } catch { return []; }
}
export function saveHistory<T>(key: string, rows: T[]) { try { localStorage.setItem(key, JSON.stringify(rows.slice(0, 6))); } catch { /* Storage can be unavailable or full. */ } }
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');
function publicLink(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}
// Shared snapshots and local history are untrusted input; validate before rendering.
export function isVerification(value: unknown): value is Verification {
  if (!value || typeof value !== 'object') return false;
  const v = value as Verification;
  if (typeof v.claim !== 'string' || !['supported','unsupported','contradicted'].includes(v.verdict) || typeof v.confidence !== 'number' || v.confidence < 0 || v.confidence > 1 || !Number.isFinite(v.confidence) || typeof v.explanation !== 'string') return false;
  if (v.quote !== null && typeof v.quote !== 'string') return false;
  if (v.source !== null && (!v.source || typeof v.source.title !== 'string' || !publicLink(v.source.url))) return false;
  const pack = v.evidence;
  if (!pack || typeof pack.query !== 'string' || ![pack.usedTokens,pack.savedTokens,pack.budgetTokens].every(n => Number.isFinite(n) && n >= 0) || !strings(pack.warnings) || !strings(v.warnings) || !Array.isArray(pack.results)) return false;
  return pack.results.every(r => r && typeof r.title === 'string' && Number.isFinite(r.relevanceScore) && publicLink(r.url) && typeof r.quote === 'string' && typeof r.freshness === 'string' && Number.isFinite(r.tokens) && r.tokens >= 0 && (r.publishedAt === null || (typeof r.publishedAt === 'string' && Number.isFinite(Date.parse(r.publishedAt)))) && Array.isArray(r.injectionFlags) && r.injectionFlags.every(f => f && ['hidden','instruction'].includes(f.type) && Number.isFinite(f.count) && strings(f.examples)));
}
