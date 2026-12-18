import type { ToolCategory } from '../config/site';
import type { ToolMeta } from './schemas';

export interface ToolStatsEntry {
  views: number;
  engaged: number;
  cta_clicks: number;
  shares: number;
  pro_requests: number;
  engagement_rate?: number;
  intent_rate?: number;
  updated_at?: string;
}

export interface StatsApiPayload {
  generated_at: string;
  kv_connected: boolean;
  totals: {
    views: number;
    engaged: number;
    cta_clicks: number;
    shares: number;
    pro_requests: number;
  };
  tools: Record<string, ToolStatsEntry>;
}

export interface CategoryPerformance {
  category: ToolCategory;
  tool_count: number;
  views: number;
  engaged: number;
  cta_clicks: number;
  pro_requests: number;
  avg_engagement_rate: number;
  intent_rate: number;
  recommendation: 'double-down' | 'explore' | 'deprioritize';
}

export interface RankedToolPerformance {
  slug: string;
  title: string;
  category: ToolCategory;
  views: number;
  engaged: number;
  cta_clicks: number;
  pro_requests: number;
  engagement_rate: number;
  intent_rate: number;
  value_score: number;
}

export interface MetricsBrief {
  generated_at: string;
  kv_connected: boolean;
  status: 'cold-start' | 'active';
  totalViews: number;
  totalEngaged: number;
  totalProRequests: number;
  totalCtaClicks: number;
  categoryPerformance: CategoryPerformance[];
  topTools: RankedToolPerformance[];
  monetizationCandidates: RankedToolPerformance[];
  guidance: string[];
}

function safeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

export function analyzeMetrics(stats: StatsApiPayload | null, tools: ToolMeta[]): MetricsBrief {
  const generatedAt = new Date().toISOString();
  const toolStats = stats?.tools ?? {};

  const ranked: RankedToolPerformance[] = tools.map((tool) => {
    const raw = toolStats[tool.slug];
    const views = safeCount(raw?.views);
    const engaged = safeCount(raw?.engaged);
    const ctaClicks = safeCount(raw?.cta_clicks);
    const proRequests = safeCount(raw?.pro_requests);
    const engagementRate = views > 0 ? Number((engaged / views).toFixed(4)) : 0;
    const intentRate = views > 0 ? Number(((ctaClicks + proRequests) / views).toFixed(4)) : 0;
    const valueScore = proRequests * 20 + ctaClicks * 5 + engaged * 2 + views;

    return {
      slug: tool.slug,
      title: tool.title,
      category: tool.category,
      views,
      engaged,
      cta_clicks: ctaClicks,
      pro_requests: proRequests,
      engagement_rate: engagementRate,
      intent_rate: intentRate,
      value_score: valueScore,
    };
  });

  ranked.sort((a, b) => b.value_score - a.value_score || a.slug.localeCompare(b.slug));

  const totalViews = ranked.reduce((sum, item) => sum + item.views, 0);
  const totalEngaged = ranked.reduce((sum, item) => sum + item.engaged, 0);
  const totalCtaClicks = ranked.reduce((sum, item) => sum + item.cta_clicks, 0);
  const totalProRequests = ranked.reduce((sum, item) => sum + item.pro_requests, 0);

  const byCategory = new Map<
    ToolCategory,
    { count: number; views: number; engaged: number; ctaClicks: number; proRequests: number }
  >();
  for (const item of ranked) {
    const bucket = byCategory.get(item.category) ?? {
      count: 0,
      views: 0,
      engaged: 0,
      ctaClicks: 0,
      proRequests: 0,
    };
    bucket.count += 1;
    bucket.views += item.views;
    bucket.engaged += item.engaged;
    bucket.ctaClicks += item.cta_clicks;
    bucket.proRequests += item.pro_requests;
    byCategory.set(item.category, bucket);
  }

  const categoryPerformance: CategoryPerformance[] = Array.from(byCategory.entries())
    .map(([category, bucket]) => {
      const avgEngagement =
        bucket.views > 0 ? Number((bucket.engaged / bucket.views).toFixed(4)) : 0;
      const intentRate =
        bucket.views > 0
          ? Number(((bucket.ctaClicks + bucket.proRequests) / bucket.views).toFixed(4))
          : 0;

      let recommendation: CategoryPerformance['recommendation'] = 'explore';
      if (bucket.proRequests >= 2 || (bucket.views >= 30 && (avgEngagement >= 0.45 || intentRate >= 0.05))) {
        recommendation = 'double-down';
      } else if (bucket.views >= 40 && avgEngagement < 0.15 && bucket.proRequests === 0) {
        recommendation = 'deprioritize';
      }

      return {
        category,
        tool_count: bucket.count,
        views: bucket.views,
        engaged: bucket.engaged,
        cta_clicks: bucket.ctaClicks,
        pro_requests: bucket.proRequests,
        avg_engagement_rate: avgEngagement,
        intent_rate: intentRate,
        recommendation,
      };
    })
    .sort((a, b) => {
      const order = { 'double-down': 0, explore: 1, deprioritize: 2 };
      return order[a.recommendation] - order[b.recommendation] || b.pro_requests - a.pro_requests || b.views - a.views;
    });

  const monetizationCandidates = ranked.filter(
    (item) => item.pro_requests >= 3 || (item.engaged >= 50 && item.intent_rate >= 0.05),
  );

  const status: MetricsBrief['status'] = totalViews >= 20 || totalProRequests >= 1 ? 'active' : 'cold-start';
  const guidance: string[] = [];

  if (status === 'cold-start') {
    guidance.push(
      'Cold start (low traffic data yet): prioritize high-WTP B2B developer, AI-infra, security/compliance, and data-engineering utilities with clear Pro/Bulk/API upgrade hooks.',
      'Avoid novelty demos or low-monetization entertainment toys; target concrete workflows engineers search for weekly.',
    );
  } else {
    const doubleDown = categoryPerformance
      .filter((c) => c.recommendation === 'double-down')
      .map((c) => c.category);
    const deprioritize = categoryPerformance
      .filter((c) => c.recommendation === 'deprioritize')
      .map((c) => c.category);

    if (doubleDown.length > 0) {
      guidance.push(
        `Double down on high-signal categories: ${doubleDown.join(', ')} (strong engagement or Pro demand).`,
      );
    }
    if (deprioritize.length > 0) {
      guidance.push(
        `Deprioritize weak-signal categories: ${deprioritize.join(', ')} (views without engagement or Pro intent).`,
      );
    }
    if (monetizationCandidates.length > 0) {
      guidance.push(
        `Monetization breakout candidates: ${monetizationCandidates.map((c) => `${c.slug} (${c.pro_requests} pro req)`).join(', ')} — consider adjacent workflow companions or Pro-tier extensions.`,
      );
    }
    if (ranked[0]?.views > 0) {
      guidance.push(
        `Top-performing tool: ${ranked[0].slug} (views=${ranked[0].views}, engaged=${ranked[0].engaged}, pro_requests=${ranked[0].pro_requests}).`,
      );
    }
  }

  return {
    generated_at: generatedAt,
    kv_connected: Boolean(stats?.kv_connected),
    status,
    totalViews,
    totalEngaged,
    totalProRequests,
    totalCtaClicks,
    categoryPerformance,
    topTools: ranked.slice(0, 10),
    monetizationCandidates,
    guidance,
  };
}
