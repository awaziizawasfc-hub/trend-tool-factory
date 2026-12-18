---
name: factory-cycle
description: Execute one unattended daily Trend-to-Tool Factory cycle in Antigravity Web Remote Agents (sync main, check open ready-for-review PR cap, collect & score trends, build and verify one 100% client-side micro-tool or log skipped/rejected status, and push branch).
---

# Daily Factory Cycle SOP

Execute this deterministic sequence once per scheduled run. Obey every rule in `AGENTS.md` without exception. Never push directly to `main`, never require local-only MCPs or `gh` CLI auth, and never commit `.tmp/`, `dist/`, or `debug.log`.

---

## Step 1: Sync `main` and Compute UTC Run Date

```bash
git checkout main
git pull origin main
TODAY="$(date -u +%Y-%m-%d)"
```

Verify the working tree is clean (`git status --short`). If `data/runs/${TODAY}.json` already exists on `main`, check whether today's cycle already completed and exit cleanly unless explicitly instructed to run an extra cycle.

---

## Step 2: Check Open `ready-for-review` PR Cap (`>= 3`)

Query the public GitHub REST API directly from `origin` (do NOT depend on `gh` CLI authentication; note that `needs-human-review` PRs are excluded from this cap):

```bash
REPO_PATH="$(node -e "const u=require('node:child_process').execSync('git remote get-url origin',{encoding:'utf8'}).trim();const m=u.match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/);if(!m)process.exit(1);console.log(m[1])")"

node -e "
  const repo = process.argv[1];
  const today = process.argv[2];
  const res = await fetch('https://api.github.com/repos/' + repo + '/pulls?state=open&per_page=100', {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'trend-tool-factory' }
  });
  if (!res.ok) throw new Error('GitHub API HTTP ' + res.status);
  const prs = await res.json();
  const readyCount = prs.filter(pr => Array.isArray(pr.labels) && pr.labels.some(l => l.name === 'ready-for-review')).length;
  const todayOpen = prs.filter(pr => pr.head?.ref?.startsWith('factory/' + today + '-') || pr.head?.ref === 'factory-log/' + today).map(pr => pr.head.ref);
  console.log(JSON.stringify({ readyCount, todayOpen }));
" "$REPO_PATH" "$TODAY"
```

- If `todayOpen` is non-empty, exit cleanly without creating a duplicate PR for the same UTC day.
- If `readyCount >= 3`:
  1. Create the log branch: `git checkout -b "factory-log/${TODAY}"`
  2. Write `data/runs/${TODAY}.json` matching `RunLogSchema`:
     ```json
     {
       "date": "YYYY-MM-DD",
       "status": "skipped",
       "reason": "open-pr-cap-reached",
       "candidates_evaluated": 0,
       "created_at": "YYYY-MM-DDTHH:MM:SSZ"
     }
     ```
  3. Validate:
     ```bash
     npx tsx scripts/ci-validate.mjs --branch "factory-log/${TODAY}" --files "data/runs/${TODAY}.json"
     ```
  4. Commit and push:
     ```bash
     git add "data/runs/${TODAY}.json"
     git commit -m "chore(factory): skip ${TODAY} run (open-pr-cap-reached)"
     git push origin "factory-log/${TODAY}"
     ```
  5. Stop here.

---

## Step 2.5: Collect Real Usage & Revenue-Intent Metrics (`collect-metrics.mjs`)

Fetch the live aggregate usage & Pro-waitlist demand brief before scoring new trend candidates:

```bash
npx tsx scripts/collect-metrics.mjs --out .tmp/metrics-brief.json
```

Inspect `.tmp/metrics-brief.json` (`status`, `categoryPerformance`, `topTools`, `monetizationCandidates`, `guidance`):
- **Hard vertical constraint (`LLM Ops Lab` pivot)**: Score ONLY **Local LLM & AI Infrastructure** candidates (VRAM/KV cache, quantization, inference speed, GPU cloud vs local TCO, RAG/token cost, `llama.cpp`/`vLLM`/`Ollama`/`MLX` configs, batch eval sizing). Immediately skip/deprioritize off-vertical general developer topics even if popular on HN.
- When `status === "active"`, **favor `double-down` categories**, build adjacent workflow companions for `monetizationCandidates`, and **avoid `deprioritize` categories** (high views with low engagement and zero Pro demand).
- When `status === "cold-start"` (or if the endpoint is temporarily unreachable), follow the guidance to prioritize high-willingness-to-pay B2B developer, AI-infrastructure, security/compliance, and data-engineering tools with clear Pro/Bulk/API upgrade paths.
- Mention explicitly in `data/tools/<slug>.json`'s `why_selected` field how `.tmp/metrics-brief.json` informed the selection.

