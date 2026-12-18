import type { RejectedTopic, ToolMeta } from './schemas';

export type TrendSource = 'hackernews' | 'reddit' | 'github';

export interface TrendCandidate {
  id: string;
  source: TrendSource;
  title: string;
  url: string;
  score: number;
  comments: number;
  keywords: string[];
  snippet: string;
}

export interface BannedTopicExclusion {
  candidate: TrendCandidate;
  reason: string;
}

export interface CollectCandidatesOptions {
  fetchJson: (url: string) => Promise<unknown>;
  existingTools: ToolMeta[];
  rejectedTopics: RejectedTopic[];
}

export interface CollectCandidatesResult {
  candidates: TrendCandidate[];
  warnings: string[];
}

const HN_API_BASE = 'https://hacker-news.firebaseio.com/v0';
const HN_FEEDS = ['topstories', 'askstories', 'showstories'] as const;
const HN_FEED_LIMIT = 15;
const HN_MAX_ITEMS = 45;
const HN_CONCURRENCY = 10;

const REDDIT_SUBREDDITS = [
  'LocalLLaMA',
  'LocalLLM',
  'MachineLearning',
  'ollama',
  'selfhosted',
  'mlops',
] as const;

const MAX_SNIPPET_LENGTH = 400;
const MAX_KEYWORDS = 12;

const STOPWORDS = new Set([
  'a', 'an', 'and', 'any', 'app', 'apps', 'are', 'as', 'ask', 'at', 'be', 'been',
  'before', 'best', 'between', 'but', 'by', 'can', 'com', 'could', 'did', 'do',
  'does', 'for', 'from', 'get', 'got', 'had', 'has', 'have', 'help', 'here', 'hn',
  'how', 'http', 'https', 'if', 'in', 'into', 'io', 'is', 'it', 'its', 'just',
  'like', 'looking', 'make', 'me', 'more', 'most', 'my', 'need', 'net', 'new',
  'no', 'not', 'of', 'on', 'or', 'org', 'our', 'out', 'over', 'please', 'should',
  'show', 'so', 'some', 'tell', 'than', 'that', 'the', 'their', 'there', 'these',
  'they', 'this', 'those', 'to', 'too', 'tool', 'tools', 'up', 'use', 'used',
  'using', 'very', 'via', 'vs', 'want', 'was', 'we', 'were', 'what', 'when',
  'where', 'which', 'who', 'why', 'will', 'with', 'would', 'www', 'you', 'your',
]);

const GENERIC_TOOL_DESCRIPTORS = new Set([
  'offline', 'browser', 'client', 'local', 'privacy', 'converter', 'converters',
  'viewer', 'viewers', 'formatter', 'formatters', 'calculator', 'calculators',
  'tool', 'tools', 'app', 'apps', 'generator', 'generators', 'parser', 'parsers',
  'helper', 'helpers', 'utility', 'utilities',
]);

const PAIN_SIGNAL_KEYWORDS = new Set([
  'llm', 'vram', 'gpu', 'gguf', 'ollama', 'vllm', 'quantization', 'inference',
  'rag', 'token', 'tokens', 'tco', 'roi', 'benchmark', 'context', 'kv', 'moe',
  'cuda', 'rocm', 'metal', 'mlx', 'throughput', 'cost', 'offline', 'calculator',
  'converter', 'visualizer', 'debug', 'debugger', 'workflow', 'analyzer',
  'client', 'browser', 'privacy', 'local', 'parquet', 'schema',
]);

const PAIN_PHRASES = [
  'ask hn',
  'looking for',
  'how do i',
  'need a',
  'wish there was',
  'frustrating',
  'tedious',
  'pain point',
  'client-side',
  'in-browser',
  'offline',
];

