import { z } from 'zod';
import { TOOL_CATEGORIES } from '../config/site';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Ideation rubric breakdown summing to 100 max across 5 weighted dimensions.
 */
export const RubricBreakdownSchema = z.object({
  real_pain: z.number().int().min(0).max(25),
  client_fit: z.number().int().min(0).max(20),
  uniqueness: z.number().int().min(0).max(20),
  shareability_seo: z.number().int().min(0).max(20),
  monetization: z.number().int().min(0).max(15),
});

/**
 * Metadata schema for every tool shipped in `data/tools/<slug>.json`.
 */
export const ToolMetaSchema = z
  .object({
    slug: z.string().regex(SLUG_REGEX, 'Slug must be lowercase kebab-case'),
    title: z.string().min(1),
    summary: z.string().min(1),
    category: z.enum(TOOL_CATEGORIES),
    keywords: z.array(z.string().min(1)).min(1),
    created_at: z.iso.datetime({ offset: true }),
    source_url: z.url({ protocol: /^https?$/ }),
    source_platform: z.enum(['hackernews', 'reddit', 'github', 'web']),
    problem_summary: z.string().min(1),
    why_selected: z.string().min(1),
    ideation_score: z.number().int().min(0).max(100),
    rubric_breakdown: RubricBreakdownSchema,
    build_notes: z.array(z.string().min(1)).min(1),
    launch_drafts: z.object({
      x: z.string().min(1),
      hn: z.string().min(1),
      reddit: z.string().min(1),
    }),
  })
  .superRefine((data, ctx) => {
    const b = data.rubric_breakdown;
    const sum = b.real_pain + b.client_fit + b.uniqueness + b.shareability_seo + b.monetization;
    if (sum !== data.ideation_score) {
      ctx.addIssue({
        code: 'custom',
        path: ['ideation_score'],
        message: `ideation_score (${data.ideation_score}) must equal sum of rubric_breakdown (${sum})`,
      });
    }
  });

/**
 * Schema for rejected topic records stored in `data/rejected/`.
 */
export const RejectedTopicSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  source_url: z.url({ protocol: /^https?$/ }),
  reason: z.string().min(1),
  rejected_at: z.iso.datetime({ offset: true }),
  keywords: z.array(z.string().min(1)),
});

/**
 * Schema for daily factory execution logs stored in `data/runs/`.
 */
export const RunLogSchema = z.object({
  date: z.string().regex(ISO_DATE_REGEX, 'Date must be YYYY-MM-DD'),
  status: z.enum(['shipped', 'skipped', 'rejected', 'failed']),
  reason: z.string().min(1),
  candidates_evaluated: z.number().int().min(0),
  selected_slug: z.string().regex(SLUG_REGEX, 'Slug must be lowercase kebab-case').optional(),
  created_at: z.iso.datetime({ offset: true }),
});

export const MeetingPerspectiveSchema = z.object({
  verdict: z.string().min(1),
  critique: z.string().min(1),
  action: z.string().min(1),
});

/**
 * Schema for daily pre-work company boardroom meeting minutes stored in `data/meetings/YYYY-MM-DD.json`.
 */
export const MeetingMinutesSchema = z.object({
  date: z.string().regex(ISO_DATE_REGEX, 'Date must be YYYY-MM-DD'),
  days_remaining: z.number().int().min(0).max(365),
  metrics_snapshot: z.object({
    views: z.number().int().min(0),
    engaged: z.number().int().min(0),
    cta_clicks: z.number().int().min(0),
    pro_requests: z.number().int().min(0),
    tool_count: z.number().int().min(0),
  }),
  perspectives: z.object({
    ceo: MeetingPerspectiveSchema,
    growth: MeetingPerspectiveSchema,
    product: MeetingPerspectiveSchema,
    monetization: MeetingPerspectiveSchema,
    skeptic: MeetingPerspectiveSchema,
  }),
  decision: z.enum(['continue', 'refine', 'pivot']),
  active_strategy: z.string().min(1),
  today_action: z.enum(['build-tool', 'pivot-site', 'skip']),
  pivot_summary: z.string().min(1).optional(),
  created_at: z.iso.datetime({ offset: true }),
});

/**
 * Schema for SEO technical guides stored in `data/guides/<slug>.json`.
 */
export const GuideSchema = z.object({
  slug: z.string().regex(SLUG_REGEX, 'Slug must be lowercase kebab-case'),
  title: z.string().min(1),
  description: z.string().min(1),
  tool_slug: z.string().regex(SLUG_REGEX, 'Tool slug must be lowercase kebab-case'),
  keywords: z.array(z.string().min(1)).min(1),
  published_at: z.iso.datetime({ offset: true }),
  reading_minutes: z.number().int().min(1).max(30),
  body_markdown: z.string().min(50),
});

export type RubricBreakdown = z.infer<typeof RubricBreakdownSchema>;
export type ToolMeta = z.infer<typeof ToolMetaSchema>;
export type RejectedTopic = z.infer<typeof RejectedTopicSchema>;
export type RunLog = z.infer<typeof RunLogSchema>;
export type MeetingPerspective = z.infer<typeof MeetingPerspectiveSchema>;
export type MeetingMinutes = z.infer<typeof MeetingMinutesSchema>;
export type GuideMeta = z.infer<typeof GuideSchema>;
