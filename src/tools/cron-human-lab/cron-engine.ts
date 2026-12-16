export interface ParsedCronField {
  raw: string;
  wildcard: boolean;
  values: number[];
}

export interface ParsedCronSuccess {
  ok: true;
  raw: string;
  expression: string;
  timezone: string;
  hasEmbeddedTz: boolean;
  fields: {
    minute: ParsedCronField;
    hour: ParsedCronField;
    dayOfMonth: ParsedCronField;
    month: ParsedCronField;
    dayOfWeek: ParsedCronField;
  };
}

export interface CronError {
  ok: false;
  error: string;
  field?: 'expression' | 'minute' | 'hour' | 'dayOfMonth' | 'month' | 'dayOfWeek' | 'timezone';
}

export type ParseCronResult = ParsedCronSuccess | CronError;

export interface CronDescriptionSuccess {
  ok: true;
  expression: string;
  timezone: string;
  summary: string;
  fieldDescriptions: {
    minute: string;
    hour: string;
    dayOfMonth: string;
    month: string;
    dayOfWeek: string;
  };
  note?: string;
}

export type DescribeCronResult = CronDescriptionSuccess | CronError;

export interface CronRunInstance {
  isoUtc: string;
  epochMs: number;
  timezone: string;
  zoneDateTime: string;
  utcDateTime: string;
  zoneWeekday: string;
  zoneOffset: string;
  zoneFormatted: string;
  utcFormatted: string;
}

export interface NextRunsSuccess {
  ok: true;
  expression: string;
  timezone: string;
  runs: CronRunInstance[];
}

export type NextRunsResult = NextRunsSuccess | CronError;

const MONTH_ALIASES: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const WEEKDAY_ALIASES: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const MONTH_NAMES = [
  '',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const CRON_MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const SHORT_WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

interface FieldSpec {
  key: 'minute' | 'hour' | 'dayOfMonth' | 'month' | 'dayOfWeek';
  label: string;
  min: number;
  max: number;
  aliases?: Record<string, number>;
  wrapSevenToZero?: boolean;
}

const FIELD_SPECS: FieldSpec[] = [
  { key: 'minute', label: 'minute', min: 0, max: 59 },
  { key: 'hour', label: 'hour', min: 0, max: 23 },
  { key: 'dayOfMonth', label: 'day-of-month', min: 1, max: 31 },
  { key: 'month', label: 'month', min: 1, max: 12, aliases: MONTH_ALIASES },
  {
    key: 'dayOfWeek',
    label: 'day-of-week',
    min: 0,
    max: 7,
    aliases: WEEKDAY_ALIASES,
    wrapSevenToZero: true,
  },
];

/**
 * Checks whether a string is a recognized IANA timezone identifier via `Intl.DateTimeFormat`.
 */
export function isValidIanaTimeZone(timezone: string): boolean {
  const trimmed = timezone.trim();
  if (!trimmed) {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

function parseScalar(token: string, spec: FieldSpec): number | null {
  const upper = token.trim().toUpperCase();
  if (!upper) {
    return null;
  }
  if (spec.aliases && upper in spec.aliases) {
    return spec.aliases[upper];
  }
  if (!/^\d+$/.test(upper)) {
    return null;
  }
  const num = Number(upper);
  if (!Number.isInteger(num) || num < spec.min || num > spec.max) {
    return null;
  }
  return num;
}

function parseField(raw: string, spec: FieldSpec): { ok: true; field: ParsedCronField } | CronError {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: `Empty ${spec.label} field`, field: spec.key };
  }

  const valuesSet = new Set<number>();
  const parts = trimmed.split(',');
  if (parts.some((part) => part.trim() === '')) {
    return {
      ok: false,
      error: `Invalid list syntax in ${spec.label} field: "${raw}"`,
      field: spec.key,
    };
  }

  for (const part of parts) {
    const slashSplit = part.split('/');
    if (slashSplit.length > 2) {
      return {
        ok: false,
        error: `Too many "/" characters in ${spec.label} segment "${part}"`,
        field: spec.key,
      };
    }

    const [rangePart, stepPart] = slashSplit;
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart)) {
        return {
          ok: false,
          error: `Invalid step "${stepPart}" in ${spec.label} field`,
          field: spec.key,
        };
      }
      step = Number(stepPart);
      if (!Number.isInteger(step) || step < 1) {
        return {
          ok: false,
          error: `Step must be >= 1 in ${spec.label} field, received "${stepPart}"`,
          field: spec.key,
        };
      }
    }

    let start: number;
    let end: number;

    if (rangePart === '*') {
      start = spec.min;
      end = spec.wrapSevenToZero ? 6 : spec.max;
    } else if (rangePart.includes('-')) {
      const bounds = rangePart.split('-');
      if (bounds.length !== 2) {
        return {
          ok: false,
          error: `Invalid range "${rangePart}" in ${spec.label} field`,
          field: spec.key,
        };
      }
      const parsedStart = parseScalar(bounds[0], spec);
      const parsedEnd = parseScalar(bounds[1], spec);
      if (parsedStart === null || parsedEnd === null) {
        return {
          ok: false,
          error: `Out-of-range or invalid token in ${spec.label} range "${rangePart}"`,
          field: spec.key,
        };
      }
      const normalizedEnd =
        spec.wrapSevenToZero && (parsedEnd === 7 || (parsedStart >= 1 && parsedEnd === 0))
          ? 7
          : parsedEnd;
      if (parsedStart > normalizedEnd) {
        return {
          ok: false,
          error: `Range start exceeds end in ${spec.label}: "${rangePart}"`,
          field: spec.key,
        };
      }
      start = parsedStart;
      end = normalizedEnd;
    } else {
      const scalar = parseScalar(rangePart, spec);
      if (scalar === null) {
        return {
          ok: false,
          error: `Invalid value "${rangePart}" in ${spec.label} field (expected ${spec.min}-${spec.max})`,
          field: spec.key,
        };
      }
      start = scalar;
      end = stepPart !== undefined ? (spec.wrapSevenToZero ? 6 : spec.max) : scalar;
    }

    for (let v = start; v <= end; v += step) {
      valuesSet.add(spec.wrapSevenToZero && v === 7 ? 0 : v);
    }
  }

  const values = Array.from(valuesSet).sort((a, b) => a - b);
  if (values.length === 0) {
    return { ok: false, error: `No valid values parsed for ${spec.label}`, field: spec.key };
  }

  return {
    ok: true,
    field: {
      raw: trimmed,
      wildcard: trimmed === '*',
      values,
    },
  };
}

