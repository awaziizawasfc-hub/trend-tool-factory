# Autonomous Trend-to-Tool Factory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete `trend-tool-factory` monorepo: an Astro+React English micro-tool hub, independent Playwright+axe-core verifier, deterministic GitHub Actions CI & Phase A→B auto-merge guardrails, free public trend collector, repo-embedded Antigravity Web Remote Agents brain, Seed Tool #1 (`cron-human-lab`), and `SETUP.md`.

**Architecture:** Conflict-free per-file state (`data/tools/<slug>.json`, `data/rejected/`, `data/runs/`) eliminates merge conflicts across concurrent PRs, while Astro's build-time catalog and dynamic Vite glob loader (`src/tools/<slug>/index.tsx`) register tools without editing shared files. Strict Cloudflare `_headers` CSP plus static CI scanning enforce 100% client-side offline execution, and two-stage scoring (`ideation_score` + independent `ci_quality_score`) prevents silent stalls in Phase B.

**Tech Stack:** Astro, React, TypeScript, Tailwind CSS, Zod, Vitest, Playwright, `@axe-core/playwright`, `js-yaml`, GitHub Actions, Cloudflare Pages, Antigravity Web (Remote Agents + Cloud Automations).

**Spec:** `docs/superpowers/specs/2026-12-16-autonomous-tool-factory-design.md`

---

## Global Constraints

- Zero extra paid billing: runs within the user's existing Antigravity Remote Agents plan + GitHub public repo free tier + Cloudflare Pages free tier.
- 100% client-side offline tools: Cloudflare `_headers` CSP `connect-src 'self'`; static CI ban on `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon`, `eval`, `new Function`, external `<script>`, and dynamic `import("http...")` inside `src/tools/**` (plain `<a href="https://...">` provenance links allowed).
- Frozen `package.json` & lockfile during autonomous `factory/**` runs; curated utility toolbox pre-installed upfront (`lucide-react`, `recharts`, `papaparse`, `js-yaml`, `marked`, `diff`, `zod`, `lz-string`).
- Conflict-free per-file state: `factory/YYYY-MM-DD-<slug>` may ONLY modify `src/tools/<slug>/**`, `data/tools/<slug>.json`, and `public/previews/<slug>/**`; `factory-log/YYYY-MM-DD` may ONLY modify `data/rejected/**` and `data/runs/**`.
- Phase A (`AUTO_MERGE_ENABLED=false`): passing tool PRs labeled `ready-for-review` (max 3 open cap); `factory-log/**` auto-merges on pass.
- Phase B (`AUTO_MERGE_ENABLED=true`): auto-squash-merge if hard gates pass AND `ideation_score >= 80` AND `ci_quality_score >= 85`; middle band (`ideation_score` 75–79 or `ci_quality_score` 70–84) labeled `needs-human-review` (excluded from 3-PR cap, auto-closed after 7 days); `< 70` or hard-gate failure labeled `ci-failed`.
- Interactive tool contract: every tool island MUST expose `[data-testid="sample-btn"]` (1-click sample preset) and `[data-testid="tool-output"]` (observable output region).
- Remote Agents compatibility: all rules (`AGENTS.md`), skills (`.agents/skills/`), runtime config (`.agents/environment.json`), and memory (`data/`) live in the repo; no local-only MCP servers or `gh` CLI auth required inside Remote Agents.

## Review Focus

1. Path traversal or cross-tool/config tampering on `factory/*` branches (e.g. `src/tools/other/index.tsx`, `src/tools/foo/../../pages/index.astro`, `package.json`, `.github/workflows/factory-pr.yml`) → blocked by `validateChangedPaths` (Task 2).
2. Indirect/obfuscated network or code-eval calls (`globalThis.fetch`, `window['fetch']`, `import('https://...')`, `<script src="https://...">`) without false-positiving on `<a href="https://...">` provenance links → verified by `scanToolSourceSecurity` (Task 2).
3. Partial upstream feed outage (e.g. Reddit HTTP 429/503 while Hacker News succeeds) → collector must degrade gracefully, return valid candidates, and log warnings without crashing (Task 4).
4. Duplicate slug or previously rejected topic recurring across stateless daily runs → filtered by `deduplicateCandidates` (Task 4) and rejected by catalog/CI uniqueness validation (Tasks 1 & 2).
5. Broken tool island (uncaught runtime error, empty output after clicking `[data-testid="sample-btn"]`, or `390px` mobile horizontal overflow) → caught deterministically by `verify-tool.mjs` & `computeCiQualityScore` (Task 3).

---

## File Structure

