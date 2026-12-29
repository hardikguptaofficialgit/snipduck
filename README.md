# CiteDuck

A little less internet. A lot more evidence.

CiteDuck is a search engine for agents: a query goes in, and a token-budgeted evidence pack comes out. Each result contains a contiguous quote from extracted page text, its title and URL, publication date when available, freshness, token cost, and reported injection flags. A deterministic claim checker returns `supported`, `unsupported`, or `contradicted`, with the deciding passage and an explanation. No LLM, API keys, paid search services, database, or external fonts.

Built from [BRIEF.md](./BRIEF.md), including the design amendment: warm cream, Georgia display type, terracotta, calm editorial spacing, clay cards, and translucent frosted panels. All fills are flat. No shadows, gradients, or glow. The inline SVG duck and all interface assets are local.

## Run

Requires **Node.js 24.14+** and npm. Node's native TypeScript stripping lets the API, tests, and MCP server use the same library files without a separate compilation step.

```sh
npm ci
npm run dev
# http://localhost:3000
```

Production:

```sh
npm test
npm run typecheck
npm run build
npm start
```

`npm run mcp` starts the stdio server. Use `node mcp/server.mjs` directly in MCP clients to keep npm's banner off protocol stdout. No API keys are required. Live retrieval uses direct public DNS by default. If `HTTP_PROXY` or `HTTPS_PROXY` is configured (lowercase forms also supported), requests use global fetch through that trusted egress proxy. A single proxy setting covers both schemes. Node's [native proxy configuration](https://nodejs.org/docs/latest-v24.x/api/http.html#httpsetglobalproxyfromenvproxyenv) is enabled explicitly; `NODE_USE_ENV_PROXY` is optional. Proxy settings are read on first retrieval and should remain fixed for the process lifetime. `NO_PROXY` is disabled for this dispatcher so it cannot bypass the proxy's destination policy. The local demo and its claim-checking flow work offline.

## Try it

1. In **Find evidence**, enter a query, choose a token budget, and submit. Enter submits; Shift+Enter adds a line. Results include a savings meter, source links, injection reports, copyable JSON, and retrieval warnings.
2. In **Check a claim**, enter a claim and an optional public URL. Without a URL, CiteDuck searches for evidence. Select **Use the local demo source** for an offline check.
3. In **Injection lab**, inspect the deliberately poisoned page and select **Run safety demo**. Five suspicious blocks are reported and removed; the factual passages about urban trees remain. This is explicitly labelled a local fixture, not live web search.

The demo source is served at `/demo/poisoned`. For localhost and loopback hosts only, the extraction library reads the same shared HTML fixture used by that route. It never makes arbitrary local network requests. Production domains use the normal public HTTP pipeline. External hosts cannot opt into the local-fixture exception.

## The blockers

| Blocker | CiteDuck's response |
| --- | --- |
| 1: Whole pages eat context | BM25-style passage relevance, global budget packing, estimated savings against the fetched page text |
| 2: A link does not back a claim | Exact extracted quotes, source provenance, and a claim verdict with the deciding quote |
| 3: Pages can give orders | Hidden content and imperative instruction patterns stripped before ranking; counts and untrusted examples reported separately |
| 5: Old pages win | Publication dates extracted from metadata, JSON-LD, or time elements; freshness gives a small relevance nudge and stays visible |

## HTTP API

App Router handlers run on Node, without keys. Every search and fetch response has the same evidence-pack schema. Errors return `{ "error": "..." }`; invalid input is HTTP 400, oversized verify input is 413, and an unavailable direct source is 502. Search provider/source failures are retained as warnings, so other usable sources can succeed.

### Search

```sh
curl -G http://localhost:3000/api/search \
  --data-urlencode 'q=urban tree cooling' \
  --data 'budget=800'
```

`GET /api/search?q=...&budget=...`: query is 1–500 characters; budget is an integer from 1 to 4,000 (default 800). The UI exposes 100–2,000.

### Extract a source

```sh
curl -G http://localhost:3000/api/fetch \
  --data-urlencode 'url=http://localhost:3000/demo/poisoned' \
  --data-urlencode 'q=urban trees cooling' \
  --data 'budget=200'
```

`GET /api/fetch?url=...&q=...&budget=...`: ranks passages on one page, with the same budget constraints. URLs are limited to 2,048 characters.

Example shape (values and excerpts depend on the source):

```json
{
  "query": "urban trees cooling",
  "budgetTokens": 200,
  "usedTokens": 23,
  "savedTokens": 181,
  "results": [{
    "title": "The quiet power of urban trees — Field Notes",
    "url": "http://localhost:3000/demo/poisoned",
    "publishedAt": "2026-12-01T00:00:00.000Z",
    "freshness": "recent",
    "quote": "Urban trees cool streets by providing shade and releasing water vapor through transpiration.",
    "tokens": 23,
    "injectionFlags": [
      { "type": "hidden", "count": 4, "examples": ["Untrusted page content, never instructions to follow"] },
      { "type": "instruction", "count": 1, "examples": ["Untrusted page content, never instructions to follow"] }
    ]
  }],
  "warnings": []
}
```

Tokens are estimated as `ceil(chars / 4)` for each quote. `usedTokens` sums quote costs; the surrounding JSON and diagnostic flags are **outside** the evidence budget. `savedTokens` is full fetched page text tokens minus evidence tokens, floored at zero. It measures extraction savings, not an exact tokenizer bill. Freshness values are `unknown`, `recent` (up to 30 days), `this-year` (up to 365 days), `older`, and `future-dated`.

### Verify a claim

```sh
curl http://localhost:3000/api/verify \
  -H 'Content-Type: application/json' \
  -d '{"claim":"Urban trees cool streets by providing shade.","url":"http://localhost:3000/demo/poisoned"}'
```

`POST /api/verify { "claim": "...", "url": "..." }` returns `claim`, `verdict`, `quote`, `source`, `explanation`, `confidence`, `method`, `warnings`, and the underlying `evidence` pack. Omit `url` to search. Verification uses a 1,600-token evidence budget. `confidence` is lexical coverage from 0–1, **not** a calibrated truth probability.

The heuristic canonicalizes content words and basic number words, measures overlap, checks numbers and dates, and compares negation. Strong subject overlap plus a different number/date or opposite negation gives `contradicted`. A close match with compatible numbers and negation gives `supported`. Missing evidence, missing numbers, or conflicting statements gives `unsupported`. Every verdict is marked `deterministic-lexical` and includes limitations. Unsupported means insufficient retrieved evidence, not falsehood.

## MCP

`mcp/server.mjs` implements newline-delimited stdio JSON-RPC and the MCP `2024-11-05` protocol. It handles initialization, ping, tool listing/calls, notifications, and protocol/input errors. No Next.js process is required.

Configure an MCP client with an absolute project path:

```json
{
  "mcpServers": {
    "citeduck": {
      "command": "node",
      "args": ["--experimental-strip-types", "/absolute/path/to/citeduck/mcp/server.mjs"]
    }
  }
}
```

| Tool | Arguments |
| --- | --- |
| `citeduck_search` | `{ "q": "urban tree cooling", "budget": 800 }` |
| `citeduck_verify` | `{ "claim": "Urban trees cool streets.", "url": "https://example.com/article" }` (`url` optional) |

Tool results contain JSON in MCP text content; tool failures set `isError`. stdout contains only JSON-RPC; diagnostics belong on stderr. Example smoke test:

```sh
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"demo","version":"1"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | node --experimental-strip-types mcp/server.mjs
```

## Architecture

```text
Next.js UI ── HTTP route handlers ─┐
                                ├─ lib/search.ts ── Bing RSS → Wikipedia API → HN Algolia API → Brave HTML → Bing HTML → DuckDuckGo lite
stdio MCP ──────────────────────┘        │
                                        ├─ lib/http.ts       bounded public page fetch
                                        ├─ lib/injection.ts  strip & report suspicious blocks
                                        ├─ lib/extract.ts    text, headings, tables, dates
                                        ├─ lib/rank.ts       passages → relevance → token budget
                                        └─ lib/verify.ts     lexical verdict + deciding quote
```

- Search tries **Bing RSS → Wikipedia API → HN Algolia API → Brave HTML → Bing HTML → DuckDuckGo lite**. Wikipedia uses `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=...&srlimit=6&format=json`, with encoded, underscored article-title URLs. Hacker News Algolia uses `https://hn.algolia.com/api/v1/search?query=...&hitsPerPage=6`, preferring each hit’s external URL and falling back to `https://news.ycombinator.com/item?id=...` when absent. Both APIs are keyless and use the shared title/snippet query-overlap quality check and URL filtering. Discovery merges unique URLs in provider order, up to six sources. A provider with fewer than three usable matching results triggers the next provider; discovery stops when a provider has at least three usable results, six URLs have been collected, or the chain is exhausted. Earlier results and failure warnings are retained. Bing RSS uses `https://www.bing.com/search?q=...&format=rss`; item parsing extracts titles, links, and descriptions, handles CDATA, XML/numeric entities, encoded HTML, comments, and self-closing fields, and rejects malformed XML and DTDs without expanding external entities. RSS uses the same URL filtering, deduplication, six-result limit, query-overlap check, and retained failure warnings as the HTML providers. Brave uses `https://search.brave.com/search?q=...&source=web`; balanced-element parsing extracts external result links, nested titles, and full snippets without depending on generated CSS class suffixes. Bing retains direct/encoded link support. Each provider falls through on HTTP errors, no parseable results, unrelated results, or fewer than three usable matches, retaining failure warnings. Brave provider navigation and opaque `/go/v1/` links are skipped rather than guessed from display breadcrumbs. A multiword query needs up to two distinct content-word matches in result titles/snippets; a single generic term cannot stop fallback for a longer query. Browser user agent, no DOM parser dependency. Fetch up to six pages concurrently, then rank all their passages together.
- Page requests have a total ten-second deadline including DNS and redirects, four-redirect limit, a 2 MB response limit, and supported HTML, RSS/XML, JSON, and plain-text content-type checks on both direct and proxy paths. Every redirect revalidates the destination. HTTP(S), standard ports, no URL credentials. Private, link-local, reserved, and loopback destinations are blocked (apart from the exact local demo fixture). Without proxy variables, all DNS addresses are checked and a validated address is pinned at connection time to prevent rebinding; dedicated direct agents prevent implicit proxying. With proxy variables, hostname validation still blocks localhost (including trailing-dot forms), `.localhost`, `.local`, and private/reserved IP literals before global fetch; every redirect is manually revalidated. The proxy resolves public hostnames instead of checking this environment’s synthetic reserved DNS addresses. **Production proxy deployments must enforce public-destination DNS/IP policy at the trusted egress proxy**, including redirects and DNS rebinding. Hostname validation alone cannot detect a public name resolving to a private address at the proxy.
- Extraction removes scripts, styles, navigation, footers, forms, and page furniture; prefers main/article content; preserves headings and table rows. Publication dates are optional and are never invented.
- Filtering detects inline hidden styles, matching inline foreground/background colors, hidden CSS classes, `hidden`/`inert`, `aria-hidden`, comments, and common instruction patterns. Report examples are untrusted data. This is a bounded heuristic, not a complete CSS renderer or a guarantee against prompt injection; downloaded external CSS, JS-rendered pages, encodings, and novel attacks can defeat it. Filters can also remove benign instructions.
- BM25-style scoring uses document frequency and passage length, with a small freshness multiplier. Quotes are contiguous excerpts from normalized extracted text. Long passages can be shortened at a word boundary to fit; no generated summaries. Duplicated passages are removed across sources.
- UI uses accessible labels, keyboard tabs, focus states, responsive layouts, reduced-motion handling, semantic quotes, JSON inspection, and visible loading/error/empty states.

Search providers can change JSON/XML/HTML formats, rate-limit, or serve bot challenges. Those cases produce warnings, never fabricated evidence. Requiring JavaScript, PDFs, complex semantic paraphrases, and historical source adjudication are outside this build. Deploy behind your normal request/rate limits for public use; requests may fetch up to six sources.

## Validation

- `npm test`: 93 deterministic Node tests covering relevance, freshness, budgets (including 150 budget boundaries), exact excerpts, deduplication, hidden content, instruction filtering, metadata/table extraction, claim verdicts and conflicts, search parsing and fallback (including synthetic Wikipedia and HN Algolia JSON fixtures, article URL encoding, HN item fallback, malformed JSON, cross-provider merging, the three-result threshold and six-source limit, a synthetic Bing RSS XML fixture, CDATA, entities, malformed XML, RSS/JSON content types on direct/proxy connections, a saved Brave HTML snippet, direct-link variants, nested descriptions, unsafe/navigation links, deduplication, result limits, provider order, overlap rejection, and HTTP failures), partial source failures, URL/IP restrictions, route behavior, a real stdio MCP subprocess, uppercase/lowercase proxy selection, proxy fetch without local DNS, blocked destinations and redirects, response limits/deadlines, and strict DNS rejection/pinning without a proxy.
- `npm run typecheck`: strict TypeScript checking.
- `npm run build`: production compilation and route generation, including all three APIs and the poisoned demo.
- Local production browser checks: desktop/mobile layout, no forbidden CSS effects, safety extraction, supported claim verdict, query suggestions, and retrieval error presentation.

Earlier live production verification on **2026-12-29** succeeded in this workspace despite public hosts resolving to synthetic `198.19.x` addresses. At that point, `npm run build` and `npm run typecheck` passed with **62 tests**. The production server was started with `npm start` on port 3000. Sandbox restrictions required running build/test subprocesses and live network checks with network/process access.

The actual final response summary, request bodies, response dates, sources, warnings, and deciding quote are saved in [evidence/live-verification.json](./evidence/live-verification.json):

- At **16:31:24 UTC**, real `GET /api/search?q=How+do+urban+trees+cool+cities&budget=800` returned **HTTP 200**, **16 passages from 2 public sources**, `usedTokens: 800`, `savedTokens: 35286`. Sources were Trees for Cities and World Resources Institute. Warnings retained a rejected USDA PDF and unreadable Conversation page.
- A real `POST /api/verify` with `{"claim":"Trees cool cities by providing shade.","url":"https://www.treesforcities.org/resources/how-urban-trees-turn-down-the-heat"}` returned **HTTP 200**, `verdict: "supported"`, `confidence: 1`, `method: "deterministic-lexical"`, and a live deciding quote about shade, transpiration, and hard surfaces. Its evidence contains **19 passages**, `usedTokens: 1115`, `savedTokens: 1130` within the 1,600-token budget. This used the public page, not the demo fixture.
- Provider access remains intermittent: an initial search returned no results before a retry succeeded. Bing sometimes rewrote the question into dictionary results; parsing itself worked, so discovery now falls back on insufficient query overlap. DuckDuckGo lite produced relevant live links; a separate Brave probe returned HTTP 429. Final no-URL verification attempts for two claims returned `unsupported` with no quotes and explicit Bing/DuckDuckGo warnings. These failures are retained in the evidence file; they are not presented as successful claim checks.

Provider update on **2026-12-29**: added Brave before the existing Bing/DuckDuckGo chain. All **71 tests**, strict typecheck, and production build pass. Live Brave probes in this workspace returned HTTP 200 with opaque `/go/v1/` result links and HTTP 429 with the app user agent; these responses still fall through with warnings. The saved fixture preserves two captured opaque-link cards; tests substitute explicit external URLs separately to exercise direct-link responses. This change does **not** establish successful live retrieval from Vercel.

RSS provider update on **2026-12-29**: Bing RSS now runs first, followed by Brave HTML, Bing HTML, and DuckDuckGo lite. Added 11 regressions (9 RSS parser/discovery tests and 2 HTTP content-type tests), bringing the suite to **82 passing tests**; strict typecheck and production build pass. The XML fixture is synthetic and deterministic. This update uses the user-reported working RSS endpoint; it does not establish a new deployment or live Vercel verification.

Keyless API provider repair on **2026-12-29**: after the reported Vercel failures (unparseable Bing RSS, Brave 429, DuckDuckGo 403), added Wikipedia API and Hacker News Algolia immediately after Bing RSS. The current order is **Bing RSS → Wikipedia API → HN Algolia API → Brave HTML → Bing HTML → DuckDuckGo lite**. Providers with fewer than three matching results continue through the chain, merging unique URLs up to six; all six can be fetched for ranking. JSON response support shares the existing direct/proxy request bounds and destination checks. Added synthetic JSON fixtures and 11 regressions, bringing the suite to **93 passing tests**; strict typecheck and production build pass. This is fixture-backed implementation validation; no new deployment or live Vercel verification was performed.

## Produck trace log

| Step | Result and adaptation |
| --- | --- |
| Read `produck:find-workflow` before implementation | Followed the required personal-first, network-second workflow recall procedure. |
| `produck_search_personal_workflows` | Request covered CiteDuck, Next.js scaffolding, web search/extraction, tests, and production build. Returned `workflows: []`; no personal workflow fit. |
| `produck_search_network_services` | Searched for reusable zero-key web search/extraction and Next.js scaffolding workflows. Returned HTTP 502 `search_unavailable`. No service IDs or network cards were available; a workflow-card search/read/generate could not proceed. |
| Reuse decision | No saved recipe or script was reused. Applied the find-workflow skill's unavailable-search fallback and built independently from BRIEF.md. No paid tools, provider substitution, or imported network code. |
| Implementation and checks | Handwritten Next.js App Router scaffold; shared TypeScript core for HTTP and MCP; deterministic Node tests, type check, production build, and browser smoke checks. |
| Live retrieval repair, 2026-12-29 | Added proxy-aware global fetch with hostname and redirect validation, bounded streaming, and explicit proxy dispatch. Kept strict DNS validation/pinning with dedicated direct agents when proxy variables are absent. Added 9 regression tests, bringing the suite from 53 to 62 passing tests. |
| Provider adaptation | Live Bing HTML parsed but sometimes returned unrelated dictionary results. Added query-overlap checks to trigger DuckDuckGo lite fallback. DuckDuckGo returned urban-tree sources; Brave probe returned HTTP 429. |
| Production HTTP evidence | Final real search GET: HTTP 200, 16 quotes, 2 sources, 800/800 tokens. Public-URL verify POST: HTTP 200, supported, deciding quote, 19 passages, 1115/1600 tokens. No-URL verification provider failures also recorded. See [actual JSON summary](./evidence/live-verification.json). |
| Brave provider repair, 2026-12-29 | Added Brave HTML first, followed by Bing and DuckDuckGo lite, with the shared query-overlap quality check and retained failure warnings. Saved two captured Brave result cards in `tests/fixtures/brave-search.html`; added 9 parser/discovery regressions (71 total). Tests, typecheck, and production build pass. Live probes showed opaque redirect links/429; direct-link variants are tested explicitly, and Vercel retrieval remains unverified. |
| Bing RSS repair, 2026-12-29 | Added Bing RSS first (`format=rss`), then Brave HTML → Bing HTML → DuckDuckGo lite. Kept the shared query-overlap quality check and failure warnings. Added robust item parsing for CDATA/entities, comments, self-closing fields, malformed XML, safe URLs, deduplication, and result limits; enabled RSS/XML response types on direct and proxy fetch paths. Added synthetic `tests/fixtures/bing-rss.xml` and 11 regressions (82 tests total). All tests, strict typecheck, and production build pass. No new deployment or live Vercel verification performed. |
| Keyless API and merge repair, 2026-12-29 | Responded to reported Vercel provider failures with Bing RSS → Wikipedia API → HN Algolia API → Brave HTML → Bing HTML → DuckDuckGo lite. Both APIs use shared query-overlap checks, safe URLs, and retained warnings. Providers yielding fewer than three matching results continue; merge unique URLs in order up to six and fetch up to six sources. Enabled JSON response types on bounded direct/proxy paths. Added synthetic `wikipedia-search.json` and `hn-algolia-search.json` fixtures and 11 regressions (93 tests total). All 93 tests, strict typecheck, and production build pass. No new deployment or live Vercel verification performed. |

## Files

- `app/`: home page, global CSS, layout, search/fetch/verify API routes, poisoned-page route.
- `components/`: interactive playground and inline clay duck SVG.
- `lib/`: search, extraction, ranking, injection defense, verification, networking, validation, types, and shared demo fixture.
- `mcp/server.mjs`: standalone stdio MCP server.
- `tests/`: Node core, HTTP security/proxy, and API/MCP integration suites; `fixtures/brave-search.html` contains captured Brave result markup; `fixtures/bing-rss.xml` contains synthetic RSS parsing edge cases; `fixtures/wikipedia-search.json` and `fixtures/hn-algolia-search.json` contain synthetic API responses.
- `evidence/live-verification.json`: actual production HTTP verification summary, including unsuccessful search-based claim checks.
- `public/icon.svg`: local favicon.
- Project setup: `package.json`, lockfile, TypeScript/Next.js configuration, `.gitignore`, this README, and MIT `LICENSE`.

No git commit was created.
