---
name: product-craft
description: Design and build genuinely useful, zero-AI-slop, 100% client-side developer micro-tools that solve real practitioner pain points within 3 seconds while meeting visual, accessibility, mobile, and bundle-size standards.
---

# Product Craft Skill (Zero AI Slop)

Use this skill whenever building a new tool (`factory/**`) or refining/pivoting the site (`factory-pivot/**`).

---

## 1. The 3-Second Utility Rule
A first-time developer or operator must understand what the tool does and get a concrete, trustworthy result within 3 seconds — zero onboarding modals, zero sign-up walls, zero marketing fluff.

- **Above the fold**: Primary input workspace + visible `[data-testid="sample-btn"]` + live `[data-testid="tool-output"]` right away.
- **No dead initial state**: Either pre-load a sensible minimal example or make `[data-testid="sample-btn"]` obvious and prominent right next to the primary input header.
- **Deterministic feedback**: Every edit produces instant, deterministic results or an exact, actionable validation error explaining *why* and *how to fix it*.
- **Realistic edge-case presets**: Provide 2–3 clickable realistic presets (e.g., broken config, high-load scenario, production edge case), not `"foo"`/`"bar"` placeholders.

## 2. Dark Editorial Visual System (`src/styles/global.css`)
Never invent mismatched rainbow gradients, neon glows, or generic SaaS cards. Always use the repo's exact CSS custom properties:

- Surface hierarchy: `--color-background` (`#0f172a`) → `--color-card` (`#1b2336`) → `--color-muted` (`#272f42`).
- Borders: `--color-border-subtle` (`#334155`) for structural separation; `--color-border` (`#475569`) for interactive inputs/controls.
- Text: `--color-foreground` (`#f8fafc`) for primary copy/headings; `--color-muted-foreground` (`#94a3b8`) for labels/hints (verify WCAG AA contrast `>= 4.5:1`).
- Accent (single focused signal): `--color-accent` (`#22c55e`), hover `--color-accent-hover` (`#4ade80`), ink on accent `--color-on-accent` (`#0f172a`).
- Destructive / error: `--color-destructive` (`#ef4444`) borders/badges and `--color-destructive-text` (`#fca5a5`) text.
- Typography: `--font-sans` for UI labels and prose; `--font-mono` (`.font-mono-data`) for code, expressions, metrics, diffs, and tabular readouts (`tabular-nums`).

## 3. Repeat-Use Workflows (Not Disposable Demos)
Build features engineers actually bookmark and share with teammates:

- **One-click Copy**: Copy formatted JSON, YAML, CLI command, Markdown report, or config snippet with clear temporary `"Copied"` state.
- **Client-side Export**: Download `.json`, `.csv`, `.txt`, or `.md` via `Blob` + temporary object URL (`URL.revokeObjectURL` after click).
- **Shareable Offline URL Hash**: Compress non-sensitive workspace state using `lz-string` (`compressToEncodedURIComponent` / `decompressFromEncodedURIComponent`) into `window.location.hash` (never send user data to any server).
- **Clear Diff / Risk Flags**: Highlight *what changed*, *what is risky*, and *what to do next* in plain engineering language.

## 4. Accessibility, Mobile & Performance Checklist
- **Labels & ARIA**: Every `<input>`, `<textarea>`, and `<select>` has an explicit `<label htmlFor>` or `aria-label`; icon-only buttons have `aria-label`; errors use `role="alert"` or `aria-live="polite"`.
- **Keyboard flow**: Native `<button>`/`<summary>`/`<a>` elements only (never clickable `<div>`); preserve visible `:focus-visible` ring.
- **390px Mobile Zero-Overflow**: Use `min-w-0` on flex/grid children, `overflow-x-auto` on code/table blocks, stack panes vertically on small viewports, and verify `scrollWidth - innerWidth <= 1` at both `1280x800` and `390x844`.
- **Bundle Budget (`<= 300 KB` total JS)**:
  - React 19 runtime is already ~212 KB uncompressed, leaving ~88 KB for tool code + libraries.
  - Import only specific icons from `lucide-react`.
  - Prefer native Web APIs (`Intl`, `URL`, `TextEncoder`, `crypto.subtle`, SVG/Canvas) before pulling heavy libraries like `recharts`.
  - Target `hardGatesPassed: true` and `score >= 92/100` in `npx tsx scripts/verify-tool.mjs <slug>`.

## 5. Anti-Slop Red Flags (Reject Before Committing)
- Marketing hero slogans or "AI-powered" buzzwords inside a tool workspace.
- Fake charts, dummy latency badges, or hardcoded "98% optimized" numbers.
- Empty placeholder tabs ("Coming soon") inside the tool UI.
- Duplicate provenance/monetization chrome (already rendered by `ToolHost` siblings in `src/pages/tools/[slug].astro`).
- `console.error`, uncaught exceptions, or blocked external requests.