const BANNED_RULES: Array<{ reason: string; patterns: RegExp[] }> = [
  {
    reason: 'medical-advice-ban',
    patterns: [
      /\bmedical\s+(advice|diagnosis|diagnose|symptom|prescription|treatment|triage|chart)\b/i,
      /^(?=[\s\S]*\bdiagnos(?:e|es|ed|is|ing|tics?)\b)(?=[\s\S]*\b(?:medical|clinical|symptoms?|patients?|illness(?:es)?|diseases?)\b)/i,
      /\bsymptom\s*(checker|tracker|analyzer)\b/i,
      /\bdrug\s+interaction\b/i,
      /\b(prescription|dosage)\b/i,
      /\bclinical\s+(advice|decision|diagnosis)\b/i,
      /\bhealth\s+advice\b/i,
    ],
  },
  {
    reason: 'legal-tax-advice-ban',
    patterns: [
      /\b(legal|tax)\s+(advice|counsel|opinion|evasion|loophole|strategy|filing|return|deduction)\b/i,
      /\btax[- ]evasion\b/i,
      /\b(lawsuit|attorney|lawyer)\s+(advice|draft|letter|review|bot)\b/i,
      /\birs\s+(audit|filing|tax)\b/i,
    ],
  },
  {
    reason: 'financial-advice-ban',
    patterns: [
      /\b(financial|investment)\s+(advice|recommendation|strategy|planner)\b/i,
      /\b(stock|crypto|forex|options|day)\s+(trading|signal|signals|prediction|pick|picks|screener)\b/i,
      /\btrading\s+(signal|signals|bot|strategy)\b/i,
      /\b(price\s+prediction|arbitrage\s+bot|memecoin|altcoin|wealth\s+management|guaranteed\s+return)\b/i,
    ],
  },
  {
    reason: 'trademark-clone-ban',
    patterns: [
      /\b(notion|figma|slack|spotify|netflix|youtube|tiktok|instagram|twitter|photoshop|illustrator|excel|salesforce|shopify|stripe|openai|chatgpt|claude|midjourney|canva|airtable|jira|linear|vercel|supabase)\s+(clone|replica|knockoff|rip-?off|crack|keygen|downloader|bypass)\b/i,
      /\b(clone|replica|knockoff|rip-?off)\s+(?:of\s+)?(notion|figma|slack|spotify|netflix|youtube|tiktok|instagram|twitter|photoshop|illustrator|excel|salesforce|shopify|stripe|openai|chatgpt|claude|midjourney|canva|airtable|jira|linear|vercel|supabase)\b/i,
      /\b(trademark\s+(?:clone|infringement)|brand\s+clone|pirated|warez|keygen|paywall\s+(bypass|remover|scraper)|bypass\s+paywall)\b/i,
    ],
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&nbsp;/g, ' ');
}

function cleanText(raw: unknown, maxLength = MAX_SNIPPET_LENGTH): string {
  if (typeof raw !== 'string') {
    return '';
  }
  const stripped = raw.replace(/<\/?[a-zA-Z][^>]*>/g, ' ');
  const normalized = decodeHtmlEntities(stripped).replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`;
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeUrlForDedup(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return trimmed.toLowerCase().replace(/\/+$/, '');
    }
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.toLowerCase().startsWith('utm_')) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.searchParams.sort();
    parsed.hash = '';
    const host = parsed.host.toLowerCase().replace(/^www\./, '');
    const pathname =
      parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, '') : parsed.pathname;
    return `${parsed.protocol}//${host}${pathname}${parsed.search}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
}

/**
 * Extracts normalized lowercase alphanumeric keywords while excluding English stopwords
 * and optional caller-supplied noise terms.
 */
export function extractKeywords(
  text: string,
  maxKeywords = MAX_KEYWORDS,
  extraStopwords?: ReadonlySet<string>,
): string[] {
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const token of tokens) {
    if (
      token.length < 2 ||
      /^\d+$/.test(token) ||
      STOPWORDS.has(token) ||
      extraStopwords?.has(token)
    ) {
      continue;
    }
    if (!seen.has(token)) {
      seen.add(token);
      result.push(token);
      if (result.length >= maxKeywords) {
        break;
      }
    }
  }

  return result;
}

