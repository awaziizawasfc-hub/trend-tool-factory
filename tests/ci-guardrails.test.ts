import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { validateChangedPaths, scanToolSourceSecurity, decideReleaseAction } from '../src/lib/ci-guardrails';

const execFileAsync = promisify(execFile);
const TSX_CLI = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
const CI_VALIDATE_SCRIPT = path.resolve(process.cwd(), 'scripts/ci-validate.mjs');

async function runCiValidate(args: string[], cwd: string): Promise<{ status: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [TSX_CLI, CI_VALIDATE_SCRIPT, ...args], {
      cwd,
      encoding: 'utf8',
    });
    return { status: 0, stdout, stderr };
  } catch (err) {
    const execErr = err as { code?: number | string | null; stdout?: Buffer | string; stderr?: Buffer | string };
    return {
      status: typeof execErr.code === 'number' ? execErr.code : 1,
      stdout: typeof execErr.stdout === 'string' ? execErr.stdout : execErr.stdout?.toString('utf8') ?? '',
      stderr: typeof execErr.stderr === 'string' ? execErr.stderr : execErr.stderr?.toString('utf8') ?? '',
    };
  }
}

function makeToolMeta(slug: string, ideationScore = 88) {
  return {
    slug,
    title: 'Cron & CRON_TZ Explainer',
    summary: 'Explains cron expressions and previews next runs offline.',
    category: 'devtools',
    keywords: ['cron', 'schedule', 'timezone'],
    created_at: '2026-12-16T00:00:00Z',
    source_url: 'https://news.ycombinator.com/item?id=1',
    source_platform: 'hackernews',
    problem_summary: 'Developers misread CRON_TZ DST shifts.',
    why_selected: 'High recurring pain with zero-backend browser fit.',
    ideation_score: ideationScore,
    rubric_breakdown: {
      real_pain: 22,
      client_fit: 19,
      uniqueness: 17,
      shareability_seo: 17,
      monetization: ideationScore - 75,
    },
    build_notes: ['Built offline cron evaluator.'],
    launch_drafts: { x: 'Draft X', hn: 'Draft HN', reddit: 'Draft Reddit' },
  };
}

describe('ci-guardrails', () => {
  it('allows only scoped tool files for factory/YYYY-MM-DD-<slug> and blocks traversal or tampering', () => {
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', [
      'src/tools/cron-human-lab/index.tsx',
      'data/tools/cron-human-lab.json',
      'data/guides/cron-human-lab.json',
      'data/meetings/2026-12-16.json',
      'public/previews/cron-human-lab/desktop.png',
    ])).toEqual({
      ok: true,
      kind: 'tool',
      slug: 'cron-human-lab',
      date: '2026-12-16',
      errors: [],
    });
    expect(
      validateChangedPaths('factory/2026-12-16-cron-human-lab', ['data/meetings/2026-12-15.json'])
        .ok,
    ).toBe(false);

    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['package.json']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['.github/workflows/factory-pr.yml']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['src/tools/other-tool/index.tsx']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['src/tools/cron-human-lab/../../pages/index.astro']).ok).toBe(false);
  });

  it('allows only data/rejected/** and data/runs/** on factory-log/YYYY-MM-DD branches', () => {
    expect(validateChangedPaths('factory-log/2026-12-16', [
      'data/rejected/2026-12-16-tax-bot.json',
      'data/runs/2026-12-16.json',
      'data/meetings/2026-12-16.json',
    ])).toEqual({ ok: true, kind: 'log', date: '2026-12-16', errors: [] });
    expect(validateChangedPaths('factory-log/2026-12-16', ['src/tools/x/index.tsx']).ok).toBe(false);
  });

  it('allows strategic pivot paths on factory-pivot/YYYY-MM-DD-<slug> while blocking security/infra files', () => {
    expect(
      validateChangedPaths('factory-pivot/2026-12-29-b2b-ai-cost-suite', [
        'data/meetings/2026-12-29.json',
        'src/pages/index.astro',
        'src/pages/boardroom.astro',
        'src/config/site.ts',
        'AGENTS.md',
        '.agents/skills/factory-cycle/SKILL.md',
      ]),
    ).toEqual({
      ok: true,
      kind: 'pivot',
      slug: 'b2b-ai-cost-suite',
      date: '2026-12-29',
      errors: [],
    });

    for (const forbidden of [
      'package.json',
      'package-lock.json',
      'public/_headers',
      '.github/workflows/factory-pr.yml',
      'scripts/ci-validate.mjs',
      'src/lib/ci-guardrails.ts',
      '.agents/environment.json',
    ]) {
      expect(
        validateChangedPaths('factory-pivot/2026-12-29-b2b-ai-cost-suite', [forbidden]).ok,
        `Expected pivot branch to block ${forbidden}`,
      ).toBe(false);
    }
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
    expect(decideReleaseAction({ kind: 'pivot', hardGatesPassed: true, autoMergeEnabled: false }))
      .toMatchObject({ action: 'label-only', label: 'ready-for-review' });
    expect(decideReleaseAction({ kind: 'pivot', hardGatesPassed: true, autoMergeEnabled: true }).action)
      .toBe('auto-merge');
    expect(decideReleaseAction({ kind: 'pivot', hardGatesPassed: false, autoMergeEnabled: true }))
      .toMatchObject({ action: 'fail', label: 'ci-failed' });
  });
});

