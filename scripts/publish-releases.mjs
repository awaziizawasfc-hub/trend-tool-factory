#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { CATEGORY_LABELS, SITE_CONFIG } from '../src/config/site.ts';

function parseArgs(argv) {
  const dryRun = argv.includes('--dry-run');
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('Usage: npx tsx scripts/publish-releases.mjs [--dry-run]');
    process.exit(0);
  }
  return { dryRun };
}

function buildReleasePayload(tool, guideExists, ogExists) {
  const baseUrl = SITE_CONFIG.siteUrl.replace(/\/+$/, '');
  const toolUrl = `${baseUrl}/tools/${tool.slug}/`;
  const guideUrl = `${baseUrl}/guides/${tool.slug}/`;
  const ogUrl = `${baseUrl}/previews/${tool.slug}/og.png`;
  const categoryLabel = CATEGORY_LABELS[tool.category] ?? tool.category;
  const keywords = Array.isArray(tool.keywords) ? tool.keywords.map((k) => `\`${k}\``).join(', ') : '';

  const lines = [
    ogExists ? `![${tool.title}](${ogUrl})` : '',
    '',
    tool.summary,
    '',
    `- **Launch Tool (100% Offline):** ${toolUrl}`,
    guideExists ? `- **Technical Guide:** ${guideUrl}` : '',
    `- **Category:** ${categoryLabel}`,
    `- **Ideation Score:** ${tool.ideation_score}/100`,
    `- **Source Discussion:** ${tool.source_url}`,
    keywords ? `- **Keywords:** ${keywords}` : '',
    '',
    '### Problem & Solution',
    tool.problem_summary,
    '',
    '### Privacy Guarantee',
    'Runs 100% client-side in your browser under a strict Content Security Policy (`connect-src \'self\'`). Zero uploads, zero logins, zero third-party trackers.',
  ];

  return {
    tag_name: `tool-${tool.slug}`,
    target_commitish: 'main',
    name: tool.title,
    body: lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n').trim(),
    draft: false,
    prerelease: false,
  };
}

async function main() {
  const { dryRun } = parseArgs(process.argv.slice(2));
  const rootDir = process.cwd();
  const toolsDir = path.join(rootDir, 'data', 'tools');
  const guidesDir = path.join(rootDir, 'data', 'guides');

  const toolFiles = readdirSync(toolsDir)
    .filter((file) => file.endsWith('.json'))
    .sort();

  const payloads = toolFiles.map((file) => {
    const tool = JSON.parse(readFileSync(path.join(toolsDir, file), 'utf8'));
    const guideExists = existsSync(path.join(guidesDir, `${tool.slug}.json`));
    const ogExists = existsSync(path.join(rootDir, 'public', 'previews', tool.slug, 'og.png'));
    return buildReleasePayload(tool, guideExists, ogExists);
  });

  if (dryRun) {
    console.log(JSON.stringify({ count: payloads.length, releases: payloads }, null, 2));
    return;
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = process.env.GITHUB_REPOSITORY?.trim();
  if (!token || !repo) {
    throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required unless --dry-run is set');
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'trend-tool-factory-releases',
    'Content-Type': 'application/json',
  };

  let created = 0;
  let skipped = 0;

  for (const payload of payloads) {
    const checkUrl = `https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(payload.tag_name)}`;
    const existingRes = await fetch(checkUrl, { headers });
    if (existingRes.status === 200) {
      console.log(`Skipped existing release ${payload.tag_name}`);
      skipped += 1;
      continue;
    }
    if (existingRes.status !== 404) {
      throw new Error(`Failed checking release ${payload.tag_name}: HTTP ${existingRes.status}`);
    }

    const createUrl = `https://api.github.com/repos/${repo}/releases`;
    const createRes = await fetch(createUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`Failed creating release ${payload.tag_name}: HTTP ${createRes.status} ${errText.slice(0, 300)}`);
    }
    console.log(`Published release ${payload.tag_name}`);
    created += 1;
  }

  console.log(JSON.stringify({ ok: true, created, skipped, total: payloads.length }));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
