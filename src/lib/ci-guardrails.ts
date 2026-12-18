import path from 'node:path';

export type BranchKind = 'tool' | 'log' | 'pivot' | 'invalid';

export interface PathValidationResult {
  ok: boolean;
  kind: BranchKind;
  slug?: string;
  date?: string;
  errors: string[];
}

export interface SecurityViolation {
  path: string;
  rule: string;
  match: string;
}

export interface SecurityScanResult {
  ok: boolean;
  violations: SecurityViolation[];
}

export interface ReleaseDecisionInput {
  kind: 'tool' | 'log' | 'pivot';
  hardGatesPassed: boolean;
  ideationScore?: number;
  ciQualityScore?: number;
  autoMergeEnabled: boolean;
}

export interface ReleaseDecision {
  action: 'auto-merge' | 'label-only' | 'fail';
  label?: 'ready-for-review' | 'needs-human-review' | 'ci-failed';
  reason: string;
}

const TOOL_BRANCH_REGEX = /^factory\/(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)$/;
const LOG_BRANCH_REGEX = /^factory-log\/(\d{4}-\d{2}-\d{2})$/;
const PIVOT_BRANCH_REGEX = /^factory-pivot\/(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)$/;

const PIVOT_FORBIDDEN_EXACT = new Set([
  'package.json',
  'package-lock.json',
  'public/_headers',
  'scripts/ci-validate.mjs',
  'src/lib/ci-guardrails.ts',
  '.agents/environment.json',
  'astro.config.mjs',
  'tsconfig.json',
  'vitest.config.ts',
]);

const PIVOT_ALLOWED_EXACT = new Set(['AGENTS.md']);

function isPivotPathAllowed(normalizedPath: string): boolean {
  if (PIVOT_FORBIDDEN_EXACT.has(normalizedPath)) return false;
  if (normalizedPath.startsWith('.github/')) return false;
  if (PIVOT_ALLOWED_EXACT.has(normalizedPath)) return true;
  return (
    normalizedPath.startsWith('src/') ||
    normalizedPath.startsWith('data/') ||
    normalizedPath.startsWith('public/') ||
    normalizedPath.startsWith('.agents/skills/')
  );
}

interface SecurityRule {
  rule: string;
  pattern: RegExp;
}

