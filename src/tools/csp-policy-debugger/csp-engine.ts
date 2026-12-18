export type DeliveryFormat = 'raw' | 'header' | 'report-only' | 'meta' | 'server-config';

export interface ExtractedCspInput {
  rawInput: string;
  normalizedPolicy: string;
  deliveryFormat: DeliveryFormat;
  detectedWrapper: string;
  notes: string[];
}

export type DirectiveCategory = 'fetch' | 'document' | 'navigation' | 'reporting' | 'other';

export interface ParsedSourceToken {
  raw: string;
  kind:
    | 'keyword'
    | 'nonce'
    | 'hash'
    | 'scheme'
    | 'wildcard'
    | 'host'
    | 'unquoted-keyword'
    | 'invalid';
  normalized: string;
  warning?: string;
}

export interface ParsedDirective {
  name: string;
  rawName: string;
  category: DirectiveCategory;
  rawValue: string;
  tokens: ParsedSourceToken[];
  isDuplicate: boolean;
  known: boolean;
}

export interface AuditFinding {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'info' | 'pass';
  directive?: string;
  title: string;
  detail: string;
  recommendation?: string;
}

export interface ParsedCspResult {
  extracted: ExtractedCspInput;
  directives: ParsedDirective[];
  effectiveDirectives: Record<string, ParsedDirective>;
  duplicateDirectives: string[];
  unknownDirectives: string[];
  findings: AuditFinding[];
  securityScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
}

export type CspTestKind =
  | 'script-elem-external'
  | 'script-elem-inline'
  | 'script-attr'
  | 'eval-js'
  | 'wasm-eval'
  | 'style-elem-external'
  | 'style-elem-inline'
  | 'style-attr'
  | 'connect'
  | 'img'
  | 'font'
  | 'media'
  | 'object'
  | 'frame'
  | 'worker'
  | 'manifest'
  | 'base-uri'
  | 'form-action'
  | 'frame-ancestors';

export interface CspSimulationInput {
  kind: CspTestKind;
  documentOrigin: string;
  targetUrl?: string;
  inlineNonce?: string;
  inlineHash?: string;
}

export interface CspSimulationResult {
  allowed: boolean;
  controllingDirective: string | null;
  fallbackChain: string[];
  matchedToken: string | null;
  reason: string;
  trapsTriggered: string[];
}

export interface CspScenarioOutcome {
  id: string;
  label: string;
  kind: CspTestKind;
  targetSummary: string;
  result: CspSimulationResult;
}

export type ExportTargetFormat =
  | 'header'
  | 'cloudflare-headers'
  | 'nginx'
  | 'caddy'
  | 'vercel-json'
  | 'meta-tag';

export interface CspExportOutput {
  format: ExportTargetFormat;
  label: string;
  snippet: string;
  warnings: string[];
}

interface DirectiveMeta {
  category: DirectiveCategory;
  fallbackChain?: string[];
  noDefaultSrcFallback?: boolean;
  deprecated?: boolean;
  valueless?: boolean;
}

export const KNOWN_DIRECTIVES: Record<string, DirectiveMeta> = {
  'default-src': { category: 'fetch' },
  'script-src': { category: 'fetch', fallbackChain: ['script-src', 'default-src'] },
  'script-src-elem': {
    category: 'fetch',
    fallbackChain: ['script-src-elem', 'script-src', 'default-src'],
  },
  'script-src-attr': {
    category: 'fetch',
    fallbackChain: ['script-src-attr', 'script-src', 'default-src'],
  },
  'style-src': { category: 'fetch', fallbackChain: ['style-src', 'default-src'] },
  'style-src-elem': {
    category: 'fetch',
    fallbackChain: ['style-src-elem', 'style-src', 'default-src'],
  },
  'style-src-attr': {
    category: 'fetch',
    fallbackChain: ['style-src-attr', 'style-src', 'default-src'],
  },
  'img-src': { category: 'fetch', fallbackChain: ['img-src', 'default-src'] },
  'font-src': { category: 'fetch', fallbackChain: ['font-src', 'default-src'] },
  'connect-src': { category: 'fetch', fallbackChain: ['connect-src', 'default-src'] },
  'media-src': { category: 'fetch', fallbackChain: ['media-src', 'default-src'] },
  'object-src': { category: 'fetch', fallbackChain: ['object-src', 'default-src'] },
  'frame-src': { category: 'fetch', fallbackChain: ['frame-src', 'child-src', 'default-src'] },
  'child-src': { category: 'fetch', fallbackChain: ['child-src', 'default-src'] },
  'worker-src': {
    category: 'fetch',
    fallbackChain: ['worker-src', 'child-src', 'script-src', 'default-src'],
  },
  'manifest-src': { category: 'fetch', fallbackChain: ['manifest-src', 'default-src'] },
  'prefetch-src': { category: 'fetch', fallbackChain: ['prefetch-src', 'default-src'], deprecated: true },
  'fenced-frame-src': { category: 'fetch', fallbackChain: ['fenced-frame-src', 'default-src'] },
  'base-uri': { category: 'document', noDefaultSrcFallback: true },
  sandbox: { category: 'document', noDefaultSrcFallback: true },
  'form-action': { category: 'navigation', noDefaultSrcFallback: true },
  'frame-ancestors': { category: 'navigation', noDefaultSrcFallback: true },
  'navigate-to': { category: 'navigation', noDefaultSrcFallback: true },
  'report-uri': { category: 'reporting', deprecated: true },
  'report-to': { category: 'reporting' },
  'upgrade-insecure-requests': { category: 'other', valueless: true },
  'block-all-mixed-content': { category: 'other', deprecated: true, valueless: true },
  'require-trusted-types-for': { category: 'other' },
  'trusted-types': { category: 'other' },
  'plugin-types': { category: 'other', deprecated: true },
};

const DIRECTIVE_TYPO_MAP: Record<string, string> = {
  'scripts-src': 'script-src',
  'script-source': 'script-src',
  'styles-src': 'style-src',
  'imgs-src': 'img-src',
  'image-src': 'img-src',
  'fonts-src': 'font-src',
  'objects-src': 'object-src',
  'frames-src': 'frame-src',
  'frame-ancestor': 'frame-ancestors',
  'frames-ancestors': 'frame-ancestors',
  default_src: 'default-src',
  script_src: 'script-src',
  style_src: 'style-src',
  img_src: 'img-src',
  connect_src: 'connect-src',
  font_src: 'font-src',
  object_src: 'object-src',
  frame_ancestors: 'frame-ancestors',
  base_uri: 'base-uri',
  form_action: 'form-action',
};

const QUOTED_KEYWORDS = new Set([
  "'none'",
  "'self'",
  "'unsafe-inline'",
  "'unsafe-eval'",
  "'wasm-unsafe-eval'",
  "'unsafe-hashes'",
  "'strict-dynamic'",
  "'report-sample'",
  "'unsafe-allow-redirects'",
]);

const UNQUOTED_KEYWORDS = new Set([
  'none',
  'self',
  'unsafe-inline',
  'unsafe-eval',
  'wasm-unsafe-eval',
  'unsafe-hashes',
  'strict-dynamic',
  'report-sample',
  'unsafe-allow-redirects',
]);