- **Task 1 — Scaffold, Frozen Toolbox, Schemas & Build-Time Catalog:** `package.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `public/_headers`, `src/config/site.ts`, `src/lib/schemas.ts`, `src/lib/catalog.ts`, `tests/schemas-and-catalog.test.ts`
- **Task 2 — Deterministic CI Guardrails, Security Scanner & Phase A/B Decision Engine:** `src/lib/ci-guardrails.ts`, `scripts/ci-validate.mjs`, `tests/ci-guardrails.test.ts`
- **Task 3 — Independent Playwright + `axe-core` Verifier & Quality Scorer:** `src/lib/quality-scorer.ts`, `scripts/verify-tool.mjs`, `tests/quality-scorer.test.ts`
- **Task 4 — Free Public Pain-Point Collector & Deduplicator:** `src/lib/trend-collector.ts`, `scripts/collect-trends.mjs`, `tests/trend-collector.test.ts`
- **Task 5 — Public Hub Site, Dynamic Router, RSS/Registry & Seed Tool #1 (`cron-human-lab`):** `src/layouts/BaseLayout.astro`, `src/styles/global.css`, `src/lib/tool-loader.ts`, `src/components/ToolDirectory.tsx`, `src/components/ToolHost.tsx`, `src/components/ProvenanceDrawer.tsx`, `src/pages/index.astro`, `src/pages/tools/[slug].astro`, `src/pages/rss.xml.ts`, `src/pages/registry.json.ts`, `src/tools/cron-human-lab/index.tsx`, `data/tools/cron-human-lab.json`, `tests/cron-human-lab.test.ts`
- **Task 6 — Repo-Embedded Antigravity Brain, GitHub Actions A→B Workflows & `SETUP.md`:** `.agents/environment.json`, `AGENTS.md`, `.agents/skills/factory-cycle/SKILL.md`, `.github/workflows/factory-pr.yml`, `.github/workflows/factory-cleanup.yml`, `SETUP.md`, `tests/workflows-and-brain.test.ts`

---

### Task 1: Project Scaffold, Frozen Toolbox, Schemas & Build-Time Catalog

**Files:**
- Create: `package.json`, `astro.config.mjs`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `public/_headers`
- Create: `src/config/site.ts`, `src/lib/schemas.ts`, `src/lib/catalog.ts`
- Test: `tests/schemas-and-catalog.test.ts`

**Interfaces:**
- Consumes: none (foundational task)
- Produces:
  - `SITE_CONFIG` (`src/config/site.ts`)
  - `ToolMetaSchema`, `ToolMeta`, `RejectedTopicSchema`, `RejectedTopic`, `RunLogSchema`, `RunLog` (`src/lib/schemas.ts`)
  - `loadAllTools(toolsDir?: string): Promise<ToolMeta[]>`, `loadRejectedTopics(rejectedDir?: string): Promise<RejectedTopic[]>`, `filterTools(tools: ToolMeta[], opts: { query?: string; category?: string }): ToolMeta[]`, `buildRegistryJson(tools: ToolMeta[]): string`, `buildRssXml(tools: ToolMeta[], siteUrl: string): string` (`src/lib/catalog.ts`)

- [ ] **Step 1: Initialize project config, `public/_headers`, and install frozen dependencies**

Initialize `git init`, create `package.json` (with scripts `dev`, `build`, `preview`, `typecheck`, `test`), `astro.config.mjs` (static output, React + Tailwind integrations, `site` configured for Cloudflare Pages), `tsconfig.json` (strict TS), `vitest.config.ts`, `.gitignore` (`node_modules/`, `dist/`, `.astro/`, `.tmp/`, `playwright-report/`), `public/_headers` (strict CSP including `connect-src 'self'`, `script-src 'self' 'unsafe-inline'`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`), and `src/config/site.ts` (site name, English tagline, GitHub repo placeholder URL, sponsor link placeholder, categories enum).

Install the frozen utility toolbox upfront (`lucide-react`, `recharts`, `papaparse`, `js-yaml`, `marked`, `diff`, `zod`, `lz-string`) and dev dependencies (`astro`, `@astrojs/react`, `@astrojs/tailwind`, `react`, `react-dom`, `tailwindcss`, `typescript`, `@types/react`, `@types/react-dom`, `@types/papaparse`, `@types/js-yaml`, `@types/diff`, `vitest`, `playwright`, `@axe-core/playwright`), then install Playwright Chromium (`npx playwright install chromium`).

