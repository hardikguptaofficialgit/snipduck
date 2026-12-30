'use client';
import type { EvidencePack } from '../lib/types';
import { ExportActions } from './ExportActions';

export function SearchEvidence({ pack }: { pack: EvidencePack }) {
  return <>
    <div className="token-summary"><p>{pack.usedTokens.toLocaleString()} tokens used · {pack.savedTokens.toLocaleString()} saved vs full pages</p><div className="token-track" role="meter" aria-label="Evidence tokens retained versus full pages" aria-valuemin={0} aria-valuemax={Math.max(1, pack.usedTokens + pack.savedTokens)} aria-valuenow={pack.usedTokens}><span style={{width:`${pack.usedTokens / Math.max(1, pack.usedTokens + pack.savedTokens) * 100}%`}}/></div></div>
    {pack.results.map((source, index) => {
      const dated = source.publishedAt && Number.isFinite(Date.parse(source.publishedAt)) ? source.publishedAt : undefined;
      return <article className="search-result" key={`${source.url}-${index}`}>
        <blockquote>{source.quote}</blockquote>
        <h2><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></h2>
        <p className="source-domain muted small">{new URL(source.url).hostname.replace(/^www\./, '')}</p>
        <div className="result-metadata small muted"><time dateTime={dated}>{dated ? new Date(dated).toISOString().slice(0,10) : 'Date unknown'}</time><span>{source.tokens.toLocaleString()} tokens</span>{source.injectionFlags.length > 0 && <span className="badge injection-badge">Injection filtered</span>}</div>
      </article>;
    })}
    {pack.results.length === 0 && <div className="notice empty-state"><h2>No evidence found.</h2><p>Try another query, adjust the filters, or increase the token budget.</p></div>}
    {pack.warnings.length > 0 && <details className="retrieval-notes"><summary>Retrieval notes · {pack.warnings.length}</summary><ul>{pack.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></details>}
    <details className="pack-tools"><summary>Export evidence</summary><ExportActions value={pack}/><pre>{JSON.stringify(pack, null, 2)}</pre></details>
  </>;
}