describe('ci-guardrails edge cases & CLI', () => {
  it('rejects empty changedFiles, leading slashes, dot/traversal segments, invalid branches, and nested data/tools paths', () => {
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', []).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['/src/tools/cron-human-lab/index.tsx']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['C:/src/tools/cron-human-lab/index.tsx']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['src/tools/cron-human-lab/./index.tsx']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['src/tools/cron-human-lab//index.tsx']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['src\\tools\\cron-human-lab\\..\\..\\package.json']).ok).toBe(false);
    expect(validateChangedPaths('factory/2026-12-16-cron-human-lab', ['data/tools/cron-human-lab/nested.json']).ok).toBe(false);

    expect(validateChangedPaths('main', ['src/tools/cron-human-lab/index.tsx'])).toMatchObject({ ok: false, kind: 'invalid' });
    expect(validateChangedPaths('factory/2026-12-16-Bad_Slug', ['src/tools/Bad_Slug/index.tsx'])).toMatchObject({ ok: false, kind: 'invalid' });
    expect(validateChangedPaths('factory-log/2026-12-16-extra', ['data/runs/2026-12-16.json'])).toMatchObject({ ok: false, kind: 'invalid' });
    expect(validateChangedPaths('factory-log/2026-12-16', ['data/tools/cron-human-lab.json']).ok).toBe(false);
  });

  it('catches EventSource, sendBeacon, bracket/alias obfuscation, and external imports without false positives', () => {
    const clean = scanToolSourceSecurity([
      {
        path: 'src/tools/safe/index.tsx',
        content: [
          "import React, { useState } from 'react';",
          "import { helper } from './helper';",
          'export default function Safe() {',
          '  const [count] = useState(0);',
          '  const fetchedValue = helper();',
          '  const prefetch = true;',
          '  const evalScore = 10;',
          '  const evaluate = (x: string) => x.trim();',
          '  setTimeout(() => evaluate("ok"), 100);',
          '  return (',
          '    <div>',
          '      <p>No network fetch calls. {count} {evalScore} {String(prefetch)} {fetchedValue} {evaluate("ok")}</p>',
          '      <a href="https://news.ycombinator.com" target="_blank" rel="noopener noreferrer">Source</a>',
          '    </div>',
          '  );',
          '}',
        ].join('\n'),
      },
    ]);
    expect(clean).toEqual({ ok: true, violations: [] });

    const extraBad = [
      'new EventSource("/sse")',
      'navigator.sendBeacon("/beacon", payload)',
      'window["sendBeacon"]("/beacon", payload)',
      'window["eval"]("1+1")',
      '(0, eval)("1+1")',
      'globalThis.Function("return 1")()',
      'window["Function"]("return 1")()',
      'fetch`https://evil.com`',
      'const f = fetch;',
      'importScripts("https://cdn.example.com/w.js")',
      'import "https://cdn.example.com/lib.js";',
      'import { foo } from "http://cdn.example.com/lib.js";',
      'import("//cdn.example.com/lib.js")',
      'import("data:text/javascript,alert(1)")',
      'document.createElement("script")',
      'const { fetch: netFetch } = globalThis;',
      'const { eval: rawEval } = window;',
      'const { Function: DynFn } = globalThis;',
      'Reflect.get(window, "fetch")("https://evil.com")',
      'setTimeout("alert(1)", 0)',
      'import React, { useState } from "https://cdn.example.com/react.js"',
      'import { useState } from "react"; import "https://cdn.example.com/side.js"',
      'import { a } from "react"; import React, { useState } from "https://cdn.example.com/react.js"',
      '(0, fetch)("https://evil.com")',
      'fetch.call(globalThis, "https://evil.com")',
      'fetch.apply(globalThis, ["https://evil.com"])',
      'fetch.bind(globalThis)("https://evil.com")',
      'const e = eval;',
      'eval`1+1`',
      'eval.call(globalThis, "1+1")',
      '(0, Function)("return 1")()',
      'const F = Function;',
      "document['createElement']('script')",
      'document["createElement"]("script")',
      'fetch?.call(globalThis, "https://evil.com")',
      'fetch?.apply(globalThis, ["https://evil.com"])',
      'fetch?.bind(globalThis)("https://evil.com")',
      'fetch?.("https://evil.com")',
      'window?.fetch("https://evil.com")',
      'eval?.call(globalThis, "1+1")',
      'eval?.apply(globalThis, ["1+1"])',
      'window?.eval("1+1")',
      'Function?.call(null, "return 1")()',
      'Function?.apply(null, ["return 1"])()',
      'Function?.bind(null)("return 1")()',
      'window?.Function("return 1")()',
      'document?.createElement("script")',
    ];
    for (const snippet of extraBad) {
      const res = scanToolSourceSecurity([{ path: 'src/tools/bad/index.tsx', content: snippet }]);
      expect(res.ok, `Expected violation for: ${snippet}`).toBe(false);
      expect(res.violations.length).toBeGreaterThan(0);
    }
  });

  it('allows TypeScript type annotations referencing Function while still blocking runtime Function aliases', () => {
    const typeOnlyClean = scanToolSourceSecurity([
      {
        path: 'src/tools/safe/types.ts',
        content: [
          'type Fn = Function;',
          'export type Callback = Function | null;',
          'export type GenericBox<T = Function> = { handler: T };',
          'export interface Runner<T = Function> { run: T; }',
          'export function invoke<T = Function>(cb: T): T { return cb; }',
          'const handler: Function = () => {};',
          'export type MultilineAlias =',
          '  Function;',
          'export { handler };',
        ].join('\n'),
      },
    ]);
    expect(typeOnlyClean).toEqual({ ok: true, violations: [] });

    const runtimeAliases = [
      'const F = Function;',
      'let F = Function;',
      'type Fn = Function; const F = Function;',
      'type Fn = Function\nconst F = Function;',
      'function wrap(cb = Function) { return cb; }',
      'const fn = () => { return Function; };',
    ];
    for (const snippet of runtimeAliases) {
      const res = scanToolSourceSecurity([{ path: 'src/tools/bad/index.tsx', content: snippet }]);
      expect(res.ok, `Expected violation for: ${snippet}`).toBe(false);
      expect(res.violations.length).toBeGreaterThan(0);
    }
  });

  it('handles missing scores, low ideation scores in Phase B, and failing log branches safely', () => {
    expect(decideReleaseAction({ kind: 'log', hardGatesPassed: false, autoMergeEnabled: false }))
      .toMatchObject({ action: 'fail', label: 'ci-failed' });
    expect(decideReleaseAction({ kind: 'log', hardGatesPassed: true, autoMergeEnabled: true }))
      .toMatchObject({ action: 'auto-merge' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, autoMergeEnabled: false }))
      .toMatchObject({ action: 'label-only', label: 'ready-for-review' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ideationScore: 90, autoMergeEnabled: true }))
      .toMatchObject({ action: 'fail', label: 'ci-failed' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ciQualityScore: 95, autoMergeEnabled: true }))
      .toMatchObject({ action: 'fail', label: 'ci-failed' });
    expect(decideReleaseAction({ kind: 'tool', hardGatesPassed: true, ideationScore: 74, ciQualityScore: 95, autoMergeEnabled: true }))
      .toMatchObject({ action: 'fail', label: 'ci-failed' });
  });

  it('runs scripts/ci-validate.mjs for Phase A and Phase B tool decisions', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ci-val-tool-'));
    try {
      const slug = 'cron-human-lab';
      mkdirSync(path.join(dir, 'src/tools', slug), { recursive: true });
      mkdirSync(path.join(dir, 'data/tools'), { recursive: true });
      mkdirSync(path.join(dir, 'public/previews', slug), { recursive: true });

      writeFileSync(
        path.join(dir, 'src/tools', slug, 'index.tsx'),
        'export default function CronLab() { return <a href="https://news.ycombinator.com">HN</a>; }\n',
      );
      writeFileSync(
        path.join(dir, 'data/tools', `${slug}.json`),
        JSON.stringify(makeToolMeta(slug, 88), null, 2),
      );
      writeFileSync(path.join(dir, 'public/previews', slug, 'desktop.png'), 'png');
      writeFileSync(path.join(dir, 'quality-pass.json'), JSON.stringify({ slug, hardGatesPassed: true, score: 92 }));
      writeFileSync(path.join(dir, 'quality-mid.json'), JSON.stringify({ slug, hardGatesPassed: true, score: 78 }));
      writeFileSync(path.join(dir, 'quality-fail.json'), JSON.stringify({ slug, hardGatesPassed: true, score: 65 }));

      const toolFiles = [
        `src/tools/${slug}/index.tsx`,
        `data/tools/${slug}.json`,
        `public/previews/${slug}/desktop.png`,
      ].join(',');

      const [phaseARes, phaseBPass, phaseBMid, phaseBFail] = await Promise.all([
        runCiValidate(['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles], dir),
        runCiValidate(
          ['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles, '--quality-report', 'quality-pass.json', '--auto-merge', 'true'],
          dir,
        ),
        runCiValidate(
          ['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles, '--quality-report', 'quality-mid.json', '--auto-merge', 'true'],
          dir,
        ),
        runCiValidate(
          ['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles, '--quality-report', 'quality-fail.json', '--auto-merge', 'true'],
          dir,
        ),
      ]);

      expect(phaseARes.status).toBe(0);
      expect(JSON.parse(phaseARes.stdout)).toMatchObject({
        ok: true,
        kind: 'tool',
        slug,
        action: 'label-only',
        label: 'ready-for-review',
      });

      expect(phaseBPass.status).toBe(0);
      expect(JSON.parse(phaseBPass.stdout)).toMatchObject({
        ok: true,
        kind: 'tool',
        slug,
        action: 'auto-merge',
        ideationScore: 88,
        ciQualityScore: 92,
      });

      expect(phaseBMid.status).toBe(0);
      expect(JSON.parse(phaseBMid.stdout)).toMatchObject({
        ok: true,
        action: 'label-only',
        label: 'needs-human-review',
      });

      expect(phaseBFail.status).not.toBe(0);
      expect(JSON.parse(phaseBFail.stdout)).toMatchObject({
        ok: false,
        action: 'fail',
        label: 'ci-failed',
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);

  it('runs scripts/ci-validate.mjs for factory-log branches and rejects invalid log payloads', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ci-val-log-'));
    try {
      mkdirSync(path.join(dir, 'data/rejected'), { recursive: true });
      mkdirSync(path.join(dir, 'data/runs'), { recursive: true });

      writeFileSync(
        path.join(dir, 'data/rejected/2026-12-16-tax-bot.json'),
        JSON.stringify({
          id: '2026-12-16-tax-bot',
          topic: 'Tax advice bot',
          source_url: 'https://example.com',
          reason: 'financial-advice-ban',
          rejected_at: '2026-12-16T06:00:00Z',
          keywords: ['tax'],
        }),
      );
      writeFileSync(
        path.join(dir, 'data/runs/2026-12-16.json'),
        JSON.stringify({
          date: '2026-12-16',
          status: 'rejected',
          reason: 'no-candidate-above-75',
          candidates_evaluated: 5,
          created_at: '2026-12-16T06:05:00Z',
        }),
      );
      const logPass = await runCiValidate(
        ['--branch', 'factory-log/2026-12-16', '--files', 'data/rejected/2026-12-16-tax-bot.json,data/runs/2026-12-16.json'],
        dir,
      );
      expect(logPass.status).toBe(0);
      expect(JSON.parse(logPass.stdout)).toMatchObject({
        ok: true,
        kind: 'log',
        action: 'auto-merge',
      });

      writeFileSync(path.join(dir, 'data/runs/2026-12-16.json'), JSON.stringify({ date: 'bad-date' }));
      const logFail = await runCiValidate(
        ['--branch', 'factory-log/2026-12-16', '--files', 'data/runs/2026-12-16.json'],
        dir,
      );
      expect(logFail.status).not.toBe(0);
      expect(JSON.parse(logFail.stdout)).toMatchObject({ ok: false, action: 'fail', label: 'ci-failed' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);

  it('rejects slug mismatch, source security violations, and duplicate slugs in scripts/ci-validate.mjs', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ci-val-fail-'));
    try {
      const slug = 'cron-human-lab';
      const mismatchDir = path.join(dir, 'mismatch');
      const secDir = path.join(dir, 'security');
      const dupDir = path.join(dir, 'dup');
      const dupToolsDir = path.join(dir, 'dup-tools');

      for (const sub of [mismatchDir, secDir, dupDir]) {
        mkdirSync(path.join(sub, 'src/tools', slug), { recursive: true });
        mkdirSync(path.join(sub, 'data/tools'), { recursive: true });
      }
      mkdirSync(dupToolsDir, { recursive: true });

      writeFileSync(path.join(mismatchDir, 'src/tools', slug, 'index.tsx'), 'export default function Ok() { return null; }\n');
      writeFileSync(path.join(mismatchDir, 'data/tools', `${slug}.json`), JSON.stringify(makeToolMeta('different-slug', 88)));

      writeFileSync(path.join(secDir, 'src/tools', slug, 'index.tsx'), 'export default function Bad() { fetch("https://evil.com"); return null; }\n');
      writeFileSync(path.join(secDir, 'data/tools', `${slug}.json`), JSON.stringify(makeToolMeta(slug, 88)));

      writeFileSync(path.join(dupDir, 'src/tools', slug, 'index.tsx'), 'export default function Clean() { return null; }\n');
      writeFileSync(path.join(dupDir, 'data/tools', `${slug}.json`), JSON.stringify(makeToolMeta(slug, 88)));
      writeFileSync(path.join(dupToolsDir, 'a.json'), JSON.stringify(makeToolMeta(slug, 88)));
      writeFileSync(path.join(dupToolsDir, 'b.json'), JSON.stringify(makeToolMeta(slug, 88)));

      const toolFiles = `src/tools/${slug}/index.tsx,data/tools/${slug}.json`;
      const [slugMismatch, secFail, dupFail] = await Promise.all([
        runCiValidate(['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles], mismatchDir),
        runCiValidate(['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles], secDir),
        runCiValidate(['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles, '--tools-dir', dupToolsDir], dupDir),
      ]);

      expect(slugMismatch.status).not.toBe(0);
      expect(JSON.parse(slugMismatch.stdout)).toMatchObject({ ok: false, action: 'fail', label: 'ci-failed' });

      expect(secFail.status).not.toBe(0);
      const secJson = JSON.parse(secFail.stdout);
      expect(secJson).toMatchObject({ ok: false, action: 'fail', label: 'ci-failed' });
      expect(secJson.violations.length).toBeGreaterThan(0);

      expect(dupFail.status).not.toBe(0);
      expect(JSON.parse(dupFail.stdout)).toMatchObject({ ok: false, action: 'fail', label: 'ci-failed' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);

  it('validates quality report score presence and 0..100 range cleanly in scripts/ci-validate.mjs', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ci-val-qr-'));
    try {
      const slug = 'cron-human-lab';
      mkdirSync(path.join(dir, 'src/tools', slug), { recursive: true });
      mkdirSync(path.join(dir, 'data/tools'), { recursive: true });

      writeFileSync(path.join(dir, 'src/tools', slug, 'index.tsx'), 'export default function Ok() { return null; }\n');
      writeFileSync(path.join(dir, 'data/tools', `${slug}.json`), JSON.stringify(makeToolMeta(slug, 88)));

      writeFileSync(path.join(dir, 'qr-fail-no-score.json'), JSON.stringify({ slug, hardGatesPassed: false, failures: ['Missing sample-btn'] }));
      writeFileSync(path.join(dir, 'qr-fail-neg-score.json'), JSON.stringify({ slug, hardGatesPassed: false, score: -5 }));
      writeFileSync(path.join(dir, 'qr-pass-high-score.json'), JSON.stringify({ slug, hardGatesPassed: true, score: 999 }));
      writeFileSync(path.join(dir, 'qr-pass-no-score.json'), JSON.stringify({ slug, hardGatesPassed: true }));

      const toolFiles = `src/tools/${slug}/index.tsx,data/tools/${slug}.json`;
      const [failNoScore, failNegScore, passHighScore, passNoScore] = await Promise.all([
        runCiValidate(['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles, '--quality-report', 'qr-fail-no-score.json', '--auto-merge', 'true'], dir),
        runCiValidate(['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles, '--quality-report', 'qr-fail-neg-score.json', '--auto-merge', 'true'], dir),
        runCiValidate(['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles, '--quality-report', 'qr-pass-high-score.json', '--auto-merge', 'true'], dir),
        runCiValidate(['--branch', `factory/2026-12-16-${slug}`, '--files', toolFiles, '--quality-report', 'qr-pass-no-score.json', '--auto-merge', 'true'], dir),
      ]);

      expect(failNoScore.status).not.toBe(0);
      const failNoScoreJson = JSON.parse(failNoScore.stdout);
      expect(failNoScoreJson).toMatchObject({ ok: false, action: 'fail', label: 'ci-failed' });
      expect(failNoScoreJson.errors).toEqual(['Quality report hard gates failed: Missing sample-btn']);

      expect(failNegScore.status).not.toBe(0);
      const failNegJson = JSON.parse(failNegScore.stdout);
      expect(failNegJson.errors.some((e: string) => /0 and 100/i.test(e))).toBe(true);

      expect(passHighScore.status).not.toBe(0);
      const passHighJson = JSON.parse(passHighScore.stdout);
      expect(passHighJson).toMatchObject({ ok: false, action: 'fail', label: 'ci-failed' });
      expect(passHighJson.errors.some((e: string) => /0 and 100/i.test(e))).toBe(true);

      expect(passNoScore.status).not.toBe(0);
      const passNoScoreJson = JSON.parse(passNoScore.stdout);
      expect(passNoScoreJson.errors.some((e: string) => /missing numeric score/i.test(e))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);
});
