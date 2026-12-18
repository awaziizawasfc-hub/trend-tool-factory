import {
  SLUG_REGEX,
  jsonResponse,
  parseStatsRecord,
  type PagesFunctionContext,
} from './_types';

const ALLOWED_EVENTS = new Set(['view', 'engaged', 'cta_click', 'share'] as const);
type EventName = 'view' | 'engaged' | 'cta_click' | 'share';

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  let payload: unknown;
  try {
    payload = await context.request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
  }

  if (!payload || typeof payload !== 'object') {
    return jsonResponse({ ok: false, error: 'Payload must be an object' }, 400);
  }

  const { slug, event } = payload as { slug?: unknown; event?: unknown };
  if (typeof slug !== 'string' || !SLUG_REGEX.test(slug) || slug.length > 80) {
    return jsonResponse({ ok: false, error: 'Invalid slug' }, 400);
  }
  if (typeof event !== 'string' || !ALLOWED_EVENTS.has(event as EventName)) {
    return jsonResponse({ ok: false, error: 'Invalid event name' }, 400);
  }

  const kv = context.env.METRICS_KV;
  if (!kv) {
    return jsonResponse({ ok: true, persisted: false });
  }

  const key = `stats:${slug}`;
  const current = parseStatsRecord(await kv.get(key));
  switch (event as EventName) {
    case 'view':
      current.views += 1;
      break;
    case 'engaged':
      current.engaged += 1;
      break;
    case 'cta_click':
      current.cta_clicks += 1;
      break;
    case 'share':
      current.shares += 1;
      break;
  }
  current.updated_at = new Date().toISOString();

  await kv.put(key, JSON.stringify(current));
  return jsonResponse({ ok: true, persisted: true });
}
