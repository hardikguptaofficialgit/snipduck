'use client';
import { useEffect, useState } from 'react';
const examples = {
  curl: ["curl -G http://localhost:3000/api/search \\", "  --data-urlencode 'q=urban trees cooling' \\", "  --data 'budget=800&fresh=any' \\", "  --data-urlencode 'site=example.com'"].join('\n'),
  'MCP config': JSON.stringify({ mcpServers: { snipduck: { command: 'node', args: ['--experimental-strip-types', '/absolute/path/to/snipduck/mcp/server.mjs'] } } }, null, 2)
};
export function AgentExamples() {
  const [tab, setTab] = useState<keyof typeof examples>('curl');
  const [status, setStatus] = useState('');
  useEffect(() => { if (!status) return; const timer = setTimeout(() => setStatus(''), 2500); return () => clearTimeout(timer); }, [status]);
  return <div className="code-panel"><div className="code-tabs" role="group" aria-label="API examples">{(Object.keys(examples) as (keyof typeof examples)[]).map(key => <button type="button" aria-pressed={tab === key} key={key} onClick={() => { setTab(key); setStatus(''); }}>{key}</button>)}<button type="button" onClick={async () => { try { await navigator.clipboard.writeText(examples[tab]); setStatus('✓ Copied'); } catch { setStatus('Select the code below to copy.'); } }}>{status === '✓ Copied' ? status : `Copy ${tab}`}</button></div><pre><code>{examples[tab]}</code></pre><div className="mcp-line"><span role="status">{status || (tab === 'MCP config' ? 'Replace the absolute path with your checkout location.' : 'Use your deployment URL in place of localhost.')}</span><a href="/api/search?q=urban+trees+cooling&budget=800" target="_blank" rel="noreferrer">Try JSON ↗</a></div></div>;
}