function buildKeywords(title: string, extraTexts: string[] = []): string[] {
  const titleKeywords = extractKeywords(title, MAX_KEYWORDS, GENERIC_TOOL_DESCRIPTORS);
  if (titleKeywords.length >= MAX_KEYWORDS || extraTexts.length === 0) {
    return titleKeywords;
  }
  const combined = [...titleKeywords];
  const seen = new Set(combined);
  for (const token of extractKeywords(extraTexts.join(' '), MAX_KEYWORDS * 2, GENERIC_TOOL_DESCRIPTORS)) {
    if (!seen.has(token)) {
      seen.add(token);
      combined.push(token);
      if (combined.length >= MAX_KEYWORDS) {
        break;
      }
    }
  }
  return combined;
}

/**
 * Normalizes a Hacker News Firebase item payload into a `TrendCandidate`, or returns `null` if malformed/unusable.
 */
export function normalizeHnItem(raw: unknown): TrendCandidate | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (raw.deleted === true || raw.dead === true) {
    return null;
  }
  if (typeof raw.type === 'string' && raw.type !== 'story') {
    return null;
  }
  if (typeof raw.id !== 'number' || !Number.isInteger(raw.id) || raw.id <= 0) {
    return null;
  }

  const title = cleanText(raw.title, 300);
  if (!title) {
    return null;
  }

  const fallbackUrl = `https://news.ycombinator.com/item?id=${raw.id}`;
  const url = sanitizeHttpUrl(raw.url) ?? fallbackUrl;
  const snippet = cleanText(raw.text);

  return {
    id: `hn-${raw.id}`,
    source: 'hackernews',
    title,
    url,
    score: toNonNegativeInt(raw.score),
    comments: toNonNegativeInt(raw.descendants),
    keywords: buildKeywords(title, [snippet]),
    snippet,
  };
}

/**
 * Normalizes a Reddit listing child payload into a `TrendCandidate`, or returns `null` if malformed/unusable.
 */
export function normalizeRedditPost(raw: unknown, subreddit: string): TrendCandidate | null {
  if (!isRecord(raw)) {
    return null;
  }
  let post: Record<string, unknown>;
  if ('data' in raw) {
    if (!isRecord(raw.data)) {
      return null;
    }
    post = raw.data;
  } else {
    post = raw;
  }

  if (post.stickied === true || post.over_18 === true) {
    return null;
  }
  if (typeof post.removed_by_category === 'string' && post.removed_by_category.length > 0) {
    return null;
  }

  const rawId =
    typeof post.id === 'string'
      ? post.id.trim()
      : typeof post.id === 'number' && Number.isInteger(post.id) && post.id > 0
        ? String(post.id)
        : '';
  if (!rawId) {
    return null;
  }

  const title = cleanText(post.title, 300);
  if (!title) {
    return null;
  }

  let url: string | null = null;
  if (typeof post.permalink === 'string' && post.permalink.trim().length > 0) {
    const permalink = post.permalink.trim();
    url = permalink.startsWith('/')
      ? sanitizeHttpUrl(`https://www.reddit.com${permalink}`)
      : sanitizeHttpUrl(permalink);
  }
  if (!url) {
    url = sanitizeHttpUrl(post.url);
  }
  if (!url) {
    return null;
  }

  const snippet = cleanText(post.selftext);
  void subreddit;

  return {
    id: `reddit-${rawId}`,
    source: 'reddit',
    title,
    url,
    score: toNonNegativeInt(post.score),
    comments: toNonNegativeInt(post.num_comments),
    keywords: buildKeywords(title, [snippet]),
    snippet,
  };
}

/**
 * Normalizes a GitHub Search API repository or issue item into a `TrendCandidate`, or returns `null` if malformed.
 */
