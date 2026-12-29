'use client';
import { useState } from 'react';
export function AgentPlayground() {
  const [query, setQuery] = useState('urban trees cooling');
  const [json, setJSON] = useState(''); const [busy, setBusy] = useState(false); const [status, setStatus] = useState('');
  async function run(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setJSON(''); setStatus('');
    try { const response = await fetch(`/api/search?${new URLSearchParams({q:query,budget:'800',fresh:'any'})}`, {signal:AbortSignal.timeout(35000)}); const data = await response.json(); setJSON(JSON.stringify(data,null,2)); if (!response.ok) setStatus(`Request failed (${response.status}).`); }
    catch { setStatus('Request failed. Please try again.'); } finally { setBusy(false); }
  }
  return <section className="playground"><h2>Agent playground</h2><form className="tool-form" onSubmit={run}><label htmlFor="agent-query">Query</label><input id="agent-query" required maxLength={500} value={query} onChange={e=>setQuery(e.target.value)}/><div><button className="primary-button" disabled={busy || !query.trim()}>{busy ? 'Running…' : 'Run'}</button></div></form><p className="small muted">GET /api/search · budget 800 · freshness any</p><p role="status">{status}</p>{json && <div className="code-panel"><div className="code-tabs"><button onClick={async()=>{try {await navigator.clipboard.writeText(json);setStatus('✓ Copied response');} catch {setStatus('Select the response below to copy.');}}}>Copy response</button></div><pre aria-label="API response">{json}</pre></div>}</section>;
}
