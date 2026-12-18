import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  GuideSchema,
  MeetingMinutesSchema,
  ToolMetaSchema,
  RejectedTopicSchema,
  RunLogSchema,
} from '../src/lib/schemas';
import {
  loadAllGuides,
  loadAllMeetings,
  loadAllTools,
  loadRejectedTopics,
  filterTools,
  buildRegistryJson,
  buildRssXml,
} from '../src/lib/catalog';

describe('schemas & catalog', () => {
  it('validates valid ToolMeta and rejects invalid slug or out-of-range ideation_score', () => {
    const valid = ToolMetaSchema.safeParse({
      slug: 'cron-human-lab',
      title: 'Cron & CRON_TZ Explainer',
      summary: 'Explains cron expressions and previews next runs offline.',
      category: 'devtools',
      keywords: ['cron', 'schedule', 'timezone'],
      created_at: '2026-12-16T00:00:00Z',
      source_url: 'https://news.ycombinator.com/item?id=1',
      source_platform: 'hackernews',
      problem_summary: 'Developers misread CRON_TZ DST shifts.',
      why_selected: 'High recurring pain with zero-backend browser fit.',
      ideation_score: 88,
      rubric_breakdown: { real_pain: 22, client_fit: 19, uniqueness: 17, shareability_seo: 17, monetization: 13 },
      build_notes: ['Built offline cron evaluator.'],
      launch_drafts: { x: 'Draft X', hn: 'Draft HN', reddit: 'Draft Reddit' },
    });
    expect(valid.success).toBe(true);
    expect(ToolMetaSchema.safeParse({ ...valid.data, slug: 'Bad_Slug!' }).success).toBe(false);
    expect(ToolMetaSchema.safeParse({ ...valid.data, ideation_score: 105 }).success).toBe(false);
  });

  it('rejects duplicate slugs in loadAllTools and returns [] when directories are missing', async () => {
    await expect(loadAllTools(join(tmpdir(), 'nonexistent-tools-dir-xyz'))).resolves.toEqual([]);
    await expect(loadRejectedTopics(join(tmpdir(), 'nonexistent-rej-dir-xyz'))).resolves.toEqual([]);
    const dir = mkdtempSync(join(tmpdir(), 'dup-tools-'));
    try {
      const sample = JSON.stringify({
        slug: 'dup-tool', title: 'Tool A', summary: 'Summary A', category: 'devtools',
        keywords: ['a'], created_at: '2026-12-16T00:00:00Z', source_url: 'https://example.com',
        source_platform: 'github', problem_summary: 'Pain', why_selected: 'Fit',
        ideation_score: 80, rubric_breakdown: { real_pain: 20, client_fit: 16, uniqueness: 16, shareability_seo: 16, monetization: 12 },
        build_notes: ['ok'], launch_drafts: { x: 'x', hn: 'h', reddit: 'r' },
      });
      writeFileSync(join(dir, 'a.json'), sample);
      writeFileSync(join(dir, 'b.json'), sample);
      await expect(loadAllTools(dir)).rejects.toThrow(/duplicate slug/i);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('filters by category/query and escapes XML characters in buildRssXml and JSON in buildRegistryJson', () => {
    const tools = [{
      slug: 'xml-escape-test', title: 'A & B <Tool>', summary: 'Quotes "here" & \'there\'',
      category: 'converters' as const, keywords: ['xml', 'json'], created_at: '2026-12-16T00:00:00Z',
      source_url: 'https://example.com/?a=1&b=2', source_platform: 'reddit' as const,
      problem_summary: 'Pain', why_selected: 'Fit', ideation_score: 85,
      rubric_breakdown: { real_pain: 21, client_fit: 18, uniqueness: 16, shareability_seo: 17, monetization: 13 },
      build_notes: ['note'], launch_drafts: { x: 'x', hn: 'h', reddit: 'r' },
    }];
    expect(filterTools(tools, { category: 'converters', query: 'xml' })).toHaveLength(1);
    expect(filterTools(tools, { category: 'devtools' })).toHaveLength(0);
    const rss = buildRssXml(tools, 'https://tools.example.com');
    expect(rss).toContain('A &amp; B &lt;Tool&gt;');
    expect(rss).toContain('https://tools.example.com/tools/xml-escape-test');
    const registry = JSON.parse(buildRegistryJson(tools));
    expect(registry.count).toBe(1);
    expect(registry.tools[0].slug).toBe('xml-escape-test');
  });

  it('validates RejectedTopicSchema and RunLogSchema', () => {
    expect(RejectedTopicSchema.safeParse({
      id: '2026-12-16-sample', topic: 'Tax advice bot', source_url: 'https://example.com',
      reason: 'financial-advice-ban', rejected_at: '2026-12-16T06:00:00Z', keywords: ['tax'],
    }).success).toBe(true);
    expect(RunLogSchema.safeParse({
      date: '2026-12-16', status: 'skipped', reason: 'open-pr-cap-reached',
      candidates_evaluated: 5, created_at: '2026-12-16T06:05:00Z',
    }).success).toBe(true);
  });
});

describe('schemas & catalog edge cases', () => {
  it('rejects rubric_breakdown whose sum does not match ideation_score or exceeds field bounds', () => {
    const base = {
      slug: 'cron-human-lab',
      title: 'Cron & CRON_TZ Explainer',
      summary: 'Explains cron expressions and previews next runs offline.',
      category: 'devtools',
      keywords: ['cron'],
      created_at: '2026-12-16T00:00:00Z',
      source_url: 'https://news.ycombinator.com/item?id=1',
      source_platform: 'hackernews',
      problem_summary: 'Developers misread CRON_TZ DST shifts.',
      why_selected: 'High recurring pain with zero-backend browser fit.',
      ideation_score: 88,
      rubric_breakdown: { real_pain: 22, client_fit: 19, uniqueness: 17, shareability_seo: 17, monetization: 13 },
      build_notes: ['Built offline cron evaluator.'],
      launch_drafts: { x: 'Draft X', hn: 'Draft HN', reddit: 'Draft Reddit' },
    };

    expect(ToolMetaSchema.safeParse({ ...base, ideation_score: 90 }).success).toBe(false);
    expect(
      ToolMetaSchema.safeParse({
        ...base,
        ideation_score: 91,
        rubric_breakdown: { ...base.rubric_breakdown, real_pain: 26, monetization: 12 },
      }).success,
    ).toBe(false);
  });

  it('sorts loaded tools and rejected topics descending by timestamp and throws on invalid schema JSON', async () => {
    const toolsDir = mkdtempSync(join(tmpdir(), 'sort-tools-'));
    const rejDir = mkdtempSync(join(tmpdir(), 'sort-rej-'));
    const badDir = mkdtempSync(join(tmpdir(), 'bad-tools-'));
    try {
      const older = {
        slug: 'older-tool', title: 'Older', summary: 'Older tool', category: 'devtools',
        keywords: ['old'], created_at: '2026-12-15T00:00:00Z', source_url: 'https://example.com/1',
        source_platform: 'github', problem_summary: 'Pain', why_selected: 'Fit',
        ideation_score: 80, rubric_breakdown: { real_pain: 20, client_fit: 16, uniqueness: 16, shareability_seo: 16, monetization: 12 },
        build_notes: ['ok'], launch_drafts: { x: 'x', hn: 'h', reddit: 'r' },
      };
      const newer = { ...older, slug: 'newer-tool', title: 'Newer', created_at: '2026-12-16T12:00:00Z' };
      writeFileSync(join(toolsDir, 'older-tool.json'), JSON.stringify(older));
      writeFileSync(join(toolsDir, 'newer-tool.json'), JSON.stringify(newer));

      const loaded = await loadAllTools(toolsDir);
      expect(loaded.map((t) => t.slug)).toEqual(['newer-tool', 'older-tool']);

      const rejOld = {
        id: 'rej-old', topic: 'Old', source_url: 'https://example.com/r1',
        reason: 'low', rejected_at: '2026-12-14T00:00:00Z', keywords: ['a'],
      };
      const rejNew = { ...rejOld, id: 'rej-new', rejected_at: '2026-12-16T06:00:00Z' };
      writeFileSync(join(rejDir, '1.json'), JSON.stringify(rejOld));
      writeFileSync(join(rejDir, '2.json'), JSON.stringify(rejNew));
      const loadedRej = await loadRejectedTopics(rejDir);
      expect(loadedRej.map((r) => r.id)).toEqual(['rej-new', 'rej-old']);

      writeFileSync(join(badDir, 'broken.json'), JSON.stringify({ slug: 'BAD' }));
      await expect(loadAllTools(badDir)).rejects.toThrow();
    } finally {
      rmSync(toolsDir, { recursive: true, force: true });
      rmSync(rejDir, { recursive: true, force: true });
      rmSync(badDir, { recursive: true, force: true });
    }
  });

  it('escapes all 5 XML entities in buildRssXml and normalizes trailing slashes on siteUrl', () => {
    const tools = [{
      slug: 'entity-tool',
      title: `A & B <C> "D" 'E'`,
      summary: `Summary & <tag> "q" 's'`,
      category: 'analyzers' as const,
      keywords: ['xml'],
      created_at: '2026-12-16T00:00:00Z',
      source_url: 'https://example.com/?x=1&y=2',
      source_platform: 'hackernews' as const,
      problem_summary: 'Pain',
      why_selected: 'Fit',
      ideation_score: 80,
      rubric_breakdown: { real_pain: 20, client_fit: 16, uniqueness: 16, shareability_seo: 16, monetization: 12 },
      build_notes: ['ok'],
      launch_drafts: { x: 'x', hn: 'h', reddit: 'r' },
    }];
    const rss = buildRssXml(tools, 'https://tools.example.com/');
    expect(rss).toContain('A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;');
    expect(rss).toContain('Summary &amp; &lt;tag&gt; &quot;q&quot; &apos;s&apos;');
    expect(rss).toContain('https://tools.example.com/tools/entity-tool');
    expect(rss).not.toContain('https://tools.example.com//tools');

    const emptyRss = buildRssXml([], 'https://tools.example.com');
    expect(emptyRss).toContain('<rss version="2.0"');
    expect(emptyRss).not.toContain('<item>');
    expect(JSON.parse(buildRegistryJson([]))).toMatchObject({ count: 0, tools: [] });
  });

  it('rejects non-http(s) source_url schemes such as javascript: and data: in ToolMetaSchema and RejectedTopicSchema', () => {
    const baseTool = {
      slug: 'cron-human-lab',
      title: 'Cron & CRON_TZ Explainer',
      summary: 'Explains cron expressions and previews next runs offline.',
      category: 'devtools',
      keywords: ['cron'],
      created_at: '2026-12-16T00:00:00Z',
      source_url: 'https://news.ycombinator.com/item?id=1',
      source_platform: 'hackernews',
      problem_summary: 'Developers misread CRON_TZ DST shifts.',
      why_selected: 'High recurring pain with zero-backend browser fit.',
      ideation_score: 88,
      rubric_breakdown: { real_pain: 22, client_fit: 19, uniqueness: 17, shareability_seo: 17, monetization: 13 },
      build_notes: ['Built offline cron evaluator.'],
      launch_drafts: { x: 'Draft X', hn: 'Draft HN', reddit: 'Draft Reddit' },
    };
    const baseRejected = {
      id: '2026-12-16-sample',
      topic: 'Tax advice bot',
      source_url: 'http://example.com/post',
      reason: 'financial-advice-ban',
      rejected_at: '2026-12-16T06:00:00Z',
      keywords: ['tax'],
    };

    expect(ToolMetaSchema.safeParse(baseTool).success).toBe(true);
    expect(RejectedTopicSchema.safeParse(baseRejected).success).toBe(true);

    for (const unsafeUrl of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>']) {
      expect(ToolMetaSchema.safeParse({ ...baseTool, source_url: unsafeUrl }).success).toBe(false);
      expect(RejectedTopicSchema.safeParse({ ...baseRejected, source_url: unsafeUrl }).success).toBe(false);
    }
  });

  it('validates MeetingMinutesSchema and loads repo data/meetings via loadAllMeetings', async () => {
    const meetings = await loadAllMeetings();
    expect(meetings.length).toBeGreaterThanOrEqual(1);
    expect(meetings[0].date).toBe('2026-12-19');
    expect(MeetingMinutesSchema.safeParse(meetings[0]).success).toBe(true);
    await expect(loadAllMeetings(join(tmpdir(), 'nonexistent-meetings-dir-xyz'))).resolves.toEqual([]);
  });

  it('validates GuideSchema, loads repo data/guides via loadAllGuides, and includes guides in buildRssXml', async () => {
    const guides = await loadAllGuides();
    expect(guides.length).toBeGreaterThanOrEqual(2);
    for (const guide of guides) {
      expect(GuideSchema.safeParse(guide).success).toBe(true);
    }
    await expect(loadAllGuides(join(tmpdir(), 'nonexistent-guides-dir-xyz'))).resolves.toEqual([]);

    const rss = buildRssXml([], 'https://tools.example.com', guides);
    expect(rss).toContain('https://tools.example.com/guides/llm-vram-context-lab/');
    expect(rss).toContain('https://tools.example.com/guides/gpu-cloud-vs-local-roi/');
    expect(rss).toContain('Guide: ');
  });
});
