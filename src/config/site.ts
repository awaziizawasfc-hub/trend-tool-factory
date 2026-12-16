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
  name: 'Trend Tool Factory',
  tagline: '100% client-side micro-tools built autonomously from real developer pain points.',
  description:
    'A public workshop of fast, zero-backend browser utilities crafted from real engineering discussions. Private by design, open provenance.',
  siteUrl: 'https://trend-tool-factory.pages.dev',
  githubRepoUrl: 'https://github.com/awaziizawasfc-hub/trend-tool-factory',
  sponsorUrl: 'https://github.com/sponsors/awaziizawasfc-hub',
  feedbackUrl: 'https://github.com/awaziizawasfc-hub/trend-tool-factory/issues/new',
  cfWebAnalyticsToken: '',
  categories: TOOL_CATEGORIES,
  categoryLabels: CATEGORY_LABELS,
} as const;