- [ ] **Step 2: Write failing tests in `tests/schemas-and-catalog.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ToolMetaSchema, RejectedTopicSchema, RunLogSchema } from '../src/lib/schemas';
import { loadAllTools, loadRejectedTopics, filterTools, buildRegistryJson, buildRssXml } from '../src/lib/catalog';

describe('schemas & catalog', () => {
  it('validates valid ToolMeta and rejects invalid slug or out-of-range ideation_score', () => {
    const valid = ToolMetaSchema.safeParse({
      slug: 'cron-human-lab',
      title: 'Cron & CRON_TZ Explainer',
      summary: 'Explains cron expressions and previews next runs offline.',
      category: 'devtools',
      keywords: ['cron', 'schedule', 'timezone'],
      created_at: '2026-12-16T00:00:00Z',
      source_url: 'https://news.ycombinator.com/item?id=1',
      source_platform: 'hackernews',
      problem_summary: 'Developers misread CRON_TZ DST shifts.',
      why_selected: 'High recurring pain with zero-backend browser fit.',
      ideation_score: 88,
      rubric_breakdown: { real_pain: 22, client_fit: 19, uniqueness: 17, shareability_seo: 17, monetization: 13 },
      build_notes: ['Built offline cron evaluator.'],
      launch_drafts: { x: 'Draft X', hn: 'Draft HN', reddit: 'Draft Reddit' },
    });
    expect(valid.success).toBe(true);
    expect(ToolMetaSchema.safeParse({ ...valid.data, slug: 'Bad_Slug!' }).success).toBe(false);
    expect(ToolMetaSchema.safeParse({ ...valid.data, ideation_score: 105 }).success).toBe(false);
  });

  it('rejects duplicate slugs in loadAllTools and returns [] when directories are missing', async () => {
    await expect(loadAllTools(join(tmpdir(), 'nonexistent-tools-dir-xyz'))).resolves.toEqual([]);
    await expect(loadRejectedTopics(join(tmpdir(), 'nonexistent-rej-dir-xyz'))).resolves.toEqual([]);
    const dir = mkdtempSync(join(tmpdir(), 'dup-tools-'));
    const sample = JSON.stringify({
      slug: 'dup-tool', title: 'Tool A', summary: 'Summary A', category: 'devtools',
      keywords: ['a'], created_at: '2026-12-16T00:00:00Z', source_url: 'https://example.com',
      source_platform: 'github', problem_summary: 'Pain', why_selected: 'Fit',
      ideation_score: 80, rubric_breakdown: { real_pain: 20, client_fit: 16, uniqueness: 16, shareability_seo: 16, monetization: 12 },
      build_notes: ['ok'], launch_drafts: { x: 'x', hn: 'h', reddit: 'r' },
    });
    writeFileSync(join(dir, 'a.json'), sample);
    writeFileSync(join(dir, 'b.json'), sample);
    await expect(loadAllTools(dir)).rejects.toThrow(/duplicate slug/i);
  });

  it('filters by category/query and escapes XML characters in buildRssXml and JSON in buildRegistryJson', () => {
    const tools = [{
      slug: 'xml-escape-test', title: 'A & B <Tool>', summary: 'Quotes "here" & \'there\'',
      category: 'converters' as const, keywords: ['xml', 'json'], created_at: '2026-12-16T00:00:00Z',
      source_url: 'https://example.com/?a=1&b=2', source_platform: 'reddit' as const,
      problem_summary: 'Pain', why_selected: 'Fit', ideation_score: 85,
      rubric_breakdown: { real_pain: 21, client_fit: 18, uniqueness: 16, shareability_seo: 17, monetization: 13 },
      build_notes: ['note'], launch_drafts: { x: 'x', hn: 'h', reddit: 'r' },
    }];
    expect(filterTools(tools, { category: 'converters', query: 'xml' })).toHaveLength(1);
    expect(filterTools(tools, { category: 'devtools' })).toHaveLength(0);
    const rss = buildRssXml(tools, 'https://tools.example.com');
    expect(rss).toContain('A &amp; B &lt;Tool&gt;');
    expect(rss).toContain('https://tools.example.com/tools/xml-escape-test');
    const registry = JSON.parse(buildRegistryJson(tools));
    expect(registry.count).toBe(1);
    expect(registry.tools[0].slug).toBe('xml-escape-test');
  });

  it('validates RejectedTopicSchema and RunLogSchema', () => {
    expect(RejectedTopicSchema.safeParse({
      id: '2026-12-16-sample', topic: 'Tax advice bot', source_url: 'https://example.com',
      reason: 'financial-advice-ban', rejected_at: '2026-12-16T06:00:00Z', keywords: ['tax'],
    }).success).toBe(true);
    expect(RunLogSchema.safeParse({
      date: '2026-12-16', status: 'skipped', reason: 'open-pr-cap-reached',
      candidates_evaluated: 5, created_at: '2026-12-16T06:05:00Z',
    }).success).toBe(true);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/schemas-and-catalog.test.ts`
Expected: FAIL with module not found for `../src/lib/schemas`.

- [ ] **Step 4: Implement `src/lib/schemas.ts` and `src/lib/catalog.ts`**

