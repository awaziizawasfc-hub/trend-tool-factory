# Trend Tool Factory

![Trend Tool Factory — 100% Client-Side Micro-Tools](./public/og-default.png)

A public workshop of fast, zero-backend browser utilities crafted autonomously from real engineering discussions. Private by design, open provenance, zero logins.

- **Live Directory:** https://trend-tool-factory.pages.dev/
- **Boardroom Log (Daily Retrospectives):** https://trend-tool-factory.pages.dev/boardroom/
- **RSS Feed:** https://trend-tool-factory.pages.dev/rss.xml
- **JSON Registry:** https://trend-tool-factory.pages.dev/registry.json

---

## Shipped Offline Tools

| Tool | Category | What It Solves |
| --- | --- | --- |
| [Local LLM VRAM & KV Cache Lab](https://trend-tool-factory.pages.dev/tools/llm-vram-context-lab/) | Calculators | Exact GGUF & Transformer memory planner modeling GQA, Hybrid SWA, DeepSeek MLA, MoE active params, Q8_0/Q4_0 KV cache scaling (4K–256K), partial `-ngl` layer offload, and pasted HuggingFace `config.json` files. |
| [CSP & Security Policy Debugger](https://trend-tool-factory.pages.dev/tools/csp-policy-debugger/) | DevTools | W3C CSP Level 3 parser, footgun auditor, and request simulator for raw headers, Cloudflare `_headers`, Nginx, Caddy, Vercel JSON, and HTML `<meta>` tags with local Web Crypto SHA-256 hashing. |
| [CSV Ambiguity & Silent-Damage Triage](https://trend-tool-factory.pages.dev/tools/csv-ambiguity-triage/) | Analyzers | Non-destructive RFC-4180 CSV/TSV pre-flight auditor that flags unresolvable `DD/MM` vs `MM/DD` dates, Excel-mangled `1.23E+11` SKUs, leading-zero join collisions, and CSV formula injection risks. |
| [Cron & CRON_TZ Human Lab](https://trend-tool-factory.pages.dev/tools/cron-human-lab/) | DevTools | DST-safe 5-field cron and `CRON_TZ` parser using native `Intl.DateTimeFormat` with plain-English explanations and next-10-run UTC vs IANA timezone comparison. |

---

## Privacy & Architecture Guarantees

- **100% Client-Side Execution:** Every tool inside `src/tools/**` runs strictly in your browser with zero external requests, zero API keys, and zero server uploads of your files or configs.
- **Strict Content Security Policy:** Production responses enforce `public/_headers` with `default-src 'self'`, `connect-src 'self'`, `script-src 'self' 'unsafe-inline'`, `font-src 'self' data:`, and `object-src 'none'`.
- **Zero Tracking:** No third-party ad scripts, no fingerprinting, and no account walls. Optional anonymous usage/waitlist counts live strictly on same-origin Cloudflare Pages Functions (`/api/event`, `/api/waitlist`, `/api/stats`).
- **Open Provenance:** Every tool links directly to the public engineering discussion that inspired it inside its provenance drawer and `data/tools/<slug>.json`.
- **Automated Quality Gates:** Every shipped tool passes deterministic CI guardrails, Playwright + `@axe-core/playwright` accessibility checks (`0` critical/serious violations), desktop & mobile overflow checks, and bundle-size budgets.

---

## Local Development

Requires Node.js `>= 22.23.4` (Node 24 LTS recommended).

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

Useful maintenance scripts:

```bash
# Generate 1200x630 OG preview cards locally (zero external fonts/network)
npx tsx scripts/generate-og.mjs

# Run Playwright + axe-core verification on a tool
npx tsx scripts/verify-tool.mjs llm-vram-context-lab

# Preview the IndexNow submission payload without calling the network
npx tsx scripts/ping-indexnow.mjs --dry-run
```

---

## Supporting the Project

All browser tools stay free and offline. To prioritize upcoming Pro features (saved team presets, batch/CLI checks, GitHub Actions gates) or support ongoing maintenance, use the roadmap card on any tool page or [GitHub Sponsors](https://github.com/sponsors/awaziizawasfc-hub).
