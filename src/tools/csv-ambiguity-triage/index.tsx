import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Play,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { TRIAGE_SAMPLE_PRESETS, type TriageSamplePreset } from './samples';
import {
  analyzeCsvText,
  renderAnnotatedCsv,
  renderJsonEvidence,
  renderMarkdownReport,
  type CellFlag,
  type DelimiterOption,
  type IssueSeverity,
  type TriageProfile,
} from './triage-engine';

export {
  analyzeCsvText,
  renderAnnotatedCsv,
  renderJsonEvidence,
  renderMarkdownReport,
} from './triage-engine';
export type {
  AnalyzeOptions,
  CellEvidence,
  CellFlag,
  ColumnProfile,
  DelimiterOption,
  IssueSeverity,
  IssueType,
  ParsedCsvRow,
  TriageError,
  TriageIssueGroup,
  TriageProfile,
  TriageReport,
  TriageResult,
  TriageSummary,
} from './triage-engine';

type OutputTab = 'tree' | 'table' | 'columns' | 'exports';
type ExportFormat = 'markdown' | 'json' | 'csv';

const PROFILE_OPTIONS: Array<{ value: TriageProfile; label: string }> = [
  { value: 'general', label: 'General Audit' },
  { value: 'crm', label: 'CRM / Shopify Import' },
  { value: 'join', label: 'SQL / Lookup Join' },
  { value: 'ai', label: 'AI / RAG Ingestion' },
];

const DELIMITER_OPTIONS: Array<{ value: DelimiterOption; label: string }> = [
  { value: 'auto', label: 'Auto-detect' },
  { value: ',', label: 'Comma (,)' },
  { value: '\t', label: 'Tab (\\t)' },
  { value: ';', label: 'Semicolon (;)' },
  { value: '|', label: 'Pipe (|)' },
];

const SEVERITY_BADGE_CLASS: Record<IssueSeverity, string> = {
  critical: 'border-red-400/50 bg-red-950/70 text-red-200',
  high: 'border-amber-400/50 bg-amber-950/70 text-amber-200',
  medium: 'border-sky-400/50 bg-sky-950/70 text-sky-200',
  low: 'border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)]',
};

const MAX_URL_SHARE_CHARS = 12_000;
const MAX_TABLE_PREVIEW_ROWS = 100;

function visualizeRawValue(raw: string): string {
  if (raw === '') return '(empty)';
  return raw
    .replace(/\u200B/g, '⟨ZWSP⟩')
    .replace(/\u00A0/g, '⟨NBSP⟩')
    .replace(/\uFEFF/g, '⟨BOM⟩')
    .replace(/^ +| +$/g, (spaces) => '·'.repeat(spaces.length));
}

function decodeHashState(): {
  csv?: string;
  profile?: TriageProfile;
  delimiter?: DelimiterOption;
} | null {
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
    const profile =
      rec.profile === 'general' ||
      rec.profile === 'crm' ||
      rec.profile === 'join' ||
      rec.profile === 'ai'
        ? rec.profile
        : undefined;
    const delimiter =
      rec.delimiter === 'auto' ||
      rec.delimiter === ',' ||
      rec.delimiter === '\t' ||
      rec.delimiter === ';' ||
      rec.delimiter === '|'
        ? rec.delimiter
        : undefined;
    return {
      csv: typeof rec.csv === 'string' ? rec.csv : undefined,
      profile,
      delimiter,
    };
  } catch {
    return null;
  }
}

