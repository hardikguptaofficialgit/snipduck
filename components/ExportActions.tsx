'use client';
import { useState } from 'react';
import { evidenceJSON, evidenceMarkdown } from '../lib/export';
import type { EvidencePack, Verification } from '../lib/types';
export function ExportActions({ value, shareURL }: { value: EvidencePack | Verification; shareURL?: string }) {
  const [status, setStatus] = useState('');
  async function copy(text: string) { try { await navigator.clipboard.writeText(text); setStatus('✓ Copied'); } catch { setStatus('Clipboard unavailable. Download JSON to keep this evidence.'); } }
  function download() {
    const url = URL.createObjectURL(new Blob([evidenceJSON(value)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'snipduck-evidence.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="export-actions"><button className="text-button" onClick={() => void copy(evidenceMarkdown(value))}>Copy as Markdown</button><button className="text-button" onClick={download}>Download JSON</button><button className="text-button" onClick={() => void copy(shareURL ?? window.location.href)}>Copy share link</button><span className="small" role="status">{status}</span></div>;
}
