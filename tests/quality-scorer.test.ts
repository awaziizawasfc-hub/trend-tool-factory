import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { computeCiQualityScore, type QualityReport } from '../src/lib/quality-scorer';

const execFileAsync = promisify(execFile);
const TSX_CLI = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
const VERIFY_TOOL_SCRIPT = path.resolve(process.cwd(), 'scripts/verify-tool.mjs');
const CI_VALIDATE_SCRIPT = path.resolve(process.cwd(), 'scripts/ci-validate.mjs');

async function runTsxScript(
  scriptPath: string,
  args: string[],
  cwd = process.cwd(),
): Promise<{ status: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [TSX_CLI, scriptPath, ...args], {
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

const basePassing = {
  consoleErrors: 0,
  pageErrors: 0,
  hasSampleBtn: true,
  hasToolOutput: true,
  outputChangedAfterSample: true,
  axeCriticalViolations: 0,
  axeSeriousViolations: 0,
  desktopOverflowPx: 0,
  mobileOverflowPx: 0,
  toolBundleBytes: 45_000,
  hasSeoAndProvenance: true,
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

  it('enforces exact scoring boundaries, floors, and non-finite input guards', () => {
    expect(
      computeCiQualityScore({ ...basePassing, axeCriticalViolations: 3, axeSeriousViolations: 2 }).breakdown.a11y,
    ).toBe(0);

    expect(
      computeCiQualityScore({ ...basePassing, desktopOverflowPx: 1, mobileOverflowPx: 1 }).breakdown.layout,
    ).toBe(20);
    expect(
      computeCiQualityScore({ ...basePassing, desktopOverflowPx: 2, mobileOverflowPx: 2 }).breakdown.layout,
    ).toBe(0);

    expect(computeCiQualityScore({ ...basePassing, toolBundleBytes: 150_000 }).breakdown.bundle).toBe(20);
    expect(computeCiQualityScore({ ...basePassing, toolBundleBytes: 150_001 }).breakdown.bundle).toBe(12);
    expect(computeCiQualityScore({ ...basePassing, toolBundleBytes: 300_000 }).breakdown.bundle).toBe(12);
    expect(computeCiQualityScore({ ...basePassing, toolBundleBytes: 300_001 }).breakdown.bundle).toBe(5);

    expect(computeCiQualityScore({ ...basePassing, hasSeoAndProvenance: false }).breakdown.seo).toBe(0);

    const corrupt = computeCiQualityScore({
      ...basePassing,
      consoleErrors: Number.NaN,
      toolBundleBytes: -10,
      axeCriticalViolations: -1,
    });
    expect(corrupt.hardGatesPassed).toBe(false);
    expect(Number.isFinite(corrupt.score)).toBe(true);
    expect(corrupt.score).toBeGreaterThanOrEqual(0);
    expect(corrupt.score).toBeLessThanOrEqual(100);
  });
});

describe('verify-tool CLI integration', () => {
  it('verifies a clean static tool fixture end-to-end, writes report & screenshots, and integrates with ci-validate.mjs', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'verify-tool-pass-'));
    try {
      const distDir = path.join(dir, 'dist');
      const astroDir = path.join(distDir, '_astro');
      const toolDir = path.join(distDir, 'tools', 'smoke-tool');
      const shotsDir = path.join(dir, 'screenshots');
      const reportPath = path.join(dir, 'out', 'smoke-report.json');
      const toolsDataDir = path.join(dir, 'data', 'tools');
      const srcToolDir = path.join(dir, 'src', 'tools', 'smoke-tool');

      mkdirSync(astroDir, { recursive: true });
      mkdirSync(toolDir, { recursive: true });
      mkdirSync(toolsDataDir, { recursive: true });
      mkdirSync(srcToolDir, { recursive: true });

      const jsContent = [
        "const btn = document.querySelector('[data-testid=\"sample-btn\"]');",
        "const out = document.querySelector('[data-testid=\"tool-output\"]');",
        'if (btn && out) {',
        "  btn.addEventListener('click', () => {",
        "    out.textContent = 'Parsed 0 9 * * 1-5 -> Weekdays at 09:00';",
        '  });',
        '}',
        '',
      ].join('\n');
      writeFileSync(path.join(astroDir, 'smoke.js'), jsContent, 'utf8');

      const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Smoke Tool | Trend Tool Factory</title>
    <meta name="description" content="Offline smoke test tool for Playwright verification." />
    <style>
      body { margin: 0; font-family: system-ui, sans-serif; color: #111827; background: #ffffff; }
      main { max-width: 720px; margin: 0 auto; padding: 16px; }
      button { background: #111827; color: #ffffff; padding: 8px 16px; border: 0; border-radius: 6px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Smoke Tool</h1>
      <button type="button" data-testid="sample-btn">Load Sample</button>
      <section data-testid="tool-output" aria-live="polite">Waiting for input</section>
      <details>
        <summary>AI Provenance &amp; Build Log</summary>
        <p>Source discussion: <a href="https://news.ycombinator.com/item?id=12345">HN Thread</a></p>
      </details>
    </main>
    <script type="module" src="/_astro/smoke.js"></script>
  </body>
</html>
`;
      writeFileSync(path.join(toolDir, 'index.html'), html, 'utf8');

      const res = await runTsxScript(VERIFY_TOOL_SCRIPT, [
        'smoke-tool',
        '--dist-dir',
        distDir,
        '--out',
        reportPath,
        '--screenshots-dir',
        shotsDir,
      ]);

      expect(res.status, `stderr: ${res.stderr}`).toBe(0);
      expect(existsSync(reportPath)).toBe(true);

      const report = JSON.parse(readFileSync(reportPath, 'utf8')) as QualityReport;
      expect(report.slug).toBe('smoke-tool');
      expect(report.hardGatesPassed).toBe(true);
      expect(report.score).toBe(100);
      expect(report.failures).toEqual([]);
      expect(report.breakdown).toEqual({
        a11y: 30,
        layout: 20,
        bundle: 20,
        interactivity: 15,
        seo: 15,
      });
      expect(report.metrics).toMatchObject({
        consoleErrors: 0,
        pageErrors: 0,
        hasSampleBtn: true,
        hasToolOutput: true,
        outputChangedAfterSample: true,
        axeCriticalViolations: 0,
        axeSeriousViolations: 0,
        desktopOverflowPx: 0,
        mobileOverflowPx: 0,
        hasSeoAndProvenance: true,
      });
      expect(report.metrics.toolBundleBytes).toBe(Buffer.byteLength(jsContent, 'utf8'));

      const desktopShot = path.join(shotsDir, 'desktop.png');
      const mobileShot = path.join(shotsDir, 'mobile.png');
      expect(existsSync(desktopShot)).toBe(true);
      expect(existsSync(mobileShot)).toBe(true);
      expect(statSync(desktopShot).size).toBeGreaterThan(0);
      expect(statSync(mobileShot).size).toBeGreaterThan(0);

      // Verify report integrates cleanly with Task 2's scripts/ci-validate.mjs
      writeFileSync(path.join(srcToolDir, 'index.tsx'), 'export default function Smoke() { return null; }\n');
      writeFileSync(
        path.join(toolsDataDir, 'smoke-tool.json'),
        JSON.stringify({
          slug: 'smoke-tool',
          title: 'Smoke Tool',
          summary: 'Offline smoke test tool.',
          category: 'devtools',
          keywords: ['smoke'],
          created_at: '2026-12-16T00:00:00Z',
          source_url: 'https://news.ycombinator.com/item?id=12345',
          source_platform: 'hackernews',
          problem_summary: 'Testing contract.',
          why_selected: 'Test fixture.',
          ideation_score: 88,
          rubric_breakdown: {
            real_pain: 22,
            client_fit: 19,
            uniqueness: 17,
            shareability_seo: 17,
            monetization: 13,
          },
          build_notes: ['Fixture built.'],
          launch_drafts: { x: 'X', hn: 'HN', reddit: 'Reddit' },
        }),
      );

      const ciRes = await runTsxScript(
        CI_VALIDATE_SCRIPT,
        [
          '--branch',
          'factory/2026-12-16-smoke-tool',
          '--files',
          'src/tools/smoke-tool/index.tsx,data/tools/smoke-tool.json',
          '--tools-dir',
          toolsDataDir,
          '--quality-report',
          reportPath,
          '--auto-merge',
          'true',
        ],
        dir,
      );
      expect(ciRes.status, `ci stdout: ${ciRes.stdout} stderr: ${ciRes.stderr}`).toBe(0);
      expect(JSON.parse(ciRes.stdout)).toMatchObject({
        ok: true,
        slug: 'smoke-tool',
        hardGatesPassed: true,
        ciQualityScore: 100,
        action: 'auto-merge',
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  it('fails hard gates for runtime console/page errors, empty output after click, and external network calls', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'verify-tool-fail-'));
    try {
      const distDir = path.join(dir, 'dist');
      const brokenDir = path.join(distDir, 'tools', 'broken-tool');
      const toolsDir = path.join(distDir, 'tools');
      mkdirSync(brokenDir, { recursive: true });
      mkdirSync(toolsDir, { recursive: true });

      writeFileSync(
        path.join(brokenDir, 'index.html'),
        `<!doctype html>
<html lang="en">
  <head><title>Broken</title></head>
  <body>
    <main>
      <div style="width: 600px;">Wide box for mobile overflow</div>
      <button type="button" data-testid="sample-btn">Sample</button>
      <div data-testid="tool-output">Static</div>
    </main>
    <script>
      console.error('Simulated console error');
      setTimeout(() => { throw new Error('Simulated uncaught page error'); }, 0);
    </script>
  </body>
</html>
`,
        'utf8',
      );

      writeFileSync(
        path.join(toolsDir, 'empty-out.html'),
        `<!doctype html>
<html lang="en">
  <head>
    <title>Empty Output Tool</title>
    <meta name="description" content="Tests empty output and blocked external request." />
  </head>
  <body>
    <main>
      <button type="button" data-testid="sample-btn">Run</button>
      <div data-testid="tool-output" style="min-height: 24px;"></div>
    </main>
    <script>
      document.querySelector('[data-testid="sample-btn"]').addEventListener('click', () => {
        fetch('https://example.com/blocked.json').catch(() => {});
      });
    </script>
  </body>
</html>
`,
        'utf8',
      );

      const brokenReportPath = path.join(dir, 'broken-report.json');
      const emptyReportPath = path.join(dir, 'empty-report.json');

      const [brokenRes, emptyRes] = await Promise.all([
        runTsxScript(VERIFY_TOOL_SCRIPT, [
          'broken-tool',
          '--dist-dir',
          distDir,
          '--out',
          brokenReportPath,
        ]),
        runTsxScript(VERIFY_TOOL_SCRIPT, [
          'empty-out',
          '--dist-dir',
          distDir,
          '--out',
          emptyReportPath,
        ]),
      ]);

      expect(brokenRes.status).not.toBe(0);
      const brokenReport = JSON.parse(readFileSync(brokenReportPath, 'utf8')) as QualityReport;
      expect(brokenReport.slug).toBe('broken-tool');
      expect(brokenReport.hardGatesPassed).toBe(false);
      expect(brokenReport.metrics.consoleErrors).toBeGreaterThanOrEqual(1);
      expect(brokenReport.metrics.pageErrors).toBeGreaterThanOrEqual(1);
      expect(brokenReport.metrics.mobileOverflowPx).toBeGreaterThan(0);
      expect(brokenReport.metrics.hasSeoAndProvenance).toBe(false);
      expect(brokenReport.failures.length).toBeGreaterThanOrEqual(2);

      expect(emptyRes.status).not.toBe(0);
      const emptyReport = JSON.parse(readFileSync(emptyReportPath, 'utf8')) as QualityReport;
      expect(emptyReport.slug).toBe('empty-out');
      expect(emptyReport.hardGatesPassed).toBe(false);
      expect(emptyReport.metrics.outputChangedAfterSample).toBe(false);
      expect(emptyReport.details?.externalRequests).toContain('https://example.com/blocked.json');
      expect(
        emptyReport.failures.some((msg) => /empty after clicking/i.test(msg)) &&
          emptyReport.failures.some((msg) => /external network/i.test(msg)),
      ).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  it('tracks programmatic .value updates and emptiness on nested form controls inside [data-testid="tool-output"]', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'verify-tool-nested-'));
    try {
      const distDir = path.join(dir, 'dist');
      const toolsDir = path.join(distDir, 'tools');
      mkdirSync(toolsDir, { recursive: true });

      writeFileSync(
        path.join(toolsDir, 'nested-pass.html'),
        `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Nested Control Pass | Trend Tool Factory</title>
    <meta name="description" content="Tests nested textarea and input value updates." />
    <style>
      body { margin: 0; font-family: system-ui, sans-serif; color: #111827; background: #ffffff; }
      main { max-width: 720px; margin: 0 auto; padding: 16px; }
      button { background: #111827; color: #ffffff; padding: 8px 16px; border: 0; }
      textarea, input { color: #111827; background: #ffffff; border: 1px solid #374151; }
    </style>
  </head>
  <body>
    <main>
      <h1>Nested Control Tool</h1>
      <button type="button" data-testid="sample-btn">Load Sample</button>
      <div data-testid="tool-output">
        <textarea aria-label="Generated output" rows="3"></textarea>
        <input type="text" aria-label="Status summary" />
      </div>
      <section data-testid="provenance">
        <a href="https://news.ycombinator.com/item?id=999">Source thread</a>
      </section>
    </main>
    <script>
      document.querySelector('[data-testid="sample-btn"]').addEventListener('click', () => {
        document.querySelector('[data-testid="tool-output"] textarea').value = 'Weekdays 09:00 UTC';
        document.querySelector('[data-testid="tool-output"] input').value = 'valid';
      });
    </script>
  </body>
</html>
`,
        'utf8',
      );

      writeFileSync(
        path.join(toolsDir, 'nested-empty.html'),
        `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Nested Control Empty | Trend Tool Factory</title>
    <meta name="description" content="Tests empty nested controls after sample click." />
  </head>
  <body>
    <main>
      <h1>Nested Empty Tool</h1>
      <button type="button" data-testid="sample-btn">Load Sample</button>
      <div data-testid="tool-output">
        <textarea aria-label="Generated output" rows="3"></textarea>
        <input type="checkbox" aria-label="Verified" />
      </div>
    </main>
  </body>
</html>
`,
        'utf8',
      );

      const passReportPath = path.join(dir, 'nested-pass.json');
      const emptyReportPath = path.join(dir, 'nested-empty.json');

      const [passRes, emptyRes] = await Promise.all([
        runTsxScript(VERIFY_TOOL_SCRIPT, ['nested-pass', '--dist-dir', distDir, '--out', passReportPath]),
        runTsxScript(VERIFY_TOOL_SCRIPT, ['nested-empty', '--dist-dir', distDir, '--out', emptyReportPath]),
      ]);

      expect(passRes.status, `stderr: ${passRes.stderr}`).toBe(0);
      const passReport = JSON.parse(readFileSync(passReportPath, 'utf8')) as QualityReport;
      expect(passReport.hardGatesPassed).toBe(true);
      expect(passReport.score).toBe(100);
      expect(passReport.metrics.hasToolOutput).toBe(true);
      expect(passReport.metrics.outputChangedAfterSample).toBe(true);
      expect(passReport.details?.outputNonEmptyAfterSample).toBe(true);

      expect(emptyRes.status).not.toBe(0);
      const emptyReport = JSON.parse(readFileSync(emptyReportPath, 'utf8')) as QualityReport;
      expect(emptyReport.hardGatesPassed).toBe(false);
      expect(emptyReport.metrics.outputChangedAfterSample).toBe(false);
      expect(emptyReport.details?.outputNonEmptyAfterSample).toBe(false);
      expect(emptyReport.failures.some((msg) => /empty after clicking/i.test(msg))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
