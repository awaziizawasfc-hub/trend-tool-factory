export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  list(options?: {
    prefix?: string;
    cursor?: string;
    limit?: number;
  }): Promise<{
    keys: Array<{ name: string }>;
    list_complete: boolean;
    cursor?: string;
  }>;
}

export interface PagesEnv {
  METRICS_KV?: KVNamespaceLike;
}

export interface PagesFunctionContext {
  request: Request;
  env: PagesEnv;
}

export interface ToolStatsRecord {
  views: number;
  engaged: number;
  cta_clicks: number;
  shares: number;
  pro_requests: number;
  updated_at: string;
}

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function emptyToolStats(): ToolStatsRecord {
  return {
    views: 0,
    engaged: 0,
    cta_clicks: 0,
    shares: 0,
    pro_requests: 0,
    updated_at: new Date().toISOString(),
  };
}

export function parseStatsRecord(raw: string | null): ToolStatsRecord {
  if (!raw) return emptyToolStats();
  try {
    const parsed = JSON.parse(raw) as Partial<ToolStatsRecord>;
    return {
      views: typeof parsed.views === 'number' && Number.isFinite(parsed.views) ? Math.max(0, Math.floor(parsed.views)) : 0,
      engaged: typeof parsed.engaged === 'number' && Number.isFinite(parsed.engaged) ? Math.max(0, Math.floor(parsed.engaged)) : 0,
      cta_clicks: typeof parsed.cta_clicks === 'number' && Number.isFinite(parsed.cta_clicks) ? Math.max(0, Math.floor(parsed.cta_clicks)) : 0,
      shares: typeof parsed.shares === 'number' && Number.isFinite(parsed.shares) ? Math.max(0, Math.floor(parsed.shares)) : 0,
      pro_requests: typeof parsed.pro_requests === 'number' && Number.isFinite(parsed.pro_requests) ? Math.max(0, Math.floor(parsed.pro_requests)) : 0,
      updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : new Date().toISOString(),
    };
  } catch {
    return emptyToolStats();
  }
}

export function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}