---

## Step 2.6: Daily Pre-Work Company Boardroom Meeting & Pivot Gate

**Before doing any trend selection or coding**, read `.agents/skills/growth-and-revenue/SKILL.md` and hold a candid, non-sycophantic 5-perspective company boardroom meeting reviewing:
- `.tmp/metrics-brief.json` (real `/api/stats` views, engaged users, CTA clicks, `pro_requests`)
- Recent meeting minutes in `data/meetings/*.json` (up to the last 7 runs)
- Existing tools in `data/tools/*.json`
- Days remaining until the **30-day revenue survival deadline (`2027-01-19`)**

Challenge the project ruthlessly from all 5 independent perspectives:
1. **CEO / Revenue**: Are we actually moving toward verifiable revenue before `2027-01-19`, or just producing busywork?
2. **Growth / Distribution**: How will real buyers discover this without relying on luck? Which tools have real HN/Reddit/SEO pull?
3. **Product / UX**: Are our tools repeat-use, defensible workflows or disposable one-off demos?
4. **Monetization / Sales**: Who has budget, and what exact paid upgrade (`Pro $9/mo`, `Team/API $29/mo`, sponsor, or paid vertical SaaS/CLI) would they pay for right now?
5. **Skeptic / Devil's Advocate**: Why might this entire project fail and deserve to be scrapped or pivoted today?

Record today's minutes in `data/meetings/${TODAY}.json` matching `MeetingMinutesSchema` (`date`, `days_remaining`, `metrics_snapshot`, `perspectives: { ceo, growth, product, monetization, skeptic }`, `decision: "continue" | "refine" | "pivot"`, `active_strategy`, `today_action: "build-tool" | "pivot-site" | "skip"`, optional `pivot_summary`, `created_at`).

### Decision Branch (Full Strategic Pivot Authority)
- **`continue` or `refine`**: Carry `active_strategy` into Steps 3–7, and commit `data/meetings/${TODAY}.json` alongside the tool on `factory/${TODAY}-<slug>` (or alongside the log on `factory-log/${TODAY}` if skipping/rejecting).
- **`pivot`** (when the current strategy cannot realistically produce revenue before `2027-01-19` — e.g., prolonged near-zero traffic/engagement/Pro intent, wrong audience, or a far stronger monetizable vertical emerges):
  1. Create branch `factory-pivot/${TODAY}-<pivot-slug>`.
  2. Write `data/meetings/${TODAY}.json` with `"decision": "pivot"`, `"today_action": "pivot-site"`, and a concrete `"pivot_summary"`.
  3. Execute the pivot directly across allowed paths (`src/**`, `data/**`, `public/**` **except** `public/_headers`, `AGENTS.md`, `.agents/skills/**`) — you are explicitly authorized to reposition the homepage, re-theme messaging, retire/rewrite weak offerings, upgrade monetization flows, narrow to a single high-WTP vertical, or update `AGENTS.md` / `SKILL.md` for future runs.
  4. **Never touch** `package.json`, `package-lock.json`, `.github/**`, `public/_headers`, `scripts/ci-validate.mjs`, `src/lib/ci-guardrails.ts`, `.agents/environment.json`, `astro.config.mjs`, `tsconfig.json`, or `vitest.config.ts`.
  5. Run `npm test`, `npm run typecheck`, `npm run build`, `npx tsx scripts/verify-tool.mjs <slug> --out .tmp/verify.json`, and `npx tsx scripts/ci-validate.mjs --branch "factory-pivot/${TODAY}-<pivot-slug>" --files "$CHANGED_FILES" --quality-report .tmp/verify.json`. Fix until green, clean `.tmp/`, commit, and `git push origin "factory-pivot/${TODAY}-<pivot-slug>"`.
  6. Stop here for the day.

---

## Step 3: Collect & Deduplicate Trend Candidates

Run the free trend collector script:

```bash
npx tsx scripts/collect-trends.mjs --out .tmp/trend-candidates.json
```

Inspect `.tmp/trend-candidates.json` (`count`, `warnings`, `candidates`). The script already deduplicates against `data/tools/*.json` and `data/rejected/*.json` and filters banned topics.

- If `count < 5` or `warnings` indicates upstream rate-limiting/errors (e.g., Reddit HTTP 429), supplement with the Remote Agent's built-in web search for recent English developer/productivity pain points on Hacker News, Reddit (`r/webdev`, `r/SideProject`, `r/productivity`, `r/LocalLLaMA`, `r/excel`, `r/selfhosted`), or GitHub Discussions/Issues.
- Cross-check any web-searched candidate manually against `data/tools/*.json`, `data/rejected/*.json`, and `AGENTS.md` Section 7 bans before scoring.

