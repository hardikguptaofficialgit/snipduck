'use client';
import { useState } from 'react';
import { benchmarks } from '../lib/benchmarks';
import type { EvidencePack } from '../lib/types';
export function Benchmarks() {
  const [live, setLive] = useState<Record<string, EvidencePack>>({});
  const [busy, setBusy] = useState(''); const [error, setError] = useState('');
  async function run(query: string) {
    setBusy(query); setError('');
    try { const response = await fetch(`/api/search?${new URLSearchParams({q:query,budget:'800',fresh:'any'})}`, {signal:AbortSignal.timeout(35000)}); const pack = await response.json(); if (!response.ok) throw new Error(pack.error); setLive(rows=>({...rows,[query]:pack})); }
    catch (e) {setError(e instanceof Error ? e.message : 'Live retrieval failed.');} finally {setBusy('');}
  }
  return <><div className="benchmark-table"><table><caption>Recorded live web retrievals · 800 token budget</caption><thead><tr><th scope="col">Example query</th><th scope="col">Pack tokens</th><th scope="col">Full-page dump</th><th scope="col">Reduction</th><th scope="col">Try it</th></tr></thead><tbody>{benchmarks.map(row=><tr key={row.query}><th scope="row">{row.query}<div className="small muted">{row.recordedAt.slice(0,10)}</div></th><td>{row.usedTokens.toLocaleString()}</td><td>{row.fullTokens.toLocaleString()}</td><td>{Math.round((1-row.usedTokens/row.fullTokens)*1000)/10}%</td><td><button className="text-button" disabled={!!busy} onClick={()=>void run(row.query)}>{busy===row.query ? 'Running…' : 'Live run'}</button></td></tr>)}</tbody></table></div><p className="small muted">Counts estimate extracted passage text at one token per four characters; pack counts exclude JSON metadata. Full-page dump means all readable source text after extraction, not raw HTML. These three observations are examples, not a representative performance study. Live results may differ and can use the five-minute search cache.</p><p role="status">{error || (busy ? `Retrieving ${busy}…` : '')}</p>{Object.entries(live).map(([query,pack])=><article className="lab-panel" key={query}><h2>Live · {query}</h2><p>{pack.usedTokens.toLocaleString()} pack tokens / {(pack.usedTokens+pack.savedTokens).toLocaleString()} full-page tokens · {pack.results.length} passages</p>{!pack.results.length && <p>No evidence returned; this run cannot establish savings.</p>}{pack.warnings.length>0 && <details><summary>Retrieval notes</summary><ul>{pack.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></details>}<a href={`/?q=${encodeURIComponent(query)}`}>Open evidence ↗</a></article>)}</>;
}
