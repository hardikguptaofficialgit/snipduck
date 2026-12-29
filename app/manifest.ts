import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'SnipDuck — Search that snips the proof.', short_name: 'SnipDuck',
    description: 'Exact quotes, clear sources, and evidence that fits your token budget.',
    start_url: '/', scope: '/', display: 'standalone', background_color: '#faf6ed', theme_color: '#faf6ed',
    icons: [
      {src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
    ],
  };
}
