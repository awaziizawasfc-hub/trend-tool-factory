import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { computeCiQualityScore } from '../src/lib/quality-scorer';
import { ToolMetaSchema } from '../src/lib/schemas';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function parseArgs(argv) {
  const opts = {
    slug: '',
    out: undefined,
    screenshotsDir: undefined,
    distDir: 'dist',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      if (opts.slug) {
        throw new Error(`Unexpected extra positional argument: ${arg}`);
      }
      opts.slug = arg;
      continue;
    }

    let flag = arg;
    let inlineValue;
    const eqIdx = arg.indexOf('=');
    if (eqIdx !== -1) {
      flag = arg.slice(0, eqIdx);
      inlineValue = arg.slice(eqIdx + 1);
    }

    const takeValue = () => {
      if (inlineValue !== undefined) return inlineValue;
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        throw new Error(`Missing value for flag ${flag}`);
      }
      i += 1;
      return next;
    };

    switch (flag) {
      case '--out':
        opts.out = takeValue();
        break;
      case '--screenshots-dir':
        opts.screenshotsDir = takeValue();
        break;
      case '--dist-dir':
        opts.distDir = takeValue();
        break;
      default:
        throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  if (!opts.slug) {
    throw new Error(
      'Missing required <slug> argument. Usage: npx tsx scripts/verify-tool.mjs <slug> [--out <report.json>] [--screenshots-dir <dir>] [--dist-dir <dir>]',
    );
  }
  if (!SLUG_REGEX.test(opts.slug)) {
    throw new Error(`Invalid tool slug "${opts.slug}"; expected lowercase kebab-case`);
  }

  return opts;
}

async function isFile(filePath) {
  try {
    const info = await stat(filePath);
    return info.isFile();
  } catch {
    return false;
  }
}

async function isDirectory(dirPath) {
  try {
    const info = await stat(dirPath);
    return info.isDirectory();
  } catch {
    return false;
  }
}

async function resolveStaticTarget(distRoot, rawPathname) {
  let pathname;
  try {
    pathname = decodeURIComponent(rawPathname);
  } catch {
    return { status: 400 };
  }

  if (pathname.includes('\0')) {
    return { status: 400 };
  }

  const cleaned = pathname.replace(/^\/+/, '');
  const candidate = path.resolve(distRoot, cleaned);
  const rel = path.relative(distRoot, candidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return { status: 403 };
  }

  if (await isFile(candidate)) {
    return { status: 200, filePath: candidate };
  }

  const indexFile = path.join(candidate, 'index.html');
  if (await isFile(indexFile)) {
    return { status: 200, filePath: indexFile };
  }

  if (!pathname.endsWith('/') && path.extname(candidate) === '' && candidate !== distRoot) {
    const htmlFile = `${candidate}.html`;
    if (await isFile(htmlFile)) {
      return { status: 200, filePath: htmlFile };
    }
  }

  if (pathname === '/favicon.ico') {
    return { status: 204 };
  }

  return { status: 404 };
}

async function startStaticServer(distRoot) {
  if (!(await isDirectory(distRoot))) {
    throw new Error(`Static dist directory does not exist: ${distRoot}`);
  }

  const server = createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (
      method === 'POST' &&
      (reqUrl.pathname === '/api/event' || reqUrl.pathname === '/api/waitlist')
    ) {
      res.writeHead(204);
      res.end();
      return;
    }
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    try {
      const parsedUrl = reqUrl;
      const target = await resolveStaticTarget(distRoot, parsedUrl.pathname);

      if (target.status === 204) {
        res.writeHead(204);
        res.end();
        return;
      }

      if (target.status !== 200 || !target.filePath) {
        res.writeHead(target.status, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(target.status === 404 ? 'Not Found' : 'Request Error');
        return;
      }

      const ext = path.extname(target.filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
      const body = await readFile(target.filePath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': String(body.byteLength),
      });
      res.end(method === 'HEAD' ? undefined : body);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err instanceof Error ? err.message : 'Internal Server Error');
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind local verification HTTP server');
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: async () => {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

async function readOptionalToolSourceUrl(cwd, slug) {
  const metaPath = path.resolve(cwd, 'data/tools', `${slug}.json`);
  try {
    const raw = await readFile(metaPath, 'utf8');
    const parsed = ToolMetaSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.source_url : undefined;
  } catch {
    return undefined;
  }
}

async function settleLayoutAndHydration(page, delayMs = 50) {
  await page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        requestAnimationFrame(() => setTimeout(resolve, ms));
      }),
    delayMs,
  );
}