const SECURITY_RULES: SecurityRule[] = [
  {
    rule: 'forbidden-fetch',
    pattern:
      /(?:\b(?:window|globalThis|self|top|parent|frames)\s*(?:\?\.|\.)\s*fetch\b|\bfetch\s*(?:(?:\?\.|\.)\s*(?:call|apply|bind)\b|(?:\?\.)?\s*\(|\s*`)|\(\s*0\s*,\s*fetch\s*\)|\[\s*(['"`])fetch\1\s*\]|(?:=|\breturn)\s*fetch\b(?!\s*:)|\{[^}]*\bfetch\b[^}]*\}\s*=\s*(?:window|globalThis|self|top|parent|frames)\b)/g,
  },
  {
    rule: 'forbidden-xhr',
    pattern: /\bXMLHttpRequest\b|\[\s*(['"`])XMLHttpRequest\1\s*\]/g,
  },
  {
    rule: 'forbidden-websocket',
    pattern: /\bWebSocket\b|\[\s*(['"`])WebSocket\1\s*\]/g,
  },
  {
    rule: 'forbidden-eventsource',
    pattern: /\bEventSource\b|\[\s*(['"`])EventSource\1\s*\]/g,
  },
  {
    rule: 'forbidden-send-beacon',
    pattern: /\bsendBeacon\b|\[\s*(['"`])sendBeacon\1\s*\]/g,
  },
  {
    rule: 'forbidden-eval',
    pattern:
      /(?:\beval\s*(?:(?:\?\.|\.)\s*(?:call|apply|bind)\b|(?:\?\.)?\s*\(|\s*`)|\(\s*0\s*,\s*eval\s*\)|\b(?:window|globalThis|self|top|parent|frames)\s*(?:\?\.|\.)\s*eval\b|\[\s*(['"`])eval\1\s*\]|(?:=|\breturn)\s*eval\b(?!\s*:)|\{[^}]*\beval\b[^}]*\}\s*=\s*(?:window|globalThis|self|top|parent|frames)\b|\b(?:setTimeout|setInterval)\s*\(\s*(['"`]))/g,
  },
  {
    rule: 'forbidden-new-function',
    pattern:
      /(?:\bnew\s+Function\b|(?:^|[^.\w$])Function\s*(?:(?:\?\.|\.)\s*(?:call|apply|bind)\b|(?:\?\.)?\s*\(|\s*`)|\(\s*0\s*,\s*Function\s*\)|\b(?:window|globalThis|self|top|parent|frames)\s*(?:\?\.|\.)\s*Function\b|\]\s*(?:\?\.|\.)\s*Function\b|\[\s*(['"`])Function\1\s*\]|(?:=|\breturn)\s*Function\b(?!\s*:)|\{[^}]*\bFunction\b[^}]*\}\s*=\s*(?:window|globalThis|self|top|parent|frames)\b)/gm,
  },
  {
    rule: 'forbidden-reflect-escape',
    pattern:
      /\bReflect\s*\.\s*get\s*\([^,]+,\s*(['"`])(?:fetch|eval|Function|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\1/g,
  },
  {
    rule: 'forbidden-external-import',
    pattern:
      /(?:\bimport\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)*(['"`])\s*(?:https?:|\/\/|data:|blob:)|(?:^|[;\n])\s*import\s+(?:[\w$*,\s]+\s+from|[\w$*,\s]*\{[^}]*\}\s*from)\s*(['"`])\s*(?:https?:|\/\/|data:|blob:)|(?:^|[;\n])\s*import\s*(['"`])\s*(?:https?:|\/\/|data:|blob:)|\bimportScripts\s*\()/gim,
  },
  {
    rule: 'forbidden-external-script',
    pattern:
      /(?:<script\b[^>]*\bsrc\s*=|\bdocument\s*(?:(?:\?\.|\.)\s*createElement|(?:\?\.)?\s*\[\s*(['"`])createElement\1\s*\])\s*\(\s*(['"`])script\2\s*\))/gi,
  },
];

function normalizeSafeRepoPath(rawPath: string): { ok: true; normalized: string } | { ok: false; error: string } {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') {
    return { ok: false, error: 'Empty file path is not allowed' };
  }
  if (rawPath.includes('\0')) {
    return { ok: false, error: `Null byte in path "${rawPath}"` };
  }
  if (/^[a-zA-Z]:/.test(rawPath)) {
    return { ok: false, error: `Absolute Windows path is not allowed: "${rawPath}"` };
  }

  const posixPath = rawPath.replace(/\\/g, '/');
  if (posixPath.startsWith('/')) {
    return { ok: false, error: `Absolute path is not allowed: "${rawPath}"` };
  }

  const segments = posixPath.split('/');
  if (segments.some((seg) => seg === '' || seg === '.' || seg === '..')) {
    return { ok: false, error: `Path traversal or unnormalized segment in "${rawPath}"` };
  }

  if (path.posix.normalize(posixPath) !== posixPath) {
    return { ok: false, error: `Unnormalized path "${rawPath}"` };
  }

  return { ok: true, normalized: posixPath };
}

function isPathAllowedForKind(
  normalizedPath: string,
  kind: 'tool' | 'log' | 'pivot',
  slug?: string,
  date?: string,
): boolean {
  if (kind === 'tool' && slug) {
    return (
      normalizedPath.startsWith(`src/tools/${slug}/`) ||
      normalizedPath === `data/tools/${slug}.json` ||
      normalizedPath === `data/guides/${slug}.json` ||
      normalizedPath.startsWith(`public/previews/${slug}/`) ||
      (date !== undefined && normalizedPath === `data/meetings/${date}.json`)
    );
  }
  if (kind === 'pivot') {
    return isPivotPathAllowed(normalizedPath);
  }
  return (
    normalizedPath.startsWith('data/rejected/') ||
    normalizedPath.startsWith('data/runs/') ||
    normalizedPath.startsWith('data/meetings/')
  );
}

/**
 * Validates that a branch name matches factory conventions and every changed path stays within its strict prefix allowlist.
 */
export function validateChangedPaths(branchName: string, changedFiles: string[]): PathValidationResult {
  const toolMatch = TOOL_BRANCH_REGEX.exec(branchName);
  const logMatch = LOG_BRANCH_REGEX.exec(branchName);
  const pivotMatch = PIVOT_BRANCH_REGEX.exec(branchName);
  let kind: BranchKind;
  let slug: string | undefined;
  let date: string | undefined;

  if (toolMatch) {
    kind = 'tool';
    date = toolMatch[1];
    slug = toolMatch[2];
  } else if (pivotMatch) {
    kind = 'pivot';
    date = pivotMatch[1];
    slug = pivotMatch[2];
  } else if (logMatch) {
    kind = 'log';
    date = logMatch[1];
  } else {
    return {
      ok: false,
      kind: 'invalid',
      errors: [
        `Branch "${branchName}" must match factory/YYYY-MM-DD-<slug>, factory-log/YYYY-MM-DD, or factory-pivot/YYYY-MM-DD-<slug>`,
      ],
    };
  }

  const errors: string[] = [];
  if (!Array.isArray(changedFiles) || changedFiles.length === 0) {
    errors.push('changedFiles must not be empty');
  } else {
    for (const rawPath of changedFiles) {
      const normalized = normalizeSafeRepoPath(rawPath);
      if (!normalized.ok) {
        errors.push(normalized.error);
        continue;
      }
      if (!isPathAllowedForKind(normalized.normalized, kind, slug, date)) {
        errors.push(`Disallowed path "${rawPath}" for ${kind} branch "${branchName}"`);
      }
    }
  }

  if (kind === 'tool' || kind === 'pivot') {
    return { ok: errors.length === 0, kind, slug, date, errors };
  }
  return { ok: errors.length === 0, kind, date, errors };
}

function isTypeScriptFunctionTypeAnnotation(
  content: string,
  matchIndex: number,
  matchText: string,
): boolean {
  if (!matchText.trimStart().startsWith('=')) {
    return false;
  }
  const eqOffset = matchText.indexOf('=');
  if (eqOffset < 0) {
    return false;
  }
  const beforeEq = content.slice(0, matchIndex + eqOffset);
  const lastLineStart = beforeEq.lastIndexOf('\n') + 1;
  const linePrefix = beforeEq.slice(lastLineStart);
  const stmtBreak = Math.max(
    beforeEq.lastIndexOf(';'),
    beforeEq.lastIndexOf('{'),
    beforeEq.lastIndexOf('}'),
  );
  const stmtPrefix = beforeEq.slice(stmtBreak + 1);

  const typeAliasPattern =
    /^\s*(?:export\s+|declare\s+)?type\s+[A-Za-z_$][\w$]*(?:\s*<[^>;{}\n]*>)?\s*$/;
  if (typeAliasPattern.test(linePrefix) || typeAliasPattern.test(stmtPrefix)) {
    return true;
  }

  const genericDefaultPattern =
    /(?:^|\n)\s*(?:export\s+|declare\s+)?(?:type|interface|class|function)\s+[A-Za-z_$][\w$]*\s*<[^;{}()<>]*$/;
  return genericDefaultPattern.test(stmtPrefix);
}

/**
 * Scans tool source files for forbidden network, dynamic code execution, and external script primitives.
 * Plain `<a href="https://...">` provenance links are permitted.
 */
export function scanToolSourceSecurity(
  files: Array<{ path: string; content: string }>,
): SecurityScanResult {
  const violations: SecurityViolation[] = [];

  for (const file of files) {
    for (const { rule, pattern } of SECURITY_RULES) {
      const regex = new RegExp(pattern.source, pattern.flags);
      for (const match of file.content.matchAll(regex)) {
        if (
          rule === 'forbidden-new-function' &&
          typeof match.index === 'number' &&
          isTypeScriptFunctionTypeAnnotation(file.content, match.index, match[0])
        ) {
          continue;
        }
        violations.push({
          path: file.path,
          rule,
          match: match[0].trim(),
        });
      }
    }
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}

/**
 * Computes the deterministic Phase A / Phase B release decision from hard-gate status and scoring thresholds.
 */
export function decideReleaseAction(input: ReleaseDecisionInput): ReleaseDecision {
  if (!input.hardGatesPassed) {
    return {
      action: 'fail',
      label: 'ci-failed',
      reason: 'Hard gates failed',
    };
  }

  if (input.kind === 'log') {
    return {
      action: 'auto-merge',
      reason: 'Factory log passed hard gates',
    };
  }

  if (input.kind === 'pivot') {
    if (!input.autoMergeEnabled) {
      return {
        action: 'label-only',
        label: 'ready-for-review',
        reason: 'Phase A manual review mode for strategic pivot (AUTO_MERGE_ENABLED=false)',
      };
    }
    return {
      action: 'auto-merge',
      reason: 'Phase B strategic pivot approved after passing all hard gates, tests, build, and boardroom schema',
    };
  }

  if (!input.autoMergeEnabled) {
    return {
      action: 'label-only',
      label: 'ready-for-review',
      reason: 'Phase A manual review mode (AUTO_MERGE_ENABLED=false)',
    };
  }

  const { ideationScore, ciQualityScore } = input;
  if (
    typeof ideationScore !== 'number' ||
    !Number.isFinite(ideationScore) ||
    typeof ciQualityScore !== 'number' ||
    !Number.isFinite(ciQualityScore)
  ) {
    return {
      action: 'fail',
      label: 'ci-failed',
      reason: 'Missing or invalid ideationScore/ciQualityScore in Phase B',
    };
  }

  if (ideationScore < 75 || ciQualityScore < 70) {
    return {
      action: 'fail',
      label: 'ci-failed',
      reason: `Score below minimum threshold (ideation=${ideationScore}, ci_quality=${ciQualityScore})`,
    };
  }

  if (ideationScore >= 80 && ciQualityScore >= 85) {
    return {
      action: 'auto-merge',
      reason: `Phase B auto-merge threshold met (ideation=${ideationScore}, ci_quality=${ciQualityScore})`,
    };
  }

  return {
    action: 'label-only',
    label: 'needs-human-review',
    reason: `Phase B middle band requires human review (ideation=${ideationScore}, ci_quality=${ciQualityScore})`,
  };
}
