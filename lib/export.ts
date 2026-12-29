import type { EvidencePack, Verification } from './types.ts';
const inline = (text: string) => text.replace(/\s+/g, ' ').replace(/[\\`*_{}\[\]<>#!|]/g, '\\$&');
export function evidenceMarkdown(value: EvidencePack | Verification): string {
  const verification = 'evidence' in value ? value : null;
  const pack = verification ? verification.evidence : value as EvidencePack;
  const lines = ['# SnipDuck evidence pack', '', `Query: ${inline(pack.query)}`, '', `Tokens: ${pack.usedTokens} / ${pack.budgetTokens}; saved vs full pages: ${pack.savedTokens}.`, ''];
  if (verification) lines.push(`Verdict: ${verification.verdict} · lexical confidence ${Math.round(verification.confidence * 100)}%`, '', inline(verification.explanation), '');
  for (const [i, result] of pack.results.entries()) lines.push(`## ${i + 1}. ${inline(result.title)}`, '', `Source: <${result.url.replace(/>/g, '%3E')}>`, `Date: ${result.publishedAt ?? 'unknown'} · ${inline(result.freshness)} · ${result.tokens} tokens`, '', ...result.quote.split('\n').map(line => `> ${inline(line)}`), '');
  const warnings = verification ? verification.warnings : pack.warnings;
  if (warnings.length) lines.push('## Retrieval notes', '', ...warnings.map(w => `- ${inline(w)}`), '');
  return lines.join('\n');
}
export function evidenceJSON(value: EvidencePack | Verification): string { return JSON.stringify(value, null, 2) + '\n'; }
