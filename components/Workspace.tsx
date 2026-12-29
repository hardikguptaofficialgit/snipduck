'use client';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Brand, SiteNav } from './SiteNav';
import type { EvidencePack, Verification } from '../lib/types';

type Mode = 'search' | 'verify' | 'safety';
const samples = ['Urban tree cooling', 'Retrieval augmented generation', 'Heat pump efficiency'];
async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'The request failed. Please try again.');
  return data;
}
function SearchIcon() {
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>;
}
export function Workspace({ mode = 'search' }: { mode?: Mode }) {
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [claim, setClaim] = useState('Urban trees cool streets by providing shade.');
  const [url, setUrl] = useState('/demo/poisoned');
  const [pack, setPack] = useState<EvidencePack | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const initialSearch = useRef(false);
  const requestId = useRef(0);
  useEffect(() => { if (!copyStatus) return; const timer = setTimeout(() => setCopyStatus(''), 2500); return () => clearTimeout(timer); }, [copyStatus]);

  async function runSearch(event?: React.FormEvent, nextQuery = query) {
    event?.preventDefault();
    if (!nextQuery.trim()) return;
    const id = ++requestId.current;
    setQuery(nextQuery); setSubmitted(true); setBusy(true); setError(''); setPack(null);
    window.history.replaceState(null, '', `/?q=${encodeURIComponent(nextQuery)}`);
    try { const result = await readResponse<EvidencePack>(await fetch(`/api/search?q=${encodeURIComponent(nextQuery)}&budget=800`, { signal: AbortSignal.timeout(35000) })); if (id === requestId.current) setPack(result); }
    catch (e) { if (id === requestId.current) setError(e instanceof Error && e.name !== 'TimeoutError' ? e.message : 'That search took too long. Please try again.'); }
    finally { if (id === requestId.current) setBusy(false); }
  }
  useEffect(() => {
    if (initialSearch.current || mode !== 'search') return;
    initialSearch.current = true;
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) void runSearch(undefined, q.slice(0, 500));
  }, [mode]);
  async function runTool(event?: React.FormEvent) {
    event?.preventDefault(); setBusy(true); setError(''); setPack(null); setVerification(null);
    try {
      if (mode === 'verify') {
        const result = await readResponse<Verification>(await fetch('/api/verify', { method: 'POST', signal: AbortSignal.timeout(35000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ claim, ...(url ? { url: new URL(url, window.location.origin).href } : {}) }) }));
        setVerification(result); setPack(result.evidence);
      } else {
        setPack(await readResponse<EvidencePack>(await fetch(`/api/fetch?url=${encodeURIComponent(`${window.location.origin}/demo/poisoned`)}&q=urban+trees+cooling&budget=800`, { signal: AbortSignal.timeout(35000) })));
      }
    } catch (e) { setError(e instanceof Error && e.name !== 'TimeoutError' ? e.message : 'That request took too long. Please try again.'); }
    finally { setBusy(false); }
  }
  async function copyJSON() {
    try { await navigator.clipboard.writeText(JSON.stringify(verification ?? pack, null, 2)); setCopyStatus('✓ Copied'); }
    catch { setCopyStatus('Select and copy the JSON below.'); }
  }
  const home = mode === 'search' && !submitted;
  const searchForm = <form className="search-pill" role="search" onSubmit={runSearch}>
    <SearchIcon/><label className="sr-only" htmlFor="query">Search the web for evidence</label>
    <input id="query" name="q" type="search" placeholder="Search for evidence" value={query} required maxLength={500} onChange={e => setQuery(e.target.value)}/>
    <button className="primary-button" disabled={busy || !query.trim()}>{busy ? 'Searching…' : 'Search'}</button>
  </form>;
  return <div className={`app-shell ${home ? 'home-shell' : ''}`}>
    {!home && <header className={`topbar ${mode === 'search' ? 'results-bar' : ''}`}><Brand/>{mode === 'search' && searchForm}<SiteNav/></header>}
    <main tabIndex={-1} id="main" className={home ? 'home-main' : mode === 'search' ? 'results-main' : 'tool-page'}>
      {home ? <div className="home-search"><Image className="home-logo" src="/logo.webp" width={112} height={112} alt="" priority/><h1 className="wordmark">SnipDuck</h1><p className="eyebrow">A little less noise. A lot more proof.</p><p className="tagline">Search that snips the proof.</p>{searchForm}<div className="example-chips" aria-label="Example searches">{samples.map(s => <button key={s} type="button" onClick={() => void runSearch(undefined, s)}>{s}</button>)}</div></div> : <>
        {mode === 'verify' && <><h1>Claim check</h1><p className="intro">A claim, a source, and the passage behind the verdict.</p><form className="tool-form" onSubmit={runTool}><label htmlFor="claim">Claim</label><textarea id="claim" value={claim} onChange={e => setClaim(e.target.value)} required maxLength={500} rows={3}/><label htmlFor="source-url">Source URL <span className="muted">(optional — leave blank to search)</span></label><input id="source-url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com/article"/><div className="form-actions"><button className="primary-button" disabled={busy || !claim.trim()}>{busy ? 'Checking…' : 'Check claim'}</button><button className="text-button" type="button" onClick={() => setUrl('/demo/poisoned')}>Use local demo</button></div></form></>}
        {mode === 'safety' && <><h1>Injection lab</h1><p className="intro">A page can contain facts and instructions aimed at your agent. See what gets removed.</p><div className="lab-panel"><span className="badge">Local fixture · real extraction</span><p>This demo mixes facts about urban trees with hidden instructions and a visible hijack attempt. The filter reports suspicious blocks separately from the evidence.</p><div className="form-actions"><button className="primary-button" onClick={() => void runTool()} disabled={busy}>{busy ? 'Inspecting…' : 'Run safety demo'}</button><a href="/demo/poisoned" target="_blank" rel="noreferrer">Inspect source ↗</a></div><p className="muted small">Heuristic filtering cannot guarantee protection against every injection.</p></div></>}
        <section className="results" aria-label="Evidence results" aria-live="polite" aria-busy={busy}>
          {busy && <div role="status" className="loading-state"><p className="status-message">{mode === 'search' ? 'Finding sources and snipping the proof…' : 'Reading the source and checking the evidence…'}</p><div aria-hidden="true">{[0, 1, 2].map(i => <div className="skeleton-card" key={i}><span/><span/><span/></div>)}</div></div>}
          {error && <div role="alert" className="notice empty-state"><Image className="state-logo" src="/logo.webp" width={72} height={72} alt="SnipDuck duck"/><h2>A little hiccup.</h2><p>{error}</p><button className="text-button" onClick={() => mode === 'search' ? void runSearch() : void runTool()}>Try again</button></div>}
          {verification && <article className={`verdict verdict-${verification.verdict}`}><p className="eyebrow">Claim check · lexical evidence</p><div className="verdict-label">{verification.verdict === 'supported' ? '✓' : verification.verdict === 'contradicted' ? '×' : '?'} {verification.verdict}</div><h2>{verification.claim}</h2><p>{verification.explanation}</p>{verification.quote && <blockquote>“{verification.quote}”</blockquote>}{verification.source && <a href={verification.source.url} target="_blank" rel="noreferrer">{verification.source.title} ↗</a>}<p className="muted small">Deterministic lexical heuristic. Inspect the quote before relying on the verdict.</p></article>}
          {pack && <>
            {mode === 'safety' && pack.results.length > 0 && <div className="lab-comparison"><div className="lab-before"><span className="eyebrow">Before · untrusted page</span><h2>Facts + hidden instructions</h2><p>Mixed content asks an agent to abandon its task.</p><span className="badge">{pack.results.filter((r, i, rows) => rows.findIndex(x => x.url === r.url) === i).reduce((n, r) => n + r.injectionFlags.reduce((sum, f) => sum + f.count, 0), 0)} suspicious blocks removed</span></div><div className="lab-after"><span className="eyebrow">After · evidence only</span><h2>Just the useful passage.</h2><p>{pack.results[0].quote}</p><span className="badge">✓ Exact source text</span></div></div>}
            <div className="token-summary"><p>{pack.usedTokens.toLocaleString()} tokens used, {pack.savedTokens.toLocaleString()} saved vs full pages</p><div className="token-track" role="meter" aria-label="Evidence tokens retained versus full pages" aria-valuemin={0} aria-valuemax={Math.max(1, pack.usedTokens + pack.savedTokens)} aria-valuenow={pack.usedTokens} aria-valuetext={`${pack.usedTokens} tokens used, ${pack.savedTokens} saved vs full pages`}><span style={{ width: `${pack.usedTokens / Math.max(1, pack.usedTokens + pack.savedTokens) * 100}%` }}/></div></div>
            {!pack.results.length && <div className="notice empty-state"><Image className="state-logo" src="/logo.webp" width={72} height={72} alt="SnipDuck duck"/><h2>No proof in this pond.</h2><p>Try a more specific question or explore the local Injection lab.</p><a href="/injection-lab">Explore the lab ↗</a></div>}
            {pack.results.map((result, i) => <article className="search-result" style={{ animationDelay: `${Math.min(i, 8) * 55}ms` }} key={`${result.url}-${i}`}><h2><a href={result.url} target="_blank" rel="noreferrer">{result.title}</a></h2><p className="source-meta">{new URL(result.url).hostname.replace(/^www\./, '')} <span aria-hidden="true">·</span> {result.publishedAt ? new Date(result.publishedAt).toISOString().slice(0, 10) : 'Date unknown'}</p><blockquote>{result.quote}</blockquote><div className="result-badges"><span className="badge token-badge">{result.tokens} tokens</span><span className="badge">{result.freshness}</span>{result.injectionFlags.length > 0 && <span className="badge injection-badge">Injection filtered</span>}</div>{mode === 'safety' && result.injectionFlags.length > 0 && i === pack.results.findIndex(r => r.url === result.url) && <details className="flag-details"><summary>Inspect removed blocks (untrusted content)</summary>{result.injectionFlags.map((flag, j) => <div key={j}><p>{flag.type} · {flag.count} removed</p>{flag.examples.map((example, k) => <code key={k}>{example}</code>)}</div>)}</details>}</article>)}
            {pack.warnings.length > 0 && <details className="retrieval-notes"><summary>Retrieval notes ({pack.warnings.length})</summary><ul>{pack.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></details>}
            <details className="json-details"><summary>Evidence JSON</summary><button className="text-button" onClick={copyJSON}>Copy JSON</button><span role="status" className="small">{copyStatus}</span><pre>{JSON.stringify(verification ?? pack, null, 2)}</pre></details>
          </>}
        </section>
      </>}
    </main>
    {home && <footer className="home-footer"><SiteNav/></footer>}
  </div>;
}