export const TEST_KIND_LABELS: Record<CspTestKind, { label: string; chain: string[]; needsUrl: boolean; supportsInline: boolean }> = {
  'script-elem-external': {
    label: 'External <script> element',
    chain: ['script-src-elem', 'script-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  'script-elem-inline': {
    label: 'Inline <script> block',
    chain: ['script-src-elem', 'script-src', 'default-src'],
    needsUrl: false,
    supportsInline: true,
  },
  'script-attr': {
    label: 'Inline event handler attribute (onclick=...)',
    chain: ['script-src-attr', 'script-src', 'default-src'],
    needsUrl: false,
    supportsInline: true,
  },
  'eval-js': {
    label: 'Dynamic code evaluation (unsafe-eval)',
    chain: ['script-src', 'default-src'],
    needsUrl: false,
    supportsInline: false,
  },
  'wasm-eval': {
    label: 'WebAssembly compile (wasm-unsafe-eval)',
    chain: ['script-src', 'default-src'],
    needsUrl: false,
    supportsInline: false,
  },
  'style-elem-external': {
    label: 'External <link rel="stylesheet">',
    chain: ['style-src-elem', 'style-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  'style-elem-inline': {
    label: 'Inline <style> block',
    chain: ['style-src-elem', 'style-src', 'default-src'],
    needsUrl: false,
    supportsInline: true,
  },
  'style-attr': {
    label: 'Inline style="..." attribute',
    chain: ['style-src-attr', 'style-src', 'default-src'],
    needsUrl: false,
    supportsInline: true,
  },
  connect: {
    label: 'Network request (connect-src)',
    chain: ['connect-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  img: {
    label: 'Image asset (img-src)',
    chain: ['img-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  font: {
    label: 'Web font (font-src)',
    chain: ['font-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  media: {
    label: 'Audio / Video (media-src)',
    chain: ['media-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  object: {
    label: 'Embedded <object> / <embed>',
    chain: ['object-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  frame: {
    label: 'Embedded <iframe> source (frame-src)',
    chain: ['frame-src', 'child-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  worker: {
    label: 'Web Worker / Service Worker',
    chain: ['worker-src', 'child-src', 'script-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  manifest: {
    label: 'Web App Manifest (manifest-src)',
    chain: ['manifest-src', 'default-src'],
    needsUrl: true,
    supportsInline: false,
  },
  'base-uri': {
    label: '<base href="..."> URI',
    chain: ['base-uri'],
    needsUrl: true,
    supportsInline: false,
  },
  'form-action': {
    label: '<form action="..."> submission target',
    chain: ['form-action'],
    needsUrl: true,
    supportsInline: false,
  },
  'frame-ancestors': {
    label: 'Parent frame embedding this page (frame-ancestors)',
    chain: ['frame-ancestors'],
    needsUrl: true,
    supportsInline: false,
  },
};

function unwrapQuotedString(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).replace(/\\(["'])/g, '$1').trim();
  }
  return trimmed;
}

/**
 * Extracts a clean CSP policy string from raw headers, HTML `<meta>` tags,
 * Cloudflare `_headers`, Nginx/Apache/Caddy directives, or Vercel JSON snippets.
 */
export function extractCspFromInput(rawInput: string): ExtractedCspInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      rawInput,
      normalizedPolicy: '',
      deliveryFormat: 'raw',
      detectedWrapper: 'Empty input',
      notes: [],
    };
  }

  const notes: string[] = [];

  const metaMatch =
    /<meta\b[^>]*http-equiv\s*=\s*(['"])Content-Security-Policy(-Report-Only)?\1[^>]*content\s*=\s*(['"])([\s\S]*?)\3[^>]*>/i.exec(
      trimmed,
    ) ??
    /<meta\b[^>]*content\s*=\s*(['"])([\s\S]*?)\1[^>]*http-equiv\s*=\s*(['"])Content-Security-Policy(-Report-Only)?\3[^>]*>/i.exec(
      trimmed,
    );

  if (metaMatch) {
    const isContentFirst = metaMatch[0].toLowerCase().indexOf('content=') < metaMatch[0].toLowerCase().indexOf('http-equiv=');
    const extracted = isContentFirst ? metaMatch[2] : metaMatch[4];
    const isReportOnly = Boolean(isContentFirst ? metaMatch[4] : metaMatch[2]);
    if (isReportOnly) {
      notes.push('HTML <meta> tags do not support Content-Security-Policy-Report-Only in browsers.');
    }
    notes.push('Detected HTML <meta> CSP delivery. Note that frame-ancestors, report-uri, and sandbox are ignored inside <meta>.');
    return {
      rawInput,
      normalizedPolicy: extracted.replace(/\s+/g, ' ').trim(),
      deliveryFormat: 'meta',
      detectedWrapper: 'HTML <meta> tag',
      notes,
    };
  }

  const nginxMatch = /\badd_header\s+Content-Security-Policy(-Report-Only)?\s+(["'])([\s\S]*?)\2(?:\s+always)?\s*;?/i.exec(
    trimmed,
  );
  if (nginxMatch) {
    const reportOnly = Boolean(nginxMatch[1]);
    notes.push(`Extracted CSP from Nginx add_header directive${reportOnly ? ' (Report-Only)' : ''}.`);
    return {
      rawInput,
      normalizedPolicy: nginxMatch[3].replace(/\s+/g, ' ').trim(),
      deliveryFormat: reportOnly ? 'report-only' : 'server-config',
      detectedWrapper: 'Nginx add_header',
      notes,
    };
  }

  const apacheMatch = /\bHeader\s+(?:always\s+)?(?:set|append|merge)\s+Content-Security-Policy(-Report-Only)?\s+(["'])([\s\S]*?)\2/i.exec(
    trimmed,
  );
  if (apacheMatch) {
    const reportOnly = Boolean(apacheMatch[1]);
    notes.push(`Extracted CSP from Apache Header directive${reportOnly ? ' (Report-Only)' : ''}.`);
    return {
      rawInput,
      normalizedPolicy: apacheMatch[3].replace(/\s+/g, ' ').trim(),
      deliveryFormat: reportOnly ? 'report-only' : 'server-config',
      detectedWrapper: 'Apache Header',
      notes,
    };
  }

  const caddyMatch = /\bheader\s+(?:\S+\s+)?Content-Security-Policy(-Report-Only)?\s+(["'`])([\s\S]*?)\2/i.exec(
    trimmed,
  );
  if (caddyMatch) {
    const reportOnly = Boolean(caddyMatch[1]);
    notes.push(`Extracted CSP from Caddy header directive${reportOnly ? ' (Report-Only)' : ''}.`);
    return {
      rawInput,
      normalizedPolicy: caddyMatch[3].replace(/\s+/g, ' ').trim(),
      deliveryFormat: reportOnly ? 'report-only' : 'server-config',
      detectedWrapper: 'Caddy header',
      notes,
    };
  }

  const vercelJsonMatch = /"key"\s*:\s*"Content-Security-Policy(-Report-Only)?"\s*,\s*"value"\s*:\s*"((?:[^"\\]|\\.)*)"/i.exec(
    trimmed,
  );
  if (vercelJsonMatch) {
    const reportOnly = Boolean(vercelJsonMatch[1]);
    notes.push('Extracted CSP from JSON header configuration.');
    return {
      rawInput,
      normalizedPolicy: vercelJsonMatch[2].replace(/\\"/g, '"').replace(/\s+/g, ' ').trim(),
      deliveryFormat: reportOnly ? 'report-only' : 'server-config',
      detectedWrapper: 'JSON header config',
      notes,
    };
  }

  const lines = trimmed.split(/\r?\n/);
  for (const line of lines) {
    const headerLineMatch = /^\s*Content-Security-Policy(-Report-Only)?\s*:\s*(.+)$/i.exec(line);
    if (headerLineMatch) {
      const reportOnly = Boolean(headerLineMatch[1]);
      const hadRoutePrefix = lines.some((l) => /^\s*\/[^\s]*\s*$/.test(l));
      notes.push(
        hadRoutePrefix
          ? `Extracted CSP from _headers route block${reportOnly ? ' (Report-Only)' : ''}.`
          : `Extracted CSP from HTTP header${reportOnly ? ' (Report-Only)' : ''}.`,
      );
      return {
        rawInput,
        normalizedPolicy: unwrapQuotedString(headerLineMatch[2]).replace(/\s+/g, ' ').trim(),
        deliveryFormat: reportOnly ? 'report-only' : 'header',
        detectedWrapper: reportOnly
          ? 'Content-Security-Policy-Report-Only header'
          : hadRoutePrefix
            ? 'Cloudflare / Netlify _headers'
            : 'HTTP Header',
        notes,
      };
    }
  }

  return {
    rawInput,
    normalizedPolicy: unwrapQuotedString(trimmed).replace(/\s+/g, ' ').trim(),
    deliveryFormat: 'raw',
    detectedWrapper: 'Raw CSP policy',
    notes,
  };
}

function classifySourceToken(rawToken: string): ParsedSourceToken {
  const token = rawToken.trim();
  const lower = token.toLowerCase();

  if (/[‘’“”]/.test(token)) {
    return {
      raw: token,
      kind: 'invalid',
      normalized: token,
      warning: `Curly quote detected in "${token}". Browsers require straight ASCII single quotes (').`,
    };
  }

  if (QUOTED_KEYWORDS.has(lower)) {
    return { raw: token, kind: 'keyword', normalized: lower };
  }

  if (/^'nonce-[A-Za-z0-9+/=_-]+'$/.test(token)) {
    const payload = token.slice("'nonce-".length, -1);
    if (payload.length < 8) {
      return {
        raw: token,
        kind: 'nonce',
        normalized: token,
        warning: `Nonce "${token}" is very short (${payload.length} chars); use at least 128 bits of random entropy per response.`,
      };
    }
    return { raw: token, kind: 'nonce', normalized: token };
  }

  if (/^'(sha256|sha384|sha512)-[A-Za-z0-9+/=_-]+'$/.test(lower)) {
    const algo = lower.slice(1, 7);
    const digestPart = token.slice(8, -1);
    return { raw: token, kind: 'hash', normalized: `'${algo}-${digestPart}'` };
  }

  if (UNQUOTED_KEYWORDS.has(lower)) {
    return {
      raw: token,
      kind: 'unquoted-keyword',
      normalized: lower,
      warning: `Unquoted "${token}" is parsed by browsers as the hostname "http://${token}", NOT as keyword '${lower}'!`,
    };
  }

  if (/^(nonce|sha256|sha384|sha512)-/i.test(token)) {
    return {
      raw: token,
      kind: 'unquoted-keyword',
      normalized: token,
      warning: `Unquoted "${token}" must be wrapped in single quotes ('${token}') to work as a CSP nonce/hash.`,
    };
  }

  if (token === '*') {
    return { raw: token, kind: 'wildcard', normalized: '*' };
  }

  if (/^[a-z][a-z0-9+.-]*:$/i.test(token)) {
    return { raw: token, kind: 'scheme', normalized: lower };
  }

  if (token.startsWith("'") && token.endsWith("'")) {
    return {
      raw: token,
      kind: 'invalid',
      normalized: lower,
      warning: `Unrecognized quoted keyword ${token}.`,
    };
  }

  return { raw: token, kind: 'host', normalized: token };
}

/**
 * Parses a CSP string (or wrapped header/config snippet) and performs a comprehensive W3C CSP Level 3 audit.
 */
export function parseCspPolicy(rawInput: string): ParsedCspResult {
  const extracted = extractCspFromInput(rawInput);
  const policyText = extracted.normalizedPolicy;

  const directives: ParsedDirective[] = [];
  const effectiveDirectives: Record<string, ParsedDirective> = {};
  const duplicateDirectives: string[] = [];
  const unknownDirectives: string[] = [];
  const seenNames = new Set<string>();

  if (policyText) {
    const rawSegments = policyText.split(';');
    for (const seg of rawSegments) {
      const cleaned = seg.trim();
      if (!cleaned) continue;

      const parts = cleaned.split(/\s+/).filter(Boolean);
      const rawName = parts[0];
      const canonicalName = rawName.replace(/:$/, '').toLowerCase();
      const meta = KNOWN_DIRECTIVES[canonicalName];
      const isDuplicate = seenNames.has(canonicalName);
      if (!isDuplicate) {
        seenNames.add(canonicalName);
      } else if (!duplicateDirectives.includes(canonicalName)) {
        duplicateDirectives.push(canonicalName);
      }

      if (!meta && !unknownDirectives.includes(canonicalName)) {
        unknownDirectives.push(canonicalName);
      }

      const valueParts = parts.slice(1);
      const tokens = valueParts.map(classifySourceToken);

      const directive: ParsedDirective = {
        name: canonicalName,
        rawName,
        category: meta?.category ?? 'other',
        rawValue: valueParts.join(' '),
        tokens,
        isDuplicate,
        known: Boolean(meta),
      };
      directives.push(directive);
      if (!isDuplicate) {
        effectiveDirectives[canonicalName] = directive;
      }
    }
  }

  const findings = auditCspPolicy(extracted, directives, effectiveDirectives, duplicateDirectives, unknownDirectives);
  const securityScore = computePolicySecurityScore(effectiveDirectives, findings);
  const grade =
    securityScore >= 90
      ? 'A'
      : securityScore >= 75
        ? 'B'
        : securityScore >= 60
          ? 'C'
          : securityScore >= 40
            ? 'D'
            : 'F';

  return {
    extracted,
    directives,
    effectiveDirectives,
    duplicateDirectives,
    unknownDirectives,
    findings,
    securityScore,
    grade,
  };
}

function getEffectiveDirectiveTokens(
  effectiveDirectives: Record<string, ParsedDirective>,
  chain: string[],
): { directive: string | null; tokens: ParsedSourceToken[] } {
  for (const name of chain) {
    if (effectiveDirectives[name]) {
      return { directive: name, tokens: effectiveDirectives[name].tokens };
    }
  }
  return { directive: null, tokens: [] };
}

function auditCspPolicy(
  extracted: ExtractedCspInput,
  directives: ParsedDirective[],
  effectiveDirectives: Record<string, ParsedDirective>,
  duplicateDirectives: string[],
  unknownDirectives: string[],
): AuditFinding[] {
  const findings: AuditFinding[] = [];

  if (!extracted.normalizedPolicy) {
    findings.push({
      id: 'empty-policy',
      severity: 'critical',
      title: 'No CSP directives found',
      detail: 'Input is empty, so no Content-Security-Policy protections are enforced.',
      recommendation: "Start with default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'.",
    });
    return findings;
  }

  if (extracted.deliveryFormat === 'report-only') {
    findings.push({
      id: 'report-only-mode',
      severity: 'info',
      title: 'Policy is in Report-Only mode',
      detail: 'Content-Security-Policy-Report-Only logs violations without blocking resources in browsers.',
      recommendation: 'Verify violation reports in staging before switching to enforcing Content-Security-Policy.',
    });
  }

  if (extracted.deliveryFormat === 'meta') {
    const ignoredInMeta = ['frame-ancestors', 'report-uri', 'sandbox'].filter((d) => effectiveDirectives[d]);
    if (ignoredInMeta.length > 0) {
      findings.push({
        id: 'meta-ignored-directives',
        severity: 'high',
        directive: ignoredInMeta[0],
        title: `<meta> CSP ignores ${ignoredInMeta.join(', ')}`,
        detail: `Per the W3C CSP spec, browsers completely ignore ${ignoredInMeta.join(', ')} when delivered via <meta http-equiv="Content-Security-Policy">.`,
        recommendation: 'Deliver the policy as an HTTP response header (e.g. _headers, Nginx, Caddy) instead of <meta>.',
      });
    }
  }

  for (const dir of directives) {
    if (dir.rawName.endsWith(':')) {
      findings.push({
        id: `colon-in-directive-${dir.name}`,
        severity: 'critical',
        directive: dir.name,
        title: `Unexpected colon in directive "${dir.rawName}"`,
        detail: 'CSP directives are separated by spaces from their source list, not colons.',
        recommendation: `Replace "${dir.rawName}" with "${dir.name}".`,
      });
    }

    for (const tok of dir.tokens) {
      const tokLower = tok.raw.toLowerCase();
      if (tokLower in KNOWN_DIRECTIVES && !dir.isDuplicate) {
        findings.push({
          id: `missing-semicolon-${dir.name}-${tokLower}`,
          severity: 'critical',
          directive: dir.name,
          title: `Missing semicolon before "${tok.raw}" inside ${dir.name}`,
          detail: `Found directive name "${tok.raw}" inside ${dir.name}'s source list. Browsers treat "${tok.raw}" as a hostname and ignore the intended directive!`,
          recommendation: `Insert a semicolon (;) before "${tok.raw}".`,
        });
      }
      if (tok.warning) {
        findings.push({
          id: `token-warn-${dir.name}-${tok.raw}`,
          severity: tok.kind === 'unquoted-keyword' || tok.kind === 'invalid' ? 'critical' : 'medium',
          directive: dir.name,
          title: tok.kind === 'unquoted-keyword' ? `Unquoted keyword "${tok.raw}" in ${dir.name}` : `Token issue in ${dir.name}`,
          detail: tok.warning,
          recommendation: tok.kind === 'unquoted-keyword' ? `Wrap ${tok.raw} in single quotes: '${tok.normalized}'.` : undefined,
        });
      }
    }

    if (
      !dir.isDuplicate &&
      dir.tokens.some((t) => t.normalized === "'none'") &&
      dir.tokens.length > 1
    ) {
      findings.push({
        id: `none-mixed-${dir.name}`,
        severity: 'high',
        directive: dir.name,
        title: `'none' combined with other sources in ${dir.name}`,
        detail: `'none' should appear alone in ${dir.name}. Combining it with other source expressions causes inconsistent or ignored allowlists.`,
        recommendation: `Remove either 'none' or the other source tokens from ${dir.name}.`,
      });
    }
  }

  for (const dup of duplicateDirectives) {
    findings.push({
      id: `duplicate-${dup}`,
      severity: 'high',
      directive: dup,
      title: `Duplicate directive "${dup}" (2nd+ copy is ignored)`,
      detail: `Per W3C CSP spec, only the first "${dup}" directive is enforced and later "${dup}" directives are silently ignored.`,
      recommendation: `Merge all intended sources into a single "${dup}" directive.`,
    });
  }

  for (const unk of unknownDirectives) {
    const suggestion = DIRECTIVE_TYPO_MAP[unk];
    findings.push({
      id: `unknown-${unk}`,
      severity: suggestion ? 'critical' : 'medium',
      directive: unk,
      title: suggestion ? `Unknown directive "${unk}" (did you mean "${suggestion}"?)` : `Unrecognized CSP directive "${unk}"`,
      detail: suggestion
        ? `Browsers ignore unrecognized directive "${unk}", leaving that resource category governed by default-src or unrestricted.`
        : `Directive "${unk}" is not a standard W3C CSP Level 3 directive and will be ignored by browsers.`,
      recommendation: suggestion ? `Rename "${unk}" to "${suggestion}".` : undefined,
    });
  }

  if (!effectiveDirectives['default-src']) {
    findings.push({
      id: 'missing-default-src',
      severity: 'high',
      title: 'Missing default-src fallback directive',
      detail: 'Without default-src, any fetch directive you omit (such as font-src, media-src, connect-src, or object-src) is completely unrestricted.',
      recommendation: "Add default-src 'self' (or default-src 'none') as a baseline fallback.",
    });
  }

  if (effectiveDirectives['script-src-elem'] && effectiveDirectives['script-src']) {
    findings.push({
      id: 'script-src-elem-shadow',
      severity: 'info',
      directive: 'script-src-elem',
      title: 'script-src-elem overrides script-src for <script> tags',
      detail: 'Both script-src-elem and script-src are defined. <script> elements and inline <script> blocks check script-src-elem ONLY, ignoring sources added only to script-src.',
      recommendation: 'Keep <script> sources synchronized in script-src-elem, or omit script-src-elem if script-src covers both.',
    });
  }

  if (effectiveDirectives['style-src-elem'] && effectiveDirectives['style-src']) {
    findings.push({
      id: 'style-src-elem-shadow',
      severity: 'info',
      directive: 'style-src-elem',
      title: 'style-src-elem overrides style-src for <style> and stylesheet links',
      detail: '<style> blocks and external stylesheet links evaluate style-src-elem ONLY, bypassing style-src.',
    });
  }

  const activeScript = getEffectiveDirectiveTokens(effectiveDirectives, ['script-src-elem', 'script-src', 'default-src']);
  const scriptSrcEff = getEffectiveDirectiveTokens(effectiveDirectives, ['script-src', 'default-src']);
  const checkedScriptDirs = new Set<string>();

  for (const [label, resolved] of [
    ['script execution', activeScript],
    ['script-src', scriptSrcEff],
  ] as const) {
    if (!resolved.directive || checkedScriptDirs.has(resolved.directive)) continue;
    checkedScriptDirs.add(resolved.directive);

    const hasUnsafeInline = resolved.tokens.some((t) => t.normalized === "'unsafe-inline'");
    const hasNonceOrHash = resolved.tokens.some((t) => t.kind === 'nonce' || t.kind === 'hash');
    const hasStrictDynamic = resolved.tokens.some((t) => t.normalized === "'strict-dynamic'");

    if (hasUnsafeInline && (hasNonceOrHash || hasStrictDynamic)) {
      findings.push({
        id: `unsafe-inline-ignored-${resolved.directive}`,
        severity: 'medium',
        directive: resolved.directive,
        title: `'unsafe-inline' in ${resolved.directive} is silently ignored`,
        detail: `Because ${resolved.directive} also includes a nonce, hash, or 'strict-dynamic', CSP2/3 browsers ignore 'unsafe-inline'. Inline scripts without a matching nonce/hash will be blocked.`,
        recommendation: "Remove 'unsafe-inline' if you intentionally rely on nonces/hashes (or drop nonces if legacy inline blocks are required).",
      });
    } else if (hasUnsafeInline) {
      findings.push({
        id: `script-unsafe-inline-${resolved.directive}`,
        severity: 'critical',
        directive: resolved.directive,
        title: `Active 'unsafe-inline' in ${resolved.directive}`,
        detail:
          label === 'script execution'
            ? `Allows arbitrary inline <script> blocks and event handlers in ${resolved.directive}, neutralizing CSP's primary XSS protection.`
            : `Allows inline event handlers (script-src-attr fallback) via ${resolved.directive}.`,
        recommendation: "Move inline scripts to external files or replace 'unsafe-inline' with a cryptographic 'nonce-...' or 'sha256-...' hash.",
      });
    }
  }

  if (scriptSrcEff.directive) {
    const tokens = scriptSrcEff.tokens;
    if (tokens.some((t) => t.normalized === "'unsafe-eval'")) {
      findings.push({
        id: 'script-unsafe-eval',
        severity: 'high',
        directive: scriptSrcEff.directive,
        title: `'unsafe-eval' enabled in ${scriptSrcEff.directive}`,
        detail: 'Allows dynamic string-to-code execution, widening the impact of DOM sinks.',
        recommendation: "Remove 'unsafe-eval' unless a legacy dependency strictly requires it.",
      });
    }
    if (tokens.some((t) => t.normalized === '*')) {
      findings.push({
        id: 'script-wildcard',
        severity: 'critical',
        directive: scriptSrcEff.directive,
        title: `Wildcard '*' in ${scriptSrcEff.directive}`,
        detail: 'Allows loading executable scripts from any HTTP/HTTPS origin on the internet.',
        recommendation: 'Restrict scripts to specific trusted hostnames or nonces.',
      });
    }
    if (tokens.some((t) => t.kind === 'scheme' && (t.normalized === 'data:' || t.normalized === 'http:'))) {
      findings.push({
        id: 'script-dangerous-scheme',
        severity: 'critical',
        directive: scriptSrcEff.directive,
        title: `Dangerous scheme in ${scriptSrcEff.directive}`,
        detail: 'Allowing data: or insecure http: in script sources permits attackers to execute arbitrary inline/MITM payloads.',
        recommendation: 'Remove data: and http: from script directives.',
      });
    }
  } else {
    findings.push({
      id: 'script-unrestricted',
      severity: 'critical',
      title: 'Scripts are completely unrestricted',
      detail: 'Neither script-src nor default-src is set, so any external or inline script can run.',
      recommendation: "Define default-src 'self' and script-src 'self'.",
    });
  }

  const objectEff = getEffectiveDirectiveTokens(effectiveDirectives, ['object-src', 'default-src']);
  const objectIsNone =
    objectEff.directive !== null &&
    objectEff.tokens.length === 1 &&
    objectEff.tokens[0].normalized === "'none'";
  if (!objectIsNone) {
    findings.push({
      id: 'object-src-not-none',
      severity: objectEff.directive ? 'medium' : 'high',
      directive: 'object-src',
      title: "object-src is not set to 'none'",
      detail: "Without object-src 'none', attackers may abuse legacy <object>/<embed> handlers or plugin endpoints on allowlisted origins.",
      recommendation: "Add object-src 'none'.",
    });
  }

  if (!effectiveDirectives['base-uri']) {
    findings.push({
      id: 'missing-base-uri',
      severity: 'high',
      directive: 'base-uri',
      title: 'Missing base-uri (does NOT inherit from default-src)',
      detail: 'Even with strict default-src/script-src, an HTML injection of <base href="https://evil.example/"> can hijack relative <script> paths.',
      recommendation: "Add base-uri 'self' (or base-uri 'none').",
    });
  }

  if (!effectiveDirectives['form-action']) {
    findings.push({
      id: 'missing-form-action',
      severity: 'medium',
      directive: 'form-action',
      title: 'Missing form-action (does NOT inherit from default-src)',
      detail: 'Without form-action, injected <form> markup can submit user inputs or CSRF tokens to an external attacker endpoint.',
      recommendation: "Add form-action 'self' (plus any explicit external checkout/auth endpoints).",
    });
  }

  if (!effectiveDirectives['frame-ancestors']) {
    findings.push({
      id: 'missing-frame-ancestors',
      severity: 'medium',
      directive: 'frame-ancestors',
      title: 'Missing frame-ancestors (does NOT inherit from default-src)',
      detail: 'Without frame-ancestors, other sites may embed your pages in an <iframe> for clickjacking unless X-Frame-Options is also set.',
      recommendation: "Add frame-ancestors 'none' (or frame-ancestors 'self').",
    });
  }

  if (effectiveDirectives['report-uri'] && !effectiveDirectives['report-to']) {
    findings.push({
      id: 'deprecated-report-uri',
      severity: 'info',
      directive: 'report-uri',
      title: 'report-uri is deprecated in CSP Level 3',
      detail: 'Modern browsers prefer report-to paired with a Reporting-Endpoints header, though keeping report-uri alongside report-to preserves compatibility.',
    });
  }

  if (findings.every((f) => f.severity === 'info' || f.severity === 'pass')) {
    findings.unshift({
      id: 'solid-baseline',
      severity: 'pass',
      title: 'Strong baseline CSP posture',
      detail: 'No critical XSS, unquoted-keyword, or non-inheriting directive gaps detected.',
    });
  }

  return findings;
}

function computePolicySecurityScore(
  effectiveDirectives: Record<string, ParsedDirective>,
  findings: AuditFinding[],
): number {
  if (!Object.keys(effectiveDirectives).length) return 0;
  let score = 100;
  for (const f of findings) {
    if (f.severity === 'critical') score -= 22;
    else if (f.severity === 'high') score -= 12;
    else if (f.severity === 'medium') score -= 6;
  }
  return Math.max(0, Math.min(100, score));
}

function getDefaultPortForScheme(scheme: string): string {
  const s = scheme.toLowerCase();
  if (s === 'http:' || s === 'ws:') return '80';
  if (s === 'https:' || s === 'wss:') return '443';
  return '';
}

interface ParsedUrlComponents {
  scheme: string;
  host: string;
  port: string;
  pathname: string;
}

function parseUrlSafe(raw: string, baseOrigin: string): ParsedUrlComponents | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    const schemeOnly = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed);
    const scheme = schemeOnly ? `${schemeOnly[1].toLowerCase()}:` : '';
    if (scheme === 'data:' || scheme === 'blob:' || scheme === 'filesystem:' || scheme === 'mediastream:' || scheme === 'javascript:' || scheme === 'about:') {
      return { scheme, host: '', port: '', pathname: '' };
    }
    try {
      const u = new URL(trimmed);
      return {
        scheme: u.protocol.toLowerCase(),
        host: u.hostname.toLowerCase(),
        port: u.port || getDefaultPortForScheme(u.protocol),
        pathname: u.pathname || '/',
      };
    } catch {
      return null;
    }
  }

  try {
    const u = new URL(trimmed, baseOrigin);
    return {
      scheme: u.protocol.toLowerCase(),
      host: u.hostname.toLowerCase(),
      port: u.port || getDefaultPortForScheme(u.protocol),
      pathname: u.pathname || '/',
    };
  } catch {
    return null;
  }
}

function schemesMatch(policyScheme: string, targetScheme: string): boolean {
  const p = policyScheme.toLowerCase();
  const t = targetScheme.toLowerCase();
  if (p === t) return true;
  if (p === 'http:' && t === 'https:') return true;
  if (p === 'ws:' && t === 'wss:') return true;
  return false;
}

function matchHostSource(
  sourceExpr: string,
  target: ParsedUrlComponents,
  docOrigin: ParsedUrlComponents,
): boolean {
  let remaining = sourceExpr.trim();
  let exprScheme: string | null = null;
  const schemeMatch = /^([a-z][a-z0-9+.-]*):\/\//i.exec(remaining);
  if (schemeMatch) {
    exprScheme = `${schemeMatch[1].toLowerCase()}:`;
    remaining = remaining.slice(schemeMatch[0].length);
  }

  const slashIdx = remaining.indexOf('/');
  const hostPortPart = slashIdx >= 0 ? remaining.slice(0, slashIdx) : remaining;
  const pathPart = slashIdx >= 0 ? remaining.slice(slashIdx) : '';

  let exprHost = hostPortPart;
  let exprPort: string | null = null;
  const colonIdx = hostPortPart.lastIndexOf(':');
  if (colonIdx > 0 && !hostPortPart.endsWith(']')) {
    exprHost = hostPortPart.slice(0, colonIdx);
    exprPort = hostPortPart.slice(colonIdx + 1);
  }

  const effectiveScheme = exprScheme ?? docOrigin.scheme;
  if (!schemesMatch(effectiveScheme, target.scheme)) {
    return false;
  }

  const lowerHost = exprHost.toLowerCase();
  if (lowerHost !== '*') {
    if (lowerHost.startsWith('*.')) {
      const suffix = lowerHost.slice(1); // ".example.com"
      if (!target.host.endsWith(suffix) || target.host.length <= suffix.length) {
        return false;
      }
    } else if (lowerHost !== target.host) {
      return false;
    }
  }

  if (exprPort !== null && exprPort !== '*') {
    if (exprPort !== target.port) return false;
  } else if (exprPort === null && exprScheme === null) {
    const defaultPortForExpr = getDefaultPortForScheme(effectiveScheme);
    if (target.port !== defaultPortForExpr && target.port !== docOrigin.port) {
      return false;
    }
  } else if (exprPort === null && exprScheme !== null) {
    const defaultForExprScheme = getDefaultPortForScheme(exprScheme);
    if (target.port !== defaultForExprScheme) return false;
  }

  if (pathPart) {
    if (pathPart.endsWith('/')) {
      if (!target.pathname.startsWith(pathPart)) return false;
    } else if (target.pathname !== pathPart) {
      return false;
    }
  }

  return true;
}

function matchUrlAgainstTokens(
  tokens: ParsedSourceToken[],
  targetUrl: string,
  docOriginUrl: string,
  kind: CspTestKind,
): { allowed: boolean; matchedToken: string | null; reason: string; traps: string[] } {
  const docOrigin = parseUrlSafe(docOriginUrl, 'https://app.example.com') ?? {
    scheme: 'https:',
    host: 'app.example.com',
    port: '443',
    pathname: '/',
  };
  const target = parseUrlSafe(targetUrl, `${docOrigin.scheme}//${docOrigin.host}:${docOrigin.port}`);
  if (!target) {
    return {
      allowed: false,
      matchedToken: null,
      reason: `Could not parse target URL "${targetUrl}".`,
      traps: [],
    };
  }

  const traps: string[] = [];
  if (tokens.length === 1 && tokens[0].normalized === "'none'") {
    return {
      allowed: false,
      matchedToken: "'none'",
      reason: "Blocked because the directive is explicitly set to 'none'.",
      traps,
    };
  }

  const hasStrictDynamic = tokens.some((t) => t.normalized === "'strict-dynamic'");
  const isScriptKind = kind === 'script-elem-external' || kind === 'worker';
  if (hasStrictDynamic && isScriptKind) {
    traps.push("'strict-dynamic' ignores host allowlists, 'self', and scheme sources for parser-inserted scripts unless a valid nonce/hash matches.");
  }

  for (const tok of tokens) {
    if (tok.kind === 'unquoted-keyword') {
      traps.push(`Unquoted "${tok.raw}" is treated as hostname "${tok.raw}", not '${tok.normalized}'.`);
    }

    if (tok.normalized === "'self'") {
      const sameHost = target.host === docOrigin.host;
      const samePort = target.port === docOrigin.port;
      const schemeOk =
        docOrigin.scheme === target.scheme ||
        (docOrigin.scheme === 'http:' && target.scheme === 'https:') ||
        (kind === 'connect' &&
          ((docOrigin.scheme === 'https:' && target.scheme === 'wss:') ||
            (docOrigin.scheme === 'http:' && (target.scheme === 'ws:' || target.scheme === 'wss:'))));
      if (sameHost && samePort && schemeOk && !(hasStrictDynamic && isScriptKind)) {
        return {
          allowed: true,
          matchedToken: "'self'",
          reason: `Matched 'self' (${docOrigin.scheme}//${docOrigin.host}).`,
          traps,
        };
      }
      continue;
    }

    if (tok.kind === 'wildcard') {
      const networkSchemes = new Set(['http:', 'https:', 'ws:', 'wss:']);
      if (networkSchemes.has(target.scheme) && !(hasStrictDynamic && isScriptKind)) {
        return {
          allowed: true,
          matchedToken: '*',
          reason: `Matched wildcard '*' (allows network scheme ${target.scheme}).`,
          traps,
        };
      }
      if (!networkSchemes.has(target.scheme)) {
        traps.push(`Wildcard '*' does NOT match ${target.scheme} URIs (you must allow ${target.scheme} explicitly).`);
      }
      continue;
    }

    if (tok.kind === 'scheme') {
      if (schemesMatch(tok.normalized, target.scheme) && !(hasStrictDynamic && isScriptKind)) {
        return {
          allowed: true,
          matchedToken: tok.raw,
          reason: `Matched scheme source ${tok.raw}.`,
          traps,
        };
      }
      continue;
    }

    if ((tok.kind === 'host' || tok.kind === 'unquoted-keyword') && !(hasStrictDynamic && isScriptKind)) {
      if (matchHostSource(tok.raw, target, docOrigin)) {
        return {
          allowed: true,
          matchedToken: tok.raw,
          reason: `Matched host source "${tok.raw}".`,
          traps,
        };
      }
      const bareHostMatch = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\*\.([^/:]+)/i.exec(tok.raw);
      if (bareHostMatch && bareHostMatch[1].toLowerCase() === target.host) {
        traps.push(
          `Wildcard "${tok.raw}" matches subdomains only and does NOT match the bare apex domain "${target.host}".`,
        );
      }
    }
  }

  return {
    allowed: false,
    matchedToken: null,
    reason: `No source expression matched "${targetUrl}" from document origin ${docOrigin.scheme}//${docOrigin.host}.`,
    traps,
  };
}

/**
 * Deterministically simulates how a CSP Level 3 browser evaluates a resource load, inline block, eval, or frame ancestor.
 */
export function evaluateCspRequest(
  parsed: ParsedCspResult,
  input: CspSimulationInput,
): CspSimulationResult {
  const spec = TEST_KIND_LABELS[input.kind];
  const fallbackChain = spec.chain;
  const resolved = getEffectiveDirectiveTokens(parsed.effectiveDirectives, fallbackChain);

  if (input.kind === 'frame-ancestors' && parsed.extracted.deliveryFormat === 'meta') {
    return {
      allowed: true,
      controllingDirective: null,
      fallbackChain,
      matchedToken: null,
      reason: 'Allowed (IGNORED): frame-ancestors is ignored inside HTML <meta> CSP tags.',
      trapsTriggered: ['Deliver CSP as an HTTP response header for frame-ancestors to take effect.'],
    };
  }

  if (!resolved.directive) {
    const nonFallbackNote =
      fallbackChain.length === 1 && parsed.effectiveDirectives['default-src']
        ? `${fallbackChain[0]} does NOT inherit from default-src.`
        : 'None of the directives in the fallback chain are set.';
    return {
      allowed: true,
      controllingDirective: null,
      fallbackChain,
      matchedToken: null,
      reason: `Allowed (unrestricted): ${nonFallbackNote}`,
      trapsTriggered: fallbackChain.length === 1 && parsed.effectiveDirectives['default-src'] ? [nonFallbackNote] : [],
    };
  }

  const tokens = resolved.tokens;
  const controllingDirective = resolved.directive;

  if (input.kind === 'eval-js') {
    const hasEval = tokens.some((t) => t.normalized === "'unsafe-eval'");
    return {
      allowed: hasEval,
      controllingDirective,
      fallbackChain,
      matchedToken: hasEval ? "'unsafe-eval'" : null,
      reason: hasEval
        ? `Allowed because ${controllingDirective} contains 'unsafe-eval'.`
        : `Blocked because ${controllingDirective} does not contain 'unsafe-eval'.`,
      trapsTriggered: [],
    };
  }

  if (input.kind === 'wasm-eval') {
    const wasmTok = tokens.find(
      (t) => t.normalized === "'wasm-unsafe-eval'" || t.normalized === "'unsafe-eval'",
    );
    return {
      allowed: Boolean(wasmTok),
      controllingDirective,
      fallbackChain,
      matchedToken: wasmTok ? wasmTok.normalized : null,
      reason: wasmTok
        ? `Allowed because ${controllingDirective} contains ${wasmTok.normalized}.`
        : `Blocked because ${controllingDirective} lacks 'wasm-unsafe-eval' or 'unsafe-eval'.`,
      trapsTriggered: [],
    };
  }

  if (
    input.kind === 'script-elem-inline' ||
    input.kind === 'script-attr' ||
    input.kind === 'style-elem-inline' ||
    input.kind === 'style-attr'
  ) {
    const traps: string[] = [];
    const providedNonce = (input.inlineNonce ?? '').trim();
    const providedHash = (input.inlineHash ?? '').trim();
    const isAttr = input.kind === 'script-attr' || input.kind === 'style-attr';

    const hasNonceOrHashInPolicy = tokens.some((t) => t.kind === 'nonce' || t.kind === 'hash');
    const hasStrictDynamic =
      (input.kind === 'script-elem-inline' || input.kind === 'script-attr') &&
      tokens.some((t) => t.normalized === "'strict-dynamic'");
    const hasUnsafeInline = tokens.some((t) => t.normalized === "'unsafe-inline'");
    const hasUnsafeHashes = tokens.some((t) => t.normalized === "'unsafe-hashes'");

    if (!isAttr && providedNonce) {
      const normalizedNonceToken = providedNonce.startsWith("'nonce-")
        ? providedNonce
        : `'nonce-${providedNonce.replace(/^nonce-/, '').replace(/^'|'$/g, '')}'`;
      const matched = tokens.find((t) => t.kind === 'nonce' && t.normalized === normalizedNonceToken);
      if (matched) {
        return {
          allowed: true,
          controllingDirective,
          fallbackChain,
          matchedToken: matched.normalized,
          reason: `Allowed via matching nonce ${matched.normalized} in ${controllingDirective}.`,
          trapsTriggered: traps,
        };
      }
    }

    if (providedHash) {
      const normalizedHashToken = providedHash.startsWith("'") ? providedHash : `'${providedHash}'`;
      const matched = tokens.find((t) => t.kind === 'hash' && t.normalized === normalizedHashToken);
      if (matched) {
        if (isAttr && !hasUnsafeHashes) {
          traps.push(`Inline attributes ignore hashes unless 'unsafe-hashes' is also present in ${controllingDirective}.`);
        } else {
          return {
            allowed: true,
            controllingDirective,
            fallbackChain,
            matchedToken: matched.normalized,
            reason: `Allowed via matching hash ${matched.normalized} in ${controllingDirective}.`,
            trapsTriggered: traps,
          };
        }
      }
    }

    if (hasUnsafeInline) {
      if (hasNonceOrHashInPolicy || hasStrictDynamic) {
        traps.push(
          `'unsafe-inline' is present in ${controllingDirective}, but CSP Level 2/3 ignores it whenever a nonce, hash, or 'strict-dynamic' is also present.`,
        );
        return {
          allowed: false,
          controllingDirective,
          fallbackChain,
          matchedToken: null,
          reason: `Blocked: 'unsafe-inline' is disabled by a nonce, hash, or 'strict-dynamic' in ${controllingDirective}.`,
          trapsTriggered: traps,
        };
      }
      return {
        allowed: true,
        controllingDirective,
        fallbackChain,
        matchedToken: "'unsafe-inline'",
        reason: `Allowed because ${controllingDirective} allows 'unsafe-inline' without nonces/hashes.`,
        trapsTriggered: traps,
      };
    }

    if (tokens.some((t) => t.kind === 'unquoted-keyword' && t.normalized === 'unsafe-inline')) {
      traps.push(`Unquoted unsafe-inline in ${controllingDirective} does NOT permit inline execution.`);
    }

    return {
      allowed: false,
      controllingDirective,
      fallbackChain,
      matchedToken: null,
      reason: `Blocked by ${controllingDirective}: inline execution requires a matching nonce/hash or 'unsafe-inline'.`,
      trapsTriggered: traps,
    };
  }

  const isElemWithNonceOrSri = input.kind === 'script-elem-external' || input.kind === 'style-elem-external';
  if (isElemWithNonceOrSri && input.inlineNonce?.trim()) {
    const cleanNonce = input.inlineNonce.trim();
    const normalizedNonceToken = cleanNonce.startsWith("'nonce-")
      ? cleanNonce
      : `'nonce-${cleanNonce.replace(/^nonce-/, '').replace(/^'|'$/g, '')}'`;
    const matched = tokens.find((t) => t.kind === 'nonce' && t.normalized === normalizedNonceToken);
    if (matched) {
      return {
        allowed: true,
        controllingDirective,
        fallbackChain,
        matchedToken: matched.normalized,
        reason: `Allowed via matching element nonce ${matched.normalized} in ${controllingDirective}.`,
        trapsTriggered: [],
      };
    }
  }

  if (isElemWithNonceOrSri && input.inlineHash?.trim()) {
    const cleanHash = input.inlineHash.trim();
    const normalizedHashToken = cleanHash.startsWith("'") ? cleanHash : `'${cleanHash}'`;
    const matched = tokens.find((t) => t.kind === 'hash' && t.normalized === normalizedHashToken);
    if (matched) {
      return {
        allowed: true,
        controllingDirective,
        fallbackChain,
        matchedToken: matched.normalized,
        reason: `Allowed via matching SRI hash ${matched.normalized} in ${controllingDirective}.`,
        trapsTriggered: [],
      };
    }
  }

  const urlMatch = matchUrlAgainstTokens(
    tokens,
    input.targetUrl ?? `${input.documentOrigin}/resource`,
    input.documentOrigin,
    input.kind,
  );

  return {
    allowed: urlMatch.allowed,
    controllingDirective,
    fallbackChain,
    matchedToken: urlMatch.matchedToken,
    reason: urlMatch.reason,
    trapsTriggered: urlMatch.traps,
  };
}

/**
 * Evaluates a standard 10-point browser scenario matrix for quick policy inspection.
 */
export function runDefaultScenarioMatrix(
  parsed: ParsedCspResult,
  documentOrigin = 'https://app.example.com',
): CspScenarioOutcome[] {
  const origin = documentOrigin.trim() || 'https://app.example.com';
  const scenarios: Array<{ id: string; label: string; targetSummary: string; input: CspSimulationInput }> = [
    {
      id: 'same-origin-script',
      label: 'Same-origin external script',
      targetSummary: `${origin}/assets/app.js`,
      input: { kind: 'script-elem-external', documentOrigin: origin, targetUrl: `${origin}/assets/app.js` },
    },
    {
      id: 'inline-script',
      label: 'Inline <script> (no nonce/hash)',
      targetSummary: 'inline <script> block',
      input: { kind: 'script-elem-inline', documentOrigin: origin },
    },
    {
      id: 'eval-probe',
      label: 'Dynamic code evaluation',
      targetSummary: "'unsafe-eval' check",
      input: { kind: 'eval-js', documentOrigin: origin },
    },
    {
      id: 'cdn-script',
      label: '3rd-party HTTPS script',
      targetSummary: 'https://cdn.example.net/widget.js',
      input: { kind: 'script-elem-external', documentOrigin: origin, targetUrl: 'https://cdn.example.net/widget.js' },
    },
    {
      id: 'same-origin-api',
      label: 'Same-origin API connection',
      targetSummary: `${origin}/api/v1/data`,
      input: { kind: 'connect', documentOrigin: origin, targetUrl: `${origin}/api/v1/data` },
    },
    {
      id: 'data-image',
      label: 'data: inline image URI',
      targetSummary: 'data:image/svg+xml,...',
      input: { kind: 'img', documentOrigin: origin, targetUrl: 'data:image/svg+xml;base64,PHN2Zz4=' },
    },
    {
      id: 'blob-worker',
      label: 'blob: Web Worker',
      targetSummary: 'blob:https://app.example.com/uuid',
      input: { kind: 'worker', documentOrigin: origin, targetUrl: `blob:${origin}/worker-1` },
    },
    {
      id: 'object-embed',
      label: 'Plugin <object> embed',
      targetSummary: `${origin}/legacy.swf`,
      input: { kind: 'object', documentOrigin: origin, targetUrl: `${origin}/legacy.swf` },
    },
    {
      id: 'form-exfil',
      label: 'External <form> submission',
      targetSummary: 'https://external.example.org/collect',
      input: { kind: 'form-action', documentOrigin: origin, targetUrl: 'https://external.example.org/collect' },
    },
    {
      id: 'clickjack-frame',
      label: 'Cross-site <iframe> embedding',
      targetSummary: 'https://evil.example.org (ancestor)',
      input: { kind: 'frame-ancestors', documentOrigin: origin, targetUrl: 'https://evil.example.org/' },
    },
  ];

  return scenarios.map((sc) => ({
    id: sc.id,
    label: sc.label,
    kind: sc.input.kind,
    targetSummary: sc.targetSummary,
    result: evaluateCspRequest(parsed, sc.input),
  }));
}

/**
 * Generates an auto-hardened version of the parsed CSP while preserving valid allowlisted origins.
 */
export function buildHardenedPolicy(parsed: ParsedCspResult): {
  policy: string;
  changes: string[];
} {
  const changes: string[] = [];
  const nextMap = new Map<string, string[]>();

  for (const dir of parsed.directives) {
    if (dir.isDuplicate) {
      changes.push(`Removed duplicate "${dir.name}" directive.`);
      continue;
    }
    const targetName = DIRECTIVE_TYPO_MAP[dir.name] ?? dir.name;
    if (targetName !== dir.name) {
      changes.push(`Fixed typo directive "${dir.name}" -> "${targetName}".`);
    }
    if (nextMap.has(targetName)) continue;

    const cleanedTokens: string[] = [];
    for (const tok of dir.tokens) {
      if (tok.kind === 'unquoted-keyword') {
        const quoted = `'${tok.normalized}'`;
        cleanedTokens.push(quoted);
        changes.push(`Quoted keyword "${tok.raw}" -> ${quoted} in ${targetName}.`);
        continue;
      }
      if (targetName === 'script-src' || targetName === 'script-src-elem') {
        if (tok.normalized === 'data:' || tok.normalized === 'http:') {
          changes.push(`Removed dangerous scheme "${tok.raw}" from ${targetName}.`);
          continue;
        }
      }
      cleanedTokens.push(tok.raw);
    }
    nextMap.set(targetName, cleanedTokens);
  }

  if (!nextMap.has('default-src')) {
    nextMap.set('default-src', ["'self'"]);
    changes.push("Added baseline default-src 'self'.");
  }
  if (!nextMap.has('object-src') || nextMap.get('object-src')?.join(' ') !== "'none'") {
    if (!nextMap.has('object-src')) {
      nextMap.set('object-src', ["'none'"]);
      changes.push("Added object-src 'none' to block legacy plugin execution.");
    }
  }
  if (!nextMap.has('base-uri')) {
    nextMap.set('base-uri', ["'self'"]);
    changes.push("Added base-uri 'self' to block <base> tag hijacking.");
  }
  if (!nextMap.has('form-action')) {
    nextMap.set('form-action', ["'self'"]);
    changes.push("Added form-action 'self' to restrict form targets.");
  }
  if (!nextMap.has('frame-ancestors')) {
    nextMap.set('frame-ancestors', ["'none'"]);
    changes.push("Added frame-ancestors 'none' to block clickjacking.");
  }

  const orderedParts: string[] = [];
  for (const [name, tokens] of nextMap.entries()) {
    orderedParts.push(tokens.length > 0 ? `${name} ${tokens.join(' ')}` : name);
  }

  return {
    policy: orderedParts.join('; '),
    changes: changes.length > 0 ? changes : ['Policy already satisfies baseline structural hardening rules.'],
  };
}

/**
 * Formats a normalized CSP string into deployable config snippets for popular static & proxy hosts.
 */
export function buildExportSnippets(policy: string): CspExportOutput[] {
  const clean = policy.trim();
  const escaped = clean.replace(/"/g, '\\"');
  const metaParts: string[] = [];
  const metaRemoved: string[] = [];

  for (const seg of clean.split(';').map((s) => s.trim()).filter(Boolean)) {
    const dirName = seg.split(/\s+/)[0]?.toLowerCase() ?? '';
    if (dirName === 'frame-ancestors' || dirName === 'report-uri' || dirName === 'sandbox') {
      metaRemoved.push(dirName);
    } else {
      metaParts.push(seg);
    }
  }

  const metaPolicy = metaParts.join('; ').replace(/"/g, '&quot;');

  return [
    {
      format: 'header',
      label: 'Raw HTTP Header',
      snippet: `Content-Security-Policy: ${clean}`,
      warnings: [],
    },
    {
      format: 'cloudflare-headers',
      label: 'Cloudflare Pages / Netlify (_headers)',
      snippet: `/*\n  Content-Security-Policy: ${clean}`,
      warnings: [],
    },
    {
      format: 'nginx',
      label: 'Nginx (add_header)',
      snippet: `add_header Content-Security-Policy "${escaped}" always;`,
      warnings: [],
    },
    {
      format: 'caddy',
      label: 'Caddyfile',
      snippet: `header Content-Security-Policy "${escaped}"`,
      warnings: [],
    },
    {
      format: 'vercel-json',
      label: 'vercel.json',
      snippet: JSON.stringify(
        {
          headers: [
            {
              source: '/(.*)',
              headers: [{ key: 'Content-Security-Policy', value: clean }],
            },
          ],
        },
        null,
        2,
      ),
      warnings: [],
    },
    {
      format: 'meta-tag',
      label: 'HTML <meta> fallback',
      snippet: `<meta http-equiv="Content-Security-Policy" content="${metaPolicy}" />`,
      warnings:
        metaRemoved.length > 0
          ? [`Removed ${metaRemoved.join(', ')} because HTML <meta> tags do not support those directives.`]
          : [],
    },
  ];
}

/**
 * Computes a base64-encoded CSP cryptographic hash (`'sha256-...'`) using Web Crypto API.
 */
export async function computeCspHash(
  snippet: string,
  algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256',
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const encoded = new TextEncoder().encode(snippet);
  const digest = await subtle.digest(algorithm, encoded);
  const bytes = new Uint8Array(digest);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  const prefix = algorithm.toLowerCase().replace('-', '');
  return `'${prefix}-${base64}'`;
}
