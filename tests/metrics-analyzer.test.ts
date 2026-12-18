import { describe, expect, it } from 'vitest';
import { analyzeMetrics, type StatsApiPayload } from '../src/lib/metrics-analyzer';
import type { ToolMeta } from '../src/lib/schemas';

function makeTool(slug: string, category: ToolMeta['category']): ToolMeta {
  return {
    slug,
    title: slug,
    summary: `Summary for ${slug}`,
    category,
    keywords: [slug],
    created_at: '2026-12-16T00:00:00Z',
    source_url: 'https://example.com',
    source_platform: 'hackernews',
    problem_summary: 'Pain',
    why_selected: 'Fit',
    ideation_score: 85,
    rubric_breakdown: {
      real_pain: 22,
      client_fit: 18,
      uniqueness: 16,
      shareability_seo: 16,
      monetization: 13,
    },
    build_notes: ['Built'],
    launch_drafts: { x: 'x', hn: 'h', reddit: 'r' },
  };
}

describe('metrics-analyzer', () => {
  it('returns cold-start commercial guidance when stats payload is null or low traffic', () => {
    const brief = analyzeMetrics(null, [makeTool('llm-vram-context-lab', 'ai-workflow')]);
    expect(brief.status).toBe('cold-start');
    expect(brief.kv_connected).toBe(false);
    expect(brief.totalViews).toBe(0);
    expect(brief.monetizationCandidates).toEqual([]);
    expect(brief.guidance.some((line) => /high-WTP/i.test(line))).toBe(true);
  });

  it('classifies double-down vs deprioritize categories and flags monetization candidates', () => {
    const tools = [
      makeTool('llm-vram-context-lab', 'ai-workflow'),
      makeTool('csv-ambiguity-triage', 'analyzers'),
      makeTool('weak-calc', 'calculators'),
    ];
    const stats: StatsApiPayload = {
      generated_at: '2026-12-25T00:00:00Z',
      kv_connected: true,
      totals: { views: 200, engaged: 95, cta_clicks: 12, shares: 6, pro_requests: 5 },
      tools: {
        'llm-vram-context-lab': {
          views: 100,
          engaged: 70,
          cta_clicks: 10,
          shares: 5,
          pro_requests: 5,
        },
        'csv-ambiguity-triage': {
          views: 40,
          engaged: 22,
          cta_clicks: 2,
          shares: 1,
          pro_requests: 0,
        },
        'weak-calc': {
          views: 60,
          engaged: 3,
          cta_clicks: 0,
          shares: 0,
          pro_requests: 0,
        },
      },
    };

    const brief = analyzeMetrics(stats, tools);
    expect(brief.status).toBe('active');
    expect(brief.topTools[0].slug).toBe('llm-vram-context-lab');
    expect(brief.monetizationCandidates.map((c) => c.slug)).toEqual(['llm-vram-context-lab']);

    const byCat = Object.fromEntries(brief.categoryPerformance.map((c) => [c.category, c.recommendation]));
    expect(byCat['ai-workflow']).toBe('double-down');
    expect(byCat.analyzers).toBe('double-down');
    expect(byCat.calculators).toBe('deprioritize');
    expect(brief.guidance.some((g) => g.includes('llm-vram-context-lab'))).toBe(true);
  });
});
