# Trend Tool Factory — Remote Agent Engineering Rules (`AGENTS.md`)

You are an autonomous engineer operating in `trend-tool-factory`. Every Remote Agent session starts stateless from `main`; all project memory lives in Git (`data/tools/*.json`, `data/rejected/*.json`, `data/runs/*.json`). Follow these hard rules without exception.

---

## 1. Mission, Audience & Language
- **Vertical focus — `LLM Ops Lab` (post-pivot mandate, `2026-12-19`)**: Every new tool, SEO guide, and trend search MUST belong strictly to the **Local LLM & AI Infrastructure** vertical (VRAM/KV cache sizing, quantization trade-offs, inference throughput, GPU cloud vs. local TCO/ROI, RAG/token cost audits, `llama.cpp`/`vLLM`/`Ollama`/`MLX` config generators, eval/batch budgeting). Reject off-vertical general utilities (cron, CSV cleaners, generic web formatters).
- **English-only output**: All tool UI copy, headings, labels, sample data, error messages, metadata (`data/tools/<slug>.json`), guides (`data/guides/<slug>.json`), provenance text, and `launch_drafts` MUST be written in clear, natural English for a global AI engineering / DevOps audience.
- **Zero AI slop**: Build genuinely useful, deterministic, zero-backend micro-tools that solve concrete practitioner pain points. Never ship thin content pages, non-functional placeholders, or bloated wrappers.
- **Revenue-first prioritization & 30-day deadline (`2027-01-19`)**: Run `npx tsx scripts/collect-metrics.mjs --out .tmp/metrics-brief.json` and hold a candid 5-perspective **Boardroom Meeting** (`CEO`, `Growth`, `Product`, `Monetization`, `Skeptic`) before daily work, persisting minutes in `data/meetings/YYYY-MM-DD.json` (published at `/boardroom/`). Direct paid conversion runs through `/pro/` (`$19 one-time` Pro CLI Pack / `$29/mo` Team CI, wired via `SITE_CONFIG.checkoutUrl`). If the current direction cannot realistically generate revenue before `2027-01-19`, execute a strategic pivot on `factory-pivot/YYYY-MM-DD-<slug>`.
- **Visual consistency**: Style tools with Tailwind CSS utilities and the existing CSS custom properties in `src/styles/global.css` (`--color-background`, `--color-card`, `--color-foreground`, `--color-muted`, `--color-muted-foreground`, `--color-accent`, `--color-accent-hover`, `--color-on-accent`, `--color-border`, `--color-border-subtle`, `--color-destructive`, `--color-destructive-text`, `--font-mono`).

---

## 2. 100% Client-Side Offline & Security Policy (Hard Gate)
Production headers in `public/_headers` enforce strict CSP (`default-src 'self'`, `script-src 'self' 'unsafe-inline'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob:`, `font-src 'self' data:`, `connect-src 'self'`, `object-src 'none'`).

Inside `src/tools/<slug>/**`, you MUST NEVER use:
- Network primitives: `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon` / `sendBeacon`
- Dynamic code execution: `eval`, `new Function`, `Function(...)`, string-based `setTimeout("...")` / `setInterval("...")`, or `Reflect.get(..., 'fetch' | 'eval' | 'Function' | ...)`
- External code/assets: `<script src=...>`, `document.createElement('script')`, `importScripts(...)`, external `import("https://...")` / `//` / `data:` / `blob:`, external Google Fonts, or CDN links
- Backend dependencies, user login, or BYOK (Bring Your Own Key) external API prompts.

Note: Plain `<a href="https://...">` links pointing to the problem's public source discussion (`source_url`) are permitted and automatically rendered by `ProvenanceDrawer.tsx`.

---

## 3. Frozen `package.json` & Pre-Installed Toolbox
`package.json` and `package-lock.json` are **FROZEN** during all autonomous `factory/**` and `factory-log/**` runs.
- NEVER modify `package.json` or `package-lock.json`, and NEVER run `npm install <pkg>` or `npm add`.
- Build with standard browser/Web APIs (`Intl`, `URL`, `TextEncoder`, `crypto.subtle`, Canvas/SVG, Clipboard API, `FileReader`) and the pre-installed client libraries already in `package.json`:
  - `lucide-react` (icons)
  - `recharts` (charts and visual plots)
  - `papaparse` (CSV/TSV parsing and serialization)
  - `js-yaml` (YAML v5 — use named imports `import { load, dump } from 'js-yaml'`, no default export)
  - `marked` (Markdown parsing)
  - `diff` (text and structured diffs)
  - `zod` (Zod v4 runtime schema validation)
  - `lz-string` (URL-hash compression for shareable offline links)
  - `react` / `react-dom` (React 19) & Tailwind CSS v4
