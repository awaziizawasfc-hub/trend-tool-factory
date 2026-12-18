import {
  SLUG_REGEX,
  jsonResponse,
  parseStatsRecord,
  type PagesFunctionContext,
} from './_types';

const ALLOWED_TIERS = new Set(['pro_9', 'team_29', 'sponsor'] as const);
type WaitlistTier = 'pro_9' | 'team_29' | 'sponsor';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  const raw = payload as { slug?: unknown; tier?: unknown; email?: unknown; note?: unknown };
  if (typeof raw.slug !== 'string' || !SLUG_REGEX.test(raw.slug) || raw.slug.length > 80) {
    return jsonResponse({ ok: false, error: 'Invalid slug' }, 400);
  }
  if (typeof raw.tier !== 'string' || !ALLOWED_TIERS.has(raw.tier as WaitlistTier)) {
    return jsonResponse({ ok: false, error: 'Invalid tier' }, 400);
  }

  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  if (email && (email.length > 254 || !EMAIL_REGEX.test(email))) {
    return jsonResponse({ ok: false, error: 'Invalid email address' }, 400);
  }

  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 500) : '';
  const kv = context.env.METRICS_KV;
  if (!kv) {
    return jsonResponse({ ok: true, persisted: false });
  }

  const now = new Date().toISOString();
  const rand = Math.random().toString(36).slice(2, 8);
  const leadKey = `lead:${raw.slug}:${Date.now()}-${rand}`;
  await kv.put(
    leadKey,
    JSON.stringify({
      slug: raw.slug,
      tier: raw.tier,
      email: email || undefined,
      note: note || undefined,
      created_at: now,
    }),
  );

  const statsKey = `stats:${raw.slug}`;
  const current = parseStatsRecord(await kv.get(statsKey));
  current.pro_requests += 1;
  current.cta_clicks += 1;
  current.updated_at = now;
  await kv.put(statsKey, JSON.stringify(current));

  return jsonResponse({ ok: true, persisted: true });
}
