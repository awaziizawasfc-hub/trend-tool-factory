import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import {
  normalizeHnItem,
  normalizeRedditPost,
  normalizeGithubItem,
  filterBannedTopics,
  deduplicateCandidates,
  collectCandidates,
  rankCandidates,
} from '../src/lib/trend-collector';

const execFileAsync = promisify(execFile);
const TSX_CLI = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
const COLLECT_TRENDS_SCRIPT = path.resolve(process.cwd(), 'scripts/collect-trends.mjs');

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

  it('rejects malformed, deleted, stickied, NSFW, and unsafe-URL records across all normalizers', () => {
    expect(normalizeHnItem({ id: 1, title: 'Deleted', deleted: true })).toBeNull();
    expect(normalizeHnItem({ id: 2, title: 'Dead', dead: true })).toBeNull();
    expect(normalizeHnItem({ id: 3, title: 'Comment', type: 'comment' })).toBeNull();
    expect(normalizeHnItem({ id: 4, title: '   ', score: 10 })).toBeNull();
    expect(normalizeHnItem({ id: -5, title: 'Invalid ID' })).toBeNull();
    expect(
      normalizeHnItem({
        id: 55,
        title: 'Show HN: <script>Safe</script> CSV tool',
        url: 'javascript:alert(1)',
        text: '<p>Clean &amp; fast offline tool</p>',
        score: 12,
        descendants: 3,
      }),
    ).toMatchObject({
      source: 'hackernews',
      url: 'https://news.ycombinator.com/item?id=55',
      snippet: 'Clean & fast offline tool',
    });

    expect(normalizeRedditPost(null, 'webdev')).toBeNull();
    expect(normalizeRedditPost({ data: null }, 'webdev')).toBeNull();
    expect(normalizeRedditPost({ data: { id: 's1', title: 'Mod sticky', permalink: '/r/webdev/1', stickied: true } }, 'webdev')).toBeNull();
    expect(normalizeRedditPost({ data: { id: 'n1', title: 'NSFW post', permalink: '/r/webdev/2', over_18: true } }, 'webdev')).toBeNull();
    expect(normalizeRedditPost({ data: { id: 'x1', title: 'Bad URL', url: 'ftp://bad.example' } }, 'webdev')).toBeNull();

    expect(normalizeGithubItem(undefined)).toBeNull();
    expect(normalizeGithubItem({ id: 1, full_name: 'a/b', html_url: 'javascript:alert(1)' })).toBeNull();
    expect(
      normalizeGithubItem({
        id: 77,
        title: 'Offline SQLite Diff Viewer',
        html_url: 'https://github.com/acme/repo/issues/77',
        comments: 14,
        reactions: { total_count: 33 },
        body: 'Need a browser-only SQLite schema diff tool',
      }),
    ).toMatchObject({
      source: 'github',
      score: 33,
      comments: 14,
      url: 'https://github.com/acme/repo/issues/77',
    });
  });

  it('filters financial/crypto trading and trademark clones without false-positiving on safe dev tools', () => {
    const candidates = [
      { id: 'fin1', source: 'reddit' as const, title: 'Automated crypto trading signals bot', url: 'u1', score: 30, comments: 2, keywords: ['crypto', 'trading', 'signals'], snippet: '' },
      { id: 'fin2', source: 'reddit' as const, title: 'Best stock pick investment advice calculator', url: 'u2', score: 30, comments: 2, keywords: ['stock', 'investment', 'advice'], snippet: '' },
      { id: 'tm1', source: 'github' as const, title: 'Open-source Figma clone in React', url: 'u3', score: 40, comments: 5, keywords: ['figma', 'clone'], snippet: '' },
      { id: 'tm2', source: 'reddit' as const, title: 'Paywall bypass article scraper', url: 'u4', score: 25, comments: 3, keywords: ['paywall', 'bypass'], snippet: '' },
      { id: 'tm3', source: 'reddit' as const, title: 'Clone Notion with full UI copy', url: 'u4b', score: 25, comments: 3, keywords: ['notion', 'clone'], snippet: '' },
      { id: 'med2', source: 'reddit' as const, title: 'Drug interaction checker for patients', url: 'u4c', score: 25, comments: 3, keywords: ['drug', 'interaction'], snippet: '' },
      { id: 'safe1', source: 'hackernews' as const, title: 'Git clone command builder for shallow sparse checkouts', url: 'u5', score: 90, comments: 15, keywords: ['git', 'clone', 'sparse'], snippet: '' },
      { id: 'safe2', source: 'hackernews' as const, title: 'WebCrypto AES-GCM key and syntax error inspector', url: 'u6', score: 85, comments: 10, keywords: ['webcrypto', 'aes', 'syntax'], snippet: 'Client-side cryptographic tool' },
      { id: 'safe3', source: 'reddit' as const, title: 'Docker health check validator and JSON token counter', url: 'u7', score: 70, comments: 8, keywords: ['docker', 'health', 'json', 'token'], snippet: '' },
    ];
    const res = filterBannedTopics(candidates);
    expect(res.kept.map((c) => c.id)).toEqual(['safe1', 'safe2', 'safe3']);
    expect(res.excluded.map((e) => e.candidate.id)).toEqual(['fin1', 'fin2', 'tm1', 'tm2', 'tm3', 'med2']);
    expect(res.excluded.every((e) => e.reason.length > 0)).toBe(true);
  });

  it('deduplicates normalized URLs, within-batch duplicates, and multi-keyword overlaps without dropping distinct single-overlap tools', () => {
    const candidates = [
      { id: 'dup-url-1', source: 'github' as const, title: 'Diff Tool', url: 'https://www.Example.com/tool/?utm_source=hn#top', score: 50, comments: 4, keywords: ['yaml', 'diff'], snippet: '' },
      { id: 'batch-1', source: 'github' as const, title: 'SQLite schema diff CLI', url: 'https://github.com/acme/sqlite-diff?id=1', score: 90, comments: 10, keywords: ['sqlite', 'schema', 'cli'], snippet: '' },
      { id: 'batch-2', source: 'reddit' as const, title: 'SQLite diff mirror', url: 'https://github.com/acme/sqlite-diff/?id=1&utm_medium=social', score: 20, comments: 1, keywords: ['mirror'], snippet: '' },
      { id: 'long-overlap', source: 'hackernews' as const, title: 'Cron timezone schedule debugger for Docker DST shifts', url: 'https://hn/99', score: 75, comments: 12, keywords: ['cron', 'timezone', 'schedule', 'debugger', 'docker', 'dst', 'shifts'], snippet: '' },
      { id: 'distinct-hn', source: 'hackernews' as const, title: 'Parquet metadata viewer', url: 'https://news.ycombinator.com/item?id=43', score: 80, comments: 9, keywords: ['parquet', 'metadata', 'viewer'], snippet: '' },
      { id: 'distinct-json', source: 'hackernews' as const, title: 'JSON schema diff visualizer', url: 'https://hn/100', score: 80, comments: 9, keywords: ['json', 'schema', 'diff', 'visualizer'], snippet: '' },
    ];
    const deduped = deduplicateCandidates(
      candidates,
      [
        { slug: 'existing-tool', title: 'Existing', keywords: ['unrelated'], source_url: 'https://example.com/tool/' } as any,
        { slug: 'cron-human-lab', title: 'Cron & CRON_TZ Explainer', keywords: ['cron', 'schedule', 'timezone'], source_url: 'https://news.ycombinator.com/item?id=42' } as any,
      ],
      [
        { id: 'rej-json', topic: 'JSON token estimator', source_url: 'https://hn/200', reason: 'low', rejected_at: '2026-12-15T00:00:00Z', keywords: ['json', 'token', 'cost'] },
      ],
    );
    expect(deduped.map((c) => c.id)).toEqual(['batch-1', 'distinct-hn', 'distinct-json']);
  });

  it('ranks candidates by engagement and pain-signal keywords and survives partial source/item failures', async () => {
    const fetchJson = async (url: string) => {
      if (url.includes('topstories')) return [201, 202];
      if (url.includes('askstories')) return [202];
      if (url.includes('showstories')) return [];
      if (url.includes('item/201')) throw new Error('Item 201 timeout');
      if (url.includes('item/202')) {
        return { id: 202, title: 'Ask HN: Looking for offline CSV converter and formatter', score: 45, descendants: 12 };
      }
      if (url.includes('reddit.com/r/LocalLLaMA')) {
        return {
          data: {
            children: [
              { data: { id: 'r1', title: 'Weekly Showoff Thread', permalink: '/r/LocalLLaMA/comments/r1/showoff/', score: 80, num_comments: 20, selftext: '' } },
              { data: { id: 'r2', title: 'Diagnose symptom checker app', permalink: '/r/LocalLLaMA/comments/r2/med/', score: 500, num_comments: 90, selftext: 'medical diagnosis' } },
            ],
          },
        };
      }
      if (url.includes('reddit.com')) return { data: { children: [] } };
      if (url.includes('api.github.com')) throw new Error('HTTP 403 rate limit exceeded');
      return [];
    };

    const res = await collectCandidates({ fetchJson, existingTools: [], rejectedTopics: [] });
    expect(res.candidates.map((c) => c.id)).toEqual(['hn-202', 'reddit-r1']);
    expect(res.warnings.some((w) => /github/i.test(w))).toBe(true);
    expect(res.warnings.some((w) => /201/i.test(w))).toBe(true);

    const ranked = rankCandidates([
      { id: 'low-pain', source: 'reddit', title: 'Random link post', url: 'https://a', score: 60, comments: 10, keywords: ['random', 'link'], snippet: '' },
      { id: 'high-pain', source: 'hackernews', title: 'Offline CSV and JSON debugger converter', url: 'https://b', score: 55, comments: 10, keywords: ['offline', 'csv', 'json', 'debugger', 'converter'], snippet: 'Looking for offline workflow tool' },
    ]);
    expect(ranked.map((c) => c.id)).toEqual(['high-pain', 'low-pain']);
  });

  it('runs scripts/collect-trends.mjs end-to-end offline with catalog loading and rejects unknown CLI flags', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'collect-trends-'));
    try {
      const toolsDir = path.join(dir, 'data/tools');
      const rejectedDir = path.join(dir, 'data/rejected');
      const outPath = path.join(dir, '.tmp/trend-candidates.json');
      mkdirSync(toolsDir, { recursive: true });
      mkdirSync(rejectedDir, { recursive: true });

      writeFileSync(
        path.join(toolsDir, 'cron-human-lab.json'),
        JSON.stringify({
          slug: 'cron-human-lab',
          title: 'Cron & CRON_TZ Explainer',
          summary: 'Explains cron expressions offline.',
          category: 'devtools',
          keywords: ['cron', 'schedule', 'timezone'],
          created_at: '2026-12-16T00:00:00Z',
          source_url: 'https://news.ycombinator.com/item?id=999',
          source_platform: 'hackernews',
          problem_summary: 'Cron DST confusion',
          why_selected: 'High demand',
          ideation_score: 88,
          rubric_breakdown: { real_pain: 22, client_fit: 19, uniqueness: 17, shareability_seo: 17, monetization: 13 },
          build_notes: ['Done'],
          launch_drafts: { x: 'x', hn: 'h', reddit: 'r' },
        }),
      );
      writeFileSync(
        path.join(rejectedDir, '2026-12-15-tax.json'),
        JSON.stringify({
          id: '2026-12-15-tax',
          topic: 'Old rejected',
          source_url: 'https://www.reddit.com/r/webdev/comments/oldrej/old/',
          reason: 'low-score',
          rejected_at: '2026-12-15T00:00:00Z',
          keywords: ['obsolete'],
        }),
      );

      const runnerPath = path.join(dir, 'run-offline.mjs');
      const scriptUrl = pathToFileURL(COLLECT_TRENDS_SCRIPT).href;
      writeFileSync(
        runnerPath,
        [
          `import { runCollectTrends } from ${JSON.stringify(scriptUrl)};`,
          'const mockFetchJson = async (url) => {',
          "  if (url.includes('topstories')) return [301, 302];",
          "  if (url.includes('item/301')) return { id: 301, title: 'Cron timezone schedule debugger', score: 90, descendants: 20 };",
          "  if (url.includes('item/302')) return { id: 302, title: 'Ask HN: Offline JSON Lines formatter and validator', score: 85, descendants: 25 };",
          "  if (url.includes('reddit.com/r/webdev')) {",
          '    return {',
          '      data: {',
          '        children: [',
          "          { data: { id: 'oldrej', title: 'Old item', permalink: '/r/webdev/comments/oldrej/old/', score: 50, num_comments: 5, selftext: '' } },",
          '        ],',
          '      },',
          '    };',
          '  }',
          "  if (url.includes('reddit.com')) throw new Error('HTTP 429 Too Many Requests');",
          "  if (url.includes('api.github.com')) {",
          '    return {',
          '      items: [',
          '        {',
          '          id: 501,',
          "          full_name: 'acme/parquet-browser-viewer',",
          "          html_url: 'https://github.com/acme/parquet-browser-viewer',",
          '          stargazers_count: 140,',
          '          open_issues_count: 6,',
          "          description: 'Inspect Parquet files offline in browser',",
          '        },',
          '      ],',
          '    };',
          '  }',
          '  return [];',
          '};',
          'await runCollectTrends({',
          `  argv: ['--out', ${JSON.stringify(outPath)}, '--tools-dir', ${JSON.stringify(toolsDir)}, '--rejected-dir', ${JSON.stringify(rejectedDir)}],`,
          `  cwd: ${JSON.stringify(dir)},`,
          '  fetchJson: mockFetchJson,',
          '});',
          '',
        ].join('\n'),
        'utf8',
      );

      const cliRes = await runTsxScript(runnerPath, [], dir);
      expect(cliRes.status, `stderr: ${cliRes.stderr}`).toBe(0);
      const payload = JSON.parse(cliRes.stdout);

      expect(existsSync(outPath)).toBe(true);
      const written = JSON.parse(readFileSync(outPath, 'utf8'));
      expect(written).toEqual(payload);
      expect(written.count).toBe(2);
      expect(written.candidates.map((c: { id: string }) => c.id)).toEqual(
        expect.arrayContaining(['hn-302', 'gh-501']),
      );
      expect(written.warnings.some((w: string) => /reddit/i.test(w))).toBe(true);

      const badCli = await runTsxScript(COLLECT_TRENDS_SCRIPT, ['--unknown-flag'], dir);
      expect(badCli.status).not.toBe(0);
      expect(badCli.stderr).toMatch(/unknown cli argument/i);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);

  it('keeps software diagnostic tools while excluding medical diagnosis topics', () => {
    const candidates = [
      {
        id: 'dev-diag-1',
        source: 'hackernews' as const,
        title: 'Ask HN: Offline tool to diagnose DNS / CORS / SQLite queries',
        url: 'https://news.ycombinator.com/item?id=9001',
        score: 85,
        comments: 19,
        keywords: ['diagnose', 'dns', 'cors', 'sqlite'],
        snippet: 'Browser diagnostics for local developer debugging',
      },
      {
        id: 'dev-diag-2',
        source: 'reddit' as const,
        title: 'Diagnosing Docker health check and SSL handshake errors',
        url: 'https://www.reddit.com/r/webdev/comments/9002/diag/',
        score: 60,
        comments: 8,
        keywords: ['diagnosing', 'docker', 'ssl'],
        snippet: '',
      },
      {
        id: 'med-diag-1',
        source: 'reddit' as const,
        title: 'Diagnose symptom checker app',
        url: 'https://www.reddit.com/r/SideProject/comments/9003/symp/',
        score: 40,
        comments: 5,
        keywords: ['diagnose', 'symptom'],
        snippet: '',
      },
      {
        id: 'med-diag-2',
        source: 'reddit' as const,
        title: 'Tool to diagnose illness and patient disease offline',
        url: 'https://www.reddit.com/r/SideProject/comments/9004/illness/',
        score: 45,
        comments: 6,
        keywords: ['diagnose', 'illness', 'patient', 'disease'],
        snippet: 'Clinical diagnosis helper',
      },
    ];
    const res = filterBannedTopics(candidates);
    expect(res.kept.map((c) => c.id)).toEqual(['dev-diag-1', 'dev-diag-2']);
    expect(res.excluded.map((e) => ({ id: e.candidate.id, reason: e.reason }))).toEqual([
      { id: 'med-diag-1', reason: 'medical-advice-ban' },
      { id: 'med-diag-2', reason: 'medical-advice-ban' },
    ]);
  });

  it('ignores generic tool descriptors and 1-keyword coincidences while preserving true domain duplicates and exact slug/title matches', () => {
    const candidates = [
      {
        id: 'regex-tool',
        source: 'hackernews' as const,
        title: 'Offline browser regex tester',
        url: 'https://hn/regex-tester',
        score: 80,
        comments: 10,
        keywords: ['offline', 'browser', 'regex', 'tester'],
        snippet: '',
      },
      {
        id: 'csv-tool',
        source: 'reddit' as const,
        title: 'Offline browser CSV cleaner',
        url: 'https://reddit/csv-cleaner',
        score: 75,
        comments: 9,
        keywords: ['offline', 'browser', 'csv', 'cleaner'],
        snippet: '',
      },
      {
        id: 'single-overlap-tool',
        source: 'github' as const,
        title: 'SQLite migration helper',
        url: 'https://gh/sqlite-migrations',
        score: 70,
        comments: 7,
        keywords: ['sqlite', 'migrations'],
        snippet: '',
      },
      {
        id: 'single-overlap-regex',
        source: 'hackernews' as const,
        title: 'Regex AST visualizer',
        url: 'https://hn/regex-ast',
        score: 65,
        comments: 6,
        keywords: ['regex', 'ast', 'visualizer'],
        snippet: '',
      },
      {
        id: 'true-cron-dup',
        source: 'hackernews' as const,
        title: 'Offline browser cron timezone schedule debugger',
        url: 'https://hn/cron-dup',
        score: 90,
        comments: 12,
        keywords: ['offline', 'browser', 'cron', 'timezone', 'schedule'],
        snippet: '',
      },
      {
        id: 'exact-slug-dup',
        source: 'reddit' as const,
        title: 'SQLite Playground',
        url: 'https://reddit/sqlite-playground',
        score: 50,
        comments: 4,
        keywords: ['sqlite'],
        snippet: '',
      },
    ];

    const deduped = deduplicateCandidates(
      candidates,
      [
        {
          slug: 'sqlite-playground',
          title: 'Local SQLite Studio',
          keywords: ['sqlite'],
          source_url: 'https://hn/existing-sqlite',
        } as any,
        {
          slug: 'cron-human-lab',
          title: 'Cron & CRON_TZ Explainer',
          keywords: ['cron', 'schedule', 'timezone'],
          source_url: 'https://hn/existing-cron',
        } as any,
      ],
      [
        {
          id: 'rej-regex',
          topic: 'Old regex experiment',
          source_url: 'https://hn/rej-regex',
          reason: 'low-score',
          rejected_at: '2026-12-15T00:00:00Z',
          keywords: ['regex'],
        },
      ],
    );

    expect(deduped.map((c) => c.id)).toEqual([
      'regex-tool',
      'csv-tool',
      'single-overlap-tool',
      'single-overlap-regex',
    ]);

    const normalizedA = normalizeHnItem({
      id: 701,
      title: 'Offline browser converter for regex debugging',
      score: 50,
      descendants: 10,
    });
    const normalizedB = normalizeHnItem({
      id: 702,
      title: 'Offline browser converter for parquet inspection',
      score: 50,
      descendants: 10,
    });
    expect(normalizedA).not.toBeNull();
    expect(normalizedB).not.toBeNull();
    const dedupedNormalized = deduplicateCandidates([normalizedA!, normalizedB!], [], []);
    expect(dedupedNormalized.map((c) => c.id)).toEqual(['hn-701', 'hn-702']);

    const plainPeer = normalizeHnItem({
      id: 703,
      title: 'Notes on writing documentation',
      score: 50,
      descendants: 10,
    });
    expect(plainPeer).not.toBeNull();
    expect(rankCandidates([plainPeer!, normalizedA!]).map((c) => c.id)).toEqual(['hn-701', 'hn-703']);
  });
});