---

## Step 4: Score Top 5 Candidates (`ideation_score` Rubric)

Evaluate up to the top 5 distinct, non-banned candidates using the 100-point ideation rubric:

| Dimension | Max | Criteria |
| --- | ---: | --- |
| `real_pain` | 25 | Concrete, recurring pain point backed by authentic discussion (`source_url`) |
| `client_fit` | 20 | Solvable 100% offline in the browser with zero external requests or keys |
| `uniqueness` | 20 | Clear differentiation vs existing `data/tools/*.json` and generic wrappers |
| `shareability_seo` | 20 | High search intent, shareable compressed URL state/export, HN/Reddit fit |
| `monetization` | 15 | Clear AI-infra / MLOps / DevOps buyer fit supporting the `$19 one-time` Pro CLI Pack or `$29/mo` Team CI upgrade on `/pro/` |

Ensure `ideation_score === real_pain + client_fit + uniqueness + shareability_seo + monetization`. When `metrics-brief.json` reports `status: "active"`, apply a strict tie-breaker in favor of `double-down` categories and `monetizationCandidates`, and do NOT pick `deprioritize` categories unless there is an exceptional verified pain signal.

### Gate: Reject if Top Score `< 75`

If the highest-scoring valid candidate has `ideation_score < 75`:
1. `git checkout -b "factory-log/${TODAY}"`
2. Write `data/rejected/${TODAY}-<slug>.json` matching `RejectedTopicSchema`:
   ```json
   {
     "id": "YYYY-MM-DD-<slug>",
     "topic": "<candidate title>",
     "source_url": "https://...",
     "reason": "Ideation score <score>/100 below 75 threshold: <short rationale>",
     "rejected_at": "YYYY-MM-DDTHH:MM:SSZ",
     "keywords": ["keyword-one", "keyword-two"]
   }
   ```
3. Write `data/runs/${TODAY}.json` (`status: "rejected"`, `reason`, `candidates_evaluated`, `created_at`).
4. Validate:
   ```bash
   npx tsx scripts/ci-validate.mjs --branch "factory-log/${TODAY}" --files "data/rejected/${TODAY}-<slug>.json,data/runs/${TODAY}.json"
   ```
5. Commit ONLY those `.json` files and push:
   ```bash
   git add "data/rejected/${TODAY}-<slug>.json" "data/runs/${TODAY}.json"
   git commit -m "chore(factory): log rejected candidate for ${TODAY}"
   git push origin "factory-log/${TODAY}"
   ```
6. Stop here.

*(Note: Score `75-79` still builds and opens a PR; under Phase B it receives `needs-human-review`, while `>= 80` combined with `ci_quality_score >= 85` auto-merges.)*

---

## Step 5: Implement Tool & Metadata on `factory/YYYY-MM-DD-<slug>`

Choose a clean lowercase kebab-case `<slug>` (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) not present in `data/tools/`.

1. Create the feature branch:
   ```bash
   git checkout -b "factory/${TODAY}-<slug>"
   ```