function extractTzAndExpression(rawInput: string): {
  embeddedTz?: string;
  expressionText: string;
} {
  const lines = rawInput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  let embeddedTz: string | undefined;
  const remainingParts: string[] = [];

  for (const line of lines) {
    const tzLineMatch = /^(?:CRON_TZ|TZ)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s]+))(?:\s+(.*))?$/.exec(
      line,
    );
    if (tzLineMatch) {
      embeddedTz = (tzLineMatch[1] ?? tzLineMatch[2] ?? tzLineMatch[3] ?? '').trim();
      if (tzLineMatch[4]?.trim()) {
        remainingParts.push(tzLineMatch[4].trim());
      }
      continue;
    }
    remainingParts.push(line);
  }

  return {
    embeddedTz,
    expressionText: remainingParts.join(' ').trim(),
  };
}

/**
 * Parses a 5-field cron expression (with optional `CRON_TZ=...` prefix or macro) without throwing.
 */
export function parseCronExpression(
  input: string,
  fallbackTimezone = 'UTC',
): ParseCronResult {
  if (typeof input !== 'string' || !input.trim()) {
    return {
      ok: false,
      error: 'Cron expression cannot be empty.',
      field: 'expression',
    };
  }

  const { embeddedTz, expressionText } = extractTzAndExpression(input);
  const timezone = (embeddedTz ?? fallbackTimezone).trim();
  if (!isValidIanaTimeZone(timezone)) {
    return {
      ok: false,
      error: `Invalid IANA timezone "${timezone}". Expected an identifier such as "UTC", "America/New_York", or "Asia/Tokyo".`,
      field: 'timezone',
    };
  }

  if (!expressionText) {
    return {
      ok: false,
      error: 'Missing 5-field cron schedule after CRON_TZ declaration.',
      field: 'expression',
    };
  }

  const macroExpanded = CRON_MACROS[expressionText.toLowerCase()] ?? expressionText;
  const tokens = macroExpanded.split(/\s+/).filter(Boolean);
  if (tokens.length !== 5) {
    return {
      ok: false,
      error: `Expected 5 cron fields (minute hour day-of-month month day-of-week), found ${tokens.length}.`,
      field: 'expression',
    };
  }

  const parsedFields: Partial<ParsedCronSuccess['fields']> = {};
  for (let i = 0; i < FIELD_SPECS.length; i += 1) {
    const spec = FIELD_SPECS[i];
    const result = parseField(tokens[i], spec);
    if (!result.ok) {
      return result;
    }
    parsedFields[spec.key] = result.field;
  }

  return {
    ok: true,
    raw: input,
    expression: tokens.join(' '),
    timezone,
    hasEmbeddedTz: embeddedTz !== undefined,
    fields: parsedFields as ParsedCronSuccess['fields'],
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function joinNaturalList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function isContiguous(values: number[]): boolean {
  if (values.length < 2) return false;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] !== values[i - 1] + 1) return false;
  }
  return true;
}

