#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { CATEGORY_LABELS, SITE_CONFIG } from '../src/config/site.ts';

const WIDTH = 1200;
const HEIGHT = 630;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function parseArgs(argv) {
  let slug = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--slug' && argv[i + 1]) {
      slug = argv[i + 1].trim();
      i += 1;
    } else if (arg.startsWith('--slug=')) {
      slug = arg.slice('--slug='.length).trim();
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: npx tsx scripts/generate-og.mjs [--slug <slug>]');
      process.exit(0);
    }
  }
  return { slug };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncate(text, maxLen) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function renderShell({ badgeLeft, badgeRight, title, summary, chips, footerLeft, footerRight }) {
  const chipsHtml = chips
    .slice(0, 4)
    .map(
      (chip) =>
        `<span class="chip">${escapeHtml(truncate(chip, 24))}</span>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      html,
      body {
        width: ${WIDTH}px;
        height: ${HEIGHT}px;
        overflow: hidden;
        background-color: #0f172a;
        color: #f8fafc;
        font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .canvas {
        position: relative;
        width: 100%;
        height: 100%;
        padding: 56px 64px 48px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        background:
          linear-gradient(to right, rgba(51, 65, 85, 0.22) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(51, 65, 85, 0.22) 1px, transparent 1px),
          radial-gradient(circle at 86% 14%, rgba(34, 197, 94, 0.14), transparent 46%),
          #0f172a;
        background-size: 48px 48px, 48px 48px, 100% 100%, 100% 100%;
      }
      .top-rule {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 6px;
        background: #22c55e;
      }
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 24px;
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: 14px;
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: #f8fafc;
      }
      .brand-mark {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: #1b2336;
        border: 1px solid #475569;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .badges {
        display: flex;
        align-items: center;
        gap: 12px;
        font-family: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace;
        font-size: 16px;
        font-weight: 600;
      }
      .badge {
        padding: 8px 14px;
        border-radius: 8px;
        background: #1b2336;
        border: 1px solid #334155;
        color: #f8fafc;
      }
      .badge-accent {
        background: rgba(34, 197, 94, 0.14);
        border: 1px solid rgba(34, 197, 94, 0.5);
        color: #4ade80;
      }
      .body-card {
        margin: 28px 0 24px;
        padding: 40px 44px;
        border-radius: 18px;
        background: rgba(27, 35, 54, 0.92);
        border: 1px solid #334155;
        display: flex;
        flex-direction: column;
        gap: 20px;
        flex: 1;
        justify-content: center;
      }
      .title {
        font-size: ${title.length > 42 ? 48 : 56}px;
        font-weight: 800;
        line-height: 1.08;
        letter-spacing: -0.03em;
        color: #f8fafc;
        word-break: break-word;
      }
      .summary {
        font-size: 25px;
        line-height: 1.42;
        color: #94a3b8;
        max-width: 960px;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 6px;
      }
      .chip {
        padding: 7px 14px;
        border-radius: 999px;
        background: #272f42;
        border: 1px solid #475569;
        color: #e2e8f0;
        font-family: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace;
        font-size: 16px;
      }
      .footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 18px;
        border-top: 1px solid #334155;
        font-family: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace;
        font-size: 18px;
        color: #94a3b8;
      }
      .footer-right {
        color: #4ade80;
        font-weight: 600;
      }
    </style>
  </head>
  <body>
    <div class="canvas">
      <div class="top-rule"></div>
      <div class="header">
        <div class="brand">
          <span class="brand-mark">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="4 17 10 11 4 5"></polyline>
              <line x1="12" y1="19" x2="20" y2="19"></line>
            </svg>
          </span>
          <span>${escapeHtml(SITE_CONFIG.name)}</span>
        </div>
        <div class="badges">
          <span class="badge">${escapeHtml(badgeLeft)}</span>
          <span class="badge badge-accent">${escapeHtml(badgeRight)}</span>
        </div>
      </div>

      <div class="body-card">
        <h1 class="title">${escapeHtml(truncate(title, 76))}</h1>
        <p class="summary">${escapeHtml(truncate(summary, 165))}</p>
        <div class="chips">${chipsHtml}</div>
      </div>

      <div class="footer">
        <span>${escapeHtml(footerLeft)}</span>
        <span class="footer-right">${escapeHtml(footerRight)}</span>
      </div>
    </div>
  </body>
</html>`;
}

function buildDefaultHtml(toolCount) {
  const host = SITE_CONFIG.siteUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return renderShell({
    badgeLeft: `${toolCount} Offline Tools`,
    badgeRight: '100% Client-Side',
    title: SITE_CONFIG.name,
    summary: SITE_CONFIG.description,
    chips: ['Zero Backend', 'Zero Tracking', 'Open Provenance', 'Shareable URL Hash'],
    footerLeft: host,
    footerRight: 'Fast Browser Utilities • No Login',
  });
}

function buildToolHtml(tool) {
  const host = SITE_CONFIG.siteUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const categoryLabel = CATEGORY_LABELS[tool.category] ?? tool.category;
  const keywords = Array.isArray(tool.keywords) ? tool.keywords : [];
  return renderShell({
    badgeLeft: categoryLabel,
    badgeRight: `Score ${tool.ideation_score}/100`,
    title: tool.title,
    summary: tool.summary,
    chips: keywords.length > 0 ? keywords : ['100% Client-Side', 'Offline Ready'],
    footerLeft: `${host}/tools/${tool.slug}/`,
    footerRight: '100% Client-Side • Runs Offline',
  });
}

function loadToolJson(toolsDir, slug) {
  const filePath = path.join(toolsDir, `${slug}.json`);
  if (!existsSync(filePath)) {
    throw new Error(`Tool metadata not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

async function main() {
  const { slug } = parseArgs(process.argv.slice(2));
  const rootDir = process.cwd();
  const toolsDir = path.join(rootDir, 'data', 'tools');

  if (slug !== null && !SLUG_RE.test(slug)) {
    throw new Error(`Invalid --slug value: "${slug}"`);
  }

  const allSlugs = readdirSync(toolsDir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort();

  const targets = slug ? [slug] : allSlugs;
  const tools = targets.map((targetSlug) => loadToolJson(toolsDir, targetSlug));

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.route('**/*', (route) => route.abort());

    if (!slug) {
      const defaultOut = path.join(rootDir, 'public', 'og-default.png');
      mkdirSync(path.dirname(defaultOut), { recursive: true });
      await page.setContent(buildDefaultHtml(allSlugs.length), { waitUntil: 'domcontentloaded' });
      await page.screenshot({ path: defaultOut, type: 'png', fullPage: false });
      console.log(`Generated ${path.relative(rootDir, defaultOut)}`);
    }

    for (const tool of tools) {
      const outPath = path.join(rootDir, 'public', 'previews', tool.slug, 'og.png');
      mkdirSync(path.dirname(outPath), { recursive: true });
      await page.setContent(buildToolHtml(tool), { waitUntil: 'domcontentloaded' });
      await page.screenshot({ path: outPath, type: 'png', fullPage: false });
      console.log(`Generated ${path.relative(rootDir, outPath)}`);
    }

    await context.close();
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
