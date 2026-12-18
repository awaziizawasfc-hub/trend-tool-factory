import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Play, Share2 } from 'lucide-react';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import {
  buildExportSnippets,
  buildHardenedPolicy,
  computeCspHash,
  evaluateCspRequest,
  parseCspPolicy,
  runDefaultScenarioMatrix,
  TEST_KIND_LABELS,
  type AuditFinding,
  type CspTestKind,
  type ExportTargetFormat,
} from './csp-engine';
import { DEFAULT_POLICY_INPUT, PRESET_SAMPLES, type CspPresetSample } from './samples';

interface PersistedState {
  policy?: string;
  origin?: string;
  kind?: CspTestKind;
  targetUrl?: string;
  nonce?: string;
}

const DEFAULT_ORIGIN = 'https://app.example.com';
const DEFAULT_TEST_KIND: CspTestKind = 'script-elem-inline';
const DEFAULT_TARGET_URL = 'https://cdn.example.net/widget.js';

const CARD_CLS = 'rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-5 sm:p-6';
const FIELD_CLS =
  'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] ui-transition focus:border-[var(--color-accent)]';
const LABEL_CLS = 'mb-1.5 block text-sm font-medium text-[var(--color-card-foreground)]';
const SEC_BTN_CLS =
  'inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm font-medium text-[var(--color-foreground)] ui-transition hover:bg-[var(--color-muted)]';

function decodeHashState(): PersistedState | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash.startsWith('#s=')) return null;
  const encoded = hash.slice(3);
  if (!encoded) return null;

  try {
    const raw = decompressFromEncodedURIComponent(encoded);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;
    const kind =
      typeof rec.kind === 'string' && rec.kind in TEST_KIND_LABELS
        ? (rec.kind as CspTestKind)
        : undefined;
    return {
      policy: typeof rec.policy === 'string' ? rec.policy : undefined,
      origin: typeof rec.origin === 'string' ? rec.origin : undefined,
      kind,
      targetUrl: typeof rec.targetUrl === 'string' ? rec.targetUrl : undefined,
      nonce: typeof rec.nonce === 'string' ? rec.nonce : undefined,
    };
  } catch {
    return null;
  }
}

function encodeShareUrl(state: PersistedState): string {
  const payload = compressToEncodedURIComponent(JSON.stringify(state));
  if (typeof window === 'undefined') return `#s=${payload}`;
  return `${window.location.origin}${window.location.pathname}#s=${payload}`;
}

function severityStyles(severity: AuditFinding['severity']): {
  badge: string;
  border: string;
  label: string;
} {
  switch (severity) {
    case 'critical':
      return {
        badge: 'border-red-400/60 bg-red-950/70 text-red-200',
        border: 'border-red-500/40',
        label: 'CRITICAL',
      };
    case 'high':
      return {
        badge: 'border-orange-400/60 bg-orange-950/70 text-orange-200',
        border: 'border-orange-500/40',
        label: 'HIGH',
      };
    case 'medium':
      return {
        badge: 'border-amber-300/60 bg-amber-950/70 text-amber-200',
        border: 'border-amber-400/40',
        label: 'MEDIUM',
      };
    case 'info':
      return {
        badge: 'border-sky-400/60 bg-sky-950/70 text-sky-200',
        border: 'border-sky-500/40',
        label: 'INFO',
      };
    case 'pass':
      return {
        badge: 'border-emerald-400/60 bg-emerald-950/70 text-emerald-200',
        border: 'border-emerald-500/40',
        label: 'PASS',
      };
  }
}

function gradeBadgeStyles(grade: 'A' | 'B' | 'C' | 'D' | 'F'): string {
  if (grade === 'A' || grade === 'B') {
    return 'border-emerald-400/60 bg-emerald-950/70 text-emerald-200';
  }
  if (grade === 'C') {
    return 'border-amber-300/60 bg-amber-950/70 text-amber-200';
  }
  return 'border-red-400/60 bg-red-950/70 text-red-200';
}

