'use client';
import { useEffect, useRef, useState } from 'react';

type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{outcome: string}> };
export function AppUtilities() {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  const [installMessage, setInstallMessage] = useState('');
  function openShortcuts() { opener.current = document.activeElement as HTMLElement; dialog.current?.showModal(); }
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === '?' && !dialog.current?.open) { event.preventDefault(); openShortcuts(); }
      if (event.key === '/' && !dialog.current?.open) { const input = document.querySelector<HTMLInputElement>('#query'); if (input) { event.preventDefault(); input.focus(); } }
    }
    function beforeInstall(event: Event) { event.preventDefault(); setInstall(event as InstallPrompt); }
    function installed() { setInstall(null); setInstallMessage('SnipDuck installed.'); }
    document.addEventListener('keydown', keydown);
    window.addEventListener('beforeinstallprompt', beforeInstall);
    window.addEventListener('appinstalled', installed);
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {});
    return () => { document.removeEventListener('keydown', keydown); window.removeEventListener('beforeinstallprompt', beforeInstall); window.removeEventListener('appinstalled', installed); };
  }, []);
  return <>
    <div className="utility-bar"><span className="small muted" role="status">{installMessage}</span>{install && <button className="text-button" onClick={async () => { try { await install.prompt(); await install.userChoice; setInstall(null); } catch { setInstallMessage('Use your browser menu to install SnipDuck.'); } }}>Install SnipDuck</button>}<button className="text-button" onClick={openShortcuts} aria-label="Keyboard shortcuts (?)">? <span className="small">Shortcuts</span></button></div>
    <dialog ref={dialog} className="shortcut-dialog" aria-labelledby="shortcuts-title" onClose={() => opener.current?.focus()} onClick={event => { if (event.target === dialog.current) { const rect = dialog.current.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current.close(); } }}><h2 id="shortcuts-title">Keyboard shortcuts</h2><dl><dt><kbd>/</kbd></dt><dd>Focus search on home or results</dd><dt><kbd>?</kbd></dt><dd>Open this guide</dd><dt><kbd>↑</kbd> <kbd>↓</kbd></dt><dd>Choose a search suggestion</dd><dt><kbd>Enter</kbd></dt><dd>Search or use chosen suggestion</dd><dt><kbd>Esc</kbd></dt><dd>Dismiss suggestions or this guide</dd><dt><kbd>Tab</kbd></dt><dd>Move between controls</dd></dl><p className="small muted">Install from your browser menu on supported devices. On iPhone or iPad, use Share → Add to Home Screen. Web searches require a connection.</p><button className="primary-button" onClick={() => dialog.current?.close()}>Close shortcuts</button></dialog>
  </>;
}