async function readToolOutputSnapshot(toolOutput) {
  if ((await toolOutput.count()) === 0) {
    return { visible: false, text: '', html: '', controlState: '', hasContent: false };
  }
  const visible = await toolOutput.isVisible().catch(() => false);
  const snapshot = await toolOutput
    .evaluate((el) => {
      const isFormControl = (node) =>
        node instanceof HTMLInputElement ||
        node instanceof HTMLTextAreaElement ||
        node instanceof HTMLSelectElement;

      const controls = isFormControl(el)
        ? [el]
        : Array.from(el.querySelectorAll('input, textarea, select'));

      let hasNonEmptyControl = false;
      const serializedControls = controls.map((control, idx) => {
        if (
          control instanceof HTMLInputElement &&
          (control.type === 'checkbox' || control.type === 'radio')
        ) {
          if (control.checked) {
            hasNonEmptyControl = true;
          }
          return `${idx}:checked=${control.checked}:${control.value}`;
        }
        if (control instanceof HTMLSelectElement) {
          const selectedValues = Array.from(control.selectedOptions).map((opt) => opt.value);
          if (selectedValues.some((val) => val.trim().length > 0)) {
            hasNonEmptyControl = true;
          }
          return `${idx}:select=${selectedValues.join(',')}`;
        }
        const value = control.value ?? '';
        if (value.trim().length > 0) {
          hasNonEmptyControl = true;
        }
        return `${idx}:value=${value}`;
      });

      const controlState = serializedControls.join('\u0000');
      const rawText = isFormControl(el)
        ? controls.map((c) => ('value' in c ? String(c.value ?? '') : '')).join('\n')
        : (el.textContent ?? '');
      const text = rawText.trim();
      const html = isFormControl(el) ? '' : (el.innerHTML ?? '');
      const hasMediaContent =
        !isFormControl(el) && el.querySelector('svg, canvas, img, table') !== null;
      const hasContent = text.length > 0 || hasNonEmptyControl || hasMediaContent;

      return { text, html, controlState, hasContent };
    })
    .catch(() => ({ text: '', html: '', controlState: '', hasContent: false }));
  return { visible, ...snapshot };
}

