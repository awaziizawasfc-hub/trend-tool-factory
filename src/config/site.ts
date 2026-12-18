export const TOOL_CATEGORIES = [
  'devtools',
  'converters',
  'analyzers',
  'calculators',
  'visualizers',
  'ai-workflow',
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  devtools: 'DevTools',
  converters: 'Converters',
  analyzers: 'Analyzers',
  calculators: 'Calculators',
  visualizers: 'Visualizers',
  'ai-workflow': 'AI Workflow',
};

export const SITE_CONFIG = {
  name: 'LLM Ops Lab',
  tagline: '100% client-side calculators, auditors & capacity planners for local LLMs and AI infrastructure.',
  description:
    'Zero-backend browser tools for sizing local LLMs, GPU VRAM, KV cache scaling, and cloud vs. local hardware ROI. Private by design, open provenance.',
  siteUrl: 'https://trend-tool-factory.pages.dev',
  githubRepoUrl: 'https://github.com/awaziizawasfc-hub/trend-tool-factory',
  sponsorUrl: 'https://github.com/sponsors/awaziizawasfc-hub',
  feedbackUrl: 'https://github.com/awaziizawasfc-hub/trend-tool-factory/issues/new',
  checkoutUrl: '',
  proPriceLabel: '$19 one-time',
  teamPriceLabel: '$29/mo',
  cfWebAnalyticsToken: '',
  categories: TOOL_CATEGORIES,
  categoryLabels: CATEGORY_LABELS,
} as const;
