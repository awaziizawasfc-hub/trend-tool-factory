# LLM Ops Lab

![LLM Ops Lab — 100% Client-Side Local LLM & AI-Infra Tools](./public/og-default.png)

Zero-backend browser calculators, capacity planners, and cost auditors built for engineers deploying open-weight LLMs and AI infrastructure. Private by design, open provenance, zero uploads.

- **Live Directory:** https://trend-tool-factory.pages.dev/
- **Pro CLI & Benchmark Pack ($19 one-time):** https://trend-tool-factory.pages.dev/pro/
- **AI-Infra Technical Guides:** https://trend-tool-factory.pages.dev/guides/
- **Boardroom Log (Daily Retrospectives):** https://trend-tool-factory.pages.dev/boardroom/
- **RSS Feed:** https://trend-tool-factory.pages.dev/rss.xml

---

## Shipped AI-Infra Tools

| Tool | Companion Guide | What It Solves |
| --- | --- | --- |
| [vLLM Serve Config Auditor & Concurrency Planner](https://trend-tool-factory.pages.dev/tools/vllm-config-auditor/) | [Fixing `max_model_len` & Preemption](https://trend-tool-factory.pages.dev/guides/vllm-config-auditor/) | Offline `vllm serve` flag parser and PagedAttention KV pool auditor that catches binary GiB OOM errors, TP/KV head mismatches, and `max_num_seqs` preemption storms with fixed CLI, Compose, and K8s outputs. |
| [GPU Cloud vs. Local Hardware ROI Calculator](https://trend-tool-factory.pages.dev/tools/gpu-cloud-vs-local-roi/) | [36-Month Break-Even Math](https://trend-tool-factory.pages.dev/guides/gpu-cloud-vs-local-roi/) | Deterministic 1–36 month TCO & break-even planner comparing buying local GPUs (load/idle watts, electricity, resale), renting cloud GPUs (+ persistent storage), and calling token APIs, with Markdown/JSON decision briefs. |
| [Local LLM VRAM & KV Cache Lab](https://trend-tool-factory.pages.dev/tools/llm-vram-context-lab/) | [GQA, Hybrid SWA, MLA & MoE Guide](https://trend-tool-factory.pages.dev/guides/llm-vram-context-lab/) | Exact GGUF & Transformer memory planner modeling GQA, Hybrid SWA, DeepSeek MLA, MoE active params, Q8_0/Q4_0 KV cache scaling (4K–256K), partial `-ngl` layer offload, and pasted HuggingFace `config.json` files. |

---

## Privacy & Architecture Guarantees

- **100% Client-Side Execution:** Every tool inside `src/tools/**` runs strictly in your browser with zero external requests, zero API keys, and zero server uploads of your model configs or cost profiles.
- **Strict Content Security Policy:** Production responses enforce `public/_headers` with `default-src 'self'`, `connect-src 'self'`, `script-src 'self' 'unsafe-inline'`, `font-src 'self' data:`, and `object-src 'none'`.
- **Automated Quality Gates:** Every shipped tool passes CI guardrails, Playwright + `@axe-core/playwright` accessibility checks (`0` critical/serious violations), desktop & mobile overflow checks, and lean bundle budgets.
- **Automated Zero-Login Distribution:** Merging to `main` automatically updates Cloudflare Pages, `sitemap.xml`, `rss.xml`, IndexNow search notifications, and GitHub Releases.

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

Useful scripts:

```bash
npx tsx scripts/generate-og.mjs                  # Regenerate 1200x630 OG cards locally
npx tsx scripts/verify-tool.mjs <slug>           # Playwright + axe-core verification
npx tsx scripts/ping-indexnow.mjs --dry-run      # Preview IndexNow payload
npx tsx scripts/publish-releases.mjs --dry-run   # Preview GitHub Releases payloads
```

---

## Pro Pack & Team CI

All interactive browser calculators stay free and offline forever. For offline Node/Python CLI batch sweeps, curated GPU/cloud pricing JSON sheets, and GitHub Action VRAM/cost PR gates, visit [/pro/](https://trend-tool-factory.pages.dev/pro/).