export default function CspPolicyDebugger() {
  const [policyInput, setPolicyInput] = useState(DEFAULT_POLICY_INPUT);
  const [documentOrigin, setDocumentOrigin] = useState(DEFAULT_ORIGIN);
  const [simKind, setSimKind] = useState<CspTestKind>(DEFAULT_TEST_KIND);
  const [simTargetUrl, setSimTargetUrl] = useState(DEFAULT_TARGET_URL);
  const [simNonce, setSimNonce] = useState('');
  const [simHash, setSimHash] = useState('');
  const [sampleIndex, setSampleIndex] = useState(0);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'hash-only'>('idle');

  const [exportFormat, setExportFormat] = useState<ExportTargetFormat>('cloudflare-headers');
  const [useHardenedExport, setUseHardenedExport] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [inlineSnippet, setInlineSnippet] = useState("console.log('csp-ready');");
  const [hashAlgo, setHashAlgo] = useState<'SHA-256' | 'SHA-384' | 'SHA-512'>('SHA-256');
  const [computedHash, setComputedHash] = useState('');
  const [hashError, setHashError] = useState<string | null>(null);

  useEffect(() => {
    const restored = decodeHashState();
    if (!restored) return;
    if (restored.policy !== undefined) setPolicyInput(restored.policy);
    if (restored.origin) setDocumentOrigin(restored.origin);
    if (restored.kind) setSimKind(restored.kind);
    if (restored.targetUrl !== undefined) setSimTargetUrl(restored.targetUrl);
    if (restored.nonce !== undefined) setSimNonce(restored.nonce);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const payload = compressToEncodedURIComponent(
      JSON.stringify({
        policy: policyInput,
        origin: documentOrigin,
        kind: simKind,
        targetUrl: simTargetUrl,
        nonce: simNonce,
      }),
    );
    window.history.replaceState(null, '', `#s=${payload}`);
  }, [policyInput, documentOrigin, simKind, simTargetUrl, simNonce]);

  useEffect(() => {
    let cancelled = false;
    computeCspHash(inlineSnippet, hashAlgo)
      .then((digest) => {
        if (!cancelled) {
          setComputedHash(digest);
          setHashError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setComputedHash('');
          setHashError(err instanceof Error ? err.message : 'Unable to compute CSP hash.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [inlineSnippet, hashAlgo]);

  const parsed = useMemo(() => parseCspPolicy(policyInput), [policyInput]);

  const simResult = useMemo(
    () =>
      evaluateCspRequest(parsed, {
        kind: simKind,
        documentOrigin,
        targetUrl: simTargetUrl,
        inlineNonce: simNonce,
        inlineHash: simHash,
      }),
    [parsed, simKind, documentOrigin, simTargetUrl, simNonce, simHash],
  );

  const scenarioMatrix = useMemo(
    () => runDefaultScenarioMatrix(parsed, documentOrigin),
    [parsed, documentOrigin],
  );

  const hardened = useMemo(() => buildHardenedPolicy(parsed), [parsed]);

  const activeExportPolicy = useHardenedExport
    ? hardened.policy
    : parsed.extracted.normalizedPolicy || hardened.policy;

  const exportOutputs = useMemo(
    () => buildExportSnippets(activeExportPolicy),
    [activeExportPolicy],
  );

  const activeExport =
    exportOutputs.find((o) => o.format === exportFormat) ?? exportOutputs[0];

  const applyPreset = (preset: CspPresetSample) => {
    setPolicyInput(preset.policyInput);
    setDocumentOrigin(preset.documentOrigin);
    setSimKind(preset.suggestedTest.kind);
    setSimTargetUrl(preset.suggestedTest.targetUrl);
    setSimNonce(preset.suggestedTest.inlineNonce ?? '');
    setSimHash('');
    setShareStatus('idle');
  };

  const handleCycleSample = () => {
    const preset = PRESET_SAMPLES[sampleIndex % PRESET_SAMPLES.length];
    applyPreset(preset);
    setSampleIndex((prev) => (prev + 1) % PRESET_SAMPLES.length);
  };

  const handleShareUrl = async () => {
    const url = encodeShareUrl({
      policy: policyInput,
      origin: documentOrigin,
      kind: simKind,
      targetUrl: simTargetUrl,
      nonce: simNonce,
    });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareStatus('copied');
      } else {
        setShareStatus('hash-only');
      }
    } catch {
      setShareStatus('hash-only');
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
      }
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const simSpec = TEST_KIND_LABELS[simKind];

  return (
    <div className="space-y-6">
      <section aria-label="Policy input and presets" className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
              Content-Security-Policy Input
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
              Paste a raw policy, HTTP header, <code className="text-[var(--color-foreground)]">_headers</code>, Nginx/Caddy directive, or HTML <code className="text-[var(--color-foreground)]">&lt;meta&gt;</code> tag.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="sample-btn"
              onClick={handleCycleSample}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-2 text-sm font-semibold text-[var(--color-on-accent)] ui-transition hover:bg-[var(--color-accent-hover)]"
            >
              <Play aria-hidden="true" className="h-4 w-4" />
              <span>Load sample policy</span>
            </button>

            <button type="button" onClick={handleShareUrl} className={SEC_BTN_CLS}>
              {shareStatus === 'copied' ? (
                <>
                  <Check aria-hidden="true" className="h-4 w-4 text-[var(--color-accent)]" />
                  <span>Link copied</span>
                </>
              ) : (
                <>
                  <Share2 aria-hidden="true" className="h-4 w-4" />
                  <span>Copy share link</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-4">
          <div className="min-w-0 lg:col-span-3">
            <label htmlFor="csp-policy-textarea" className={LABEL_CLS}>
              CSP Header or Config Snippet
            </label>
            <textarea
              id="csp-policy-textarea"
              rows={4}
              value={policyInput}
              onChange={(e) => {
                setPolicyInput(e.target.value);
                setShareStatus('idle');
              }}
              spellCheck={false}
              placeholder="default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
              className={`font-mono-data ${FIELD_CLS}`}
            />
          </div>

          <div className="min-w-0">
            <label htmlFor="csp-doc-origin" className={LABEL_CLS}>
              Document origin (for &apos;self&apos;)
            </label>
            <input
              id="csp-doc-origin"
              type="text"
              value={documentOrigin}
              onChange={(e) => {
                setDocumentOrigin(e.target.value);
                setShareStatus('idle');
              }}
              spellCheck={false}
              placeholder="https://app.example.com"
              className={`font-mono-data ${FIELD_CLS}`}
            />

            <div className="mt-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3 text-xs">
              <div className="text-[var(--color-muted-foreground)]">Detected delivery format</div>
              <div className="font-mono-data mt-1 font-semibold text-[var(--color-accent)]">
                {parsed.extracted.detectedWrapper}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="CSP trap presets">
          <span className="text-xs font-medium text-[var(--color-muted-foreground)]">Presets:</span>
          {PRESET_SAMPLES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-2.5 py-1 text-xs text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {parsed.extracted.notes.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-sky-200">
            {parsed.extracted.notes.map((note, idx) => (
              <li key={`${idx}-${note.slice(0, 12)}`}>{note}</li>
            ))}
          </ul>
        )}

        {shareStatus === 'hash-only' && (
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]" role="status">
            URL hash updated with compressed policy state. Copy the browser address bar URL to share.
          </p>
        )}
      </section>

      <div data-testid="tool-output" aria-live="polite" className="space-y-6">
        <section aria-label="CSP security audit summary" className={CARD_CLS}>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-4">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
                Policy Audit &amp; Footgun Diagnostics
              </h2>
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {Object.keys(parsed.effectiveDirectives).length} active directive
                {Object.keys(parsed.effectiveDirectives).length === 1 ? '' : 's'}
                {parsed.duplicateDirectives.length > 0
                  ? ` · ${parsed.duplicateDirectives.length} duplicate ignored`
                  : ''}
                {parsed.unknownDirectives.length > 0
                  ? ` · ${parsed.unknownDirectives.length} unknown`
                  : ''}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <span className={`font-mono-data rounded-md border px-3 py-1 text-sm font-bold ${gradeBadgeStyles(parsed.grade)}`}>
                Grade {parsed.grade}
              </span>
              <span className="font-mono-data rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-3 py-1 text-sm font-semibold text-[var(--color-foreground)]">
                {parsed.securityScore} / 100
              </span>
            </div>
          </div>

          <ul className="mt-4 space-y-3">
            {parsed.findings.map((finding) => {
              const st = severityStyles(finding.severity);
              return (
                <li key={finding.id} className={`rounded-md border ${st.border} bg-[var(--color-background)] p-3.5`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-mono-data rounded border px-2 py-0.5 text-xs font-semibold ${st.badge}`}>
                      {st.label}
                    </span>
                    {finding.directive && (
                      <code className="font-mono-data rounded bg-[var(--color-muted)] px-2 py-0.5 text-xs text-[var(--color-foreground)]">
                        {finding.directive}
                      </code>
                    )}
                    <h3 className="text-sm font-semibold text-[var(--color-foreground)]">{finding.title}</h3>
                  </div>
                  <p className="mt-1.5 text-sm text-[var(--color-muted-foreground)]">{finding.detail}</p>
                  {finding.recommendation && (
                    <p className="mt-1.5 text-xs text-[var(--color-accent)]">Fix: {finding.recommendation}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label="Interactive CSP request simulator" className={CARD_CLS}>
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
              Browser Request &amp; Execution Simulator
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
              Test any script, inline block, network call, or frame ancestor against W3C CSP Level 3 fallback chains.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0 lg:col-span-2">
              <label htmlFor="sim-kind-select" className={LABEL_CLS}>
                Resource / Execution Type
              </label>
              <select
                id="sim-kind-select"
                value={simKind}
                onChange={(e) => setSimKind(e.target.value as CspTestKind)}
                className={FIELD_CLS}
              >
                {(Object.keys(TEST_KIND_LABELS) as CspTestKind[]).map((key) => (
                  <option key={key} value={key}>
                    {TEST_KIND_LABELS[key].label}
                  </option>
                ))}
              </select>
            </div>

            {simSpec.needsUrl && (
              <div className="min-w-0 lg:col-span-2">
                <label htmlFor="sim-target-url" className={LABEL_CLS}>
                  Target URL / Ancestor Origin
                </label>
                <input
                  id="sim-target-url"
                  type="text"
                  value={simTargetUrl}
                  onChange={(e) => setSimTargetUrl(e.target.value)}
                  spellCheck={false}
                  placeholder="https://cdn.example.net/widget.js"
                  className={`font-mono-data ${FIELD_CLS}`}
                />
              </div>
            )}

            {(simSpec.supportsInline || simKind === 'script-elem-external' || simKind === 'style-elem-external') && (
              <>
                <div className="min-w-0">
                  <label htmlFor="sim-nonce-input" className={LABEL_CLS}>
                    Element nonce (optional)
                  </label>
                  <input
                    id="sim-nonce-input"
                    type="text"
                    value={simNonce}
                    onChange={(e) => setSimNonce(e.target.value)}
                    spellCheck={false}
                    placeholder="rAnd0mN0nce99"
                    className={`font-mono-data ${FIELD_CLS}`}
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="sim-hash-input" className={LABEL_CLS}>
                    Inline / SRI hash (optional)
                  </label>
                  <input
                    id="sim-hash-input"
                    type="text"
                    value={simHash}
                    onChange={(e) => setSimHash(e.target.value)}
                    spellCheck={false}
                    placeholder="'sha256-...'"
                    className={`font-mono-data ${FIELD_CLS}`}
                  />
                </div>
              </>
            )}
          </div>

          <div
            className={`mt-4 rounded-md border p-4 ${
              simResult.allowed ? 'border-emerald-500/50 bg-emerald-950/30' : 'border-red-500/50 bg-red-950/30'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono-data rounded border px-2.5 py-0.5 text-xs font-bold ${
                    simResult.allowed
                      ? 'border-emerald-400/60 bg-emerald-950/80 text-emerald-200'
                      : 'border-red-400/60 bg-red-950/80 text-red-200'
                  }`}
                >
                  {simResult.allowed ? 'ALLOWED' : 'BLOCKED'}
                </span>
                <span className="text-sm font-semibold text-[var(--color-foreground)]">{simSpec.label}</span>
              </div>

              <div className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
                Chain: {simResult.fallbackChain.join(' -> ')}
              </div>
            </div>

            <p className="mt-2 text-sm text-[var(--color-foreground)]">{simResult.reason}</p>

            <div className="mt-2 flex flex-wrap gap-3 text-xs text-[var(--color-muted-foreground)]">
              <span>
                Controlling directive:{' '}
                <code className="font-mono-data text-[var(--color-accent)]">
                  {simResult.controllingDirective ?? 'none (unrestricted)'}
                </code>
              </span>
              {simResult.matchedToken && (
                <span>
                  Matched token:{' '}
                  <code className="font-mono-data text-[var(--color-foreground)]">{simResult.matchedToken}</code>
                </span>
              )}
            </div>

            {simResult.trapsTriggered.length > 0 && (
              <ul className="mt-2.5 space-y-1 border-t border-[var(--color-border-subtle)] pt-2 text-xs text-amber-200">
                {simResult.trapsTriggered.map((trap, i) => (
                  <li key={`${i}-${trap.slice(0, 12)}`} className="flex items-start gap-1.5">
                    <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{trap}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-6">
            <h3 className="mb-3 text-sm font-semibold text-[var(--color-card-foreground)]">
              10-Scenario Quick Regression Matrix ({documentOrigin})
            </h3>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {scenarioMatrix.map((item) => (
                <div
                  key={item.id}
                  className="flex min-w-0 items-start justify-between gap-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--color-foreground)]">{item.label}</div>
                    <div className="font-mono-data mt-0.5 break-all text-[var(--color-muted-foreground)]">
                      {item.targetSummary}
                    </div>
                    <div className="mt-1 text-[var(--color-muted-foreground)]">
                      Via{' '}
                      <code className="font-mono-data text-[var(--color-foreground)]">
                        {item.result.controllingDirective ?? 'unrestricted'}
                      </code>
                    </div>
                  </div>
                  <span
                    className={`font-mono-data shrink-0 rounded border px-2 py-0.5 font-semibold ${
                      item.result.allowed
                        ? 'border-emerald-400/60 bg-emerald-950/70 text-emerald-200'
                        : 'border-red-400/60 bg-red-950/70 text-red-200'
                    }`}
                  >
                    {item.result.allowed ? 'ALLOW' : 'BLOCK'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-label="Parsed directive breakdown" className={CARD_CLS}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">Parsed Directive Breakdown</h2>
            <span className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
              {parsed.directives.length} directive{parsed.directives.length === 1 ? '' : 's'} parsed
            </span>
          </div>

          {parsed.directives.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">No directives to inspect yet.</p>
          ) : (
            <>
              <ol className="space-y-2.5 sm:hidden" aria-label="Parsed directives list">
                {parsed.directives.map((dir, idx) => (
                  <li
                    key={`${dir.name}-${idx}`}
                    className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <code className="font-mono-data text-sm font-semibold text-[var(--color-accent)]">{dir.name}</code>
                      <span className="rounded bg-[var(--color-muted)] px-2 py-0.5 text-[var(--color-foreground)]">
                        {dir.isDuplicate ? 'duplicate (ignored)' : dir.known ? dir.category : 'unknown'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {dir.tokens.length === 0 ? (
                        <span className="text-[var(--color-muted-foreground)]">(valueless directive)</span>
                      ) : (
                        dir.tokens.map((tok, tIdx) => (
                          <code
                            key={`${tIdx}-${tok.raw}`}
                            className={`font-mono-data break-all rounded border px-1.5 py-0.5 ${
                              tok.kind === 'unquoted-keyword' || tok.kind === 'invalid'
                                ? 'border-red-400/60 bg-red-950/60 text-red-200'
                                : 'border-[var(--color-border-subtle)] bg-[var(--color-card)] text-[var(--color-foreground)]'
                            }`}
                          >
                            {tok.raw}
                          </code>
                        ))
                      )}
                    </div>
                  </li>
                ))}
              </ol>

              <div className="hidden w-full min-w-0 overflow-x-auto rounded-md border border-[var(--color-border-subtle)] sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-background)] text-xs text-[var(--color-muted-foreground)]">
                      <th scope="col" className="px-3 py-2.5 font-medium">Directive</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Source Expressions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-subtle)]">
                    {parsed.directives.map((dir, idx) => (
                      <tr key={`${dir.name}-${idx}`} className="bg-[var(--color-card)] ui-transition hover:bg-[var(--color-muted)]">
                        <td className="font-mono-data px-3 py-2.5 align-top font-semibold text-[var(--color-accent)]">
                          {dir.name}
                        </td>
                        <td className="px-3 py-2.5 align-top text-xs">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 font-medium ${
                              dir.isDuplicate
                                ? 'border-amber-300/60 bg-amber-950/70 text-amber-200'
                                : dir.known
                                  ? 'border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-foreground)]'
                                  : 'border-red-400/60 bg-red-950/70 text-red-200'
                            }`}
                          >
                            {dir.isDuplicate ? 'duplicate (ignored)' : dir.known ? dir.category : 'unknown'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <div className="flex flex-wrap gap-1.5">
                            {dir.tokens.length === 0 ? (
                              <span className="text-xs text-[var(--color-muted-foreground)]">(valueless flag)</span>
                            ) : (
                              dir.tokens.map((tok, tIdx) => (
                                <code
                                  key={`${tIdx}-${tok.raw}`}
                                  className={`font-mono-data break-all rounded border px-2 py-0.5 text-xs ${
                                    tok.kind === 'unquoted-keyword' || tok.kind === 'invalid'
                                      ? 'border-red-400/60 bg-red-950/70 text-red-200'
                                      : 'border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-foreground)]'
                                  }`}
                                >
                                  {tok.raw}
                                </code>
                              ))
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <section
          aria-label="Hardening suggestions, multi-platform export, and CSP hash generator"
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          <div className={`min-w-0 ${CARD_CLS}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
                Hardened &amp; Host Config Export
              </h2>

              <button
                type="button"
                aria-pressed={useHardenedExport}
                onClick={() => setUseHardenedExport((v) => !v)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium ui-transition ${
                  useHardenedExport
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                    : 'border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]'
                }`}
              >
                {useHardenedExport ? 'Using Auto-Hardened' : 'Apply Auto-Hardening'}
              </button>
            </div>

            {useHardenedExport && (
              <ul className="mt-3 space-y-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3 text-xs text-[var(--color-accent)]">
                {hardened.changes.map((chg, idx) => (
                  <li key={`${idx}-${chg.slice(0, 12)}`}>{chg}</li>
                ))}
              </ul>
            )}

            <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Export target format">
              {exportOutputs.map((out) => (
                <button
                  key={out.format}
                  type="button"
                  aria-pressed={exportFormat === out.format}
                  onClick={() => setExportFormat(out.format)}
                  className={`rounded border px-2.5 py-1 text-xs font-medium ui-transition ${
                    exportFormat === out.format
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]'
                  }`}
                >
                  {out.label}
                </button>
              ))}
            </div>

            <div className="mt-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-muted-foreground)]">{activeExport.label}</span>
                <button
                  type="button"
                  onClick={() => handleCopyText('export-snippet', activeExport.snippet)}
                  className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
                >
                  {copiedId === 'export-snippet' ? (
                    <>
                      <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="font-mono-data max-w-full overflow-x-auto whitespace-pre-wrap break-all text-xs leading-relaxed text-[var(--color-foreground)]">
                <code>{activeExport.snippet}</code>
              </pre>
            </div>

            {activeExport.warnings.length > 0 && (
              <p className="mt-2 text-xs text-amber-200">{activeExport.warnings.join(' ')}</p>
            )}
          </div>

          <div className={`min-w-0 ${CARD_CLS}`}>
            <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
              Offline Inline CSP Hash Generator
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
              Replace <code className="text-[var(--color-foreground)]">&apos;unsafe-inline&apos;</code> with a deterministic Web Crypto hash of your exact inline script or style body.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="csp-hash-algo" className="mb-1 block text-xs font-medium text-[var(--color-card-foreground)]">
                  Digest algorithm
                </label>
                <select
                  id="csp-hash-algo"
                  value={hashAlgo}
                  onChange={(e) => setHashAlgo(e.target.value as 'SHA-256' | 'SHA-384' | 'SHA-512')}
                  className={FIELD_CLS}
                >
                  <option value="SHA-256">SHA-256 (recommended)</option>
                  <option value="SHA-384">SHA-384</option>
                  <option value="SHA-512">SHA-512</option>
                </select>
              </div>

              <div>
                <label htmlFor="csp-inline-snippet" className="mb-1 block text-xs font-medium text-[var(--color-card-foreground)]">
                  Inline block contents (exact bytes inside tags)
                </label>
                <textarea
                  id="csp-inline-snippet"
                  rows={3}
                  value={inlineSnippet}
                  onChange={(e) => setInlineSnippet(e.target.value)}
                  spellCheck={false}
                  className={`font-mono-data ${FIELD_CLS} text-xs`}
                />
              </div>

              <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[var(--color-muted-foreground)]">Generated CSP source token</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!computedHash}
                      onClick={() => {
                        if (!computedHash) return;
                        setSimKind('script-elem-inline');
                        setSimHash(computedHash);
                      }}
                      className="rounded border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)] disabled:opacity-50"
                    >
                      Test in simulator
                    </button>
                    <button
                      type="button"
                      disabled={!computedHash}
                      onClick={() => handleCopyText('hash-token', computedHash)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)] disabled:opacity-50"
                    >
                      {copiedId === 'hash-token' ? (
                        <>
                          <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                {hashError ? (
                  <p className="mt-2 text-xs text-[var(--color-destructive-text)]">{hashError}</p>
                ) : (
                  <code className="font-mono-data mt-2 block break-all text-xs text-[var(--color-accent)]">
                    {computedHash || 'Computing...'}
                  </code>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
