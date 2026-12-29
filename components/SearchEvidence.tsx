'use client';
import { useState } from 'react';
import type { EvidencePack } from '../lib/types';
import { betterQueries, groupEvidence, snipSummary, weakEvidence } from '../lib/results';
import { ExportActions } from './ExportActions';

export function SearchEvidence({ pack, onQuery }: { pack: EvidencePack; onQuery: (query: string) => void }) {
  const [showAll, setShowAll] = useState(false);
  const groups = groupEvidence(pack.results);
  const weak = weakEvidence(pack.results, pack.query);
  const summary = snipSummary(pack.results, pack.query);
  const visible = showAll ? groups : groups.slice(0, 5);
  return <>
    <section className="snip-summary" aria-labelledby="snip-summary-title">
      <p className="eyebrow">The answer, with proof</p>
      <h1 id="snip-summary-title">Snip summary</h1>
      {weak ? <div className="weak-evidence"><h2>{groups.length ? 'The evidence is limited.' : 'No strong evidence found.'}</h2><p>These sources don’t clearly answer your question. Try naming the subject, a place, or a time period.</p></div> : <div className="summary-answer">{summary.map(line => <p key={line.citation}>{line.answer ? <>{line.text.slice(0, line.answer.start)}<mark>{line.text.slice(line.answer.start, line.answer.end)}</mark>{line.text.slice(line.answer.end)}</> : line.text} <a href={line.url} target="_blank" rel="noreferrer" aria-label={`Source ${line.citation}: ${line.title}`}>[{line.citation}]</a></p>)}</div>}
      <p className="summary-method small muted">{weak ? 'A word match alone is not enough to claim an answer.' : 'Exact source sentences · check the citations for context.'}</p>
      {weak && <div className="example-chips query-refinements" aria-label="Better query suggestions">{betterQueries(pack.query).map(query => <button key={query} onClick={() => onQuery(query)}>{query}</button>)}</div>}
    </section>
    <div className="token-summary"><p>{pack.usedTokens.toLocaleString()} tokens used · {pack.savedTokens.toLocaleString()} saved vs full pages</p><div className="token-track" role="meter" aria-label="Evidence tokens retained versus full pages" aria-valuemin={0} aria-valuemax={Math.max(1, pack.usedTokens + pack.savedTokens)} aria-valuenow={pack.usedTokens}><span style={{width:`${pack.usedTokens / Math.max(1, pack.usedTokens + pack.savedTokens) * 100}%`}}/></div></div>
    {groups.length > 0 && <section className="best-evidence" aria-labelledby="best-evidence-title"><div className="evidence-heading"><h2 id="best-evidence-title">Best evidence</h2><span className="small muted">{visible.length} of {groups.length} sources</span></div>
      {visible.map(({source, more}) => <article className="search-result" key={source.url}>
        <div className="source-heading"><a href={source.url} target="_blank" rel="noreferrer" title={source.title}>{new URL(source.url).hostname.replace(/^www\./, '')} ↗</a><time className="small muted" dateTime={source.publishedAt && Number.isFinite(Date.parse(source.publishedAt)) ? source.publishedAt : undefined}>{source.publishedAt && Number.isFinite(Date.parse(source.publishedAt)) ? new Date(source.publishedAt).toISOString().slice(0,10) : 'Date unknown'}</time></div>
        <blockquote>{source.quote}</blockquote>
        <div className="result-badges"><span className="badge">{source.freshness}</span>{source.injectionFlags.length > 0 && <span className="badge injection-badge">Injection filtered</span>}</div>
        {more.length > 0 && <details className="source-quotes"><summary>{more.length} more {more.length === 1 ? 'quote' : 'quotes'} from this source</summary>{more.map((row, i) => <blockquote key={i}>{row.quote}</blockquote>)}</details>}
      </article>)}
      {groups.length > 5 && <button type="button" className="show-evidence" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? 'Show less evidence' : `Show more evidence (${groups.length - 5})`}</button>}
    </section>}
    <details className="sources-checked"><summary>Sources checked · {new Set(pack.results.map(row => row.url)).size} with passages{pack.warnings.length ? ` · ${pack.warnings.length} retrieval notes` : ''}</summary><p>Passages below 35% of the top relevance score and near-identical quotes are omitted. Lexical relevance does not establish factual accuracy.</p>{pack.warnings.length > 0 && <ul>{pack.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>}</details>
    <details className="pack-tools"><summary>Export evidence</summary><ExportActions value={pack}/><pre>{JSON.stringify(pack, null, 2)}</pre></details>
  </>;
}
