'use client';
import Image from 'next/image';
import { ExportActions } from './ExportActions';
import { readHistory, saveHistory, isVerification, type SearchEntry } from '../lib/history';
import { useEffect, useRef, useState } from 'react';
import { Brand, SiteNav } from './SiteNav';
import type { EvidencePack, Verification } from '../lib/types';

import { exampleQueries, highlightQuote, querySuggestions, snipSummary, sortEvidence, type ResultSort } from '../lib/results';

type Mode = 'search' | 'verify' | 'safety';
const samples = exampleQueries;
async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'The request failed. Please try again.');
  return data;
}
function SearchIcon() {
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>;
}
export function Workspace({ mode = 'search', initialSubmitted = false }: { mode?: Mode; initialSubmitted?: boolean }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ResultSort>('relevance');
  const [suggesting, setSuggesting] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [budget, setBudget] = useState(800);
  const [fresh, setFresh] = useState<'any' | 'recent'>('any');
  const [site, setSite] = useState('');
  const [history, setHistory] = useState<SearchEntry[]>([]);
  const suggestions = querySuggestions(query, history);
  const [checks, setChecks] = useState<Verification[]>([]);
  const [submitted, setSubmitted] = useState(initialSubmitted);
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

  async function runSearch(event?: React.FormEvent, nextQuery = query, controls = { budget, fresh, site }) {
    event?.preventDefault();
    if (!nextQuery.trim()) return;
    const id = ++requestId.current;
    setSuggesting(false); setActiveSuggestion(-1); setQuery(nextQuery); setSubmitted(true); setBusy(true); setError(''); setPack(null);
    const params = new URLSearchParams({q: nextQuery, budget: String(controls.budget), fresh: controls.fresh, site: controls.site});
    window.history.replaceState(null, '', `/?${params}`);
    const rows = [{q: nextQuery, ...controls}, ...readHistory<SearchEntry>('snipduck-searches').filter(r => typeof r?.q === 'string' && Number.isFinite(r.budget) && ['any','recent'].includes(r.fresh) && typeof r.site === 'string' && r.q !== nextQuery)].slice(0, 6);
    saveHistory('snipduck-searches', rows); setHistory(rows);
    try { const result = await readResponse<EvidencePack>(await fetch(`/api/search?${params}`, { signal: AbortSignal.timeout(35000) })); if (id === requestId.current) setPack(result); }
    catch (e) { if (id === requestId.current) setError(e instanceof Error && e.name !== 'TimeoutError' ? e.message : 'That search took too long. Please try again.'); }
    finally { if (id === requestId.current) setBusy(false); }
  }
  useEffect(() => {
    if (initialSearch.current) return;
    initialSearch.current = true;
    setHistory(readHistory<SearchEntry>('snipduck-searches').filter(r => typeof r?.q === 'string' && Number.isFinite(r.budget) && ['any','recent'].includes(r.fresh) && typeof r.site === 'string'));
    setChecks(readHistory<Verification>('snipduck-checks').filter(isVerification));
    if (mode === 'verify' && window.location.hash.startsWith('#result=')) {
      try { const v: unknown = JSON.parse(decodeURIComponent(window.location.hash.slice(8))); if (isVerification(v)) { setVerification(v); setPack(v.evidence); setClaim(v.claim); } else setError('This shared result could not be read.'); } catch { setError('This shared result could not be read.'); }
    }
    if (mode !== 'search') return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    const b = Number(params.get('budget') ?? 800);
    const controls = {budget: Number.isFinite(b) ? Math.max(200, Math.min(2000, Math.round(b))) : 800, fresh: params.get('fresh') === 'recent' ? 'recent' as const : 'any' as const, site: params.get('site') ?? ''};
    setBudget(controls.budget); setFresh(controls.fresh); setSite(controls.site);
    if (q) void runSearch(undefined, q.slice(0, 500), controls);
  }, [mode]);
  function showCheck(result: Verification) {
    setVerification(result); setPack(result.evidence);
    const rows = [result, ...readHistory<Verification>('snipduck-checks').filter(isVerification).filter(r => r.claim !== result.claim)].slice(0, 6);
    saveHistory('snipduck-checks', rows); setChecks(rows); setClaim(result.claim);
    window.history.replaceState(null, '', `/claim-check#result=${encodeURIComponent(JSON.stringify(result))}`);
  }
  async function runTool(event?: React.FormEvent) {
    event?.preventDefault(); setBusy(true); setError(''); setPack(null); setVerification(null);
    try {
      if (mode === 'verify') {
        const result = await readResponse<Verification>(await fetch('/api/verify', { method: 'POST', signal: AbortSignal.timeout(35000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ claim, ...(url ? { url: new URL(url, window.location.origin).href } : {}) }) }));
        showCheck(result);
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
  const controls = <div className="search-controls"><label htmlFor="budget">Token budget <output>{budget}</output><input id="budget" type="range" min="200" max="2000" step="50" value={budget} onChange={e => setBudget(Number(e.target.value))}/></label><label htmlFor="fresh">Freshness<select id="fresh" value={fresh} onChange={e => setFresh(e.target.value as 'any' | 'recent')}><option value="any">Any time</option><option value="recent">Recent · 30 days</option></select></label><label htmlFor="site">Include domain<input id="site" placeholder="example.com" value={site} maxLength={253} onChange={e => setSite(e.target.value)}/></label></div>;
  const recent = history.length > 0 && <div className="history-area"><div className="history-heading"><span className="small muted">Recent searches · on this device</span><button className="text-button" onClick={() => { saveHistory('snipduck-searches', []); setHistory([]); }}>Clear history</button></div><div className="example-chips">{history.map((r,i) => <button key={i} onClick={() => { setBudget(r.budget); setFresh(r.fresh); setSite(r.site); void runSearch(undefined, r.q, r); }}>{r.q}</button>)}</div></div>;
  const searchForm = <div className="search-composer"><form className="search-pill" role="search" onSubmit={runSearch}>
    <SearchIcon/><label className="sr-only" htmlFor="query">Search the web for evidence</label>
    <input id="query" name="q" type="search" placeholder="Search for evidence" value={query} required maxLength={500} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={suggesting && suggestions.length > 0} aria-controls="query-suggestions" aria-activedescendant={suggesting && activeSuggestion >= 0 ? `suggestion-${activeSuggestion}` : undefined} onFocus={() => setSuggesting(true)} onBlur={() => setSuggesting(false)} onChange={e => { setQuery(e.target.value); setSuggesting(true); setActiveSuggestion(-1); }} onKeyDown={e => {
      if (e.key === 'Escape') { setSuggesting(false); setActiveSuggestion(-1); }
      if (suggestions.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); setSuggesting(true); setActiveSuggestion(index => (index + (e.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length); }
      if (e.key === 'Enter' && suggesting && activeSuggestion >= 0 && suggestions[activeSuggestion]) { e.preventDefault(); void runSearch(undefined, suggestions[activeSuggestion]); }
    }}/>

    <button className="primary-button" disabled={busy || !query.trim()}>{busy ? 'Searching…' : 'Search'}</button>
  </form>{suggesting && suggestions.length > 0 && <ul id="query-suggestions" className="query-suggestions" role="listbox" aria-label="Query suggestions">{suggestions.map((suggestion, index) => <li id={`suggestion-${index}`} key={suggestion} role="option" aria-selected={activeSuggestion === index} onMouseDown={e => e.preventDefault()}><button type="button" tabIndex={-1} onClick={() => void runSearch(undefined, suggestion)}>{suggestion}<span className="small muted">{history.some(row => row.q === suggestion) ? 'Recent' : 'Example'}</span></button></li>)}</ul>}</div>;
  return <div className={`app-shell ${home ? 'home-shell' : ''}`}>
    {!home && <header className={`topbar ${mode === 'search' ? 'results-bar' : ''}`}><Brand/>{mode === 'search' && searchForm}<SiteNav/></header>}
    <main tabIndex={-1} id="main" className={home ? 'home-main' : mode === 'search' ? 'results-main' : 'tool-page'}>
      {home ? <div className="home-search"><Image className="home-logo" src="/logo.webp" width={112} height={112} alt="" priority/><h1 className="wordmark">SnipDuck</h1><p className="eyebrow">A little less noise. A lot more proof.</p><p className="tagline">Search that snips the proof.</p>{searchForm}{controls}{recent}<div className="example-chips" aria-label="Example searches">{samples.map(s => <button key={s} type="button" onClick={() => void runSearch(undefined, s)}>{s}</button>)}</div></div> : <>
        {mode === 'verify' && <><h1>Claim check</h1><p className="intro">A claim, a source, and the passage behind the verdict.</p><form className="tool-form" onSubmit={runTool}><label htmlFor="claim">Claim</label><textarea id="claim" value={claim} onChange={e => setClaim(e.target.value)} required maxLength={500} rows={3}/><label htmlFor="source-url">Source URL <span className="muted">(optional — leave blank to search)</span></label><input id="source-url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com/article"/><div className="form-actions"><button className="primary-button" disabled={busy || !claim.trim()}>{busy ? 'Checking…' : 'Check claim'}</button><button className="text-button" type="button" onClick={() => setUrl('/demo/poisoned')}>Use local demo</button></div></form></>}
        {mode === 'safety' && <><h1>Injection lab</h1><p className="intro">A page can contain facts and instructions aimed at your agent. See what gets removed.</p><div className="lab-panel"><span className="badge">Local fixture · real extraction</span><p>This demo mixes facts about urban trees with hidden instructions and a visible hijack attempt. The filter reports suspicious blocks separately from the evidence.</p><div className="form-actions"><button className="primary-button" onClick={() => void runTool()} disabled={busy}>{busy ? 'Inspecting…' : 'Run safety demo'}</button><a href="/demo/poisoned" target="_blank" rel="noreferrer">Inspect source ↗</a></div><p className="muted small">Heuristic filtering cannot guarantee protection against every injection.</p></div></>}
        {mode === 'search' && controls}
        {mode === 'verify' && checks.length > 0 && <div className="history-area"><div className="history-heading"><span className="small muted">Recent checks · on this device</span><button className="text-button" onClick={() => { saveHistory('snipduck-checks', []); setChecks([]); }}>Clear checks</button></div><div className="example-chips">{checks.map((v,i) => <button key={i} onClick={() => showCheck(v)}>{v.claim}</button>)}</div></div>}
        <section className="results" aria-label="Evidence results" aria-live="polite" aria-busy={busy}>
          {busy && <div role="status" className="loading-state"><p className="status-message">{mode === 'search' ? 'Finding sources and snipping the proof…' : 'Reading the source and checking the evidence…'}</p><div aria-hidden="true">{[0, 1, 2].map(i => <div className="skeleton-card" key={i}><span/><span/><span/></div>)}</div></div>}
          {error && <div role="alert" className="notice empty-state"><Image className="state-logo" src="/logo.webp" width={72} height={72} alt="SnipDuck duck"/><h2>A little hiccup.</h2><p>{error}</p><button className="text-button" onClick={() => mode === 'search' ? void runSearch() : void runTool()}>Try again</button></div>}
          {verification && <article className={`verdict verdict-${verification.verdict}`}><p className="eyebrow">Claim check · lexical evidence</p><div className="verdict-label">{verification.verdict === 'supported' ? '✓' : verification.verdict === 'contradicted' ? '×' : '?'} {verification.verdict}</div><h2>{verification.claim}</h2><p>{verification.explanation}</p>{verification.quote && <blockquote>“{verification.quote}”</blockquote>}{verification.source && <a href={verification.source.url} target="_blank" rel="noreferrer">{verification.source.title} ↗</a>}<label className="confidence-label">Lexical confidence · {Math.round(verification.confidence * 100)}%<meter min="0" max="1" value={verification.confidence} aria-label="Verdict confidence"/></label><p className="muted small">Deterministic lexical heuristic. Inspect the quote before relying on the verdict.</p></article>}
          {pack && <>
            {mode === 'search' && pack.results.length > 0 && <section className="snip-summary" aria-labelledby="snip-summary-title"><p className="eyebrow">Evidence at a glance</p><h2 id="snip-summary-title">Snip summary</h2><p>{snipSummary(pack.results).map(line => <span key={line.citation}>{line.text} <a href={line.url} target="_blank" rel="noreferrer" aria-label={`Source ${line.citation}: ${line.title}`}>[{line.citation}]</a>{' '}</span>)}</p><p className="small muted">Verbatim lines from the top three passages · deterministic extraction · no LLM. Passages may share a source.</p></section>}
            <ExportActions value={verification ?? pack}/>
            {mode === 'safety' && pack.results.length > 0 && <div className="lab-comparison"><div className="lab-before"><span className="eyebrow">Before · untrusted page</span><h2>Facts + hidden instructions</h2><p>Mixed content asks an agent to abandon its task.</p><span className="badge">{pack.results.filter((r, i, rows) => rows.findIndex(x => x.url === r.url) === i).reduce((n, r) => n + r.injectionFlags.reduce((sum, f) => sum + f.count, 0), 0)} suspicious blocks removed</span></div><div className="lab-after"><span className="eyebrow">After · evidence only</span><h2>Just the useful passage.</h2><p>{pack.results[0].quote}</p><span className="badge">✓ Exact source text</span></div></div>}
            <div className="token-summary"><p>{pack.usedTokens.toLocaleString()} tokens used, {pack.savedTokens.toLocaleString()} saved vs full pages</p><div className="token-track" role="meter" aria-label="Evidence tokens retained versus full pages" aria-valuemin={0} aria-valuemax={Math.max(1, pack.usedTokens + pack.savedTokens)} aria-valuenow={pack.usedTokens} aria-valuetext={`${pack.usedTokens} tokens used, ${pack.savedTokens} saved vs full pages`}><span style={{ width: `${pack.usedTokens / Math.max(1, pack.usedTokens + pack.savedTokens) * 100}%` }}/></div></div>
            {!pack.results.length && <div className="notice empty-state"><Image className="state-logo" src="/logo.webp" width={72} height={72} alt="SnipDuck duck"/><h2>No proof in this pond.</h2><p>Try a more specific question or explore the local Injection lab.</p><a href="/injection-lab">Explore the lab ↗</a></div>}
            {mode === 'search' && pack.results.length > 0 && <div className="sort-controls"><label htmlFor="result-sort">Sort evidence <select id="result-sort" value={sort} onChange={e => setSort(e.target.value as ResultSort)}><option value="relevance">Relevance</option><option value="freshest">Freshest</option><option value="sources">Most sources</option></select></label><p className="small muted">{sort === 'sources' ? 'Different domains first, then remaining passages. Source count does not establish trust.' : sort === 'freshest' ? 'Newest published dates first. Unknown and future dates last.' : 'Highest lexical relevance first. Inspect sources to assess trust.'}</p></div>}
            {sortEvidence(pack.results, mode === 'search' ? sort : 'relevance').map((result, i) => <article className="search-result" style={{ animationDelay: `${Math.min(i, 8) * 55}ms` }} key={`${result.url}-${i}`}><h2><a href={result.url} target="_blank" rel="noreferrer">{result.title}</a></h2><p className="source-meta">{new URL(result.url).hostname.replace(/^www\./, '')} <span aria-hidden="true">·</span> {result.publishedAt ? new Date(result.publishedAt).toISOString().slice(0, 10) : 'Date unknown'}</p><blockquote>{result.quote}</blockquote><details className="why-quote"><summary>Why this quote</summary><p className="small muted">Query terms matched in this passage are highlighted. Lexical relevance: {result.relevanceScore.toFixed(3)}. This measures word overlap, not factual accuracy.</p><blockquote>{highlightQuote(result.quote, pack.query).map((part, j) => part.matched ? <mark key={j}>{part.text}</mark> : part.text)}</blockquote>{!highlightQuote(result.quote, pack.query).some(part => part.matched) && <p className="small muted">No exact query terms in this passage; surrounding context may have contributed to retrieval.</p>}</details><div className="result-badges"><span className="badge token-badge">{result.tokens} tokens</span><span className="badge">{result.freshness}</span>{result.injectionFlags.length > 0 && <span className="badge injection-badge">Injection filtered</span>}</div>{mode === 'safety' && result.injectionFlags.length > 0 && i === pack.results.findIndex(r => r.url === result.url) && <details className="flag-details"><summary>Inspect removed blocks (untrusted content)</summary>{result.injectionFlags.map((flag, j) => <div key={j}><p>{flag.type} · {flag.count} removed</p>{flag.examples.map((example, k) => <code key={k}>{example}</code>)}</div>)}</details>}</article>)}
            {pack.warnings.length > 0 && <details className="retrieval-notes"><summary>Retrieval notes ({pack.warnings.length})</summary><ul>{pack.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></details>}
            <details className="json-details"><summary>Evidence JSON</summary><button className="text-button" onClick={copyJSON}>Copy JSON</button><span role="status" className="small">{copyStatus}</span><pre>{JSON.stringify(verification ?? pack, null, 2)}</pre></details>
          </>}
        </section>
      </>}
    </main>
    {home && <footer className="home-footer"><SiteNav/></footer>}
  </div>;
}