export function normalizeGithubItem(raw: unknown): TrendCandidate | null {
  if (!isRecord(raw)) {
    return null;
  }

  const rawId =
    typeof raw.id === 'number' && Number.isInteger(raw.id) && raw.id > 0
      ? String(raw.id)
      : typeof raw.id === 'string'
        ? raw.id.trim()
        : '';
  if (!rawId) {
    return null;
  }

  const title = cleanText(raw.title ?? raw.full_name ?? raw.name, 300);
  if (!title) {
    return null;
  }

  const url = sanitizeHttpUrl(raw.html_url);
  if (!url) {
    return null;
  }

  let score = 0;
  if (typeof raw.stargazers_count === 'number' && Number.isFinite(raw.stargazers_count)) {
    score = toNonNegativeInt(raw.stargazers_count);
  } else if (isRecord(raw.reactions) && typeof raw.reactions.total_count === 'number') {
    score = toNonNegativeInt(raw.reactions.total_count);
  } else {
    score = toNonNegativeInt(raw.score);
  }

  const comments =
    typeof raw.comments === 'number'
      ? toNonNegativeInt(raw.comments)
      : toNonNegativeInt(raw.open_issues_count);

  const snippet = cleanText(raw.description ?? raw.body);
  const topics = Array.isArray(raw.topics)
    ? raw.topics.filter((topic): topic is string => typeof topic === 'string')
    : [];

  return {
    id: `gh-${rawId}`,
    source: 'github',
    title,
    url,
    score,
    comments,
    keywords: buildKeywords(title, [snippet, ...topics]),
    snippet,
  };
}

/**
 * Filters out banned medical, legal/tax advice, financial/trading signals, and explicit trademark clone topics.
 */
export function filterBannedTopics(candidates: TrendCandidate[]): {
  kept: TrendCandidate[];
  excluded: BannedTopicExclusion[];
} {
  const kept: TrendCandidate[] = [];
  const excluded: BannedTopicExclusion[] = [];

  for (const candidate of candidates) {
    const searchable = `${candidate.title} ${candidate.snippet} ${candidate.keywords.join(' ')}`;
    const matchedRule = BANNED_RULES.find((rule) =>
      rule.patterns.some((pattern) => pattern.test(searchable)),
    );

    if (matchedRule) {
      excluded.push({ candidate, reason: matchedRule.reason });
    } else {
      kept.push(candidate);
    }
  }

  return { kept, excluded };
}

function normalizeSlugForDedup(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeKeywordSet(keywords: string[], fallbackText: string): Set<string> {
  const normalized = new Set<string>();
  for (const keyword of keywords) {
    for (const token of extractKeywords(keyword, MAX_KEYWORDS, GENERIC_TOOL_DESCRIPTORS)) {
      normalized.add(token);
    }
  }
  if (normalized.size === 0) {
    for (const token of extractKeywords(fallbackText, MAX_KEYWORDS, GENERIC_TOOL_DESCRIPTORS)) {
      normalized.add(token);
    }
  }
  return normalized;
}

function hasHighKeywordOverlap(setA: Set<string>, setB: Set<string>): boolean {
  if (setA.size < 2 || setB.size < 2) {
    return false;
  }

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }
  if (intersection < 2) {
    return false;
  }

  const union = setA.size + setB.size - intersection;
  const jaccard = intersection / union;
  if (jaccard >= 0.5) {
    return true;
  }

  const overlap = intersection / Math.min(setA.size, setB.size);
  return overlap >= 0.5;
}

/**
 * Deduplicates candidates against shipped tools, rejected topics, and earlier candidates in the same batch.
 */
export function deduplicateCandidates(
  candidates: TrendCandidate[],
  existingTools: ToolMeta[],
  rejectedTopics: RejectedTopic[],
): TrendCandidate[] {
  const seenUrls = new Set<string>();
  const referenceTopics: Array<{
    keywords: Set<string>;
    normalizedTitle: string;
    normalizedSlugs: Set<string>;
  }> = [];

  for (const tool of existingTools) {
    const url = normalizeUrlForDedup(tool.source_url);
    if (url) {
      seenUrls.add(url);
    }
    const slugs = [normalizeSlugForDedup(tool.slug), normalizeSlugForDedup(tool.title)].filter(
      Boolean,
    );
    referenceTopics.push({
      keywords: normalizeKeywordSet(tool.keywords, tool.title),
      normalizedTitle: tool.title.trim().toLowerCase(),
      normalizedSlugs: new Set(slugs),
    });
  }

  for (const rejected of rejectedTopics) {
    const url = normalizeUrlForDedup(rejected.source_url);
    if (url) {
      seenUrls.add(url);
    }
    const slugs = [normalizeSlugForDedup(rejected.topic)].filter(Boolean);
    referenceTopics.push({
      keywords: normalizeKeywordSet(rejected.keywords, rejected.topic),
      normalizedTitle: rejected.topic.trim().toLowerCase(),
      normalizedSlugs: new Set(slugs),
    });
  }

  const kept: TrendCandidate[] = [];
  for (const candidate of candidates) {
    const normUrl = normalizeUrlForDedup(candidate.url);
    if (normUrl && seenUrls.has(normUrl)) {
      continue;
    }

    const candKeywords = normalizeKeywordSet(candidate.keywords, candidate.title);
    const candTitle = candidate.title.trim().toLowerCase();
    const candSlug = normalizeSlugForDedup(candidate.title);
    const isDuplicate = referenceTopics.some(
      (ref) =>
        (candTitle.length > 0 && ref.normalizedTitle === candTitle) ||
        (candSlug.length > 0 && ref.normalizedSlugs.has(candSlug)) ||
        hasHighKeywordOverlap(candKeywords, ref.keywords),
    );
    if (isDuplicate) {
      continue;
    }

    kept.push(candidate);
    if (normUrl) {
      seenUrls.add(normUrl);
    }
    referenceTopics.push({
      keywords: candKeywords,
      normalizedTitle: candTitle,
      normalizedSlugs: new Set(candSlug ? [candSlug] : []),
    });
  }

  return kept;
}

