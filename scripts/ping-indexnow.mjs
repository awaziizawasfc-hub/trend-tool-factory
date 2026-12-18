#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SITE_CONFIG } from '../src/config/site.ts';

const INDEXNOW_KEY_FILE = '7f3c9a2e4b8d1f6a5c0e9b3d2a7f4e1c.txt';
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

function parseArgs(argv) {
  const dryRun = argv.includes('--dry-run');
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('Usage: npx tsx scripts/ping-indexnow.mjs [--dry-run]');
    process.exit(0);
  }
  return { dryRun };
}

async function main() {
  const { dryRun } = parseArgs(process.argv.slice(2));
  const rootDir = process.cwd();
  const keyPath = path.join(rootDir, 'public', INDEXNOW_KEY_FILE);
  const toolsDir = path.join(rootDir, 'data', 'tools');

  const key = readFileSync(keyPath, 'utf8').trim();
  if (!key) {
    throw new Error(`IndexNow key file is empty: ${keyPath}`);
  }

  const baseUrl = SITE_CONFIG.siteUrl.replace(/\/+$/, '');
  const host = new URL(baseUrl).host;
  const keyLocation = `${baseUrl}/${INDEXNOW_KEY_FILE}`;

  const slugs = readdirSync(toolsDir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort();

  const guidesDir = path.join(rootDir, 'data', 'guides');
  const guideSlugs = existsSync(guidesDir)
    ? readdirSync(guidesDir)
        .filter((file) => file.endsWith('.json'))
        .map((file) => file.slice(0, -'.json'.length))
        .sort()
    : [];

  const urlList = [
    `${baseUrl}/`,
    `${baseUrl}/guides/`,
    `${baseUrl}/pro/`,
    `${baseUrl}/boardroom/`,
    ...slugs.map((slug) => `${baseUrl}/tools/${slug}/`),
    ...guideSlugs.map((slug) => `${baseUrl}/guides/${slug}/`),
  ];

  const payload = {
    host,
    key,
    keyLocation,
    urlList,
  };

  if (dryRun) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const response = await fetch(INDEXNOW_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'User-Agent': 'trend-tool-factory-indexnow',
    },
    body: JSON.stringify(payload),
  });

  const body = await response.text();
  console.log(
    JSON.stringify({
      endpoint: INDEXNOW_ENDPOINT,
      status: response.status,
      ok: response.status === 200 || response.status === 202,
      urlsSubmitted: urlList.length,
      body: body.slice(0, 300),
    }),
  );

  if (response.status !== 200 && response.status !== 202) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