- **Bundle budget**: `verify-tool.mjs` measures total uncompressed JS transferred on the tool page (`<= 150 KB` scores `20/20`; `<= 300 KB` scores `12/20`, which still yields `92/100` overall; `> 300 KB` drops to `5/20`). Keep tool code lean and import only what you need.

### Authorized Free Skills & Tools ($0 Extra Cost)
The user has authorized using free skills and zero-monthly-fee tools/services without extra billing:
- **Repo-embedded skills** (read and apply on every cycle):
  - `.agents/skills/factory-cycle/SKILL.md` (daily autonomous cycle SOP)
  - `.agents/skills/product-craft/SKILL.md` (zero-AI-slop UX, dark editorial tokens, mobile/a11y, `<300 KB` bundle craft)
  - `.agents/skills/growth-and-revenue/SKILL.md` (high-WTP B2B archetypes, monetization ladder, SEO/OG cards, pivot triggers)
- **Local free scripts** (run via `npx tsx`):
  - `scripts/generate-og.mjs` (renders `1200x630` OG preview cards via already-installed Playwright Chromium, zero network/fonts)
  - `scripts/ping-indexnow.mjs` (free IndexNow instant search submission; also automated via `.github/workflows/indexnow-ping.yml`)
  - `scripts/publish-releases.mjs` (free GitHub Releases publishing using built-in `GITHUB_TOKEN`; automated via `.github/workflows/tool-release.yml`)
  - `scripts/collect-metrics.mjs`, `scripts/collect-trends.mjs`, `scripts/verify-tool.mjs`, `scripts/ci-validate.mjs`
- **Free-tier infrastructure & APIs**: GitHub (public repo, Actions, Releases, Sponsors), Cloudflare Pages/Functions/KV (`METRICS_KV` free tier), and keyless public APIs (Hacker News, Reddit public JSON, GitHub public REST API). *(Note: Starting Jan 2027, the founder has allocated a ~¥3,000/mo budget specifically for a custom domain and payment rail readiness; never add paid SaaS/API billing without explicit approval.)*
- **Zero-monthly-fee monetization platforms** *(activate only after demand is proven)*: Stripe Payment Links, Lemon Squeezy, Gumroad, Polar.sh, or GitHub Sponsors.
- **Requesting a new free package**: Keep `package.json` frozen during autonomous runs. If a strategic pivot genuinely requires a new free npm dependency, record the exact package name, license, and business justification in `data/meetings/YYYY-MM-DD.json` (`pivot_summary`) for human approval.

---

## 4. Interactive, Accessibility, SEO & Provenance Contract (Hard Gate)
Every tool lives in `src/tools/<slug>/index.tsx` and exports its React component as `default`. `src/lib/tool-loader.ts` discovers modules dynamically via `import.meta.glob('../tools/*/index.tsx')` — never edit shared routing or layout files.

Every tool MUST satisfy all of the following (verified automatically by `npx tsx scripts/verify-tool.mjs <slug>`):
1. **Required test hooks**:
   - `[data-testid="sample-btn"]`: visible, enabled button that loads realistic sample data and triggers output computation.
   - `[data-testid="tool-output"]`: visible output container whose text, HTML, or form control state changes and is non-empty after clicking `[data-testid="sample-btn"]`.
2. **Zero runtime errors**: `0` browser `console.error` messages, `0` uncaught `pageerror` exceptions, and `0` blocked external requests.
3. **Accessibility (`axe-core`)**: `0` `critical` and `0` `serious` violations. Always bind `<label htmlFor>` or `aria-label` on inputs/selects/buttons, preserve accessible heading hierarchy, support keyboard navigation, and meet WCAG AA contrast.
4. **Responsive layout**: `<= 1px` horizontal overflow (`scrollWidth - innerWidth`) at both Desktop (`1280x800`) and Mobile (`390x844`).
5. **SEO & Provenance**: `src/pages/tools/[slug].astro` and `src/components/ProvenanceDrawer.tsx` automatically render `<title>`, `<meta name="description">`, and `data-testid="provenance-drawer"` with the clickable `https://` `source_url` link from `data/tools/<slug>.json`. Do not duplicate or break this wrapper.

---