- `src/lib/schemas.ts`: Zod schemas enforcing lowercase kebab-case `slug` (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`), `category` enum (`'devtools' | 'converters' | 'analyzers' | 'calculators' | 'visualizers' | 'ai-workflow'`), `ideation_score` integer `0..100`, `rubric_breakdown` sum check, `RejectedTopicSchema`, and `RunLogSchema`.
- `src/lib/catalog.ts`: `loadAllTools`, `loadRejectedTopics`, `filterTools`, `buildRegistryJson`, `buildRssXml` (using strict XML entity escaping `& < > " '`, descending `created_at` sort, returning `[]` on missing directories, throwing on duplicate `slug` or invalid schema).

- [ ] **Step 5: Run tests and commit**

Run: `npx vitest run tests/schemas-and-catalog.test.ts && npm run typecheck`
Expected: PASS (all tests green, zero TS errors).

```bash
git add package.json package-lock.json astro.config.mjs tsconfig.json vitest.config.ts .gitignore public/_headers src/config/site.ts src/lib/schemas.ts src/lib/catalog.ts tests/schemas-and-catalog.test.ts
git commit -m "chore: scaffold project, frozen toolbox, schemas, and build-time catalog"
```

---

### Task 2: Deterministic CI Guardrails, Security Scanner & Phase A/B Decision Engine

**Files:**
- Create: `src/lib/ci-guardrails.ts`, `scripts/ci-validate.mjs`
- Test: `tests/ci-guardrails.test.ts`

**Interfaces:**
- Consumes: `ToolMetaSchema`, `RejectedTopicSchema`, `RunLogSchema`, `loadAllTools` (`src/lib/schemas.ts`, `src/lib/catalog.ts`)
- Produces:
  - `validateChangedPaths(branchName: string, changedFiles: string[]): { ok: boolean; kind: 'tool' | 'log' | 'invalid'; slug?: string; errors: string[] }`
  - `scanToolSourceSecurity(files: Array<{ path: string; content: string }>): { ok: boolean; violations: Array<{ path: string; rule: string; match: string }> }`
  - `decideReleaseAction(input: { kind: 'tool' | 'log'; hardGatesPassed: boolean; ideationScore?: number; ciQualityScore?: number; autoMergeEnabled: boolean }): { action: 'auto-merge' | 'label-only' | 'fail'; label?: 'ready-for-review' | 'needs-human-review' | 'ci-failed'; reason: string }`
  - CLI `node scripts/ci-validate.mjs --branch <name> --files <comma-separated-paths> [--quality-report <path>] [--auto-merge <true|false>]` (exits non-zero on hard-gate fail; outputs JSON decision to stdout).

- [ ] **Step 1: Write failing tests in `tests/ci-guardrails.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { validateChangedPaths, scanToolSourceSecurity, decideReleaseAction } from '../src/lib/ci-guardrails';

describe('ci-guardrails', () => {
  it('allows only scoped tool files for factory/YYYY-MM-DD-<slug> and blocks traversal or tampering', () => {
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', [
      'src/tools/cron-human-lab/index.tsx',
      'data/tools/cron-human-lab.json',
      'public/previews/cron-human-lab/desktop.png',
    ])).toEqual({ ok: true, kind: 'tool', slug: 'cron-human-lab', errors: [] });

    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['package.json']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['.github/workflows/factory-pr.yml']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['src/tools/other-tool/index.tsx']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['src/tools/cron-human-lab/../../pages/index.astro']).ok).toBe(false);
  });

  it('allows only data/rejected/** and data/runs/** on factory-log/YYYY-MM-DD branches', () => {
    expect(validateChangedPaths('factory-log/2026-12-16', [
      'data/rejected/2026-12-16-tax-bot.json',
      'data/runs/2026-12-16.json',
    ])).toEqual({ ok: true, kind: 'log', errors: [] });
    expect(validateChangedPaths('factory-log/2026-12-16', ['src/tools/x/index.tsx']).ok).toBe(false);
  });

  it('blocks direct and obfuscated network/eval calls while allowing <a href> provenance links', () => {
    const clean = scanToolSourceSecurity([{
      path: 'src/tools/safe/index.tsx',
      content: 'export default function Safe() { return <a href="https://news.ycombinator.com">Source</a>; }',
    }]);
    expect(clean.ok).toBe(true);

    const badSamples = [
      'fetch("https://evil.com")',
      'globalThis.fetch("https://evil.com")',
      'window["fetch"]("https://evil.com")',
      'new XMLHttpRequest()',
      'new WebSocket("wss://evil.com")',
      'eval("1+1")',
      'new Function("return 1")',
      'import("https://cdn.example.com/lib.js")',
      '<script src="https://cdn.example.com/lib.js"></script>',
    ];
    for (const snippet of badSamples) {
      const res = scanToolSourceSecurity([{ path: 'src/tools/bad/index.tsx', content: snippet }]);
      expect(res.ok, `Expected violation for: ${snippet}`).toBe(false);
    }
  });

  it('computes exact Phase A and Phase B release decisions across score boundaries', () => {
    expect(decideReleaseAction({ kind: 'log', hardGatesPassed: true, autoMergeEnabled: false }).action).toBe('auto-merge');
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ideationScore: 90, ciQualityScore: 95, autoMergeEnabled: false }))
      .toMatchObject({ action: 'label-only', label: 'ready-for-review' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ideationScore: 80, ciQualityScore: 85, autoMergeEnabled: true }).action)
      .toBe('auto-merge');
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ideationScore: 79, ciQualityScore: 95, autoMergeEnabled: true }))
      .toMatchObject({ action: 'label-only', label: 'needs-human-review' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ideationScore: 85, ciQualityScore: 84, autoMergeEnabled: true }))
      .toMatchObject({ action: 'label-only', label: 'needs-human-review' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ideationScore: 75, ciQualityScore: 70, autoMergeEnabled: true }))
      .toMatchObject({ action: 'label-only', label: 'needs-human-review' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ideationScore: 85, ciQualityScore: 69, autoMergeEnabled: true }))
      .toMatchObject({ action: 'fail', label: 'ci-failed' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: false, ideationScore: 95, ciQualityScore: 95, autoMergeEnabled: true }))
      .toMatchObject({ action: 'fail', label: 'ci-failed' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ci-guardrails.test.ts`
Expected: FAIL with module not found for `../src/lib/ci-guardrails`.

- [ ] **Step 3: Implement `src/lib/ci-guardrails.ts` and `scripts/ci-validate.mjs`**

- `validateChangedPaths`: Normalize POSIX paths, reject any `..` segments or leading `/`, parse `^factory/\d{4}-\d{2}-\d{2}-([a-z0-9-]+)$` vs `^factory-log/\d{4}-\d{2}-\d{2}$`, enforce strict prefix allowlists.
- `scanToolSourceSecurity`: Regex/token checks for forbidden network/eval/external-script primitives (including bracket access like `['fetch']` / `["eval"]`, `globalThis.fetch`, `new Function`, `import('http...')`, `<script src=...>`), without flagging HTML/JSX `<a href="...">`.
- `decideReleaseAction`: Exact Phase A/B table from Global Constraints.
- `scripts/ci-validate.mjs`: Validates changed paths, parses & schema-validates modified `data/tools/<slug>.json` (or `data/rejected/**` / `data/runs/**`), runs `loadAllTools` uniqueness check, scans `src/tools/<slug>/**` files, reads optional `--quality-report`, and prints the JSON release decision.

- [ ] **Step 4: Run tests and commit**

Run: `npx vitest run tests/ci-guardrails.test.ts && npm run typecheck`
Expected: PASS.

```bash
git add src/lib/ci-guardrails.ts scripts/ci-validate.mjs tests/ci-guardrails.test.ts
git commit -m "feat: add CI path allowlist, static security scanner, and Phase A/B gate"
```

---

### Task 3: Independent Playwright + `axe-core` Tool Verifier & Quality Scorer

**Files:**
- Create: `src/lib/quality-scorer.ts`, `scripts/verify-tool.mjs`
- Test: `tests/quality-scorer.test.ts`

**Interfaces:**
- Consumes: `ToolMeta` (`src/lib/schemas.ts`)
- Produces:
  - `QualityMetrics` interface (`consoleErrors: number`, `pageErrors: number`, `hasSampleBtn: boolean`, `hasToolOutput: boolean`, `outputChangedAfterSample: boolean`, `axeCriticalViolations: number`, `axeSeriousViolations: number`, `desktopOverflowPx: number`, `mobileOverflowPx: number`, `toolBundleBytes: number`, `hasSeoAndProvenance: boolean`)
  - `computeCiQualityScore(metrics: QualityMetrics): { hardGatesPassed: boolean; score: number; breakdown: Record<string, number>; failures: string[] }`
  - CLI `node scripts/verify-tool.mjs <slug> [--out <report.json>] [--screenshots-dir <dir>]` (starts local static server against `dist/`, inspects `/tools/<slug>`, clicks `[data-testid="sample-btn"]`, checks `[data-testid="tool-output"]` change, runs `@axe-core/playwright`, checks desktop `1280x800` & mobile `390x844` horizontal overflow, measures bundle JS size, writes report JSON, exits non-zero on hard-gate failure).

- [ ] **Step 1: Write failing tests in `tests/quality-scorer.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { computeCiQualityScore } from '../src/lib/quality-scorer';

const basePassing = {
  consoleErrors: 0, pageErrors: 0, hasSampleBtn: true, hasToolOutput: true,
  outputChangedAfterSample: true, axeCriticalViolations: 0, axeSeriousViolations: 0,
  desktopOverflowPx: 0, mobileOverflowPx: 0, toolBundleBytes: 45_000, hasSeoAndProvenance: true,
};

describe('quality-scorer', () => {
  it('awards 100 points when all gates and quality checks pass', () => {
    const res = computeCiQualityScore(basePassing);
    expect(res.hardGatesPassed).toBe(true);
    expect(res.score).toBe(100);
    expect(res.failures).toEqual([]);
  });

  it('fails hard gates when console/page errors occur or contract testids are missing', () => {
    expect(computeCiQualityScore({ ...basePassing, consoleErrors: 1 }).hardGatesPassed).toBe(false);
    expect(computeCiQualityScore({ ...basePassing, pageErrors: 1 }).hardGatesPassed).toBe(false);
    expect(computeCiQualityScore({ ...basePassing, hasSampleBtn: false }).hardGatesPassed).toBe(false);
    expect(computeCiQualityScore({ ...basePassing, hasToolOutput: false }).hardGatesPassed).toBe(false);
  });

  it('deducts points deterministically for axe violations, 390px mobile overflow, oversized bundle, and unchanged sample output', () => {
    const a11y = computeCiQualityScore({ ...basePassing, axeCriticalViolations: 1, axeSeriousViolations: 1 });
    expect(a11y.hardGatesPassed).toBe(true);
    expect(a11y.score).toBeLessThan(85);

    const overflow = computeCiQualityScore({ ...basePassing, mobileOverflowPx: 24 });
    expect(overflow.breakdown.layout).toBe(10);

    const heavy = computeCiQualityScore({ ...basePassing, toolBundleBytes: 400_000 });
    expect(heavy.breakdown.bundle).toBeLessThan(20);

    const staticOut = computeCiQualityScore({ ...basePassing, outputChangedAfterSample: false });
    expect(staticOut.breakdown.interactivity).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/quality-scorer.test.ts`
Expected: FAIL with module not found for `../src/lib/quality-scorer`.

- [ ] **Step 3: Implement `src/lib/quality-scorer.ts` and `scripts/verify-tool.mjs`**

- `computeCiQualityScore`: Hard-gate checks (`consoleErrors === 0`, `pageErrors === 0`, `hasSampleBtn`, `hasToolOutput`); scoring breakdown: `a11y` (30 max, minus 15/critical & 8/serious floored at 0), `layout` (20 max: 10 desktop `<= 1px`, 10 mobile `<= 1px`), `bundle` (20 max: `<= 150KB` => 20, `<= 300KB` => 12, `> 300KB` => 5), `interactivity` (15 max: `outputChangedAfterSample ? 15 : 0`), `seo` (15 max: `hasSeoAndProvenance ? 15 : 0`).
- `scripts/verify-tool.mjs`: Serves `dist/` over an ephemeral `127.0.0.1` HTTP server, runs Playwright Chromium against `/tools/<slug>`, records console/page errors, checks `[data-testid="sample-btn"]` & `[data-testid="tool-output"]` text/HTML diff before and after click, runs `AxeBuilder`, checks `document.documentElement.scrollWidth - window.innerWidth` at `1280x800` and `390x844`, optionally saves screenshots, computes `computeCiQualityScore`, writes report JSON, and cleanly tears down browser and server in `finally`.

- [ ] **Step 4: Run tests and commit**

Run: `npx vitest run tests/quality-scorer.test.ts && npm run typecheck`
Expected: PASS.

```bash
git add src/lib/quality-scorer.ts scripts/verify-tool.mjs tests/quality-scorer.test.ts
git commit -m "feat: add Playwright + axe-core verifier and CI quality scorer"
```

---

### Task 4: Free Public Pain-Point Collector & Deduplicator

**Files:**
- Create: `src/lib/trend-collector.ts`, `scripts/collect-trends.mjs`
- Test: `tests/trend-collector.test.ts`

**Interfaces:**
- Consumes: `loadAllTools`, `loadRejectedTopics` (`src/lib/catalog.ts`), `ToolMeta`, `RejectedTopic` (`src/lib/schemas.ts`)
- Produces:
  - `TrendCandidate` interface (`id`, `source`: `'hackernews' | 'reddit' | 'github'`, `title`, `url`, `score`, `comments`, `keywords: string[]`, `snippet: string`)
  - `normalizeHnItem(raw: unknown): TrendCandidate | null`
  - `normalizeRedditPost(raw: unknown, subreddit: string): TrendCandidate | null`
  - `normalizeGithubItem(raw: unknown): TrendCandidate | null`
  - `filterBannedTopics(candidates: TrendCandidate[]): { kept: TrendCandidate[]; excluded: Array<{ candidate: TrendCandidate; reason: string }> }`
  - `deduplicateCandidates(candidates: TrendCandidate[], existingTools: ToolMeta[], rejectedTopics: RejectedTopic[]): TrendCandidate[]`
  - `collectCandidates(opts: { fetchJson: (url: string) => Promise<unknown>; existingTools: ToolMeta[]; rejectedTopics: RejectedTopic[] }): Promise<{ candidates: TrendCandidate[]; warnings: string[] }>`
  - CLI `node scripts/collect-trends.mjs [--out .tmp/trend-candidates.json]`

- [ ] **Step 1: Write failing tests in `tests/trend-collector.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  normalizeHnItem, normalizeRedditPost, normalizeGithubItem,
  filterBannedTopics, deduplicateCandidates, collectCandidates,
} from '../src/lib/trend-collector';

describe('trend-collector', () => {
  it('normalizes HN, Reddit, and GitHub payloads and rejects malformed records', () => {
    expect(normalizeHnItem({ id: 42, title: 'Ask HN: Best offline cron parser?', url: '', score: 90, descendants: 34 }))
      .toMatchObject({ source: 'hackernews', url: 'https://news.ycombinator.com/item?id=42', score: 90 });
    expect(normalizeRedditPost({ data: { id: 'abc', title: 'Tool for JSON schema diffing', permalink: '/r/webdev/comments/abc/tool/', score: 50, num_comments: 12, selftext: 'Looking for client-side diff' } }, 'webdev'))
      .toMatchObject({ source: 'reddit', score: 50 });
    expect(normalizeGithubItem({ id: 9, full_name: 'acme/csv-clean', html_url: 'https://github.com/acme/csv-clean', stargazers_count: 120, open_issues_count: 5, description: 'Clean messy CSVs' }))
      .toMatchObject({ source: 'github', score: 120 });
    expect(normalizeHnItem(null)).toBeNull();
  });

  it('filters banned medical, legal, financial-advice, and trademarked topics', () => {
    const candidates = [
      { id: '1', source: 'reddit' as const, title: 'Need a tax evasion calculator', url: 'u1', score: 20, comments: 1, keywords: ['tax', 'advice'], snippet: 'legal advice' },
      { id: '2', source: 'reddit' as const, title: 'Diagnose symptom checker app', url: 'u2', score: 20, comments: 1, keywords: ['medical', 'diagnosis'], snippet: 'health' },
      { id: '3', source: 'hackernews' as const, title: 'Convert OpenAPI YAML to TypeScript offline', url: 'u3', score: 80, comments: 10, keywords: ['openapi', 'yaml', 'typescript'], snippet: '' },
    ];
    const res = filterBannedTopics(candidates);
    expect(res.kept.map((c) => c.id)).toEqual(['3']);
    expect(res.excluded).toHaveLength(2);
  });

  it('deduplicates against shipped tools and rejected topics by URL or high keyword overlap', () => {
    const candidates = [
      { id: '1', source: 'hackernews' as const, title: 'Cron expression timezone debugger', url: 'https://hn/1', score: 70, comments: 5, keywords: ['cron', 'timezone', 'schedule'], snippet: '' },
      { id: '2', source: 'reddit' as const, title: 'Same rejected URL', url: 'https://reddit/rej', score: 40, comments: 2, keywords: ['unique'], snippet: '' },
      { id: '3', source: 'github' as const, title: 'JSON Lines token cost estimator', url: 'https://gh/3', score: 95, comments: 8, keywords: ['jsonl', 'token', 'cost'], snippet: '' },
    ];
    const deduped = deduplicateCandidates(
      candidates,
      [{ slug: 'cron-human-lab', title: 'Cron & CRON_TZ Explainer', keywords: ['cron', 'schedule', 'timezone'], source_url: 'https://hn/0' } as any],
      [{ id: 'r1', topic: 'Old', source_url: 'https://reddit/rej', reason: 'low', rejected_at: '2026-12-15T00:00:00Z', keywords: ['old'] }],
    );
    expect(deduped.map((c) => c.id)).toEqual(['3']);
  });

  it('degrades gracefully when Reddit returns 429 while HN and GitHub succeed', async () => {
    const fetchJson = async (url: string) => {
      if (url.includes('reddit.com')) throw new Error('HTTP 429 Too Many Requests');
      if (url.includes('topstories')) return [101];
      if (url.includes('item/101')) return { id: 101, title: 'Ask HN: Offline parquet viewer', score: 65, descendants: 20 };
      if (url.includes('api.github.com')) return { items: [] };
      return [];
    };
    const res = await collectCandidates({ fetchJson, existingTools: [], rejectedTopics: [] });
    expect(res.candidates.length).toBeGreaterThan(0);
    expect(res.warnings.some((w) => /reddit/i.test(w))).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/trend-collector.test.ts`
Expected: FAIL with module not found for `../src/lib/trend-collector`.

- [ ] **Step 3: Implement `src/lib/trend-collector.ts` and `scripts/collect-trends.mjs`**

- Implement normalizers, keyword extractor, banned-topic keyword filter (medical diagnosis/prescription, legal/tax advice, investment/crypto trading signals, explicit brand clones), Jaccard/overlap deduplicator (`>= 0.5` keyword overlap or URL match), and resilient `collectCandidates` using `Promise.allSettled` across HN Firebase API, Reddit public JSON feeds (`r/webdev`, `r/SideProject`, `r/productivity`, `r/LocalLLaMA`, `r/excel`, `r/selfhosted`), and GitHub Search API.
- `scripts/collect-trends.mjs`: loads existing tools & rejected topics via `catalog.ts`, runs `collectCandidates`, ranks by engagement + pain-signal keywords, and writes output JSON.

- [ ] **Step 4: Run tests and commit**

Run: `npx vitest run tests/trend-collector.test.ts && npm run typecheck`
Expected: PASS.

```bash
git add src/lib/trend-collector.ts scripts/collect-trends.mjs tests/trend-collector.test.ts
git commit -m "feat: add resilient free trend collector and deduplicator"
```

---

### Task 5: Public Hub Site, Dynamic Tool Router, RSS/Registry & Seed Tool #1 (`cron-human-lab`)

**Files:**
- Create: `src/styles/global.css`, `src/layouts/BaseLayout.astro`, `src/lib/tool-loader.ts`, `src/components/ToolDirectory.tsx`, `src/components/ToolHost.tsx`, `src/components/ProvenanceDrawer.tsx`
- Create: `src/pages/index.astro`, `src/pages/tools/[slug].astro`, `src/pages/rss.xml.ts`, `src/pages/registry.json.ts`
- Create: `src/tools/cron-human-lab/index.tsx`, `data/tools/cron-human-lab.json`
- Test: `tests/cron-human-lab.test.ts`

**Interfaces:**
- Consumes: `SITE_CONFIG` (`src/config/site.ts`), `loadAllTools`, `buildRssXml`, `buildRegistryJson` (`src/lib/catalog.ts`), `scripts/verify-tool.mjs` (Task 3)
- Produces:
  - `loadToolComponent(slug: string)` via `import.meta.glob('../tools/*/index.tsx')` (`src/lib/tool-loader.ts`)
  - Seed Tool #1 (`src/tools/cron-human-lab/index.tsx` + `data/tools/cron-human-lab.json`): 100% offline 5-field cron & `CRON_TZ` parser, human-readable English description, next 10 run timestamps in selected IANA timezone + UTC comparison, `[data-testid="sample-btn"]` preset loader, `[data-testid="tool-output"]` live result panel, and `lz-string` URL-hash shareable link.

- [ ] **Step 1: Generate design tokens via `ui-ux-pro-max` before styling**

Run: `python C:\Users\izawa\.gemini\config\skills\ui-ux-pro-max\scripts\search.py "developer utility hub minimal editorial" --design-system`
Use the returned color palette and typography tokens for `src/styles/global.css` and `src/layouts/BaseLayout.astro` (avoid generic AI-slop templates; keep crisp, utilitarian editorial polish).

- [ ] **Step 2: Write failing unit test for Seed Tool #1 in `tests/cron-human-lab.test.ts`**

Test the pure cron parser/next-runs engine exported alongside `src/tools/cron-human-lab/index.tsx` (`parseCronExpression`, `describeCronExpression`, `getNextRunsInZone`): verifies standard 5-field expressions (`0 9 * * 1-5`, `*/15 * * * *`), `CRON_TZ=Asia/Tokyo` prefix parsing, next-N timestamps accuracy, and graceful error object on invalid cron syntax.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/cron-human-lab.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 4: Implement Hub Site, Dynamic Tool Loader, Endpoints, and `cron-human-lab`**

- `src/lib/tool-loader.ts`: `import.meta.glob('../tools/*/index.tsx')` map keyed by `<slug>` so adding a tool never touches shared routing files.
- `src/layouts/BaseLayout.astro`: SEO meta tags, RSS `<link rel="alternate">`, clean header with nav + GitHub + RSS + Sponsor/Support CTA, footer noting `"100% Client-Side • Zero Tracking • Autonomous AI Workshop"`, optional Cloudflare Web Analytics token slot.
- `src/pages/index.astro` & `src/components/ToolDirectory.tsx`: Workshop manifesto, shipped tool counter, live client-side search & category filter grid.
- `src/pages/tools/[slug].astro`, `src/components/ToolHost.tsx`, `src/components/ProvenanceDrawer.tsx`: Tool UI front-and-center, collapsible "AI Provenance & Build Log" drawer (source link, `ideation_score` breakdown, build notes), and GitHub Issue feedback link.
- `src/pages/rss.xml.ts` & `src/pages/registry.json.ts`: Static endpoints generated from `loadAllTools()`.
- `src/tools/cron-human-lab/index.tsx` & `data/tools/cron-human-lab.json`: Complete offline `CRON_TZ` & cron expression explainer/next-run simulator with `[data-testid="sample-btn"]` and `[data-testid="tool-output"]`.

- [ ] **Step 5: Run full unit tests, build, Playwright+axe-core verifier, and commit**

Run:
```bash
npx vitest run tests/cron-human-lab.test.ts
npm run typecheck
npm run build
node scripts/verify-tool.mjs cron-human-lab --out .tmp/cron-verify.json
```
Expected: All unit tests PASS, `astro check`/`tsc` PASS, `astro build` succeeds, `verify-tool.mjs` passes all hard gates with `ci_quality_score >= 85` (and inspect `.tmp/cron-verify.json` to confirm). Also run `hallmark` `sloplint.mjs` check on the built HTML if available.

```bash
git add src/ data/tools/cron-human-lab.json tests/cron-human-lab.test.ts
git commit -m "feat: build hub site, dynamic tool loader, RSS/registry, and Seed Tool #1"
```

---

### Task 6: Repo-Embedded Antigravity Brain, GitHub Actions A→B Workflows & `SETUP.md`

**Files:**
- Create: `.agents/environment.json`, `AGENTS.md`, `.agents/skills/factory-cycle/SKILL.md`
- Create: `.github/workflows/factory-pr.yml`, `.github/workflows/factory-cleanup.yml`, `SETUP.md`
- Test: `tests/workflows-and-brain.test.ts`

**Interfaces:**
- Consumes: `scripts/collect-trends.mjs`, `scripts/ci-validate.mjs`, `scripts/verify-tool.mjs`, `decideReleaseAction` contract
- Produces: Complete Remote Agents repo configuration, deterministic PR/CI/auto-merge GitHub Actions workflows, 7-day stale PR cleanup workflow, and end-to-end operator runbook (`SETUP.md`).

- [ ] **Step 1: Write failing tests in `tests/workflows-and-brain.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';

describe('workflows & repo-embedded brain', () => {
  it('validates .agents/environment.json and brain instructions', () => {
    const envJson = JSON.parse(readFileSync('.agents/environment.json', 'utf8'));
    expect(envJson).toBeTruthy();
    const agentsMd = readFileSync('AGENTS.md', 'utf8');
    const skillMd = readFileSync('.agents/skills/factory-cycle/SKILL.md', 'utf8');
    for (const req of ['sample-btn', 'tool-output', 'connect-src', 'package.json']) {
      expect(agentsMd).toContain(req);
    }
    for (const cmd of ['collect-trends.mjs', 'verify-tool.mjs', 'ci-validate.mjs', 'factory-log/']) {
      expect(skillMd).toContain(cmd);
    }
  });

  it('validates factory-pr.yml and factory-cleanup.yml YAML, triggers, Phase A/B switch, and labels', () => {
    const prRaw = readFileSync('.github/workflows/factory-pr.yml', 'utf8');
    const prDoc = yaml.load(prRaw) as Record<string, any>;
    expect(prDoc.on.push.branches).toEqual(expect.arrayContaining(['factory/**', 'factory-log/**']));
    expect(prRaw).toContain('vars.AUTO_MERGE_ENABLED');
    expect(prRaw).toContain('ready-for-review');
    expect(prRaw).toContain('needs-human-review');
    expect(prRaw).toContain('ci-failed');
    expect(prRaw).toContain('ci-validate.mjs');
    expect(prRaw).toContain('verify-tool.mjs');

    const cleanupRaw = readFileSync('.github/workflows/factory-cleanup.yml', 'utf8');
    const cleanupDoc = yaml.load(cleanupRaw) as Record<string, any>;
    expect(cleanupDoc.on.schedule).toBeTruthy();
    expect(cleanupRaw).toContain('needs-human-review');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/workflows-and-brain.test.ts`
Expected: FAIL with ENOENT.

- [ ] **Step 3: Implement `.agents/environment.json`, `AGENTS.md`, `SKILL.md`, GitHub Actions workflows, and `SETUP.md`**

- `.agents/environment.json`: Installs Node.js deps (`npm ci`) and Playwright Chromium so every fresh Remote Agent session is ready immediately.
- `AGENTS.md`: Hard rules for Remote Agents (English only, 100% client-side offline, frozen `package.json`, `[data-testid="sample-btn"]` & `[data-testid="tool-output"]`, strict path allowlist, no medical/legal/financial advice or trademark cloning).
- `.agents/skills/factory-cycle/SKILL.md`: Exact daily runbook (sync `main`, count open `ready-for-review` PRs via public GitHub API `<= 2`, run `collect-trends.mjs` + web search, score top 5 on `ideation_score`, if `< 75` push `factory-log/YYYY-MM-DD`, else create `factory/YYYY-MM-DD-<slug>`, implement tool + metadata, run `typecheck` + `build` + `verify-tool.mjs` + `ci-validate.mjs`, `git push`).
- `.github/workflows/factory-pr.yml`: On `push` to `factory/**` or `factory-log/**`, runs `npm ci`, `ci-validate.mjs` (changed paths, schema, security), and for tool branches runs `typecheck`, `build`, `verify-tool.mjs`, re-runs `ci-validate.mjs --quality-report ... --auto-merge "${{ vars.AUTO_MERGE_ENABLED == 'true' }}"`, creates/updates PR via `GITHUB_TOKEN` (including Cloudflare Pages preview note, provenance, scores, and `launch_drafts`), applies labels, and performs squash auto-merge when `decision.action === 'auto-merge'`.
- `.github/workflows/factory-cleanup.yml`: Daily cron closing `needs-human-review` PRs untouched for 7+ days with a comment so they never accumulate silently.
- `SETUP.md`: Step-by-step Japanese+English guide covering (1) GitHub repo creation, Actions Read/Write PR permissions (`Settings -> Actions -> General -> Workflow permissions`), `main` branch protection, and `AUTO_MERGE_ENABLED=false` variable; (2) Cloudflare Pages Git connection & Web Analytics; (3) Antigravity Web GitHub OAuth connection, `/env-setup`, `unsandboxed(git push)` permission, and exact daily `/automation` prompt (with `CRON_TZ=UTC 0 6 * * *`); (4) Switching from Phase A to Phase B (`AUTO_MERGE_ENABLED=true`).

- [ ] **Step 4: Run full test suite & build verification and commit**

Run:
```bash
npm test
npm run typecheck
npm run build
node scripts/verify-tool.mjs cron-human-lab
```
Expected: All Vitest suites PASS, `typecheck` PASS, `build` PASS, and `verify-tool.mjs` PASS.

```bash
git add .agents/ AGENTS.md .github/ SETUP.md tests/workflows-and-brain.test.ts
git commit -m "feat: add Remote Agents brain, GitHub Actions A->B workflows, and SETUP.md"
```
