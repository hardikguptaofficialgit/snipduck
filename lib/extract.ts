import { stripInjections } from './injection.ts';
import { attribute, plainText, tokens } from './text.ts';
import type { Source } from './types.ts';
export function publishedDate(html: string): string | null {
  const candidates: string[] = [];
  for(const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const name = attribute(m[0],'property') ?? attribute(m[0],'name') ?? attribute(m[0],'itemprop');
    if(name && /^(?:article:published_time|datePublished|date|pubdate|publishdate|date\.issued|dc\.date(?:\.issued)?)$/i.test(name)) { const value = attribute(m[0],'content'); if(value) candidates.push(value); }
  }
  for(const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const walk = (node: unknown): void => { if(!node || typeof node !== 'object') return; if(Array.isArray(node)) { node.forEach(walk); return; } for(const [key,value] of Object.entries(node)) { if(key === 'datePublished' && typeof value === 'string') candidates.push(value); else if(typeof value === 'object') walk(value); } }; walk(JSON.parse(m[1])); } catch { /* malformed metadata is optional */ }
  }
  for(const m of html.matchAll(/<time\b[^>]*>/gi)) { const value=attribute(m[0],'datetime'); if(value) candidates.push(value); }
  for(const value of candidates) { const date = new Date(value); if(!Number.isNaN(date.getTime()) && /\d{4}/.test(value)) return date.toISOString(); }
  return null;
}
export function freshness(date: string | null, now = Date.now()): string {
  if(!date) return 'unknown';
  const days = (now - new Date(date).getTime()) / 86400000;
  if(days < -1) return 'future-dated';
  return days <= 30 ? 'recent' : days <= 365 ? 'this-year' : 'older';
}
export function extractPage(html: string, url: string, fallbackTitle = ''): Source {
  const publishedAt = publishedDate(html);
  const cleaned = stripInjections(html);
  const title = plainText(cleaned.html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? fallbackTitle) || new URL(url).hostname;
  let body = cleaned.html.replace(/<(head|nav|footer|header|form|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const main = body.match(/<(main|article)\b[^>]*>([\s\S]*?)<\/\1\s*>/i);
  if(main) body = main[2];
  body = body.replace(/<(li|p)\b[^>]*>\s*(?:<a\b[^>]*>(?:(?!<\/?a\b)[\s\S])*?<\/a>\s*)+<\/\1\s*>/gi,'\n');
  body = body.replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]\s*>/gi,'\n');
  body = body.replace(/<\/(?:td|th)\s*>\s*<(?:td|th)\b[^>]*>/gi,' | ').replace(/<\/?(?:p|div|h[1-6]|tr|li|section|br|blockquote|ul|ol|table)\b[^>]*>/gi,'\n');
  const text = plainText(body).split(/\n(?:References|Further reading|External links|Bibliography)\s*\n/i)[0].trim();
  return {title,url,text,publishedAt,freshness:freshness(publishedAt),injectionFlags:cleaned.flags,fullTokens:tokens(plainText(html))};
}