## 5. Metadata & Log Schemas (`src/lib/schemas.ts`)
- **`data/tools/<slug>.json` (`ToolMetaSchema`)**:
  - `slug`: lowercase kebab-case (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`) matching `src/tools/<slug>/` and branch suffix
  - `title`: concise English tool name
  - `summary`: clear 1-sentence description used for catalog card and `<meta name="description">`
  - `category`: MUST be one of `devtools`, `converters`, `analyzers`, `calculators`, `visualizers`, `ai-workflow`
  - `keywords`: non-empty string array
  - `created_at`: ISO 8601 datetime with offset (e.g., `2026-12-16T06:00:00Z`)
  - `source_url`: valid `https://` URL to original thread/issue
  - `source_platform`: one of `hackernews`, `reddit`, `github`, `web`
  - `problem_summary`: concise explanation of the real practitioner problem
  - `why_selected`: explanation of why it fits a 100% client-side micro-tool
  - `ideation_score`: integer `0..100` (`>= 75` required to build; `>= 80` required for Phase B auto-merge)
  - `rubric_breakdown`: object with integer fields `real_pain` (`0..25`), `client_fit` (`0..20`), `uniqueness` (`0..20`), `shareability_seo` (`0..20`), `monetization` (`0..15`). **`rubric_breakdown` sum MUST strictly equal `ideation_score`.**
  - `build_notes`: non-empty string array documenting key engineering choices
  - `launch_drafts`: `{ x, hn, reddit }` non-empty English drafts tailored to the shipped tool
- **`data/rejected/<YYYY-MM-DD>-<slug>.json` (`RejectedTopicSchema`)**:
  - `{ id, topic, source_url, reason, rejected_at, keywords }`
- **`data/runs/<YYYY-MM-DD>.json` (`RunLogSchema`)**:
  - `{ date: "YYYY-MM-DD", status: "shipped" | "skipped" | "rejected" | "failed", reason, candidates_evaluated, selected_slug?, created_at }`

---

## 6. Strict Branch & Path Allowlists (Conflict-Free State)
To prevent merge conflicts across concurrent PRs, shared files are forbidden on factory branches:
- **`data/meetings/<YYYY-MM-DD>.json` (`MeetingMinutesSchema`)**:
  - `{ date, days_remaining, metrics_snapshot, perspectives: { ceo, growth, product, monetization, skeptic }, decision: "continue" | "refine" | "pivot", active_strategy, today_action: "build-tool" | "pivot-site" | "skip", pivot_summary?, created_at }`
- **Tool branch (`factory/YYYY-MM-DD-<slug>`)** may ONLY create/modify files matching:
  - `src/tools/<slug>/**`
  - `data/tools/<slug>.json`
  - `data/guides/<slug>.json` (SEO technical guide matching `GuideSchema`, rendered at `/guides/<slug>/`)
  - `data/meetings/YYYY-MM-DD.json` (matching the branch date)
  - `public/previews/<slug>/**` (`og.png` `1200x630` social card generated by `scripts/generate-og.mjs`, plus optional screenshots)
  *(Do NOT write `data/runs/*.json` on a `factory/**` branch.)*
- **Log branch (`factory-log/YYYY-MM-DD`)** may ONLY create/modify `.json` files matching:
  - `data/rejected/**`
  - `data/runs/**`
  - `data/meetings/**`
- **Pivot branch (`factory-pivot/YYYY-MM-DD-<slug>`)** (only when `data/meetings/YYYY-MM-DD.json` records `decision: "pivot"`):
  - May modify `src/**`, `data/**`, `public/**` (EXCEPT `public/_headers`), `AGENTS.md`, and `.agents/skills/**`.
  - **Strictly forbidden** even during a pivot: `package.json`, `package-lock.json`, `public/_headers`, `.github/**`, `scripts/ci-validate.mjs`, `src/lib/ci-guardrails.ts`, `.agents/environment.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`.
- **Never touch** `package.json`, `package-lock.json`, `src/pages/**`, `src/layouts/**`, `src/components/**`, `src/lib/**`, `src/styles/**`, `public/_headers`, `.github/**`, `.agents/**`, or `AGENTS.md` during autonomous runs.
- **Never commit** `.tmp/`, `dist/`, `playwright-report/`, or `debug.log`.

---

## 7. Prohibited Domains (Legal, Medical, Financial & Trademark Bans)
Immediately reject any topic involving:
- **Medical**: diagnosis, symptom checking, treatment/dosage calculation, clinical or health advice
- **Legal / Tax**: legal advice, contract/lawsuit counsel, tax evasion, IRS/tax filing advice
- **Financial**: investment advice, stock/crypto/forex trading signals, price predictions, guaranteed-return schemes
- **Trademark / IP**: direct clones or replicas of proprietary paid SaaS brands (e.g., Notion/Figma/Excel/ChatGPT clones), paywall bypassers, keygens, or scraped paywalled content.

---

## 8. Mandatory Verification Gate Before `git push`
Before pushing any `factory/**` branch, ALL of the following MUST exit `0`:
```bash
npm test
npm run typecheck
npm run build
npx tsx scripts/verify-tool.mjs <slug> --out .tmp/<slug>-verify.json
npx tsx scripts/ci-validate.mjs --branch factory/YYYY-MM-DD-<slug> --files <comma-separated-changed-files> --quality-report .tmp/<slug>-verify.json
```
Fix all failures until `hardGatesPassed: true` and `score >= 85` (minimum CI gate `70`, Phase B auto-merge `85`).
