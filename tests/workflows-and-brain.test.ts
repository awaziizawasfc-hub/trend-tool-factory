import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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

    const cleanupRaw = readFileSync('.github/workflows/factory-cleanup.yml', 'utf8');
    const cleanupDoc = loadYaml(cleanupRaw) as Record<string, any>;
    expect(cleanupDoc.on.schedule).toBeTruthy();
    expect(cleanupDoc.permissions).toEqual(
      expect.objectContaining({ 'pull-requests': 'write', contents: 'write' }),
    );
    expect(cleanupRaw).toContain('needs-human-review');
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
