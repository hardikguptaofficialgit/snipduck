# SnipDuck — submission write-up draft

Search that snips the proof.

## What we built
SnipDuck is a search engine for agents. An agent sends a question and a token
budget; SnipDuck returns an evidence pack: exact quotes from the right pages,
each with source URL, title, freshness date when found, and injection flags —
inside the budget, with tokens saved vs full pages reported. It also verifies
claims: claim + URL (or claim + query) returns supported / unsupported /
contradicted with the exact deciding quote.

Interfaces: minimal search UI with dedicated claim-check, injection-lab, and agent pages, JSON API (`/api/search`, `/api/verify`,
`/api/fetch`), and an MCP server (`snipduck_search`, `snipduck_verify`) so any
agent can call it directly. Zero API keys, zero paid services.

## Blockers attacked (theme: build a search engine for agents)
1. Whole page comes back — token-budgeted passages, not page dumps. Live proof:
   16 cited passages in 800 tokens, 35,286 tokens saved vs full pages.
2. Link doesn't back the claim — claim verification with the deciding quote.
3. Pages can give orders — hidden/imperative text (display:none, aria-hidden,
   comments, "ignore previous instructions" patterns) is stripped and reported;
   live poisoned-page demo at /demo/poisoned.
5. Old pages win — published-date extraction + freshness shown per source.

## How Produck was used
- Drew the shared theme with Produck (`produck_draw_theme`) before writing code.
- Paired this computer, verified with `produck doctor` (trace upload + dashboard
  link passing).
- Built end to end in Codex with the Produck plugin hooks capturing the trace;
  find-workflow searched personal + network workflows before scaffolding.
- Iterated against real failures found by testing the deployed app: search
  providers block datacenter IPs (Brave 429, DuckDuckGo 403), so provider
  chain became Bing RSS → Wikipedia API → HN Algolia API → Brave → Bing HTML → DuckDuckGo lite, each with a
  query-overlap quality check so spam/dictionary results trigger fallback.
- 158 deterministic tests, strict TypeScript, production build green.

## Links
- Repo: https://github.com/hardikguptaofficialgit/snipduck
- Demo: https://snipduck.takealookatmy.cv
- Video: see GitHub release v1.0.0 (snipduck-demo.mp4)
