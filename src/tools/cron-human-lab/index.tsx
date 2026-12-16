import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Globe, Play, RefreshCw, Share2 } from 'lucide-react';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import {
  describeCronExpression,
  getNextRunsInZone,
  isValidIanaTimeZone,
  parseCronExpression,
} from './cron-engine';

export {
  describeCronExpression,
  getNextRunsInZone,
  isValidIanaTimeZone,
  parseCronExpression,
} from './cron-engine';
export type {
  CronDescriptionSuccess,
  CronError,
  CronRunInstance,
  DescribeCronResult,
  NextRunsResult,
  NextRunsSuccess,
  ParseCronResult,
  ParsedCronField,
  ParsedCronSuccess,
} from './cron-engine';

interface PresetSample {
  id: string;
  label: string;
  expression: string;
  timezone: string;
}

const PRESET_SAMPLES: PresetSample[] = [
  {
    id: 'ny-market',
    label: 'NY weekday open (CRON_TZ)',
    expression: 'CRON_TZ=America/New_York 30 9 * * 1-5',
    timezone: 'America/New_York',
  },
  {
    id: 'tokyo-morning',
    label: 'Tokyo morning standup',
    expression: 'CRON_TZ=Asia/Tokyo 0 9 * * 1-5',
    timezone: 'Asia/Tokyo',
  },
  {
    id: 'london-poller',
    label: 'London 15m business poller',
    expression: '*/15 8-18 * * 1-5',
    timezone: 'Europe/London',
  },
  {
    id: 'dom-dow-or',
    label: '15th or Friday trap (OR rule)',
    expression: '0 12 15 * 5',
    timezone: 'UTC',
  },
  {
    id: 'kolkata-half-hour',
    label: 'Kolkata UTC+05:30 report',
    expression: 'CRON_TZ=Asia/Kolkata 45 8 * * 1-6',
    timezone: 'Asia/Kolkata',
  },
];

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

const DEFAULT_EXPRESSION = '0 9 * * 1-5';
const DEFAULT_TIMEZONE = 'UTC';

/**
 * Builds the deduplicated timezone dropdown options, preserving local and valid shared-link zones.
 */
export function buildTimezoneOptions(
  localZone: string | null,
  selectedTimezone: string,
): string[] {
  const list = [...COMMON_TIMEZONES];
  if (localZone && !list.includes(localZone) && isValidIanaTimeZone(localZone)) {
    list.push(localZone);
  }
  if (
    selectedTimezone &&
    !list.includes(selectedTimezone) &&
    isValidIanaTimeZone(selectedTimezone)
  ) {
    list.push(selectedTimezone);
  }
  return list;
}

function decodeHashState(): { expr?: string; tz?: string } | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const hash = window.location.hash;
  if (!hash.startsWith('#s=')) {
    return null;
  }
  const encoded = hash.slice(3);
  if (!encoded) {
    return null;
  }
  try {
    const raw = decompressFromEncodedURIComponent(encoded);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    return {
      expr: typeof record.expr === 'string' ? record.expr : undefined,
      tz: typeof record.tz === 'string' ? record.tz : undefined,
    };
  } catch {
    return null;
  }
}

function encodeShareUrl(expr: string, tz: string): string {
  const payload = compressToEncodedURIComponent(JSON.stringify({ expr, tz }));
  if (typeof window === 'undefined') {
    return `#s=${payload}`;
  }
  return `${window.location.origin}${window.location.pathname}#s=${payload}`;
}

