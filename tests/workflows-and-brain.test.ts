import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { load as loadYaml } from 'js-yaml';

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
      'collect-trends.mjs',
      'verify-tool.mjs',
      'ci-validate.mjs',
      'factory-log/',
      'npx tsx scripts/collect-trends.mjs',
      'npx tsx scripts/verify-tool.mjs',
      'npx tsx scripts/ci-validate.mjs',
    ]) {
      expect(skillMd).toContain(cmd);
    }
  });

  it('validates factory-pr.yml and factory-cleanup.yml YAML, Node 24, triggers, Phase A/B switch, and labels', () => {
    const prRaw = readFileSync('.github/workflows/factory-pr.yml', 'utf8');
    const prDoc = loadYaml(prRaw) as Record<string, any>;
    expect(prDoc.on.push.branches).toEqual(expect.arrayContaining(['factory/**', 'factory-log/**']));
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

    const cleanupRaw = readFileSync('.github/workflows/factory-cleanup.yml', 'utf8');
    const cleanupDoc = loadYaml(cleanupRaw) as Record<string, any>;
    expect(cleanupDoc.on.schedule).toBeTruthy();
    expect(cleanupDoc.permissions).toEqual(
      expect.objectContaining({ 'pull-requests': 'write', contents: 'write' }),
    );
    expect(cleanupRaw).toContain('needs-human-review');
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
