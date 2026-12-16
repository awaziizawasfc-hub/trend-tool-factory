import type { ToolMeta } from './schemas';

/**
 * Raw runtime, accessibility, layout, bundle, and metadata signals collected for a tool page.
 */
export interface QualityMetrics {
  consoleErrors: number;
  pageErrors: number;
  hasSampleBtn: boolean;
  hasToolOutput: boolean;
  outputChangedAfterSample: boolean;
  axeCriticalViolations: number;
  axeSeriousViolations: number;
  desktopOverflowPx: number;
  mobileOverflowPx: number;
  toolBundleBytes: number;
  hasSeoAndProvenance: boolean;
}

/**
 * Deterministic CI quality score breakdown across the 5 weighted dimensions (100 max).
 */
export type QualityBreakdown = {
  a11y: number;
  layout: number;
  bundle: number;
  interactivity: number;
  seo: number;
};

/**
 * Result returned by `computeCiQualityScore`.
 */
export interface QualityScoreResult {
  hardGatesPassed: boolean;
  score: number;
  breakdown: QualityBreakdown;
  failures: string[];
}

/**
 * Full verification report JSON structure written by `scripts/verify-tool.mjs`
 * and consumed by `scripts/ci-validate.mjs --quality-report`.
 */
export interface QualityReport {
  slug: ToolMeta['slug'];
  hardGatesPassed: boolean;
  score: number;
  breakdown: QualityBreakdown;
  failures: string[];
  metrics: QualityMetrics;
  details?: {
    url: string;
    httpStatus: number;
    consoleErrorMessages: string[];
    pageErrorMessages: string[];
    externalRequests: string[];
    outputNonEmptyAfterSample: boolean;
    axeViolations: Array<{
      id: string;
      impact: string;
      help: string;
      nodes: number;
    }>;
    screenshots?: {
      desktop?: string;
      mobile?: string;
    };
    verifiedAt: string;
  };
}

function scoreBundleBytes(bytes: number): number {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 0;
  }
  if (bytes <= 150_000) {
    return 20;
  }
  if (bytes <= 300_000) {
    return 12;
  }
  return 5;
}

function scoreA11y(criticalCount: number, seriousCount: number): number {
  if (
    !Number.isFinite(criticalCount) ||
    criticalCount < 0 ||
    !Number.isFinite(seriousCount) ||
    seriousCount < 0
  ) {
    return 0;
  }
  return Math.max(0, 30 - Math.trunc(criticalCount) * 15 - Math.trunc(seriousCount) * 8);
}

function scoreViewportLayout(overflowPx: number): number {
  return Number.isFinite(overflowPx) && overflowPx <= 1 ? 10 : 0;
}

/**
 * Evaluates hard gates and deterministic 0..100 CI quality score from collected page metrics.
 */
export function computeCiQualityScore(metrics: QualityMetrics): QualityScoreResult {
  const failures: string[] = [];

  if (!Number.isFinite(metrics.consoleErrors) || metrics.consoleErrors !== 0) {
    failures.push(`Expected 0 console errors, observed ${metrics.consoleErrors}`);
  }
  if (!Number.isFinite(metrics.pageErrors) || metrics.pageErrors !== 0) {
    failures.push(`Expected 0 page errors, observed ${metrics.pageErrors}`);
  }
  if (!metrics.hasSampleBtn) {
    failures.push('Missing visible [data-testid="sample-btn"] control');
  }
  if (!metrics.hasToolOutput) {
    failures.push('Missing visible [data-testid="tool-output"] region');
  }

  const breakdown: QualityBreakdown = {
    a11y: scoreA11y(metrics.axeCriticalViolations, metrics.axeSeriousViolations),
    layout:
      scoreViewportLayout(metrics.desktopOverflowPx) +
      scoreViewportLayout(metrics.mobileOverflowPx),
    bundle: scoreBundleBytes(metrics.toolBundleBytes),
    interactivity: metrics.outputChangedAfterSample ? 15 : 0,
    seo: metrics.hasSeoAndProvenance ? 15 : 0,
  };

  const score =
    breakdown.a11y +
    breakdown.layout +
    breakdown.bundle +
    breakdown.interactivity +
    breakdown.seo;

  return {
    hardGatesPassed: failures.length === 0,
    score,
    breakdown,
    failures,
  };
}