function describeNumberField(
  field: ParsedCronField,
  unit: string,
  formatVal: (v: number) => string = (v) => String(v),
): string {
  if (field.wildcard) {
    return `Every ${unit}`;
  }
  const stepMatch = /^\*\/(\d+)$/.exec(field.raw);
  if (stepMatch) {
    const step = Number(stepMatch[1]);
    return step === 1 ? `Every ${unit}` : `Every ${step} ${unit}s`;
  }
  if (field.values.length >= 3 && isContiguous(field.values)) {
    return `${formatVal(field.values[0])} through ${formatVal(field.values[field.values.length - 1])}`;
  }
  return joinNaturalList(field.values.map(formatVal));
}

function describeDayOfWeek(field: ParsedCronField): string {
  if (field.wildcard) return 'Every day of the week';
  const sorted = [...field.values].sort((a, b) => a - b);
  if (sorted.length === 5 && sorted.every((v, i) => v === i + 1)) {
    return 'Monday through Friday';
  }
  if (sorted.length === 2 && sorted[0] === 0 && sorted[1] === 6) {
    return 'Saturday and Sunday';
  }
  if (sorted.length >= 3 && isContiguous(sorted)) {
    return `${WEEKDAY_NAMES[sorted[0]]} through ${WEEKDAY_NAMES[sorted[sorted.length - 1]]}`;
  }
  return joinNaturalList(sorted.map((v) => WEEKDAY_NAMES[v] ?? String(v)));
}

function describeTimeClause(minute: ParsedCronField, hour: ParsedCronField): string {
  if (minute.wildcard && hour.wildcard) {
    return 'Every minute';
  }
  const minStep = /^\*\/(\d+)$/.exec(minute.raw);
  if (minStep && hour.wildcard) {
    const n = Number(minStep[1]);
    return n === 1 ? 'Every minute' : `Every ${n} minutes`;
  }
  if (minute.values.length === 1 && hour.values.length === 1) {
    return `At ${pad2(hour.values[0])}:${pad2(minute.values[0])}`;
  }
  if (minute.values.length === 1 && !hour.wildcard) {
    const mm = pad2(minute.values[0]);
    if (isContiguous(hour.values) && hour.values.length >= 3) {
      return `At minute ${mm}, every hour from ${pad2(hour.values[0])}:${mm} through ${pad2(hour.values[hour.values.length - 1])}:${mm}`;
    }
    const times = hour.values.map((h) => `${pad2(h)}:${mm}`);
    return `At ${joinNaturalList(times)}`;
  }
  if (minute.values.length === 1 && hour.wildcard) {
    return `At minute ${minute.values[0]} past every hour`;
  }

  const minDesc = describeNumberField(minute, 'minute');
  const hourDesc = hour.wildcard
    ? 'of every hour'
    : `during hour${hour.values.length > 1 ? 's' : ''} ${describeNumberField(hour, 'hour', pad2)}`;
  return `${minDesc} ${hourDesc}`;
}

/**
 * Generates an English human-readable summary and per-field breakdown for a cron expression.
 */
export function describeCronExpression(
  input: string | ParsedCronSuccess,
  fallbackTimezone = 'UTC',
): DescribeCronResult {
  const parsed =
    typeof input === 'string' ? parseCronExpression(input, fallbackTimezone) : input;
  if (!parsed.ok) {
    return parsed;
  }

  const { minute, hour, dayOfMonth, month, dayOfWeek } = parsed.fields;
  const clauses: string[] = [describeTimeClause(minute, hour)];

  const domRestricted = !dayOfMonth.wildcard;
  const dowRestricted = !dayOfWeek.wildcard;

  if (domRestricted && dowRestricted) {
    clauses.push(
      `on day ${describeNumberField(dayOfMonth, 'day')} of the month or on ${describeDayOfWeek(dayOfWeek)}`,
    );
  } else if (domRestricted) {
    clauses.push(`on day ${describeNumberField(dayOfMonth, 'day')} of the month`);
  } else if (dowRestricted) {
    clauses.push(describeDayOfWeek(dayOfWeek));
  }

  if (!month.wildcard) {
    clauses.push(`in ${describeNumberField(month, 'month', (m) => MONTH_NAMES[m] ?? String(m))}`);
  }

  const note =
    domRestricted && dowRestricted
      ? 'Both day-of-month and day-of-week are restricted; standard cron runs when either matches (OR).'
      : undefined;

  return {
    ok: true,
    expression: parsed.expression,
    timezone: parsed.timezone,
    summary: `${clauses.join(', ')} (${parsed.timezone})`,
    fieldDescriptions: {
      minute: describeNumberField(minute, 'minute'),
      hour: hour.wildcard ? 'Every hour' : describeNumberField(hour, 'hour', pad2),
      dayOfMonth: dayOfMonth.wildcard
        ? 'Every day of the month'
        : `Day ${describeNumberField(dayOfMonth, 'day')}`,
      month: month.wildcard
        ? 'Every month'
        : describeNumberField(month, 'month', (m) => MONTH_NAMES[m] ?? String(m)),
      dayOfWeek: describeDayOfWeek(dayOfWeek),
    },
    ...(note ? { note } : {}),
  };
}

