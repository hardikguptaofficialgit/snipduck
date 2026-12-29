import { Workspace } from '../components/Workspace';
import { Duck } from '../components/Duck';
export default function Home() {
  return <>
    <a href="#workspace" className="skip-link">Skip to search</a>
    <header className="site-header"><a className="brand" href="/" aria-label="CiteDuck home"><span className="brand-mark"><Duck small/></span>CiteDuck<span className="beta">BETA</span></a><nav aria-label="Main navigation"><a href="#workspace">The playground</a><a href="#for-agents">For agents <span aria-hidden="true">↗</span></a><a className="nav-pill" href="#how-it-works">How it works <span aria-hidden="true">↓</span></a></nav></header>
    <main>
      <section className="hero" aria-labelledby="hero-title">
        <div className="eyebrow"><span className="status-dot"/> A SEARCH ENGINE FOR AGENTS</div>
        <h1 id="hero-title">A little less internet.<br/><em>A lot more evidence.</em></h1>
        <p className="hero-description">Give your agent something worth quoting. Exact passages,<br className="desktop-break"/> clear sources, and a token budget that stays in its lane.</p>
        <div className="hero-signoff"><span className="tiny-rule"/> Small footprint. Well-supported answers. <span aria-hidden="true">✳</span></div>
        <div className="duck-scene"><span className="scene-dot dot-one"/><span className="scene-dot dot-two"/><div className="duck-glass"><Duck/></div><span className="duck-note">a discerning little duck.</span><span className="duck-star" aria-hidden="true">✳</span></div>
      </section>
      <Workspace/>
      <section className="how-section" id="how-it-works"><div className="section-topline"><span className="eyebrow">A SMALLER, SAFER WEB</span><span className="hand-note">Good evidence travels light.</span></div><div className="feature-grid">
        <article><span className="feature-number">01 / FOCUS</span><h3>The passage you need.</h3><p>Relevant quotes are ranked and packed into your budget. Spend tokens on reasoning, with less page clutter.</p></article>
        <article><span className="feature-number">02 / PROVENANCE</span><h3>A source for every line.</h3><p>Follow each quote to its source. Publication dates and freshness labels keep older pages in perspective.</p></article>
        <article><span className="feature-number">03 / BOUNDARIES</span><h3>Pages aren’t the boss.</h3><p>Hidden text and suspicious instructions get stripped and reported. Web content stays evidence.</p></article>
      </div></section>
      <section className="agent-section" id="for-agents"><div><span className="eyebrow">BUILT FOR YOUR NEXT CALL</span><h2>Less plumbing.<br/><em>More possibility.</em></h2><p>One tidy JSON evidence pack. Use the HTTP API,<br className="desktop-break"/> or give your agent two tools over MCP.</p><div className="agent-tags"><span>No API keys</span><span>No paid services</span><span>Open source · MIT</span></div></div><div className="code-panel"><div className="code-tabs"><span>HTTP API</span><span className="mono">GET /api/search</span></div><pre><code>{`curl -G http://localhost:3000/api/search \\\n  --data-urlencode "q=urban tree cooling" \\\n  --data "budget=800"\n\n# Inspect a page\nGET /api/fetch?url=…&q=…\n\n# Check a claim\nPOST /api/verify\n{ "claim": "…", "url": "https://…" }`}</code></pre><div className="mcp-line"><span className="status-dot"/><span>MCP, too.</span><code>npm run mcp</code><a href="/api/search?q=urban+tree+cooling&budget=800" target="_blank" rel="noreferrer" aria-label="Open search API JSON in a new tab">Try JSON ↗</a></div></div></section>
    </main>
    <footer className="site-footer"><a href="/" className="brand"><Duck small/>CiteDuck</a><span>A thoughtful little layer between agents and the web.</span><span>Made for the curious. <span className="terracotta">✳</span></span></footer>
  </>;
}