export default function CsvAmbiguityTriage() {
  const [csvText, setCsvText] = useState('');
  const [profile, setProfile] = useState<TriageProfile>('general');
  const [delimiter, setDelimiter] = useState<DelimiterOption>('auto');
  const [sampleIndex, setSampleIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<OutputTab>('tree');
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('markdown');
  const [selectedCell, setSelectedCell] = useState<{
    rowNumber: number;
    columnIndex: number;
    columnName: string;
    rawValue: string;
    flags: CellFlag[];
  } | null>(null);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'hash-only' | 'too-large'>('idle');
  const [copyExportDone, setCopyExportDone] = useState(false);
  const [fileLabel, setFileLabel] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const restored = decodeHashState();
    if (restored?.csv) {
      setCsvText(restored.csv);
    }
    if (restored?.profile) {
      setProfile(restored.profile);
    }
    if (restored?.delimiter) {
      setDelimiter(restored.delimiter);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!csvText.trim() || csvText.length > MAX_URL_SHARE_CHARS) {
      if (window.location.hash.startsWith('#s=')) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
      return;
    }
    const payload = compressToEncodedURIComponent(
      JSON.stringify({ csv: csvText, profile, delimiter }),
    );
    window.history.replaceState(null, '', `#s=${payload}`);
  }, [csvText, profile, delimiter]);

  const triageResult = useMemo(() => {
    if (!csvText.trim()) return null;
    return analyzeCsvText(csvText, { profile, delimiter });
  }, [csvText, profile, delimiter]);

  const filteredIssues = useMemo(() => {
    if (!triageResult || !triageResult.ok) return [];
    if (severityFilter === 'all') return triageResult.issueGroups;
    return triageResult.issueGroups.filter((g) => g.severity === severityFilter);
  }, [triageResult, severityFilter]);

  const exportContent = useMemo(() => {
    if (!triageResult || !triageResult.ok) return '';
    if (exportFormat === 'markdown') return renderMarkdownReport(triageResult);
    if (exportFormat === 'json') return renderJsonEvidence(triageResult);
    return renderAnnotatedCsv(triageResult);
  }, [triageResult, exportFormat]);

  const applyPreset = (preset: TriageSamplePreset) => {
    setCsvText(preset.csvText);
    setProfile(preset.profile);
    setDelimiter(preset.delimiter);
    setFileLabel(null);
    setSelectedCell(null);
    setSeverityFilter('all');
    setShareStatus('idle');
    setCopyExportDone(false);
  };

  const handleLoadNextSample = () => {
    const preset = TRIAGE_SAMPLE_PRESETS[sampleIndex % TRIAGE_SAMPLE_PRESETS.length];
    applyPreset(preset);
    setSampleIndex((prev) => (prev + 1) % TRIAGE_SAMPLE_PRESETS.length);
  };

  const loadLocalFile = async (file: File) => {
    const text = await file.text();
    setCsvText(text);
    setFileLabel(`${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
    setSelectedCell(null);
    setSeverityFilter('all');
    setShareStatus('idle');
    setCopyExportDone(false);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void loadLocalFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void loadLocalFile(file);
    }
  };

  const handleCopyShareLink = async () => {
    if (!csvText.trim()) return;
    if (csvText.length > MAX_URL_SHARE_CHARS) {
      setShareStatus('too-large');
      return;
    }
    const payload = compressToEncodedURIComponent(
      JSON.stringify({ csv: csvText, profile, delimiter }),
    );
    const url =
      typeof window === 'undefined'
        ? `#s=${payload}`
        : `${window.location.origin}${window.location.pathname}#s=${payload}`;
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

  const handleCopyExport = async () => {
    if (!exportContent) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(exportContent);
        setCopyExportDone(true);
        setTimeout(() => setCopyExportDone(false), 2000);
      }
    } catch {
      // Clipboard blocked in restricted browser contexts; user can still copy from preview or download.
    }
  };

  const handleDownloadExport = () => {
    if (!exportContent || typeof document === 'undefined') return;
    const ext = exportFormat === 'markdown' ? 'md' : exportFormat === 'json' ? 'json' : 'csv';
    const mime =
      exportFormat === 'markdown'
        ? 'text/markdown;charset=utf-8'
        : exportFormat === 'json'
          ? 'application/json;charset=utf-8'
          : 'text/csv;charset=utf-8';
    const blob = new Blob([exportContent], { type: mime });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `csv-triage-report.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  };

  const handleClear = () => {
    setCsvText('');
    setFileLabel(null);
    setSelectedCell(null);
    setSeverityFilter('all');
    setShareStatus('idle');
    setCopyExportDone(false);
  };

  return (
    <div className="space-y-6">
      <section
        aria-label="CSV Input and Triage Configuration"
        className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
              CSV &amp; TSV Input (100% Local — Zero Upload)
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
              Flags ambiguous dates, Excel SKU truncation, leading-zero collisions, and formula risks without mutating your data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="sample-btn"
              onClick={handleLoadNextSample}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-2 text-sm font-semibold text-[var(--color-on-accent)] ui-transition hover:bg-[var(--color-accent-hover)]"
            >
              <Play aria-hidden="true" className="h-4 w-4" />
              <span>Load sample CSV</span>
            </button>

            <input
              ref={fileInputRef}
              id="csv-file-upload"
              type="file"
              tabIndex={-1}
              aria-label="Upload local CSV or TSV file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
              onChange={handleFileChange}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm font-medium text-[var(--color-foreground)] ui-transition hover:bg-[var(--color-muted)]"
            >
              <Upload aria-hidden="true" className="h-4 w-4" />
              <span>Open local file</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShareLink}
              disabled={!csvText.trim()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm font-medium text-[var(--color-foreground)] ui-transition hover:bg-[var(--color-muted)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {shareStatus === 'copied' ? (
                <>
                  <Check aria-hidden="true" className="h-4 w-4 text-[var(--color-accent)]" />
                  <span>Link copied</span>
                </>
              ) : (
                <>
                  <Share2 aria-hidden="true" className="h-4 w-4" />
                  <span>Share link</span>
                </>
              )}
            </button>

            {csvText.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear CSV input"
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm font-medium text-[var(--color-muted-foreground)] ui-transition hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)]"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <label
              htmlFor="triage-profile-select"
              className="mb-1.5 block text-sm font-medium text-[var(--color-card-foreground)]"
            >
              Triage profile
            </label>
            <select
              id="triage-profile-select"
              value={profile}
              onChange={(e) => setProfile(e.target.value as TriageProfile)}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)] ui-transition focus:border-[var(--color-accent)]"
            >
              {PROFILE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="triage-delimiter-select"
              className="mb-1.5 block text-sm font-medium text-[var(--color-card-foreground)]"
            >
              Delimiter
            </label>
            <select
              id="triage-delimiter-select"
              value={delimiter}
              onChange={(e) => setDelimiter(e.target.value as DelimiterOption)}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)] ui-transition focus:border-[var(--color-accent)]"
            >
              {DELIMITER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0 sm:col-span-2">
            <span className="mb-1.5 block text-sm font-medium text-[var(--color-card-foreground)]">
              Sample scenarios
            </span>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sample scenarios">
              {TRIAGE_SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-muted-foreground)] ui-transition hover:border-[var(--color-accent)] hover:text-[var(--color-foreground)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="csv-raw-input"
              className="text-sm font-medium text-[var(--color-card-foreground)]"
            >
              Raw CSV / TSV payload (paste or drop a file)
            </label>
            {fileLabel && (
              <span className="font-mono-data text-xs text-[var(--color-accent)]">
                Loaded: {fileLabel}
              </span>
            )}
          </div>
          <textarea
            id="csv-raw-input"
            rows={7}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setShareStatus('idle');
              setCopyExportDone(false);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            spellCheck={false}
            placeholder={'customer_id,order_date,sku,email\n00142,04/05/2026,1.23E+11,alice@example.com\n142,07/09/2026,SKU-90812,Alice@Example.com '}
            className={`font-mono-data w-full rounded-md border px-3.5 py-2.5 text-xs sm:text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] ui-transition focus:border-[var(--color-accent)] ${
              isDragging
                ? 'border-[var(--color-accent)] bg-[var(--color-muted)]'
                : 'border-[var(--color-border)] bg-[var(--color-background)]'
            }`}
          />
        </div>

        {shareStatus === 'hash-only' && (
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]" role="status">
            URL hash updated with compressed state. Copy the browser address bar URL to share.
          </p>
        )}
        {shareStatus === 'too-large' && (
          <p className="mt-2 text-xs text-amber-200" role="status">
            Dataset is larger than 12 KB URL-hash limit; use Markdown/JSON/CSV exports below instead.
          </p>
        )}
      </section>

      <section
        data-testid="tool-output"
        aria-live="polite"
        aria-label="CSV Triage Output"
        className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 sm:p-6"
      >
        {!triageResult ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <FileSpreadsheet aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-accent)]" />
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-[var(--color-card-foreground)]">
                  Ready for pre-flight CSV ambiguity triage
                </h3>
                <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                  Paste CSV/TSV text above, open a local file, or click <strong className="text-[var(--color-foreground)]">Load sample CSV</strong> to inspect silent corruption risks before importing into Shopify, CRMs, SQL, or AI pipelines.
                </p>
              </div>
            </div>

            <ul className="grid grid-cols-1 gap-2.5 text-xs text-[var(--color-muted-foreground)] sm:grid-cols-2 lg:grid-cols-3">
              <li className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3">
                <span className="block font-semibold text-[var(--color-foreground)]">Ambiguous &amp; conflicting dates</span>
                Flags columns like <code className="text-[var(--color-foreground)]">04/05/2026</code> when no row proves DD/MM vs MM/DD, plus mixed conventions.
              </li>
              <li className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3">
                <span className="block font-semibold text-[var(--color-foreground)]">Excel SKU &amp; zero-prefix damage</span>
                Detects <code className="text-[var(--color-foreground)]">1.23E+11</code> scientific notation and <code className="text-[var(--color-foreground)]">00123</code> vs <code className="text-[var(--color-foreground)]">123</code> lookup collisions.
              </li>
              <li className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3">
                <span className="block font-semibold text-[var(--color-foreground)]">Tree, Grid &amp; Dual Exports</span>
                Outputs a human Markdown root-cause tree, structured JSON evidence, and non-destructive annotated CSV.
              </li>
            </ul>
          </div>
        ) : !triageResult.ok ? (
          <div
            role="alert"
            className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-background)] p-4 text-sm text-[var(--color-destructive-text)]"
          >
            <p className="font-semibold">Unable to parse CSV input</p>
            <p className="mt-1">{triageResult.error}</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                      triageResult.summary.verdict === 'blocked'
                        ? SEVERITY_BADGE_CLASS.critical
                        : triageResult.summary.verdict === 'review-required'
                          ? SEVERITY_BADGE_CLASS.high
                          : 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200'
                    }`}
                  >
                    {triageResult.summary.verdict === 'blocked' ? (
                      <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" />
                    ) : triageResult.summary.verdict === 'review-required' ? (
                      <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
                    ) : (
                      <Check aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {triageResult.summary.verdict === 'blocked'
                        ? 'Blocked — Critical Risks'
                        : triageResult.summary.verdict === 'review-required'
                          ? 'Review Required'
                          : 'Clean — No Ambiguities'}
                    </span>
                  </span>
                  <span className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
                    {triageResult.summary.delimiterLabel} &middot; {triageResult.summary.totalDataRows} rows &times; {triageResult.summary.totalColumns} cols
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-[var(--color-card-foreground)]">
                  {triageResult.summary.totalIssues === 0
                    ? 'Zero silent-damage or ambiguity patterns found'
                    : `${triageResult.summary.totalIssues} root-cause issue group${triageResult.summary.totalIssues === 1 ? '' : 's'} across ${triageResult.summary.totalFlaggedCells} flagged cell${triageResult.summary.totalFlaggedCells === 1 ? '' : 's'}`}
                </h3>
              </div>

              <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                <div className="rounded border border-red-400/40 bg-red-950/40 px-3 py-1.5">
                  <dt className="text-[11px] uppercase tracking-wide text-red-200">Critical</dt>
                  <dd className="font-mono-data text-base font-bold text-red-100">
                    {triageResult.summary.criticalCount}
                  </dd>
                </div>
                <div className="rounded border border-amber-400/40 bg-amber-950/40 px-3 py-1.5">
                  <dt className="text-[11px] uppercase tracking-wide text-amber-200">High</dt>
                  <dd className="font-mono-data text-base font-bold text-amber-100">
                    {triageResult.summary.highCount}
                  </dd>
                </div>
                <div className="rounded border border-sky-400/40 bg-sky-950/40 px-3 py-1.5">
                  <dt className="text-[11px] uppercase tracking-wide text-sky-200">Medium</dt>
                  <dd className="font-mono-data text-base font-bold text-sky-100">
                    {triageResult.summary.mediumCount}
                  </dd>
                </div>
                <div className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-3 py-1.5">
                  <dt className="text-[11px] uppercase tracking-wide text-[var(--color-muted-foreground)]">Clean Rows</dt>
                  <dd className="font-mono-data text-base font-bold text-[var(--color-foreground)]">
                    {triageResult.summary.cleanRowCount}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Output inspection views"
                className="flex flex-wrap items-center gap-2"
              >
                {(
                  [
                    { id: 'tree', label: `Root-Cause Tree (${triageResult.issueGroups.length})` },
                    { id: 'table', label: 'Cell Inspector' },
                    { id: 'columns', label: `Columns (${triageResult.columns.length})` },
                    { id: 'exports', label: 'Exports (MD / JSON / CSV)' },
                  ] as Array<{ id: OutputTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium ui-transition ${
                      activeTab === tab.id
                        ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold'
                        : 'border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'tree' && (
                <div role="group" aria-label="Filter findings by severity" className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      aria-pressed={severityFilter === sev}
                      onClick={() => setSeverityFilter(sev)}
                      className={`rounded px-2.5 py-1 text-xs font-medium capitalize ui-transition ${
                        severityFilter === sev
                          ? 'border border-[var(--color-accent)] bg-[var(--color-background)] text-[var(--color-accent)]'
                          : 'border border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeTab === 'tree' && (
              <div className="space-y-3">
                {filteredIssues.length === 0 ? (
                  <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-4 text-sm text-[var(--color-muted-foreground)]">
                    No findings match the selected severity filter.
                  </div>
                ) : (
                  filteredIssues.map((group, groupIdx) => (
                    <details
                      key={group.id}
                      open={groupIdx < 3}
                      className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-4"
                    >
                      <summary className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[var(--color-foreground)]">
                        <span className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${SEVERITY_BADGE_CLASS[group.severity]}`}
                          >
                            {group.severity}
                          </span>
                          <span className="break-words">{group.title}</span>
                        </span>
                        <span className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
                          {group.affectedRows.length} line{group.affectedRows.length === 1 ? '' : 's'}
                        </span>
                      </summary>

                      <div className="mt-3 space-y-3 border-t border-[var(--color-border-subtle)] pt-3 text-sm">
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                          <div className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-2.5">
                            <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                              Downstream risk
                            </span>
                            <span className="mt-0.5 block text-xs text-[var(--color-foreground)]">
                              {group.downstreamRisk}
                            </span>
                          </div>
                          <div className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-2.5">
                            <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                              Safe remediation
                            </span>
                            <span className="mt-0.5 block text-xs text-[var(--color-foreground)]">
                              {group.guidance}
                            </span>
                          </div>
                        </div>

                        <ul className="space-y-1.5">
                          {group.evidence.slice(0, 12).map((ev, idx) => (
                            <li
                              key={`${group.id}-${ev.rowNumber}-${ev.columnIndex}-${idx}`}
                              className="flex flex-wrap items-baseline gap-2 rounded border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3 py-2 text-xs"
                            >
                              <span className="font-mono-data font-semibold text-[var(--color-accent)]">
                                Line {ev.rowNumber}
                              </span>
                              <span className="font-mono-data text-[var(--color-muted-foreground)]">
                                [{ev.columnName}]
                              </span>
                              <code className="rounded bg-[var(--color-background)] px-1.5 py-0.5 text-[var(--color-foreground)] break-all">
                                {visualizeRawValue(ev.rawValue)}
                              </code>
                              <span className="text-[var(--color-muted-foreground)]">
                                {ev.detail}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {group.evidence.length > 12 && (
                          <p className="text-xs text-[var(--color-muted-foreground)]">
                            Showing 12 of {group.evidence.length} leaf evidence items — view JSON Evidence export for the complete list.
                          </p>
                        )}
                      </div>
                    </details>
                  ))
                )}
              </div>
            )}

            {activeTab === 'table' && (
              <div className="space-y-4">
                {selectedCell && (
                  <div
                    role="region"
                    aria-label="Selected cell diagnostics"
                    className="rounded-md border border-[var(--color-accent)] bg-[var(--color-background)] p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-[var(--color-foreground)]">
                        Line {selectedCell.rowNumber} &middot; Column <code className="text-[var(--color-accent)]">{selectedCell.columnName}</code>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCell(null)}
                        className="text-xs text-[var(--color-muted-foreground)] underline underline-offset-4 hover:text-[var(--color-foreground)]"
                      >
                        Dismiss
                      </button>
                    </div>
                    <p className="mt-1 font-mono-data text-xs text-[var(--color-muted-foreground)]">
                      Raw verbatim value: <code className="text-[var(--color-foreground)]">{visualizeRawValue(selectedCell.rawValue)}</code>
                    </p>
                    <ul className="mt-2 space-y-1">
                      {selectedCell.flags.map((flag) => (
                        <li key={flag.id} className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_BADGE_CLASS[flag.severity]}`}>
                            {flag.severity}
                          </span>
                          <span className="text-[var(--color-foreground)]">{flag.message}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {triageResult.rows.length > MAX_TABLE_PREVIEW_ROWS && (
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    Showing first {MAX_TABLE_PREVIEW_ROWS} of {triageResult.rows.length} rows in the grid (all rows are audited in Root-Cause Tree and Exports).
                  </p>
                )}

                <div className="w-full min-w-0 overflow-x-auto rounded-md border border-[var(--color-border-subtle)]">
                  <table className="w-full border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-background)] text-xs text-[var(--color-muted-foreground)]">
                        <th scope="col" className="px-3 py-2.5 font-medium">
                          Line
                        </th>
                        {triageResult.headers.map((header, idx) => (
                          <th key={`${header}-${idx}`} scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-subtle)]">
                      {triageResult.rows.slice(0, MAX_TABLE_PREVIEW_ROWS).map((row) => (
                        <tr key={row.rowNumber} className="bg-[var(--color-card)]">
                          <td className="font-mono-data whitespace-nowrap px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
                            {row.rowNumber}
                            {row.isJagged && (
                              <span className="ml-1.5 rounded border border-red-400/50 bg-red-950/70 px-1 py-0.5 text-[10px] text-red-200">
                                jagged
                              </span>
                            )}
                          </td>
                          {triageResult.headers.map((colName, colIdx) => {
                            const raw = row.cells[colIdx] ?? '';
                            const coord = `${row.rowNumber}:${colIdx}`;
                            const flags = triageResult.cellFlagsByCoord[coord] ?? [];
                            const topSeverity = flags[0]?.severity;
                            return (
                              <td
                                key={coord}
                                className={`font-mono-data whitespace-nowrap px-3 py-2 ${
                                  topSeverity === 'critical'
                                    ? 'bg-red-950/35 text-red-100'
                                    : topSeverity === 'high'
                                      ? 'bg-amber-950/30 text-amber-100'
                                      : topSeverity === 'medium'
                                        ? 'bg-sky-950/30 text-sky-100'
                                        : 'text-[var(--color-foreground)]'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <span>{visualizeRawValue(raw)}</span>
                                  {flags.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedCell({
                                          rowNumber: row.rowNumber,
                                          columnIndex: colIdx,
                                          columnName: colName,
                                          rawValue: raw,
                                          flags,
                                        })
                                      }
                                      aria-label={`Inspect ${flags.length} flag${flags.length === 1 ? '' : 's'} at line ${row.rowNumber} column ${colName}`}
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                        topSeverity ? SEVERITY_BADGE_CLASS[topSeverity] : ''
                                      }`}
                                    >
                                      {flags.length} {flags.length === 1 ? 'flag' : 'flags'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'columns' && (
              <div className="w-full min-w-0 overflow-x-auto rounded-md border border-[var(--color-border-subtle)]">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-background)] text-xs text-[var(--color-muted-foreground)]">
                      <th scope="col" className="px-3 py-2.5 font-medium">Column</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Dominant type</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Date order</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Non-empty / Empty</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Unique values</th>
                      <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-subtle)]">
                    {triageResult.columns.map((col) => (
                      <tr key={`${col.name}-${col.index}`} className="bg-[var(--color-card)]">
                        <td className="font-mono-data px-3 py-2.5 font-medium text-[var(--color-foreground)]">
                          {col.name}
                        </td>
                        <td className="font-mono-data px-3 py-2.5 text-[var(--color-muted-foreground)]">
                          {col.dominantType}
                        </td>
                        <td className="font-mono-data px-3 py-2.5 text-[var(--color-foreground)]">
                          {col.inferredDateConvention ?? '—'}
                        </td>
                        <td className="font-mono-data px-3 py-2.5 text-[var(--color-muted-foreground)]">
                          {col.nonEmptyCount} / {col.emptyCount}
                        </td>
                        <td className="font-mono-data px-3 py-2.5 text-[var(--color-muted-foreground)]">
                          {col.uniqueRawCount}
                        </td>
                        <td className="px-3 py-2.5">
                          {col.highestSeverity === 'clean' ? (
                            <span className="rounded border border-emerald-400/50 bg-emerald-950/60 px-2 py-0.5 text-xs font-semibold text-emerald-200">
                              clean
                            </span>
                          ) : (
                            <span className={`rounded border px-2 py-0.5 text-xs font-semibold uppercase ${SEVERITY_BADGE_CLASS[col.highestSeverity]}`}>
                              {col.highestSeverity} ({col.issueCount})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'exports' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div role="group" aria-label="Export format" className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { id: 'markdown', label: 'Markdown Root-Cause Tree' },
                        { id: 'json', label: 'JSON Evidence Tree' },
                        { id: 'csv', label: 'Annotated CSV (_triage_flags)' },
                      ] as Array<{ id: ExportFormat; label: string }>
                    ).map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        aria-pressed={exportFormat === fmt.id}
                        onClick={() => {
                          setExportFormat(fmt.id);
                          setCopyExportDone(false);
                        }}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium ui-transition ${
                          exportFormat === fmt.id
                            ? 'border border-[var(--color-accent)] bg-[var(--color-background)] text-[var(--color-accent)]'
                            : 'border border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyExport}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:bg-[var(--color-muted)]"
                    >
                      {copyExportDone ? (
                        <>
                          <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Copy output</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadExport}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--color-on-accent)] ui-transition hover:bg-[var(--color-accent-hover)]"
                    >
                      <Download aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>

                <pre className="font-mono-data max-h-96 w-full min-w-0 overflow-auto rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-4 text-xs leading-relaxed text-[var(--color-foreground)]">
                  <code>{exportContent}</code>
                </pre>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
