# SnipDuck — Quackathon build brief
Theme (drawn via Produck): Build a search engine for agents. Blockers solved: 1 whole page comes back, 2 link doesn't back claim, 3 pages can give orders, 5 old pages win.
Deadline: Dec 31, 7:30 PM IST. Solo, Hardik Gupta.

## Product
SnipDuck: search engine for agents. Query in -> token-budgeted evidence pack out:
exact quotes (not whole pages), source URL + title, published/freshness date when found,
injection flags (hidden/imperative page text stripped + reported), token savings vs full pages.
Plus claim verification: claim + URL (or claim + query) -> supported / unsupported / contradicted
with the exact quote that decides it.

## Stack (keep simple, zero paid APIs, zero API keys required)
- Next.js (App Router, TypeScript) single app in this directory. No Tailwind dependency risk:
  hand-written CSS is fine and preferred for the exact design. Minimal deps.
- Search provider: fetch Bing search HTML (www.bing.com/search) and parse result links/titles/snippets
  with robust regex/DOM-free parsing; fallback DuckDuckGo lite. Must work server-side with a browser UA.
- Page fetch: fetch with timeout, strip scripts/styles/nav/footer, extract main text, headings, tables
  (keep table rows as text lines), published date from meta tags / JSON-LD / time elements.
- Ranking: chunk page text into passages, BM25-style scoring vs query, pick top passages across sources
  under a token budget (default 800 tokens). Estimate tokens as chars/4.
- Injection defense: detect hidden text (display:none, visibility:hidden, font-size:0, color matching bg,
  aria-hidden, HTML comments) and imperative instruction patterns ("ignore previous", "you must", "send",
  "system prompt", etc). Strip from evidence, report flags with counts + examples.
- Claim verify: fetch/search evidence, lexical overlap + number/date matching + negation detection,
  verdict with deciding quote. Deterministic, explainable, no LLM key needed.
- API routes: GET /api/search?q=&budget= ; POST /api/verify {claim,url?} ; GET /api/fetch?url=&q=
  JSON responses shaped for agents: {query, budgetTokens, usedTokens, savedTokens, results:[{title,url,
  publishedAt, freshness, quote, tokens, injectionFlags}], warnings:[]}
- MCP server: mcp/server.mjs stdio JSON-RPC with tools snipduck_search, snipduck_verify calling the same lib.
- Demo poisoned page route /demo/poisoned with hidden instruction text, to prove blocker 3 live.
- Tests: node --test for ranking, injection detection, claim verdict, token budget. All must pass.
- README.md: what/why, blockers mapped, API + MCP usage, architecture, Produck trace log section,
  run instructions. LICENSE MIT.

## Design — like Claude, plus clay + glass (Hardik's law)
- Warm cream background (#F5F0E8-ish), ink text (#1F1E1D), terracotta accent (#D97757 / #C15F3C),
  serif display headings (Georgia / 'Times New Roman' stack, no webfont dependency), clean sans body.
- Clay cards: flat pastel fills, 24-32px radius, thick darker borders. Glass panels: translucent white
  + backdrop-filter blur over flat colorful blobs/dots. NO gradients, NO glow, NO box-shadows anywhere.
- Crazy but tasteful: clay duck mascot (inline SVG), springy micro-motion, chunky pills, token meter,
  evidence cards with big quote marks, verdict stamps (SUPPORTED green clay / UNSUPPORTED red clay).
- Pages: home = hero + live search demo (query, budget slider, results evidence pack, savings meter),
  claim checker section, poisoned-page demo section, API/MCP section for agents. Single page, fast.
- Must look genuinely polished, responsive, accessible labels.

## Rules
- Build end to end, run tests + production build, fix until green. Commit-ready (do not git commit;
  the orchestrator commits). No secrets, no paid services. Handle fetch failures gracefully per-source.
- Keep code clean and modular: lib/search.ts, lib/extract.ts, lib/rank.ts, lib/injection.ts, lib/verify.ts.

## Design amendment (Hardik, 9:31 PM)
Everything like Claude: warm cream canvas, serif display type, terracotta accent, calm editorial
spacing, soft rounded composer-style search box — rendered in clay + glass material:
flat clay fills, thick borders, frosted glass panels, WITHOUT shadows, without gradients, without glow.

## Latest UI amendment — 2026-12-29

SnipDuck. Tagline: “Search that snips the proof.” This amendment supersedes earlier dashboard and decorative-layout directions: a cream search home with the local `/logo.webp`, wordmark, single search pill, three example chips, and tiny Claim check / Injection lab / For agents / GitHub links. Results use a small logo/search top bar and a plain list of sources, dates, exact quotes, and genuine badges. Secondary tools have separate minimal pages. Clay + glass, terracotta, no shadows, gradients, or glow. Preserve all evidence files.
