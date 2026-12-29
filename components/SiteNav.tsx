import Image from 'next/image';
export function Brand() {
  return <a className="brand" href="/" aria-label="SnipDuck home"><Image src="/logo.webp" width={36} height={36} alt=""/>SnipDuck</a>;
}
export function SiteNav() {
  return <nav className="site-links" aria-label="Tools"><a href="/claim-check">Claim check</a><a href="/injection-lab">Injection lab</a><a href="/benchmarks">Benchmarks</a><a href="/for-agents">For agents</a><a href="https://github.com/hardikguptaofficialgit/snipduck" target="_blank" rel="noreferrer">GitHub</a></nav>;
}
