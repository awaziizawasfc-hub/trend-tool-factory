import { jsonResponse, parseStatsRecord, type PagesFunctionContext } from './_types';

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const generatedAt = new Date().toISOString();
  const kv = context.env.METRICS_KV;

  if (!kv) {
    return jsonResponse(
      {
        generated_at: generatedAt,
        kv_connected: false,
        totals: { views: 0, engaged: 0, cta_clicks: 0, shares: 0, pro_requests: 0 },
        tools: {},
      },
      200,
      { 'Cache-Control': 'public, max-age=60' },
    );
  }

  const tools: Record<
    string,
    {
      views: number;
      engaged: number;
      cta_clicks: number;
      shares: number;
      pro_requests: number;
      engagement_rate: number;
      intent_rate: number;
      updated_at: string;
    }
  > = {};

  const totals = { views: 0, engaged: 0, cta_clicks: 0, shares: 0, pro_requests: 0 };
  let cursor: string | undefined;

  do {
    const listed = await kv.list({ prefix: 'stats:', cursor, limit: 100 });
    for (const entry of listed.keys) {
      const slug = entry.name.slice('stats:'.length);
      if (!slug) continue;
      const stats = parseStatsRecord(await kv.get(entry.name));
      const engagementRate = stats.views > 0 ? Number((stats.engaged / stats.views).toFixed(4)) : 0;
      const intentRate =
        stats.views > 0
          ? Number(((stats.cta_clicks + stats.pro_requests) / stats.views).toFixed(4))
          : 0;

      tools[slug] = {
        ...stats,
        engagement_rate: engagementRate,
        intent_rate: intentRate,
      };
      totals.views += stats.views;
      totals.engaged += stats.engaged;
      totals.cta_clicks += stats.cta_clicks;
      totals.shares += stats.shares;
      totals.pro_requests += stats.pro_requests;
    }
    cursor = listed.list_complete ? undefined : listed.cursor;
  } while (cursor);

  return jsonResponse(
    {
      generated_at: generatedAt,
      kv_connected: true,
      totals,
      tools,
    },
    200,
    { 'Cache-Control': 'public, max-age=60' },
  );
}