async function verifyToolPage({ baseUrl, slug, screenshotsDir, expectedSourceUrl }) {
  const targetUrl = `${baseUrl}/tools/${slug}`;
  const consoleErrorMessages = [];
  const pageErrorMessages = [];
  const externalRequests = [];
  const jsResponseSizes = new Map();
  const pendingJsReads = [];

  let browser;
  let context;
  let page;

  try {
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    page = await context.newPage();
    page.setDefaultTimeout(15_000);

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrorMessages.push(msg.text());
      }
    });

    page.on('pageerror', (err) => {
      pageErrorMessages.push(err instanceof Error ? err.message : String(err));
    });

    await page.route('**/*', (route) => {
      const reqUrl = route.request().url();
      const isAllowedLocalOrInline =
        reqUrl === baseUrl ||
        reqUrl.startsWith(`${baseUrl}/`) ||
        reqUrl.startsWith('data:') ||
        reqUrl.startsWith('blob:') ||
        reqUrl.startsWith('about:');
      if (isAllowedLocalOrInline) {
        return route.continue();
      }
      externalRequests.push(reqUrl);
      return route.abort();
    });

    page.on('response', (response) => {
      const url = response.url();
      if (!url.startsWith(`${baseUrl}/`) || response.status() >= 400) {
        return;
      }
      const reqType = response.request().resourceType();
      const pathname = new URL(url).pathname;
      const contentType = response.headers()['content-type'] ?? '';
      const isJs =
        reqType === 'script' ||
        pathname.endsWith('.js') ||
        pathname.endsWith('.mjs') ||
        contentType.includes('javascript');
      if (!isJs) {
        return;
      }
      pendingJsReads.push(
        response
          .body()
          .then((buf) => {
            jsResponseSizes.set(url, buf.byteLength);
          })
          .catch(() => {}),
      );
    });

    const navResponse = await page.goto(targetUrl, { waitUntil: 'networkidle' });
    const httpStatus = navResponse?.status() ?? 0;
    await settleLayoutAndHydration(page, 50);

    const sampleBtn = page.locator('[data-testid="sample-btn"]').first();
    const toolOutput = page.locator('[data-testid="tool-output"]').first();

    const hasSampleBtn = await sampleBtn
      .waitFor({ state: 'visible', timeout: 2000 })
      .then(() => true)
      .catch(() => false);

    const beforeSnap = await readToolOutputSnapshot(toolOutput);
    const extraFailures = [];

    if (hasSampleBtn) {
      const isSampleEnabled = await sampleBtn.isEnabled().catch(() => false);
      if (!isSampleEnabled) {
        extraFailures.push('Control [data-testid="sample-btn"] is disabled');
      } else {
        await sampleBtn.click();
        await page.waitForLoadState('networkidle').catch(() => {});
        await settleLayoutAndHydration(page, 100);
      }
    }

    const afterSnap = await readToolOutputSnapshot(toolOutput);
    const hasToolOutput = hasSampleBtn
      ? afterSnap.visible
      : beforeSnap.visible || afterSnap.visible;
    const outputNonEmptyAfterSample =
      hasSampleBtn && afterSnap.visible && afterSnap.hasContent;
    const outputChangedAfterSample =
      outputNonEmptyAfterSample &&
      (afterSnap.text !== beforeSnap.text ||
        afterSnap.html !== beforeSnap.html ||
        afterSnap.controlState !== beforeSnap.controlState);

    const desktopOverflowPx = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );

    const axeResults = await new AxeBuilder({ page }).analyze();
    const axeCriticalViolations = axeResults.violations.filter(
      (v) => v.impact === 'critical',
    ).length;
    const axeSeriousViolations = axeResults.violations.filter(
      (v) => v.impact === 'serious',
    ).length;

    const hasSeoAndProvenance = await page.evaluate((sourceUrl) => {
      const title = document.title.trim();
      const metaDesc = (
        document.querySelector('meta[name="description"]')?.getAttribute('content') ?? ''
      ).trim();
      if (!title || !metaDesc) {
        return false;
      }

      const hasHttpLink = (root) =>
        Array.from(root.querySelectorAll('a[href]')).some((a) =>
          /^https?:\/\//i.test((a.getAttribute('href') ?? '').trim()),
        );

      if (sourceUrl) {
        const exactLink = Array.from(document.querySelectorAll('a[href]')).some(
          (a) => (a.getAttribute('href') ?? '').trim() === sourceUrl,
        );
        if (exactLink) return true;
      }

      const explicitContainers = Array.from(
        document.querySelectorAll(
          '[data-testid*="provenance" i], [id*="provenance" i], [data-provenance]',
        ),
      );
      if (
        explicitContainers.some(
          (el) => hasHttpLink(el) || (el.textContent ?? '').trim().length > 0,
        )
      ) {
        return true;
      }

      const scope = document.querySelector('main') ?? document.body;
      if (!scope) return false;

      const provenanceContainers = Array.from(
        scope.querySelectorAll('details, section, aside, article, footer'),
      );
      for (const container of provenanceContainers) {
        const text = (container.textContent ?? '').toLowerCase();
        if (
          /(provenance|build log|source discussion|original thread|problem source)/i.test(text) &&
          hasHttpLink(container)
        ) {
          return true;
        }
      }

      return Array.from(scope.querySelectorAll('a[href]')).some((a) => {
        const href = (a.getAttribute('href') ?? '').trim();
        if (!/^https?:\/\//i.test(href)) return false;
        const label = [
          a.textContent ?? '',
          a.getAttribute('aria-label') ?? '',
          a.getAttribute('title') ?? '',
          a.getAttribute('data-testid') ?? '',
          a.parentElement?.textContent ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return /(provenance|source|origin|thread|discussion)/i.test(label);
      });
    }, expectedSourceUrl ?? null);

    let screenshots;
    if (screenshotsDir) {
      await mkdir(screenshotsDir, { recursive: true });
      const desktopPath = path.join(screenshotsDir, 'desktop.png');
      await page.screenshot({ path: desktopPath, fullPage: true });
      screenshots = { desktop: desktopPath };
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await settleLayoutAndHydration(page, 50);

    const mobileOverflowPx = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );

    if (screenshotsDir) {
      const mobilePath = path.join(screenshotsDir, 'mobile.png');
      await page.screenshot({ path: mobilePath, fullPage: true });
      screenshots = { ...(screenshots ?? {}), mobile: mobilePath };
    }

    await Promise.all(pendingJsReads);
    let toolBundleBytes = 0;
    for (const byteLength of jsResponseSizes.values()) {
      toolBundleBytes += byteLength;
    }

    const metrics = {
      consoleErrors: consoleErrorMessages.length,
      pageErrors: pageErrorMessages.length,
      hasSampleBtn,
      hasToolOutput,
      outputChangedAfterSample,
      axeCriticalViolations,
      axeSeriousViolations,
      desktopOverflowPx,
      mobileOverflowPx,
      toolBundleBytes,
      hasSeoAndProvenance,
    };

    const scored = computeCiQualityScore(metrics);

    if (httpStatus === 0 || httpStatus >= 400) {
      extraFailures.push(`Expected HTTP 2xx/3xx for /tools/${slug}, received ${httpStatus}`);
    }
    if (externalRequests.length > 0) {
      extraFailures.push(`Blocked external network request(s): ${externalRequests.join(', ')}`);
    }
    if (hasSampleBtn && hasToolOutput && !outputNonEmptyAfterSample) {
      extraFailures.push('Tool output is empty after clicking [data-testid="sample-btn"]');
    }

    const failures = [...scored.failures, ...extraFailures];
    const hardGatesPassed = scored.hardGatesPassed && extraFailures.length === 0;

    return {
      slug,
      hardGatesPassed,
      score: scored.score,
      breakdown: scored.breakdown,
      failures,
      metrics,
      details: {
        url: targetUrl,
        httpStatus,
        consoleErrorMessages,
        pageErrorMessages,
        externalRequests,
        outputNonEmptyAfterSample,
        axeViolations: axeResults.violations.map((v) => ({
          id: v.id,
          impact: v.impact ?? 'unknown',
          help: v.help,
          nodes: v.nodes.length,
        })),
        ...(screenshots ? { screenshots } : {}),
        verifiedAt: new Date().toISOString(),
      },
    };
  } finally {
    await page?.close().catch(() => {});
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
  }
}

async function main() {
  const cwd = process.cwd();
  const opts = parseArgs(process.argv.slice(2));
  const distRoot = path.resolve(cwd, opts.distDir);
  const screenshotsDir = opts.screenshotsDir
    ? path.resolve(cwd, opts.screenshotsDir)
    : undefined;
  const expectedSourceUrl = await readOptionalToolSourceUrl(cwd, opts.slug);

  const server = await startStaticServer(distRoot);
  let report;
  try {
    report = await verifyToolPage({
      baseUrl: server.baseUrl,
      slug: opts.slug,
      screenshotsDir,
      expectedSourceUrl,
    });
  } finally {
    await server.close();
  }

  const serialized = `${JSON.stringify(report, null, 2)}\n`;
  if (opts.out) {
    const outPath = path.resolve(cwd, opts.out);
    await mkdir(path.dirname(outPath), { recursive: true });
    await writeFile(outPath, serialized, 'utf8');
  }

  process.stdout.write(serialized);
  if (!report.hardGatesPassed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