interface ZonedParts {
  year: number;
  month: number;
  dayOfMonth: number;
  hour: number;
  minute: number;
  dayOfWeek: number;
  weekdayLabel: string;
}

function getZonedParts(epochMs: number, formatter: Intl.DateTimeFormat): ZonedParts {
  const parts = formatter.formatToParts(new Date(epochMs));
  let year = 0;
  let month = 0;
  let dayOfMonth = 0;
  let hour = 0;
  let minute = 0;
  let weekdayLabel = 'Sun';

  for (const part of parts) {
    switch (part.type) {
      case 'year':
        year = Number(part.value);
        break;
      case 'month':
        month = Number(part.value);
        break;
      case 'day':
        dayOfMonth = Number(part.value);
        break;
      case 'hour':
        hour = Number(part.value) % 24;
        break;
      case 'minute':
        minute = Number(part.value);
        break;
      case 'weekday':
        weekdayLabel = part.value;
        break;
      default:
        break;
    }
  }

  const dayOfWeek = SHORT_WEEKDAY_TO_INDEX[weekdayLabel] ?? new Date(epochMs).getUTCDay();
  return { year, month, dayOfMonth, hour, minute, dayOfWeek, weekdayLabel };
}

function formatOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = pad2(Math.floor(abs / 60));
  const mm = pad2(abs % 60);
  return `UTC${sign}${hh}:${mm}`;
}