function computeRankScore(candidate: TrendCandidate): number {
  const engagementScore =
    Math.log10(1 + Math.max(0, candidate.score)) * 12 +
    Math.log10(1 + Math.max(0, candidate.comments)) * 8;

  const textTokens =
    `${candidate.title} ${candidate.snippet}`.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const tokens = new Set([
    ...candidate.keywords.map((k) => k.toLowerCase()),
    ...textTokens,
  ]);
  let keywordBonus = 0;
  for (const token of tokens) {
    if (PAIN_SIGNAL_KEYWORDS.has(token)) {
      keywordBonus += 6;
      if (keywordBonus >= 30) {
        break;
      }
    }
  }

  const lowerText = `${candidate.title} ${candidate.snippet}`.toLowerCase();
  let phraseBonus = 0;
  for (const phrase of PAIN_PHRASES) {
    if (lowerText.includes(phrase)) {
      phraseBonus += 5;
      if (phraseBonus >= 10) {
        break;
      }
    }
  }

  return engagementScore + keywordBonus + phraseBonus;
}

/**
 * Ranks candidates descending by normalized engagement and pain-signal keywords.
 */
export function rankCandidates(candidates: TrendCandidate[]): TrendCandidate[] {
  return [...candidates]
    .map((candidate) => ({ candidate, rankScore: computeRankScore(candidate) }))
    .sort((a, b) => {
      if (b.rankScore !== a.rankScore) {
        return b.rankScore - a.rankScore;
      }
      if (b.candidate.score !== a.candidate.score) {
        return b.candidate.score - a.candidate.score;
      }
      if (b.candidate.comments !== a.candidate.comments) {
        return b.candidate.comments - a.candidate.comments;
      }
      return a.candidate.id.localeCompare(b.candidate.id);
    })
    .map((entry) => entry.candidate);
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function collectHackerNews(
  fetchJson: (url: string) => Promise<unknown>,
): Promise<{ items: TrendCandidate[]; warnings: string[] }> {
  const warnings: string[] = [];
  const feedResults = await Promise.allSettled(
    HN_FEEDS.map((feed) => fetchJson(`${HN_API_BASE}/${feed}.json`)),
  );

  const uniqueIds: number[] = [];
  const seenIds = new Set<number>();

  feedResults.forEach((result, index) => {
    if (uniqueIds.length >= HN_MAX_ITEMS) {
      return;
    }
    const feed = HN_FEEDS[index];
    if (result.status === 'rejected') {
      warnings.push(`Hacker News ${feed} fetch failed: ${formatError(result.reason)}`);
      return;
    }
    if (!Array.isArray(result.value)) {
      warnings.push(`Hacker News ${feed} returned unexpected payload`);
      return;
    }
    for (const id of result.value.slice(0, HN_FEED_LIMIT)) {
      if (typeof id === 'number' && Number.isInteger(id) && id > 0 && !seenIds.has(id)) {
        seenIds.add(id);
        uniqueIds.push(id);
        if (uniqueIds.length >= HN_MAX_ITEMS) {
          break;
        }
      }
    }
  });

  const items: TrendCandidate[] = [];
  for (let i = 0; i < uniqueIds.length; i += HN_CONCURRENCY) {
    const batch = uniqueIds.slice(i, i + HN_CONCURRENCY);
    const batchResults = await Promise.allSettled(
      batch.map((id) => fetchJson(`${HN_API_BASE}/item/${id}.json`)),
    );
    batchResults.forEach((result, offset) => {
      const id = batch[offset];
      if (result.status === 'rejected') {
        warnings.push(`Hacker News item ${id} fetch failed: ${formatError(result.reason)}`);
        return;
      }
      const normalized = normalizeHnItem(result.value);
      if (normalized) {
        items.push(normalized);
      }
    });
  }

  return { items, warnings };
}

async function collectReddit(
  fetchJson: (url: string) => Promise<unknown>,
): Promise<{ items: TrendCandidate[]; warnings: string[] }> {
  const warnings: string[] = [];
  const items: TrendCandidate[] = [];

  const results = await Promise.allSettled(
    REDDIT_SUBREDDITS.map((subreddit) =>
      fetchJson(`https://www.reddit.com/r/${subreddit}/hot.json?limit=25`),
    ),
  );

  results.forEach((result, index) => {
    const subreddit = REDDIT_SUBREDDITS[index];
    if (result.status === 'rejected') {
      warnings.push(`Reddit r/${subreddit} fetch failed: ${formatError(result.reason)}`);
      return;
    }
    const payload = result.value;
    if (!isRecord(payload) || !isRecord(payload.data) || !Array.isArray(payload.data.children)) {
      warnings.push(`Reddit r/${subreddit} returned unexpected payload`);
      return;
    }
    for (const child of payload.data.children) {
      const normalized = normalizeRedditPost(child, subreddit);
      if (normalized) {
        items.push(normalized);
      }
    }
  });

  return { items, warnings };
}

async function collectGithub(
  fetchJson: (url: string) => Promise<unknown>,
): Promise<{ items: TrendCandidate[]; warnings: string[] }> {
  const warnings: string[] = [];
  const items: TrendCandidate[] = [];
  const sinceDate = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const query = `created:>=${sinceDate} stars:>=15 (llm OR vram OR gguf OR ollama OR vllm OR inference OR quantization) (calculator OR benchmark OR cost OR tool OR planner OR analyzer)`;
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=25`;

  try {
    const payload = await fetchJson(url);
    if (!isRecord(payload) || !Array.isArray(payload.items)) {
      warnings.push('GitHub search returned unexpected payload');
      return { items, warnings };
    }
    for (const rawItem of payload.items) {
      const normalized = normalizeGithubItem(rawItem);
      if (normalized) {
        items.push(normalized);
      }
    }
  } catch (err) {
    warnings.push(`GitHub search fetch failed: ${formatError(err)}`);
  }

  return { items, warnings };
}

/**
 * Collects public pain-point candidates from Hacker News, Reddit, and GitHub with graceful degradation,
 * then filters banned topics, deduplicates against shipped/rejected items, and ranks results.
 */
export async function collectCandidates(
  opts: CollectCandidatesOptions,
): Promise<CollectCandidatesResult> {
  const sourceLabels = ['Hacker News', 'Reddit', 'GitHub'] as const;
  const settled = await Promise.allSettled([
    collectHackerNews(opts.fetchJson),
    collectReddit(opts.fetchJson),
    collectGithub(opts.fetchJson),
  ]);

  const rawCandidates: TrendCandidate[] = [];
  const warnings: string[] = [];

  settled.forEach((result, index) => {
    if (result.status === 'rejected') {
      warnings.push(`${sourceLabels[index]} collector failed: ${formatError(result.reason)}`);
      return;
    }
    rawCandidates.push(...result.value.items);
    warnings.push(...result.value.warnings);
  });

  const ranked = rankCandidates(rawCandidates);
  const { kept } = filterBannedTopics(ranked);
  const deduped = deduplicateCandidates(kept, opts.existingTools, opts.rejectedTopics);

  return { candidates: deduped, warnings };
}