2. Implement the tool inside `src/tools/<slug>/index.tsx` (plus optional modular helper files inside `src/tools/<slug>/`):
   - Read and apply `.agents/skills/product-craft/SKILL.md` (3-second utility, dark editorial CSS tokens, repeat-use export/share hash, WCAG AA, `390px` mobile zero-overflow, `<300 KB` JS budget) and `.agents/skills/growth-and-revenue/SKILL.md` (SEO phrasing, monetization ladder, launch drafts).
   - Default-export the React component; do NOT modify `src/lib/tool-loader.ts`, `src/pages/**`, `src/layouts/**`, `src/components/**`, `package.json`, or `package-lock.json`.
   - Enforce all `AGENTS.md` constraints: English-only UI, 100% offline (zero `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `eval`, `new Function`, external `<script>`, external fonts/CDNs), CSS custom properties from `src/styles/global.css`, accessible labels/headings, zero horizontal overflow on desktop & mobile, lean total page JS (`<= 300 KB`, ideally `<= 150 KB`).
   - Expose visible, enabled `[data-testid="sample-btn"]` and visible `[data-testid="tool-output"]` whose text, HTML, or form control state measurably changes and becomes non-empty when clicking `[data-testid="sample-btn"]`.
   - Use `lz-string` URL-hash share links and copy/download actions where helpful.
3. Write `data/tools/<slug>.json` matching `ToolMetaSchema`:
   - Valid `category` (`devtools` | `converters` | `analyzers` | `calculators` | `visualizers` | `ai-workflow`)
   - Valid `https://` `source_url` and `source_platform` (`hackernews` | `reddit` | `github` | `web`)
   - Exact `rubric_breakdown` sum equal to `ideation_score`
   - Tailored, non-spammy English `launch_drafts` for `x`, `hn`, and `reddit`
4. Write `data/guides/<slug>.json` matching `GuideSchema` (zero-fluff English technical guide linking directly to `/tools/<slug>/` so `/guides/<slug>/`, `sitemap.xml`, `rss.xml`, IndexNow, and GitHub Releases automatically distribute every shipped tool with zero manual logins):
   - Fields: `slug` (same as tool `<slug>`), `title`, `description`, `tool_slug`, `keywords`, `published_at` (ISO 8601 datetime with offset), `reading_minutes` (`1..30`), `body_markdown` (concise practitioner guide covering real edge cases and linking to `/tools/<slug>/`).

---

## Step 6: Run Full Local Verification Gate (Fix Until Green)

Run the OG card generator and all verification commands, fixing every warning/failure before committing:

```bash
npx tsx scripts/generate-og.mjs --slug "<slug>"
npm test
npm run typecheck
npm run build
npx tsx scripts/verify-tool.mjs "<slug>" --out ".tmp/${slug}-verify.json"
```

Running `scripts/generate-og.mjs --slug "<slug>"` **before** `npm run build` writes `public/previews/${slug}/og.png` (`1200x630`) so `src/pages/tools/[slug].astro` wires it directly into `og:image` and `twitter:card` (`summary_large_image`) and copies it into `dist/`.

Optionally, after `npm run build` completes, pass `--screenshots-dir "public/previews/${slug}"` to `scripts/verify-tool.mjs` if you want to capture preview screenshots (`desktop.png` / `mobile.png`) into `public/previews/<slug>/` (never commit files from `.tmp/`):

```bash
npx tsx scripts/verify-tool.mjs "<slug>" --out ".tmp/${slug}-verify.json" --screenshots-dir "public/previews/${slug}"
```

Inspect `.tmp/${slug}-verify.json` and confirm:
- `hardGatesPassed === true`
- `score >= 85` (fix any `axe` violations, horizontal overflow, bundle bloat, or sample interaction gaps until `score >= 85`, or cleanly `>= 70` if blocked solely by bundle size of an essential chart/parser library).

Then run the exact CI validation contract against your staged/changed files (remember: ONLY `src/tools/<slug>/**`, `data/tools/<slug>.json`, and optional `public/previews/<slug>/**` are allowed on `factory/YYYY-MM-DD-<slug>` — do NOT write `data/runs/*.json` here):

```bash
CHANGED_FILES="$(
  {
    git diff --no-renames --name-only origin/main...HEAD 2>/dev/null || true
    git diff --no-renames --name-only --cached
    git diff --no-renames --name-only
    git ls-files -o --exclude-standard
  } | awk 'NF && !seen[$0]++' | paste -sd, -
)"
npx tsx scripts/ci-validate.mjs \
  --branch "factory/${TODAY}-${slug}" \
  --files "$CHANGED_FILES" \
  --quality-report ".tmp/${slug}-verify.json"
```

Confirm `ci-validate.mjs` exits `0` with `"ok": true`, `"hardGatesPassed": true`, `"errors": []`, and `"violations": []`.

*(Remember: on `factory/${TODAY}-<slug>`, include `data/meetings/${TODAY}.json` in your commit alongside `src/tools/<slug>/**` and `data/tools/<slug>.json` so the daily boardroom minutes are published to `/boardroom/`.)*

---

## Step 7: Commit Allowed Files & Push

1. Remove `.tmp/` and any stray `debug.log` so the workspace stays clean (never `git add` temporary artifacts).
2. Double-check `git status` shows ONLY `src/tools/<slug>/**`, `data/tools/<slug>.json`, and optional `public/previews/<slug>/**`.
3. Stage, commit, and push:
   ```bash
   git add "src/tools/${slug}" "data/tools/${slug}.json" "data/guides/${slug}.json" "data/meetings/${TODAY}.json" "public/previews/${slug}"
   git commit -m "feat(tool): add ${slug}"
   git push origin "factory/${TODAY}-${slug}"
   ```
4. Report the pushed branch, `ideation_score`, `ci_quality_score`, and `source_url` clearly in the session summary. GitHub Actions (`factory-pr.yml`) will open the PR, run independent verification, apply labels, and handle Phase A/B release routing.
