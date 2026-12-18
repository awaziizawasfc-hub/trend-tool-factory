import { describe, expect, it } from 'vitest';
import {
  buildExportSnippets,
  buildHardenedPolicy,
  computeCspHash,
  evaluateCspRequest,
  extractCspFromInput,
  parseCspPolicy,
  runDefaultScenarioMatrix,
} from './csp-engine';
import { DEFAULT_POLICY_INPUT, PRESET_SAMPLES } from './samples';

describe('csp-policy-debugger pure CSP Level 3 engine', () => {
  it('extracts CSP from HTTP headers, _headers, Nginx, Caddy, Vercel JSON, and HTML meta tags', () => {
    const cf = extractCspFromInput("/*\n  Content-Security-Policy: default-src 'self'; object-src 'none'");
    expect(cf.deliveryFormat).toBe('header');
    expect(cf.detectedWrapper).toContain('_headers');
    expect(cf.normalizedPolicy).toBe("default-src 'self'; object-src 'none'");

    const nginx = extractCspFromInput(
      `add_header Content-Security-Policy-Report-Only "default-src 'self'; script-src 'self'" always;`,
    );
    expect(nginx.deliveryFormat).toBe('report-only');
    expect(nginx.normalizedPolicy).toBe("default-src 'self'; script-src 'self'");

    const caddy = extractCspFromInput(`header Content-Security-Policy "default-src 'self'; base-uri 'self'"`);
    expect(caddy.deliveryFormat).toBe('server-config');
    expect(caddy.normalizedPolicy).toBe("default-src 'self'; base-uri 'self'");

    const meta = extractCspFromInput(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; frame-ancestors 'none'">`,
    );
    expect(meta.deliveryFormat).toBe('meta');
    expect(meta.normalizedPolicy).toBe("default-src 'self'; frame-ancestors 'none'");
  });

  it('catches duplicate directives, missing semicolons, unquoted keywords, and meta-ignored directives', () => {
    const broken = parseCspPolicy(
      "default-src self; script-src 'self' img-src 'self' data:; script-src *; scripts-src 'self'",
    );
    expect(broken.duplicateDirectives).toEqual(['script-src']);
    expect(broken.unknownDirectives).toEqual(['scripts-src']);

    const ids = broken.findings.map((f) => f.id);
    expect(ids).toContain('duplicate-script-src');
    expect(ids).toContain('unknown-scripts-src');
    expect(ids.some((id) => id.startsWith('missing-semicolon-script-src-img-src'))).toBe(true);
    expect(ids.some((id) => id.startsWith('token-warn-default-src-self'))).toBe(true);

    const meta = parseCspPolicy(PRESET_SAMPLES[4].policyInput);
    expect(meta.findings.some((f) => f.id === 'meta-ignored-directives')).toBe(true);
  });

  it("simulates CSP3 fallback chains, 'unsafe-inline' disabled by nonce, and non-inheriting directives", () => {
    const trapParsed = parseCspPolicy(PRESET_SAMPLES[0].policyInput);

    // Inline script without nonce must be BLOCKED even though 'unsafe-inline' is present!
    const inlineNoNonce = evaluateCspRequest(trapParsed, {
      kind: 'script-elem-inline',
      documentOrigin: 'https://app.example.com',
      inlineNonce: '',
    });
    expect(inlineNoNonce.allowed).toBe(false);
    expect(inlineNoNonce.controllingDirective).toBe('script-src-elem');
    expect(inlineNoNonce.trapsTriggered.length).toBeGreaterThan(0);

    // Inline script WITH matching nonce must be ALLOWED!
    const inlineWithNonce = evaluateCspRequest(trapParsed, {
      kind: 'script-elem-inline',
      documentOrigin: 'https://app.example.com',
      inlineNonce: 'rAnd0mN0nce99',
    });
    expect(inlineWithNonce.allowed).toBe(true);
    expect(inlineWithNonce.matchedToken).toBe("'nonce-rAnd0mN0nce99'");

    // External script on cdn.example.net was added only to script-src, NOT script-src-elem!
    const shadowedCdn = evaluateCspRequest(trapParsed, {
      kind: 'script-elem-external',
      documentOrigin: 'https://app.example.com',
      targetUrl: 'https://cdn.example.net/analytics.js',
    });
    expect(shadowedCdn.allowed).toBe(false);
    expect(shadowedCdn.controllingDirective).toBe('script-src-elem');

    // base-uri does NOT inherit from default-src!
    const baseCheck = evaluateCspRequest(trapParsed, {
      kind: 'base-uri',
      documentOrigin: 'https://app.example.com',
      targetUrl: 'https://evil.example.org/',
    });
    expect(baseCheck.allowed).toBe(true);
    expect(baseCheck.controllingDirective).toBeNull();
  });

  it('handles wildcard subdomain vs bare apex domain and * vs data: URI rules accurately', () => {
    const parsed = parseCspPolicy("default-src 'self'; script-src https://*.cdn.example.net; img-src *");

    const sub = evaluateCspRequest(parsed, {
      kind: 'script-elem-external',
      documentOrigin: 'https://app.example.com',
      targetUrl: 'https://static.cdn.example.net/a.js',
    });
    expect(sub.allowed).toBe(true);

    const apex = evaluateCspRequest(parsed, {
      kind: 'script-elem-external',
      documentOrigin: 'https://app.example.com',
      targetUrl: 'https://cdn.example.net/a.js',
    });
    expect(apex.allowed).toBe(false);
    expect(apex.trapsTriggered.some((t) => /bare apex domain/i.test(t))).toBe(true);

    const dataImg = evaluateCspRequest(parsed, {
      kind: 'img',
      documentOrigin: 'https://app.example.com',
      targetUrl: 'data:image/png;base64,AAAA',
    });
    expect(dataImg.allowed).toBe(false);
    expect(dataImg.trapsTriggered.some((t) => /does NOT match data:/i.test(t))).toBe(true);
  });

  it('runs the 10-scenario matrix, builds hardened policies, formats exports, and computes SHA-256 CSP hashes', async () => {
    const parsed = parseCspPolicy(DEFAULT_POLICY_INPUT);
    const matrix = runDefaultScenarioMatrix(parsed, 'https://app.example.com');
    expect(matrix).toHaveLength(10);

    const hardened = buildHardenedPolicy(parseCspPolicy("default-src self; script-src 'self' data:; script-src *"));
    expect(hardened.policy).toContain("default-src 'self'");
    expect(hardened.policy).toContain("object-src 'none'");
    expect(hardened.policy).toContain("base-uri 'self'");
    expect(hardened.policy).toContain("frame-ancestors 'none'");
    expect(hardened.policy).not.toContain('data:');

    const exports = buildExportSnippets(hardened.policy);
    const metaExport = exports.find((e) => e.format === 'meta-tag');
    expect(metaExport?.snippet).not.toContain('frame-ancestors');
    expect(metaExport?.warnings.length).toBeGreaterThan(0);

    const sha256 = await computeCspHash("console.log('csp-test');", 'SHA-256');
    expect(sha256).toMatch(/^'sha256-[A-Za-z0-9+/=]+'$/);
  });
});
