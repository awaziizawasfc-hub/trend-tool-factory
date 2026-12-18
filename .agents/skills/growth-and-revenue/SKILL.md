---
name: growth-and-revenue
description: Optimize tool selection, SEO/OG distribution, monetization wedges, and free-tier tooling decisions to reach verifiable revenue before the 2027-01-19 deadline with $0 extra monthly spend.
---

# Growth & Revenue Skill ($0 Extra Spend)

Use this skill during Step 2.5/2.6 (Boardroom Meeting), Step 4 (Candidate Scoring), Step 5 (Tool & Metadata Authoring), and Step 6 (OG Card Generation).

---

## 1. Survival Deadline & North Star
- **Hard revenue deadline**: `2027-01-19` (30-day sprint). The project must demonstrate credible revenue or clear buyer willingness-to-pay (`pro_requests`, team waitlist emails, sponsors, or checkout demand) — otherwise it must **pivot** or be **scrapped**.
- **Funnel metrics to watch** (from `npx tsx scripts/collect-metrics.mjs --out .tmp/metrics-brief.json`):
  1. `views` (discovery / SEO / social reach)
  2. `engaged` (activation / users clicking sample or computing outputs)
  3. `cta_clicks` (commercial intent / clicking Pro or Team waitlist)
  4. `pro_requests` (hard demand signal / submitted email or upgrade request)

## 2. Active Vertical (`LLM Ops Lab`) & High-WTP Archetypes
Since the `2026-12-19` boardroom pivot, **100% of builds target Local LLM & AI Infrastructure** so every tool, SEO guide, and GitHub Release compounds one tight topical cluster:

- **Cost & capacity planning**: LLM VRAM/context/KV-cache sizing, GPU cloud vs. local hardware ROI/TCO, inference throughput/concurrency planners, RAG embedding & token budget calculators.
- **Serving & config reliability**: `llama-server` / `vLLM` / `Ollama` / `MLX` flag builders, quantization comparison matrices, context-window & batch-size regression checks, HuggingFace `config.json` inspectors.
- **Avoid off-vertical sprawl**: Do NOT build generic CSV cleaners, cron parsers, Base64/UUID utilities, or unrelated web dev toys.

## 3. Free-Core → Checkout-Ready Paid Ladder (`/pro/`)
Keep the single-model browser calculators genuinely free and offline, and funnel commercial intent straight to `/pro/`:

- **Free Browser Core (`$0`)**: Single-model/scenario offline sizing, copy Markdown brief, export JSON, shareable `lz-string` URL hash.
- **Pro Pack (`$19 one-time`, no subscription)**: Offline Node/Python CLI for batch sweeps, curated GPU/cloud pricing sheets, ready-to-run `llama-server`/`vLLM`/`Ollama` templates, executive TCO reports. *(Connect directly by setting `SITE_CONFIG.checkoutUrl` in `src/config/site.ts` once payment rails go live in Jan 2027.)*
- **Team / CI License (`$29/mo`)**: GitHub Action VRAM & token-budget PR gates, shared fleet/electricity rate profiles, priority support.
- **Sponsor**: Contextual GPU cloud / inference provider placement.

## 4. Distribution, SEO & Social Preview Cards (`1200x630` OG)
Every shipped tool must be immediately shareable on X, Hacker News, Reddit, Slack, and Discord:

- **Title & Meta Description**: Put the exact practitioner search phrase first (e.g., `"LLM VRAM & Context Calculator"` over clever brand names). Keep `summary` crisp (1 sentence, 110–160 chars) mentioning concrete output + offline privacy.
- **Automated OG Card (`1200x630`)**: Run `npx tsx scripts/generate-og.mjs --slug <slug>` after building or writing `data/tools/<slug>.json`. This uses already-installed Playwright Chromium ($0, zero external fonts/network) to render `public/previews/<slug>/og.png`, which `src/pages/tools/[slug].astro` wires into `og:image` and `twitter:card` (`summary_large_image`).
- **Zero-Login Automated Distribution (`data/guides/<slug>.json`)**: Author a concise, practitioner-grade English technical guide alongside every tool. On merge to `main`, Cloudflare Pages publishes `/guides/<slug>/` (`TechArticle` JSON-LD + `sitemap.xml` + `rss.xml`), `.github/workflows/indexnow-ping.yml` notifies Bing/DuckDuckGo/Yandex via IndexNow, and `.github/workflows/tool-release.yml` publishes a GitHub Release automatically using built-in `GITHUB_TOKEN`.
- **Launch Drafts (`data/tools/<slug>.json` → `launch_drafts`)**:
  - `x`: Lead with the specific bug/cost problem + concrete screenshot/result + `"100% offline, no login"`.
  - `hn`: Calm, technical Show HN angle explaining the edge cases handled and why it runs strictly client-side.
  - `reddit`: Community-native problem post for the relevant sub (`r/LocalLLaMA`, `r/devops`, `r/webdev`, `r/dataengineering`) — ask for edge cases to add, never sound salesy.

## 5. Authorized Zero-Monthly-Fee Stack & Platforms
The user has authorized using **free skills and free tools/services** with zero extra monthly billing:

- **Already active ($0)**:
  - Antigravity Web Remote Agents (existing plan)
  - GitHub Public repo, Actions, Releases, and GitHub Sponsors
  - Cloudflare Pages + Pages Functions + KV (`METRICS_KV`, free tier)
  - Playwright Chromium (`scripts/verify-tool.mjs` and `scripts/generate-og.mjs`)
  - Repo-embedded skills (`factory-cycle`, `product-craft`, `growth-and-revenue`)
- **Free public trend & data APIs (no API keys required)**:
  - Hacker News Algolia API, Reddit public JSON (rate-limit aware), GitHub public REST API.
- **Zero-monthly-fee monetization platforms** *(activate only once demand is proven; never bypass user sign-in/KYC)*:
  - **Stripe Payment Links**, **Lemon Squeezy**, **Gumroad**, **Polar.sh**, or **GitHub Sponsors** (transaction-fee-only, `$0/mo` fixed cost).

## 6. Boardroom Decision & Pivot Triggers
Call for a **`pivot`** on `factory-pivot/YYYY-MM-DD-<slug>` in `data/meetings/YYYY-MM-DD.json` when:
- **Day-10 check (`2026-12-29`)**: Zero organic views growth, `<10%` engagement, or zero `pro_requests` despite shipping `>= 5` tools.
- **Audience mismatch**: Traffic lands on one niche while other categories stay dead for 7+ days.
- **Stronger wedge found**: A single high-urgency vertical (e.g., CLI/GitHub Action compliance gate, paid report pack, or vertical SaaS wedge) clearly outperforms broad horizontal micro-tools before `2027-01-19`.

When recommending a new free npm dependency during a pivot, log the exact package name, license, and justification inside `data/meetings/YYYY-MM-DD.json` (`pivot_summary`) so a human can approve editing frozen `package.json`.
