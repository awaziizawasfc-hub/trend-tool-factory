import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { load as loadYaml } from 'js-yaml';
import { RejectedTopicSchema } from '../src/lib/schemas';

describe('workflows & repo-embedded brain', () => {
  it('validates .agents/environment.json, .gitignore, and brain instructions', () => {
    const gitignore = readFileSync('.gitignore', 'utf8');
    expect(gitignore.split(/\r?\n/)).toContain('debug.log');

    const envRaw = readFileSync('.agents/environment.json', 'utf8');
    const envJson = JSON.parse(envRaw) as Record<string, unknown>;
    expect(envJson).toBeTruthy();
    expect(typeof envJson.install).toBe('string');
    expect(envRaw).toContain('24');
    expect(envJson.install).toContain('npm ci');
    expect(envJson.install).toContain('playwright install chromium');
    expect(envJson.install).not.toMatch(/\(\s*nvm use 24/);
    expect(envJson.install).toContain('{ nvm use 24 || nvm install 24; }');

    const agentsMd = readFileSync('AGENTS.md', 'utf8');
    for (const req of [
      'sample-btn',
      'tool-output',
      'connect-src',
      'package.json',
      'provenance-drawer',
      'source_url',
      'rubric_breakdown',
    ]) {
      expect(agentsMd).toContain(req);
    }

    const skillMd = readFileSync('.agents/skills/factory-cycle/SKILL.md', 'utf8');
    for (const cmd of [
      'collect-metrics.mjs',
      'collect-trends.mjs',
      'generate-og.mjs',
      'verify-tool.mjs',
      'ci-validate.mjs',
      'product-craft/SKILL.md',
      'growth-and-revenue/SKILL.md',
      'factory-log/',
      'npx tsx scripts/collect-metrics.mjs',
      'npx tsx scripts/collect-trends.mjs',
      'npx tsx scripts/generate-og.mjs',
      'npx tsx scripts/verify-tool.mjs',
      'npx tsx scripts/ci-validate.mjs',
    ]) {
      expect(skillMd).toContain(cmd);
    }

    const productCraftMd = readFileSync('.agents/skills/product-craft/SKILL.md', 'utf8');
    expect(productCraftMd).toContain('3-Second Utility Rule');
    expect(productCraftMd).toContain('sample-btn');
    expect(productCraftMd).toContain('lz-string');

    const growthMd = readFileSync('.agents/skills/growth-and-revenue/SKILL.md', 'utf8');
    expect(growthMd).toContain('2027-01-19');
    expect(growthMd).toContain('generate-og.mjs');
    expect(growthMd).toContain('Stripe Payment Links');
  });

  it('validates factory-pr.yml and factory-cleanup.yml YAML, Node 24, triggers, Phase A/B switch, and labels', () => {
    const prRaw = readFileSync('.github/workflows/factory-pr.yml', 'utf8');
    const prDoc = loadYaml(prRaw) as Record<string, any>;
    expect(prDoc.on.push.branches).toEqual(
      expect.arrayContaining(['factory/**', 'factory-log/**', 'factory-pivot/**']),
    );
    expect(prDoc.permissions).toEqual(
      expect.objectContaining({ contents: 'write', 'pull-requests': 'write' }),
    );

    const prJobs = Object.values(prDoc.jobs ?? {}) as Array<Record<string, any>>;
    const nodeSetupSteps = prJobs
      .flatMap((job) => job.steps ?? [])
      .filter((step: Record<string, any>) => String(step.uses ?? '').startsWith('actions/setup-node'));
    expect(nodeSetupSteps.length).toBeGreaterThan(0);
    expect(
      nodeSetupSteps.some((step: Record<string, any>) => String(step.with?.['node-version']) === '24'),
    ).toBe(true);

    expect(prRaw).toContain('vars.AUTO_MERGE_ENABLED');
    expect(prRaw).toContain('ready-for-review');
    expect(prRaw).toContain('needs-human-review');
    expect(prRaw).toContain('ci-failed');
    expect(prRaw).toContain('ci-validate.mjs');
    expect(prRaw).toContain('verify-tool.mjs');
    expect(prRaw).toContain('npx tsx scripts/ci-validate.mjs');
    expect(prRaw).toContain('npx tsx scripts/verify-tool.mjs');
    expect(prRaw).toContain('isPlainObject');
    expect(prRaw).toContain('updateBranch');
    expect(prRaw).toMatch(/405|409/);
    expect(prRaw).toMatch(/git diff\s+--no-renames\s+--name-only/);

    const skillMd = readFileSync('.agents/skills/factory-cycle/SKILL.md', 'utf8');
    expect(skillMd).toMatch(/git diff\s+--no-renames\s+--name-only/);
    expect(skillMd).toContain('Boardroom Meeting');
    expect(skillMd).toContain('2027-01-19');
    expect(skillMd).toContain('factory-pivot/');
    expect(readFileSync('AGENTS.md', 'utf8')).toContain('2027-01-19');
    expect(readFileSync('AGENTS.md', 'utf8')).toContain('generate-og.mjs');
    expect(readFileSync('AGENTS.md', 'utf8')).toContain('product-craft');
    expect(readFileSync('AGENTS.md', 'utf8')).toContain('growth-and-revenue');

    const repoRegexMatch = skillMd.match(/u\.match\(\/(.+?)\/\)/);
    expect(repoRegexMatch).toBeTruthy();
    const repoRegex = new RegExp(repoRegexMatch![1]);
    expect('https://github.com/owner/my.dotted.repo.git'.match(repoRegex)?.[1]).toBe(
      'owner/my.dotted.repo',
    );
    expect('https://github.com/owner/my.dotted.repo'.match(repoRegex)?.[1]).toBe(
      'owner/my.dotted.repo',
    );
    expect('git@github.com:owner/my.dotted.repo.git'.match(repoRegex)?.[1]).toBe(
      'owner/my.dotted.repo',
    );

    const step5Start = skillMd.indexOf('## Step 5:');
    const step6Start = skillMd.indexOf('## Step 6:');
    const buildIdx = skillMd.indexOf('npm run build', step6Start);
    const screenshotsIdx = skillMd.indexOf('--screenshots-dir');
    expect(step5Start).toBeGreaterThan(-1);
    expect(step6Start).toBeGreaterThan(step5Start);
    expect(buildIdx).toBeGreaterThan(step6Start);
    expect(screenshotsIdx).toBeGreaterThan(buildIdx);

    const cleanupRaw = readFileSync('.github/workflows/factory-cleanup.yml', 'utf8');
    const cleanupDoc = loadYaml(cleanupRaw) as Record<string, any>;
    expect(cleanupDoc.on.schedule).toBeTruthy();
    expect(cleanupDoc.permissions).toEqual(
      expect.objectContaining({ 'pull-requests': 'write', contents: 'write' }),
    );
    expect(cleanupRaw).toContain('needs-human-review');

    const releaseRaw = readFileSync('.github/workflows/tool-release.yml', 'utf8');
    const releaseDoc = loadYaml(releaseRaw) as Record<string, any>;
    expect(releaseDoc.on.push.branches).toContain('main');
    expect(releaseDoc.permissions).toEqual(expect.objectContaining({ contents: 'write' }));
    expect(releaseRaw).toContain('scripts/publish-releases.mjs');

    const indexnowRaw = readFileSync('.github/workflows/indexnow-ping.yml', 'utf8');
    const indexnowDoc = loadYaml(indexnowRaw) as Record<string, any>;
    expect(indexnowDoc.on.push.paths).toContain('data/guides/**');
    expect(indexnowRaw).toContain('scripts/ping-indexnow.mjs');
  });

  it('handles schema-invalid tool metadata without TypeError and retries transient 405/409 merge errors in factory-pr.yml', async () => {
    const prDoc = loadYaml(readFileSync('.github/workflows/factory-pr.yml', 'utf8')) as Record<string, any>;
    const scriptStep = (prDoc.jobs['validate-and-pr'].steps as Array<Record<string, any>>).find((s) =>
      String(s.uses ?? '').startsWith('actions/github-script'),
    );
    expect(scriptStep?.with?.script).toBeTruthy();
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      ...args: string[]
    ) => (...vals: unknown[]) => Promise<void>;
    const runScript = new AsyncFunction('github', 'context', 'core', 'require', 'process', scriptStep!.with.script);

    const runScenario = async ({
      files,
      mergeBehavior,
      envOverrides,
    }: {
      files: Record<string, string>;
      mergeBehavior: (attempt: number) => Promise<void>;
      envOverrides: Record<string, string>;
    }) => {
      const addedLabels: string[] = [];
      const comments: string[] = [];
      const failedMessages: string[] = [];
      const createdPrs: Array<Record<string, any>> = [];
      const deletedRefs: string[] = [];
      let updateBranchCalls = 0;
      let mergeAttempts = 0;

      const fakeGithub = {
        rest: {
          issues: {
            getLabel: async () => ({ data: {} }),
            createLabel: async () => ({ data: {} }),
            removeLabel: async () => ({ data: {} }),
            addLabels: async ({ labels }: { labels: string[] }) => {
              addedLabels.push(...labels);
            },
            createComment: async ({ body }: { body: string }) => {
              comments.push(body);
            },
          },
          pulls: {
            list: async () => ({ data: [] }),
            create: async (params: Record<string, any>) => {
              const pr = { number: 42, labels: [], ...params };
              createdPrs.push(pr);
              return { data: pr };
            },
            update: async (params: Record<string, any>) => ({ data: { number: 42, labels: [], ...params } }),
            get: async () => ({ data: { number: 42, mergeable: false, mergeable_state: 'behind' } }),
            updateBranch: async () => {
              updateBranchCalls += 1;
            },
            merge: async () => {
              mergeAttempts += 1;
              await mergeBehavior(mergeAttempts);
            },
          },
          git: {
            deleteRef: async ({ ref }: { ref: string }) => {
              deletedRefs.push(ref);
            },
          },
        },
      };

      const fakeFs = {
        existsSync: (p: string) => Object.prototype.hasOwnProperty.call(files, p.replace(/\\/g, '/')),
        readFileSync: (p: string) => {
          const norm = p.replace(/\\/g, '/');
          if (!Object.prototype.hasOwnProperty.call(files, norm)) {
            throw new Error(`ENOENT: ${norm}`);
          }
          return files[norm];
        },
      };
      const fakeRequire = (id: string) => {
        if (id === 'node:fs') return fakeFs;
        if (id === 'node:path') return path;
        throw new Error(`Unexpected require: ${id}`);
      };
      const fakeCore = {
        setFailed: (msg: string) => failedMessages.push(msg),
        info: () => {},
      };
      const fakeContext = {
        repo: { owner: 'owner', repo: 'trend-tool-factory' },
        serverUrl: 'https://github.com',
        runId: 999,
      };
      const fakeProcess = {
        ...process,
        env: { ...process.env, ...envOverrides },
      };

      await runScript(fakeGithub, fakeContext, fakeCore, fakeRequire, fakeProcess);
      return {
        addedLabels,
        comments,
        failedMessages,
        createdPrs,
        deletedRefs,
        updateBranchCalls,
        mergeAttempts,
      };
    };

    // Scenario A: schema-invalid data/tools/bad-tool.json missing rubric_breakdown, launch_drafts, etc.
    const invalidRes = await runScenario({
      files: {
        '.tmp/ci-final.json': JSON.stringify({
          ok: false,
          kind: 'tool',
          slug: 'bad-tool',
          hardGatesPassed: false,
          action: 'fail',
          label: 'ci-failed',
          reason: 'Schema validation failed in data/tools/bad-tool.json',
          errors: ['Schema validation failed in data/tools/bad-tool.json'],
          violations: [],
        }),
        'data/tools/bad-tool.json': JSON.stringify({ title: 'Broken Tool Only' }),
      },
      mergeBehavior: async () => {},
      envOverrides: {
        BRANCH_NAME: 'factory/2026-12-16-bad-tool',
        BASE_BRANCH: 'main',
        AUTO_MERGE_ENABLED: 'false',
        CHANGED_FILES: 'data/tools/bad-tool.json,src/tools/bad-tool/index.tsx',
      },
    });
    expect(invalidRes.createdPrs).toHaveLength(1);
    expect(invalidRes.addedLabels).toContain('ci-failed');
    expect(invalidRes.comments[0]).toContain('Schema validation failed');
    expect(invalidRes.failedMessages).toHaveLength(1);

    // Scenario B: transient 405 then 409 on pulls.merge retries and succeeds on attempt 3
    vi.stubGlobal('setTimeout', ((fn: (...args: unknown[]) => void) => {
      fn();
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout);
    try {
      const retryRes = await runScenario({
        files: {
          '.tmp/ci-final.json': JSON.stringify({
            ok: true,
            kind: 'log',
            hardGatesPassed: true,
            action: 'auto-merge',
            reason: 'Factory log passed hard gates',
            errors: [],
            violations: [],
          }),
        },
        mergeBehavior: async (attempt) => {
          if (attempt === 1) throw Object.assign(new Error('Pull Request is not mergeable'), { status: 405 });
          if (attempt === 2) throw Object.assign(new Error('Head branch was modified'), { status: 409 });
        },
        envOverrides: {
          BRANCH_NAME: 'factory-log/2026-12-16',
          BASE_BRANCH: 'main',
          AUTO_MERGE_ENABLED: 'false',
          CHANGED_FILES: 'data/runs/2026-12-16.json',
        },
      });
      expect(retryRes.mergeAttempts).toBe(3);
      expect(retryRes.updateBranchCalls).toBeGreaterThanOrEqual(1);
      expect(retryRes.deletedRefs).toContain('heads/factory-log/2026-12-16');
      expect(retryRes.failedMessages).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('persists data/rejected logs via factory-log PR before retiring 7d stale needs-human-review PRs in factory-cleanup.yml', async () => {
    const cleanupDoc = loadYaml(readFileSync('.github/workflows/factory-cleanup.yml', 'utf8')) as Record<string, any>;
    const scriptStep = (cleanupDoc.jobs['cleanup-stale-reviews'].steps as Array<Record<string, any>>).find((s) =>
      String(s.uses ?? '').startsWith('actions/github-script'),
    );
    expect(scriptStep?.with?.script).toBeTruthy();
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      ...args: string[]
    ) => (...vals: unknown[]) => Promise<void>;
    const runCleanup = new AsyncFunction('github', 'context', 'core', scriptStep!.with.script);

    const runCleanupScenario = async ({
      openPrs,
      toolFiles,
      prChangedFiles,
      failLogMerge,
    }: {
      openPrs: Array<Record<string, any>>;
      toolFiles: Record<string, Record<string, any>>;
      prChangedFiles?: Record<number, Array<{ filename: string }>>;
      failLogMerge?: boolean;
    }) => {
      const events: Array<{ op: string; detail: Record<string, any> }> = [];
      const createdRefs: Array<{ ref: string; sha: string }> = [];
      const deletedRefs: string[] = [];
      const writtenFiles: Array<{ path: string; branch: string; contentText: string }> = [];
      const createdPrs: Array<Record<string, any>> = [];
      const mergedPrs: Array<{ pull_number: number; merge_method?: string }> = [];
      const closedPrNumbers: number[] = [];
      const comments: Array<{ issue_number: number; body: string }> = [];
      const warnings: string[] = [];
      const infos: string[] = [];

      let nextPrNumber = 500;
      const fakeGithub = {
        paginate: async (fn: (params: Record<string, any>) => Promise<{ data: any[] }>, params: Record<string, any>) =>
          (await fn(params)).data,
        rest: {
          repos: {
            get: async () => ({ data: { default_branch: 'main' } }),
            getContent: async ({ path: filePath, ref }: { path: string; ref: string }) => {
              events.push({ op: 'getContent', detail: { path: filePath, ref } });
              const payload = toolFiles[filePath];
              if (!payload) {
                throw Object.assign(new Error(`Not Found: ${filePath}`), { status: 404 });
              }
              return {
                data: {
                  type: 'file',
                  encoding: 'base64',
                  content: Buffer.from(JSON.stringify(payload), 'utf8').toString('base64'),
                },
              };
            },
            createOrUpdateFileContents: async (params: {
              path: string;
              branch: string;
              content: string;
              message: string;
            }) => {
              const contentText = Buffer.from(params.content, 'base64').toString('utf8');
              writtenFiles.push({ path: params.path, branch: params.branch, contentText });
              events.push({ op: 'createOrUpdateFileContents', detail: { path: params.path, branch: params.branch } });
              return { data: {} };
            },
          },
          git: {
            getRef: async ({ ref }: { ref: string }) => {
              events.push({ op: 'getRef', detail: { ref } });
              return { data: { object: { sha: 'base-main-sha' } } };
            },
            createRef: async ({ ref, sha }: { ref: string; sha: string }) => {
              createdRefs.push({ ref, sha });
              events.push({ op: 'createRef', detail: { ref, sha } });
              return { data: {} };
            },
            updateRef: async ({ ref, sha }: { ref: string; sha: string }) => {
              events.push({ op: 'updateRef', detail: { ref, sha } });
              return { data: {} };
            },
            deleteRef: async ({ ref }: { ref: string }) => {
              deletedRefs.push(ref);
              events.push({ op: 'deleteRef', detail: { ref } });
              return { data: {} };
            },
          },
          pulls: {
            list: async (params: Record<string, any>) => {
              if (params.head) {
                return { data: [] };
              }
              return { data: openPrs };
            },
            listFiles: async ({ pull_number }: { pull_number: number }) => ({
              data: prChangedFiles?.[pull_number] ?? [],
            }),
            create: async (params: Record<string, any>) => {
              const pr: Record<string, any> = { number: nextPrNumber++, ...params };
              createdPrs.push(pr);
              events.push({ op: 'pulls.create', detail: { number: pr.number, head: pr.head, base: pr.base } });
              return { data: pr };
            },
            merge: async (params: { pull_number: number; merge_method?: string }) => {
              if (failLogMerge) {
                throw Object.assign(new Error('Required status check "CI" is expected'), { status: 405 });
              }
              mergedPrs.push({ pull_number: params.pull_number, merge_method: params.merge_method });
              events.push({ op: 'pulls.merge', detail: { pull_number: params.pull_number } });
              return { data: { merged: true } };
            },
            update: async ({ pull_number, state }: { pull_number: number; state: string }) => {
              if (state === 'closed') {
                closedPrNumbers.push(pull_number);
              }
              events.push({ op: 'pulls.update', detail: { pull_number, state } });
              return { data: { number: pull_number, state } };
            },
          },
          issues: {
            createComment: async ({ issue_number, body }: { issue_number: number; body: string }) => {
              comments.push({ issue_number, body });
              events.push({ op: 'createComment', detail: { issue_number } });
              return { data: {} };
            },
          },
        },
      };

      const fakeContext = {
        repo: { owner: 'owner', repo: 'trend-tool-factory' },
        payload: { repository: { default_branch: 'main' } },
      };
      const fakeCore = {
        info: (msg: string) => infos.push(msg),
        warning: (msg: string) => warnings.push(msg),
        setFailed: (msg: string) => {
          throw new Error(`Unexpected setFailed: ${msg}`);
        },
      };

      await runCleanup(fakeGithub, fakeContext, fakeCore);
      return {
        events,
        createdRefs,
        deletedRefs,
        writtenFiles,
        createdPrs,
        mergedPrs,
        closedPrNumbers,
        comments,
        warnings,
        infos,
      };
    };

    const daysAgoIso = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const happy = await runCleanupScenario({
      openPrs: [
        {
          number: 77,
          title: 'feat(tool): Sample Tool (sample-tool)',
          html_url: 'https://github.com/owner/trend-tool-factory/pull/77',
          updated_at: daysAgoIso(10),
          labels: [{ name: 'needs-human-review' }],
          base: { ref: 'main' },
          head: {
            ref: 'factory/2026-12-01-sample-tool',
            sha: 'sha-77',
            repo: { full_name: 'owner/trend-tool-factory', owner: { login: 'owner' }, name: 'trend-tool-factory' },
          },
        },
        {
          number: 78,
          title: 'feat(tool): Fresh Review (fresh-review)',
          updated_at: daysAgoIso(2),
          labels: [{ name: 'needs-human-review' }],
          base: { ref: 'main' },
          head: {
            ref: 'factory/2026-12-14-fresh-review',
            repo: { full_name: 'owner/trend-tool-factory' },
          },
        },
        {
          number: 79,
          title: 'feat(tool): Manual Ready (manual-ready)',
          updated_at: daysAgoIso(12),
          labels: [{ name: 'ready-for-review' }],
          base: { ref: 'main' },
          head: {
            ref: 'factory/2026-12-04-manual-ready',
            repo: { full_name: 'owner/trend-tool-factory' },
          },
        },
      ],
      toolFiles: {
        'data/tools/sample-tool.json': {
          slug: 'sample-tool',
          title: 'Sample Tool',
          source_url: 'https://news.ycombinator.com/item?id=123',
          keywords: ['sample', 'offline'],
        },
      },
    });

    expect(happy.closedPrNumbers).toEqual([77]);
    expect(happy.comments.map((c) => c.issue_number)).toEqual([77]);
    expect(happy.createdRefs).toEqual([{ ref: 'refs/heads/factory-log/cleanup-pr-77', sha: 'base-main-sha' }]);
    expect(happy.writtenFiles).toHaveLength(1);
    expect(happy.writtenFiles[0].branch).toBe('factory-log/cleanup-pr-77');
    const writtenJson = JSON.parse(happy.writtenFiles[0].contentText);
    expect(RejectedTopicSchema.safeParse(writtenJson).success).toBe(true);
    expect(writtenJson).toMatchObject({
      topic: 'Sample Tool',
      source_url: 'https://news.ycombinator.com/item?id=123',
      reason: 'stale-needs-human-review-7d',
      keywords: ['sample', 'offline'],
    });
    expect(happy.writtenFiles[0].path).toBe(`data/rejected/${writtenJson.id}.json`);
    expect(happy.createdPrs).toHaveLength(1);
    expect(happy.createdPrs[0]).toMatchObject({
      head: 'factory-log/cleanup-pr-77',
      base: 'main',
    });
    expect(happy.mergedPrs).toEqual([{ pull_number: 500, merge_method: 'squash' }]);
    expect(happy.deletedRefs).toContain('heads/factory-log/cleanup-pr-77');
    expect(happy.deletedRefs).toContain('heads/factory/2026-12-01-sample-tool');

    const getContentIdx = happy.events.findIndex(
      (e) => e.op === 'getContent' && e.detail.path === 'data/tools/sample-tool.json',
    );
    const deleteToolRefIdx = happy.events.findIndex(
      (e) => e.op === 'deleteRef' && e.detail.ref === 'heads/factory/2026-12-01-sample-tool',
    );
    expect(getContentIdx).toBeGreaterThan(-1);
    expect(deleteToolRefIdx).toBeGreaterThan(getContentIdx);

    // Branch-protection merge rejection fallback + slug extracted from PR changed files
    const blocked = await runCleanupScenario({
      openPrs: [
        {
          number: 88,
          title: 'feat(tool): Fallback Slug Tool',
          html_url: 'https://github.com/owner/trend-tool-factory/pull/88',
          updated_at: daysAgoIso(9),
          labels: [{ name: 'needs-human-review' }],
          base: { ref: 'main' },
          head: {
            ref: 'factory/custom-retired-branch',
            sha: 'sha-88',
            repo: { full_name: 'owner/trend-tool-factory', owner: { login: 'owner' }, name: 'trend-tool-factory' },
          },
        },
      ],
      prChangedFiles: {
        88: [{ filename: 'data/tools/fallback-slug.json' }, { filename: 'src/tools/fallback-slug/index.tsx' }],
      },
      toolFiles: {
        'data/tools/fallback-slug.json': {
          slug: 'fallback-slug',
          title: 'Fallback Slug Tool',
          source_url: 'https://github.com/example/issue/1',
          keywords: ['fallback'],
        },
      },
      failLogMerge: true,
    });

    expect(blocked.warnings.length).toBeGreaterThan(0);
    expect(blocked.writtenFiles).toHaveLength(1);
    const blockedWritten = JSON.parse(blocked.writtenFiles[0].contentText);
    expect(RejectedTopicSchema.safeParse(blockedWritten).success).toBe(true);
    expect(blockedWritten).toMatchObject({
      topic: 'Fallback Slug Tool',
      source_url: 'https://github.com/example/issue/1',
      reason: 'stale-needs-human-review-7d',
      keywords: ['fallback'],
    });
    expect(blocked.createdPrs).toHaveLength(1);
    expect(blocked.mergedPrs).toHaveLength(0);
    expect(blocked.deletedRefs).not.toContain('heads/factory-log/cleanup-pr-88');
    expect(blocked.closedPrNumbers).toEqual([88]);
    expect(blocked.deletedRefs).toContain('heads/factory/custom-retired-branch');
  });

  it('validates SETUP.md documents Phase A->B switch, Remote Agents permissions, and CRON_TZ', () => {
    const setupMd = readFileSync('SETUP.md', 'utf8');
    for (const marker of [
      'AUTO_MERGE_ENABLED',
      'unsandboxed(git push)',
      'CRON_TZ=',
      'npm run build',
      'public/_headers',
    ]) {
      expect(setupMd).toContain(marker);
    }
  });
});
