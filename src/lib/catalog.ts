import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import { SITE_CONFIG } from '../config/site';
import {
  GuideSchema,
  MeetingMinutesSchema,
  RejectedTopicSchema,
  ToolMetaSchema,
  type GuideMeta,
  type MeetingMinutes,
  type RejectedTopic,
  type ToolMeta,
} from './schemas';

function sortByTimestampDesc<T>(
  items: T[],
  getTimestamp: (item: T) => string,
  getKey: (item: T) => string,
): T[] {
  return [...items].sort((a, b) => {
    const diff = Date.parse(getTimestamp(b)) - Date.parse(getTimestamp(a));
    return diff !== 0 ? diff : getKey(a).localeCompare(getKey(b));
  });
}

async function loadJsonCollection<T>(
  dir: string,
  schema: z.ZodType<T>,
  getKey: (item: T) => string,
  keyLabel: string,
  getTimestamp: (item: T) => string,
): Promise<T[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw err;
  }

  const jsonFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort();
  const seenKeys = new Set<string>();
  const items: T[] = [];

  for (const fileName of jsonFiles) {
    const fullPath = path.join(dir, fileName);
    const raw = await readFile(fullPath, 'utf8');
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch (err) {
      throw new Error(`Invalid JSON in ${fullPath}: ${(err as Error).message}`);
    }

    const parsed = schema.safeParse(parsedJson);
    if (!parsed.success) {
      throw new Error(`Schema validation failed in ${fullPath}: ${parsed.error.message}`);
    }

    const key = getKey(parsed.data);
    if (seenKeys.has(key)) {
      throw new Error(`Duplicate ${keyLabel} "${key}" found in ${fullPath}`);
    }
    seenKeys.add(key);
    items.push(parsed.data);
  }

  return sortByTimestampDesc(items, getTimestamp, getKey);
}

/**
 * Loads and validates all tool metadata JSON files, returning them newest-first.
 * Returns `[]` if `toolsDir` does not exist; throws on schema failure or duplicate slug.
 */
export async function loadAllTools(
  toolsDir = path.resolve(process.cwd(), 'data/tools'),
): Promise<ToolMeta[]> {
  return loadJsonCollection(
    toolsDir,
    ToolMetaSchema,
    (tool) => tool.slug,
    'slug',
    (tool) => tool.created_at,
  );
}

/**
 * Loads and validates all rejected topic JSON files, returning them newest-first.
 * Returns `[]` if `rejectedDir` does not exist; throws on schema failure or duplicate id.
 */
export async function loadRejectedTopics(
  rejectedDir = path.resolve(process.cwd(), 'data/rejected'),
): Promise<RejectedTopic[]> {
  return loadJsonCollection(
    rejectedDir,
    RejectedTopicSchema,
    (topic) => topic.id,
    'id',
    (topic) => topic.rejected_at,
  );
}

/**
 * Loads and validates all daily boardroom meeting JSON files, returning them newest-first.
 * Returns `[]` if `meetingsDir` does not exist; throws on schema failure or duplicate date.
 */
export async function loadAllMeetings(
  meetingsDir = path.resolve(process.cwd(), 'data/meetings'),
): Promise<MeetingMinutes[]> {
  return loadJsonCollection(
    meetingsDir,
    MeetingMinutesSchema,
    (meeting) => meeting.date,
    'date',
    (meeting) => meeting.created_at,
  );
}

/**
 * Loads and validates all technical guide JSON files, returning them newest-first.
 * Returns `[]` if `guidesDir` does not exist; throws on schema failure or duplicate slug.
 */
export async function loadAllGuides(
  guidesDir = path.resolve(process.cwd(), 'data/guides'),
): Promise<GuideMeta[]> {
  return loadJsonCollection(
    guidesDir,
    GuideSchema,
    (guide) => guide.slug,
    'slug',
    (guide) => guide.published_at,
  );
}

/**
 * Filters tools by optional category and case-insensitive substring query.
 */
export function filterTools(
  tools: ToolMeta[],
  opts: { query?: string; category?: string } = {},
): ToolMeta[] {
  const normalizedCategory = opts.category?.trim() ?? '';
  const normalizedQuery = opts.query?.trim().toLowerCase() ?? '';

  return tools.filter((tool) => {
    if (normalizedCategory && normalizedCategory !== 'all' && tool.category !== normalizedCategory) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const searchable = [
      tool.slug,
      tool.title,
      tool.summary,
      tool.problem_summary,
      ...tool.keywords,
    ];
    return searchable.some((field) => field.toLowerCase().includes(normalizedQuery));
  });
}

/**
 * Serializes the tool catalog into the static `registry.json` payload.
 */
export function buildRegistryJson(tools: ToolMeta[]): string {
  const sorted = sortByTimestampDesc(tools, (t) => t.created_at, (t) => t.slug);
  return JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      count: sorted.length,
      tools: sorted,
    },
    null,
    2,
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Builds an RSS 2.0 XML feed for the tool catalog with strict XML entity escaping.
 */
export function buildRssXml(tools: ToolMeta[], siteUrl: string, guides: GuideMeta[] = []): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const feedItems = [
    ...tools.map((tool) => ({
      title: tool.title,
      link: `${baseUrl}/tools/${tool.slug}/`,
      timestamp: tool.created_at,
      category: tool.category,
      description: tool.summary,
    })),
    ...guides.map((guide) => ({
      title: `Guide: ${guide.title}`,
      link: `${baseUrl}/guides/${guide.slug}/`,
      timestamp: guide.published_at,
      category: 'guide',
      description: guide.description,
    })),
  ].sort((a, b) => {
    const diff = Date.parse(b.timestamp) - Date.parse(a.timestamp);
    return diff !== 0 ? diff : a.link.localeCompare(b.link);
  });

  const lastBuildDate =
    feedItems.length > 0
      ? new Date(feedItems[0].timestamp).toUTCString()
      : new Date().toUTCString();

  const itemsXml = feedItems
    .map((item) => {
      return [
        '    <item>',
        `      <title>${escapeXml(item.title)}</title>`,
        `      <link>${escapeXml(item.link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(item.link)}</guid>`,
        `      <pubDate>${escapeXml(new Date(item.timestamp).toUTCString())}</pubDate>`,
        `      <category>${escapeXml(item.category)}</category>`,
        `      <description>${escapeXml(item.description)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(SITE_CONFIG.name)}</title>`,
    `    <link>${escapeXml(baseUrl)}</link>`,
    `    <description>${escapeXml(SITE_CONFIG.description)}</description>`,
    '    <language>en-us</language>',
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(`${baseUrl}/rss.xml`)}" rel="self" type="application/rss+xml" />`,
    itemsXml,
    '  </channel>',
    '</rss>',
  ]
    .filter((line) => line !== '')
    .join('\n');
}