function formatZonedParts(parts: ZonedParts): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.dayOfMonth)} ${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

function formatUtcDateTime(epochMs: number): string {
  const d = new Date(epochMs);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

function matchesCalendarDay(
  fields: ParsedCronSuccess['fields'],
  dayOfMonth: number,
  dayOfWeek: number,
  domSet: Set<number>,
  dowSet: Set<number>,
): boolean {
  const domMatch = domSet.has(dayOfMonth);
  const dowMatch = dowSet.has(dayOfWeek);

  if (fields.dayOfMonth.wildcard && fields.dayOfWeek.wildcard) {
    return true;
  }
  if (fields.dayOfMonth.wildcard) {
    return dowMatch;
  }
  if (fields.dayOfWeek.wildcard) {
    return domMatch;
  }
  return domMatch || dowMatch;
}

const MAX_SEARCH_YEARS_MS = 5 * 366 * 24 * 60 * 60 * 1000;
const MAX_STEPS = 250_000;

/**
 * Computes the next N execution timestamps in the target IANA timezone using pure `Intl.DateTimeFormat`.
 */
export function getNextRunsInZone(
  input: string | ParsedCronSuccess,
  opts: { count?: number; from?: Date; timezone?: string } = {},
): NextRunsResult {
  const count = opts.count ?? 10;
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    return {
      ok: false,
      error: `Run count must be an integer between 1 and 100 (received ${count}).`,
    };
  }

  const baseDate = opts.from ?? new Date();
  if (Number.isNaN(baseDate.getTime())) {
    return {
      ok: false,
      error: 'Invalid reference start timestamp.',
    };
  }

  let parsed: ParsedCronSuccess;
  if (typeof input === 'string') {
    const res = parseCronExpression(input, opts.timezone ?? 'UTC');
    if (!res.ok) return res;
    parsed = res;
  } else {
    parsed = input;
  }

  const effectiveTimezone = (opts.timezone ?? parsed.timezone).trim();
  if (!isValidIanaTimeZone(effectiveTimezone)) {
    return {
      ok: false,
      error: `Invalid IANA timezone "${effectiveTimezone}".`,
      field: 'timezone',
    };
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: effectiveTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const minuteSet = new Set(parsed.fields.minute.values);
  const hourSet = new Set(parsed.fields.hour.values);
  const domSet = new Set(parsed.fields.dayOfMonth.values);
  const monthSet = new Set(parsed.fields.month.values);
  const dowSet = new Set(parsed.fields.dayOfWeek.values);

  const runs: CronRunInstance[] = [];
  const startMs = Math.floor(baseDate.getTime() / 60_000) * 60_000 + 60_000;
  const maxEpochMs = startMs + MAX_SEARCH_YEARS_MS;
  let candidateMs = startMs;

  for (let step = 0; step < MAX_STEPS && candidateMs <= maxEpochMs && runs.length < count; step += 1) {
    const current = getZonedParts(candidateMs, formatter);
    const monthMatches = monthSet.has(current.month);
    const dayMatches = matchesCalendarDay(
      parsed.fields,
      current.dayOfMonth,
      current.dayOfWeek,
      domSet,
      dowSet,
    );

    if (!monthMatches || !dayMatches) {
      const minutesToLateDay = (23 - current.hour) * 60 + (59 - current.minute);
      if (minutesToLateDay > 180) {
        candidateMs += (minutesToLateDay - 180) * 60_000;
        continue;
      }
      if (minutesToLateDay > 0) {
        const probeMs = candidateMs + minutesToLateDay * 60_000;
        const probe = getZonedParts(probeMs, formatter);
        if (
          probe.year === current.year &&
          probe.month === current.month &&
          probe.dayOfMonth === current.dayOfMonth
        ) {
          candidateMs = probeMs + 60_000;
          continue;
        }
      }
      candidateMs += 60_000;
      continue;
    }

    if (!hourSet.has(current.hour)) {
      if (current.minute < 59) {
        const probeMs = candidateMs + (59 - current.minute) * 60_000;
        const probe = getZonedParts(probeMs, formatter);
        if (
          probe.year === current.year &&
          probe.month === current.month &&
          probe.dayOfMonth === current.dayOfMonth &&
          probe.hour === current.hour
        ) {
          candidateMs = probeMs + 60_000;
          continue;
        }
      }
      candidateMs += 60_000;
      continue;
    }

    if (!minuteSet.has(current.minute)) {
      const nextMinute = parsed.fields.minute.values.find((m) => m > current.minute);
      if (nextMinute !== undefined) {
        const probeMs = candidateMs + (nextMinute - current.minute) * 60_000;
        const probe = getZonedParts(probeMs, formatter);
        if (
          probe.year === current.year &&
          probe.month === current.month &&
          probe.dayOfMonth === current.dayOfMonth &&
          probe.hour === current.hour &&
          probe.minute === nextMinute
        ) {
          candidateMs = probeMs;
          continue;
        }
      } else if (current.minute < 59) {
        const probeMs = candidateMs + (59 - current.minute) * 60_000;
        const probe = getZonedParts(probeMs, formatter);
        if (
          probe.year === current.year &&
          probe.month === current.month &&
          probe.dayOfMonth === current.dayOfMonth &&
          probe.hour === current.hour
        ) {
          candidateMs = probeMs + 60_000;
          continue;
        }
      }
      candidateMs += 60_000;
      continue;
    }

    const localAsUtc = Date.UTC(
      current.year,
      current.month - 1,
      current.dayOfMonth,
      current.hour,
      current.minute,
    );
    const offsetMinutes = Math.round((localAsUtc - candidateMs) / 60_000);
    const zoneOffset = formatOffset(offsetMinutes);
    const zoneDateTime = formatZonedParts(current);
    const utcDateTime = formatUtcDateTime(candidateMs);

    runs.push({
      isoUtc: new Date(candidateMs).toISOString(),
      epochMs: candidateMs,
      timezone: effectiveTimezone,
      zoneDateTime,
      utcDateTime,
      zoneWeekday: current.weekdayLabel,
      zoneOffset,
      zoneFormatted: `${zoneDateTime} (${current.weekdayLabel}, ${zoneOffset})`,
      utcFormatted: `${utcDateTime} UTC`,
    });

    candidateMs += 60_000;
  }

  if (runs.length === 0) {
    return {
      ok: false,
      error: `No matching execution found within 5 years for "${parsed.expression}" in ${effectiveTimezone}. Verify day-of-month/month combinations (such as Feb 30/31).`,
      field: 'expression',
    };
  }

  return {
    ok: true,
    expression: parsed.expression,
    timezone: effectiveTimezone,
    runs,
  };
}