export default function CronHumanLab() {
  const [expressionInput, setExpressionInput] = useState(DEFAULT_EXPRESSION);
  const [selectedTimezone, setSelectedTimezone] = useState(DEFAULT_TIMEZONE);
  const [referenceDate, setReferenceDate] = useState<Date>(() => new Date());
  const [sampleIndex, setSampleIndex] = useState(0);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'hash-only'>('idle');
  const [localZone, setLocalZone] = useState<string | null>(null);

  useEffect(() => {
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (browserTz && !COMMON_TIMEZONES.includes(browserTz)) {
      setLocalZone(browserTz);
    }

    const restored = decodeHashState();
    if (restored?.expr) {
      setExpressionInput(restored.expr);
    }
    if (restored?.tz) {
      setSelectedTimezone(restored.tz);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const payload = compressToEncodedURIComponent(
      JSON.stringify({ expr: expressionInput, tz: selectedTimezone }),
    );
    window.history.replaceState(null, '', `#s=${payload}`);
  }, [expressionInput, selectedTimezone]);

  const timezoneOptions = useMemo(
    () => buildTimezoneOptions(localZone, selectedTimezone),
    [localZone, selectedTimezone],
  );

  const parsed = useMemo(
    () => parseCronExpression(expressionInput, selectedTimezone),
    [expressionInput, selectedTimezone],
  );

  const description = useMemo(
    () => (parsed.ok ? describeCronExpression(parsed) : parsed),
    [parsed],
  );

  const nextRuns = useMemo(
    () =>
      parsed.ok
        ? getNextRunsInZone(parsed, { count: 10, from: referenceDate })
        : parsed,
    [parsed, referenceDate],
  );

  const handleCycleSample = () => {
    const preset = PRESET_SAMPLES[sampleIndex % PRESET_SAMPLES.length];
    setExpressionInput(preset.expression);
    setSelectedTimezone(preset.timezone);
    setSampleIndex((prev) => (prev + 1) % PRESET_SAMPLES.length);
    setCopyStatus('idle');
  };

  const handleSelectPreset = (preset: PresetSample) => {
    setExpressionInput(preset.expression);
    setSelectedTimezone(preset.timezone);
    setCopyStatus('idle');
  };

  const handleCopyShareLink = async () => {
    const shareUrl = encodeShareUrl(expressionInput, selectedTimezone);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopyStatus('copied');
      } else {
        setCopyStatus('hash-only');
      }
    } catch {
      setCopyStatus('hash-only');
    }
  };

  const activeTimezone = parsed.ok ? parsed.timezone : selectedTimezone;
  const fieldRows =
    parsed.ok && description.ok
      ? [
          {
            label: 'Minute',
            token: parsed.fields.minute.raw,
            detail: description.fieldDescriptions.minute,
          },
          {
            label: 'Hour',
            token: parsed.fields.hour.raw,
            detail: description.fieldDescriptions.hour,
          },
          {
            label: 'Day (month)',
            token: parsed.fields.dayOfMonth.raw,
            detail: description.fieldDescriptions.dayOfMonth,
          },
          {
            label: 'Month',
            token: parsed.fields.month.raw,
            detail: description.fieldDescriptions.month,
          },
          {
            label: 'Day (week)',
            token: parsed.fields.dayOfWeek.raw,
            detail: description.fieldDescriptions.dayOfWeek,
          },
        ]
      : [];

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
              Cron &amp; CRON_TZ Expression
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
              Supports 5-field cron, macros (<code className="text-[var(--color-foreground)]">@daily</code>), and inline <code className="text-[var(--color-foreground)]">CRON_TZ=Zone</code> prefixes.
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
              <span>Load sample preset</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2 text-sm font-medium text-[var(--color-foreground)] ui-transition hover:bg-[var(--color-muted)]"
            >
              {copyStatus === 'copied' ? (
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

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label
              htmlFor="cron-expression-input"
              className="mb-1.5 block text-sm font-medium text-[var(--color-card-foreground)]"
            >
              Schedule input
            </label>
            <input
              id="cron-expression-input"
              type="text"
              value={expressionInput}
              onChange={(e) => {
                setExpressionInput(e.target.value);
                setCopyStatus('idle');
              }}
              spellCheck={false}
              autoComplete="off"
              placeholder="CRON_TZ=America/New_York 30 9 * * 1-5"
              className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm sm:text-base text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] ui-transition focus:border-[var(--color-accent)]"
            />
          </div>

          <div>
            <label
              htmlFor="cron-timezone-select"
              className="mb-1.5 block text-sm font-medium text-[var(--color-card-foreground)]"
            >
              Fallback IANA timezone
            </label>
            <div className="relative">
              <Globe
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
              />
              <select
                id="cron-timezone-select"
                value={selectedTimezone}
                onChange={(e) => {
                  setSelectedTimezone(e.target.value);
                  setCopyStatus('idle');
                }}
                disabled={parsed.ok && parsed.hasEmbeddedTz}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] py-2.5 pl-9 pr-3 text-sm text-[var(--color-foreground)] disabled:cursor-not-allowed disabled:border-[var(--color-border-subtle)] disabled:bg-[var(--color-muted)] disabled:text-[var(--color-muted-foreground)] ui-transition focus:border-[var(--color-accent)]"
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
            {parsed.ok && parsed.hasEmbeddedTz && (
              <p className="mt-1 text-xs text-[var(--color-accent)]">
                Overridden by embedded CRON_TZ ({parsed.timezone})
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Quick presets">
          <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
            Presets:
          </span>
          {PRESET_SAMPLES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset)}
              className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-2.5 py-1 text-xs text-[var(--color-muted-foreground)] ui-transition hover:border-[var(--color-accent)] hover:text-[var(--color-foreground)]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {copyStatus === 'hash-only' && (
          <p className="mt-3 text-xs text-[var(--color-muted-foreground)]" role="status">
            URL hash updated with compressed state. Copy the address bar URL to share.
          </p>
        )}
      </div>

      <div
        data-testid="tool-output"
        aria-live="polite"
        className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-5 sm:p-6"
      >
        {!parsed.ok || !description.ok || !nextRuns.ok ? (
          <div
            role="alert"
            className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-background)] p-4 text-sm text-[var(--color-destructive-text)]"
          >
            <p className="font-semibold">Invalid cron expression or timezone</p>
            <p className="mt-1">
              {!parsed.ok
                ? parsed.error
                : !description.ok
                  ? description.error
                  : !nextRuns.ok
                    ? nextRuns.error
                    : 'Unknown parse error'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                  <Clock aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                  <span>Human-readable schedule</span>
                  <span aria-hidden="true">/</span>
                  <span className="font-mono-data text-[var(--color-foreground)]">
                    {activeTimezone}
                  </span>
                </div>
                <p className="text-xl font-semibold leading-snug text-[var(--color-card-foreground)]">
                  {description.summary}
                </p>
                {description.note && (
                  <p className="text-sm text-[var(--color-accent)]">{description.note}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setReferenceDate(new Date())}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:bg-[var(--color-muted)]"
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Refresh base time</span>
              </button>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-[var(--color-card-foreground)]">
                5-Field Breakdown
              </h3>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {fieldRows.map((row) => (
                  <div
                    key={row.label}
                    className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3"
                  >
                    <dt className="text-xs text-[var(--color-muted-foreground)]">{row.label}</dt>
                    <dd className="font-mono-data mt-1 text-base font-semibold text-[var(--color-accent)]">
                      {row.token}
                    </dd>
                    <dd className="mt-1 text-xs leading-snug text-[var(--color-foreground)]">
                      {row.detail}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--color-card-foreground)]">
                  Next 10 Scheduled Runs ({nextRuns.timezone} vs UTC)
                </h3>
                <span className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
                  Base: {referenceDate.toISOString().slice(0, 16).replace('T', ' ')} UTC
                </span>
              </div>

              <ol className="space-y-2 sm:hidden" aria-label="Next 10 scheduled runs">
                {nextRuns.runs.map((run, idx) => (
                  <li
                    key={run.isoUtc}
                    className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-data text-[var(--color-muted-foreground)]">
                        #{idx + 1}
                      </span>
                      <span className="font-mono-data text-[var(--color-accent)]">
                        {run.zoneOffset}
                      </span>
                    </div>
                    <div className="font-mono-data mt-1 text-sm font-medium text-[var(--color-foreground)]">
                      {run.zoneWeekday} {run.zoneDateTime}
                    </div>
                    <div className="font-mono-data mt-1 text-[var(--color-muted-foreground)]">
                      {run.utcFormatted}
                    </div>
                  </li>
                ))}
              </ol>

              <div className="hidden w-full min-w-0 overflow-x-auto rounded-md border border-[var(--color-border-subtle)] sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-background)] text-xs text-[var(--color-muted-foreground)]">
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        #
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        Target timezone ({nextRuns.timezone})
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        Offset
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        UTC comparison
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-subtle)]">
                    {nextRuns.runs.map((run, idx) => (
                      <tr
                        key={run.isoUtc}
                        className="bg-[var(--color-card)] ui-transition hover:bg-[var(--color-muted)]"
                      >
                        <td className="font-mono-data px-3 py-2.5 text-xs text-[var(--color-muted-foreground)]">
                          {idx + 1}
                        </td>
                        <td className="font-mono-data whitespace-nowrap px-3 py-2.5 text-[var(--color-foreground)]">
                          {run.zoneWeekday} {run.zoneDateTime}
                        </td>
                        <td className="font-mono-data whitespace-nowrap px-3 py-2.5 text-xs text-[var(--color-accent)]">
                          {run.zoneOffset}
                        </td>
                        <td className="font-mono-data whitespace-nowrap px-3 py-2.5 text-xs text-[var(--color-muted-foreground)]">
                          {run.utcFormatted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
