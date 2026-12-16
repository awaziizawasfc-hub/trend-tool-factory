export type TriageProfile = 'general' | 'crm' | 'join' | 'ai';
export type DelimiterOption = 'auto' | ',' | '\t' | ';' | '|';
export type IssueSeverity = 'critical' | 'high' | 'medium' | 'low';

interface CsvParseError {
  type: 'Quotes';
  row: number;
  code: string;
  message: string;
}

function parseCsvGrid(
  text: string,
  delimiter: string,
): { data: string[][]; errors: CsvParseError[] } {
  const rows: string[][] = [];
  const errors: CsvParseError[] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldStart = true;
  let quoteStartRow = 0;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (fieldStart && ch === '"') {
      inQuotes = true;
      fieldStart = false;
      quoteStartRow = rows.length;
      continue;
    }

    if (ch === delimiter) {
      row.push(field);
      field = '';
      fieldStart = true;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      fieldStart = true;
      continue;
    }

    if (ch === '"') {
      errors.push({
        type: 'Quotes',
        row: rows.length,
        code: 'InvalidQuotes',
        message: 'Unexpected quotation mark inside unquoted CSV field.',
      });
    }

    field += ch;
    fieldStart = false;
  }

  if (inQuotes) {
    errors.push({
      type: 'Quotes',
      row: quoteStartRow,
      code: 'MissingQuotes',
      message: 'Unclosed quotation mark before end of input.',
    });
  }

  if (field.length > 0 || row.length > 0 || !fieldStart) {
    row.push(field);
    rows.push(row);
  }

  return { data: rows, errors };
}

function serializeCsvGrid(rows: string[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          if (/[",\r\n]/.test(cell)) {
            return `"${cell.replace(/"/g, '""')}"`;
          }
          return cell;
        })
        .join(','),
    )
    .join('\n');
}

export type IssueType =
  | 'malformed-quoting'
  | 'jagged-row-length'
  | 'duplicate-header'
  | 'blank-header'
  | 'blank-row'
  | 'utf8-bom-detected'
  | 'date-format-conflict'
  | 'ambiguous-date-order'
  | 'mixed-date-formats'
  | 'date-order-inferred'
  | 'invalid-calendar-date'
  | 'excel-scientific-notation'
  | 'leading-zero-truncation-risk'
  | 'normalized-key-collision'
  | 'trailing-whitespace'
  | 'invisible-unicode'
  | 'formula-injection'
  | 'spreadsheet-error'
  | 'null-sentinel-mix'
  | 'decimal-locale-conflict'
  | 'mixed-column-type'
  | 'email-format-issue'
  | 'phone-format-drift'
  | 'encoding-mojibake'
  | 'duplicate-normalized-row';

export interface CellEvidence {
  rowNumber: number; // 1-based physical CSV line (1 = header, >=2 = data)
  dataRowIndex: number; // 1-based data row index
  columnIndex: number;
  columnName: string;
  rawValue: string;
  normalizedValue?: string;
  detail: string;
}

export interface CellFlag {
  id: string;
  issueType: IssueType;
  severity: IssueSeverity;
  columnIndex: number;
  columnName: string;
  rowNumber: number;
  dataRowIndex: number;
  rawValue: string;
  downstreamRisk: string;
  message: string;
}

export interface TriageIssueGroup {
  id: string;
  issueType: IssueType;
  severity: IssueSeverity;
  profileRelevance: number;
  columnIndex: number | null;
  columnName: string;
  title: string;
  downstreamRisk: string;
  guidance: string;
  affectedRows: number[];
  sampleValues: string[];
  evidence: CellEvidence[];
}

export interface ColumnProfile {
  index: number;
  name: string;
  nonEmptyCount: number;
  emptyCount: number;
  uniqueRawCount: number;
  dominantType: string;
  inferredDateConvention?: 'DMY' | 'MDY' | 'ISO' | 'AMBIGUOUS' | 'CONFLICT';
  issueCount: number;
  highestSeverity: IssueSeverity | 'clean';
}

export interface ParsedCsvRow {
  rowNumber: number;
  dataRowIndex: number;
  cells: string[];
  isBlankRow: boolean;
  isJagged: boolean;
}

export interface TriageSummary {
  profile: TriageProfile;
  detectedDelimiter: string;
  delimiterLabel: string;
  hadBom: boolean;
  totalDataRows: number;
  totalColumns: number;
  totalIssues: number;
  totalFlaggedCells: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  cleanRowCount: number;
  verdict: 'blocked' | 'review-required' | 'clean';
}

export interface TriageReport {
  ok: true;
  schemaVersion: '1.0';
  summary: TriageSummary;
  headers: string[];
  columns: ColumnProfile[];
  rows: ParsedCsvRow[];
  issueGroups: TriageIssueGroup[];
  cellFlags: CellFlag[];
  cellFlagsByCoord: Record<string, CellFlag[]>;
  rowFlagsByRowNumber: Record<number, CellFlag[]>;
}

export interface TriageError {
  ok: false;
  error: string;
}

export type TriageResult = TriageReport | TriageError;

export interface AnalyzeOptions {
  profile?: TriageProfile;
  delimiter?: DelimiterOption;
}

const SEVERITY_WEIGHT: Record<IssueSeverity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const SPREADSHEET_ERRORS = new Set([
  '#N/A',
  '#N/A N/A',
  '#VALUE!',
  '#REF!',
  '#DIV/0!',
  '#NAME?',
  '#NUM!',
  '#NULL!',
  '#SPILL!',
  '#CALC!',
  '#GETTING_DATA',
]);

const NULL_SENTINELS = new Set(['null', 'n/a', 'na', 'none', 'nil', 'undefined', 'nan', '-']);

const MOJIBAKE_REGEX =
  /(?:\uFFFD|Ã[\u0080-\u00BF]|Â[\u0080-\u00BF]|â€[™œ”˜“•]|â€”|â€“|Ã©|Ã¨|Ã¼|Ã¶|Ã¤|Ã±|Ã¡|Ã³)/;

const INVISIBLE_UNICODE_REGEX = /[\u00A0\u200B-\u200D\u2060\uFEFF\u00AD\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const SCIENTIFIC_REGEX = /^[+-]?\d+(?:\.\d+)?[eE][+-]?\d+$/;

const ISO_DATE_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

const NUMERIC_DATE_REGEX = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{2,4})$/;

const EMAIL_LIKE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STRICT_EMAIL_REGEX = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

const ID_HEADER_REGEX =
  /(?:^|_|-|\b)(id|sku|upc|ean|isbn|gtin|barcode|code|key|handle|account|card|phone|tel|zip|postal|serial|badge|emp)(?:$|_|-|\b)/i;

const PHONE_HEADER_REGEX = /(?:phone|tel|mobile|cell|whatsapp|sms|contact_num)/i;
const EMAIL_HEADER_REGEX = /(?:email|e_mail|mail)/i;

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function delimiterDisplayName(delim: string): string {
  switch (delim) {
    case ',':
      return 'Comma (,)';
    case '\t':
      return 'Tab (\\t)';
    case ';':
      return 'Semicolon (;)';
    case '|':
      return 'Pipe (|)';
    default:
      return JSON.stringify(delim);
  }
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const fullYear = year < 100 ? 2000 + year : year;
  const maxDay = new Date(Date.UTC(fullYear, month, 0)).getUTCDate();
  return day <= maxDay;
}

function isFormulaInjectionCandidate(raw: string): boolean {
  if (!raw) return false;
  const first = raw[0];
  if (first === '=' || first === '@' || first === '\t' || first === '\r') {
    return true;
  }
  if (first === '+' || first === '-') {
    const trimmed = raw.trim();
    // Plain signed numeric values like -42.5 or +10 are safe numbers, not formulas.
    if (/^[+-]\d+(?:[.,]\d+)?$/.test(trimmed)) {
      return false;
    }
    // International phone numbers like +1-415-555-0192 or +44 20 7946 0958 should not trigger formula injection.
    if (first === '+' && /^\+\d{1,3}(?:[\s.-]?\(?\d{2,4}\)?){2,5}$/.test(trimmed)) {
      return false;
    }
    return true;
  }
  return false;
}

type CellKind =
  | 'empty'
  | 'null-sentinel'
  | 'error'
  | 'scientific'
  | 'iso-date'
  | 'numeric-date'
  | 'integer'
  | 'decimal-us'
  | 'decimal-eu'
  | 'currency'
  | 'boolean'
  | 'email'
  | 'phone'
  | 'string';

interface CellAnalysis {
  kind: CellKind;
  trimmed: string;
  hasEdgeWhitespace: boolean;
  hasInvisibleChars: boolean;
  hasMojibake: boolean;
  hasFormulaPrefix: boolean;
  dateMatch?: {
    part1: number;
    part2: number;
    year: number;
    separator: string;
    yearDigits: number;
  };
  isoMatch?: {
    year: number;
    month: number;
    day: number;
  };
}

function analyzeCellValue(raw: string): CellAnalysis {
  const hasEdgeWhitespace = raw !== raw.trim();
  const hasInvisibleChars = INVISIBLE_UNICODE_REGEX.test(raw);
  const trimmed = raw.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim();
  const hasMojibake = MOJIBAKE_REGEX.test(raw);
  const hasFormulaPrefix = isFormulaInjectionCandidate(raw);

  if (trimmed.length === 0) {
    return {
      kind: 'empty',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  const upper = trimmed.toUpperCase();
  if (SPREADSHEET_ERRORS.has(upper)) {
    return {
      kind: 'error',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  if (NULL_SENTINELS.has(trimmed.toLowerCase())) {
    return {
      kind: 'null-sentinel',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  if (SCIENTIFIC_REGEX.test(trimmed)) {
    return {
      kind: 'scientific',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  const iso = ISO_DATE_REGEX.exec(trimmed);
  if (iso) {
    return {
      kind: 'iso-date',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
      isoMatch: {
        year: Number(iso[1]),
        month: Number(iso[2]),
        day: Number(iso[3]),
      },
    };
  }

  const numDate = NUMERIC_DATE_REGEX.exec(trimmed);
  if (numDate) {
    return {
      kind: 'numeric-date',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
      dateMatch: {
        part1: Number(numDate[1]),
        part2: Number(numDate[3]),
        year: Number(numDate[4]),
        separator: numDate[2],
        yearDigits: numDate[4].length,
      },
    };
  }

  if (/^(?:true|false|yes|no)$/i.test(trimmed)) {
    return {
      kind: 'boolean',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  if (/^[+-]?\d+$/.test(trimmed)) {
    return {
      kind: 'integer',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  // US decimal: 149.50, 1,299.00, .50
  if (/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d+$/.test(trimmed)) {
    return {
      kind: 'decimal-us',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  // EU decimal: 149,50 or 1.299,00
  if (/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,4}$/.test(trimmed)) {
    return {
      kind: 'decimal-eu',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  if (/^[$€£¥]\s*[+-]?\d[\d.,]*$/.test(trimmed)) {
    return {
      kind: 'currency',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  if (trimmed.includes('@') && /^[^\s@]+@[^\s@]+$/.test(trimmed)) {
    return {
      kind: 'email',
      trimmed,
      hasEdgeWhitespace,
      hasInvisibleChars,
      hasMojibake,
      hasFormulaPrefix,
    };
  }

  if (/^(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}$/.test(trimmed)) {
    const digitCount = trimmed.replace(/\D/g, '').length;
    if (digitCount >= 7 && digitCount <= 15) {
      return {
        kind: 'phone',
        trimmed,
        hasEdgeWhitespace,
        hasInvisibleChars,
        hasMojibake,
        hasFormulaPrefix,
      };
    }
  }

  return {
    kind: 'string',
    trimmed,
    hasEdgeWhitespace,
    hasInvisibleChars,
    hasMojibake,
    hasFormulaPrefix,
  };
}

function canonicalKeyValue(raw: string): string {
  const cleaned = raw
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  if (/^\d+$/.test(cleaned)) {
    const stripped = cleaned.replace(/^0+/, '');
    return stripped === '' ? '0' : stripped;
  }
  return cleaned;
}

function computeProfileRelevance(profile: TriageProfile, issueType: IssueType, severity: IssueSeverity): number {
  const base = SEVERITY_WEIGHT[severity] * 10;
  if (profile === 'crm') {
    if (
      issueType === 'excel-scientific-notation' ||
      issueType === 'ambiguous-date-order' ||
      issueType === 'date-format-conflict' ||
      issueType === 'phone-format-drift' ||
      issueType === 'email-format-issue' ||
      issueType === 'normalized-key-collision'
    ) {
      return base + 8;
    }
  } else if (profile === 'join') {
    if (
      issueType === 'normalized-key-collision' ||
      issueType === 'leading-zero-truncation-risk' ||
      issueType === 'trailing-whitespace' ||
      issueType === 'invisible-unicode' ||
      issueType === 'duplicate-normalized-row' ||
      issueType === 'duplicate-header'
    ) {
      return base + 8;
    }
  } else if (profile === 'ai') {
    if (
      issueType === 'encoding-mojibake' ||
      issueType === 'spreadsheet-error' ||
      issueType === 'mixed-column-type' ||
      issueType === 'null-sentinel-mix' ||
      issueType === 'jagged-row-length' ||
      issueType === 'duplicate-header'
    ) {
      return base + 8;
    }
  }
  return base;
}

function inferDelimiter(text: string): string {
  const candidates = [',', '\t', ';', '|'];
  const lines = text
    .split(/\r\n|\n|\r/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 12);

  if (lines.length === 0) return ',';

  let bestDelim = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const parsed = parseCsvGrid(lines.join('\n'), delim);
    const counts = parsed.data.map((r) => r.length);
    if (counts.length === 0) continue;
    const first = counts[0];
    if (first <= 1) continue;
    const matchingRows = counts.filter((c) => c === first).length;
    const score = matchingRows * 10 + Math.min(first, 20);
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

/**
 * Deterministically analyzes raw CSV/TSV text for silent data damage, unresolvable ambiguities,
 * lookup collisions, and ingestion footguns without mutating any user values.
 */
export function analyzeCsvText(rawInput: string, options: AnalyzeOptions = {}): TriageResult {
  const profile: TriageProfile = options.profile ?? 'general';
  const requestedDelimiter: DelimiterOption = options.delimiter ?? 'auto';

  if (typeof rawInput !== 'string' || rawInput.trim().length === 0) {
    return {
      ok: false,
      error: 'Paste CSV or TSV text (or load a local file) to run ambiguity triage.',
    };
  }

  const hadBom = rawInput.startsWith('\uFEFF');
  const cleanedText = hadBom ? rawInput.slice(1) : rawInput;
  const normalizedLineEndings = cleanedText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const detectedDelimiter =
    requestedDelimiter === 'auto' ? inferDelimiter(normalizedLineEndings) : requestedDelimiter;

  const parsed = parseCsvGrid(normalizedLineEndings, detectedDelimiter);

  const rawRows = parsed.data;
  while (
    rawRows.length > 0 &&
    rawRows[rawRows.length - 1].length === 1 &&
    rawRows[rawRows.length - 1][0] === ''
  ) {
    rawRows.pop();
  }

  if (rawRows.length === 0) {
    return {
      ok: false,
      error: 'No CSV rows detected. Check delimiter settings or input text.',
    };
  }

  const headerRowIdx = rawRows.findIndex((r) => r.some((cell) => cell.trim() !== ''));
  if (headerRowIdx === -1) {
    return {
      ok: false,
      error: 'Input contains only blank lines — add a header row and data rows.',
    };
  }

  const rawHeaders = rawRows[headerRowIdx];
  const headers = rawHeaders.map((h, idx) => {
    const trimmed = h.trim();
    return trimmed.length > 0 ? trimmed : `column_${idx + 1}`;
  });

  const dataSlice = rawRows.slice(headerRowIdx + 1);
  if (dataSlice.length === 0) {
    return {
      ok: false,
      error: 'CSV contains a header row only — add at least one data row to analyze.',
    };
  }

  const rows: ParsedCsvRow[] = dataSlice.map((cells, idx) => {
    const rowNumber = headerRowIdx + idx + 2;
    const isBlankRow = cells.every((c) => c.trim() === '');
    const isJagged = !isBlankRow && cells.length !== headers.length;
    return {
      rowNumber,
      dataRowIndex: idx + 1,
      cells,
      isBlankRow,
      isJagged,
    };
  });

  const maxColumns = Math.max(headers.length, ...rows.map((r) => r.cells.length));
  const paddedHeaders = [...headers];
  for (let i = headers.length; i < maxColumns; i += 1) {
    paddedHeaders.push(`extra_col_${i + 1}`);
  }

  const cellFlags: CellFlag[] = [];
  const issueGroups: TriageIssueGroup[] = [];

  const addIssueGroup = (params: {
    issueType: IssueType;
    severity: IssueSeverity;
    columnIndex: number | null;
    columnName: string;
    title: string;
    downstreamRisk: string;
    guidance: string;
    evidence: CellEvidence[];
    flagCells?: boolean;
  }) => {
    const uniqueRows = Array.from(new Set(params.evidence.map((e) => e.rowNumber))).sort((a, b) => a - b);
    const sampleValues = Array.from(
      new Set(params.evidence.map((e) => e.rawValue).filter((v) => v !== '')),
    ).slice(0, 6);
    const groupKey = `${params.columnName}|${params.issueType}|${uniqueRows.slice(0, 5).join(',')}`;
    const id = `triage-${params.issueType}-${fnv1aHex(groupKey)}`;

    issueGroups.push({
      id,
      issueType: params.issueType,
      severity: params.severity,
      profileRelevance: computeProfileRelevance(profile, params.issueType, params.severity),
      columnIndex: params.columnIndex,
      columnName: params.columnName,
      title: params.title,
      downstreamRisk: params.downstreamRisk,
      guidance: params.guidance,
      affectedRows: uniqueRows,
      sampleValues,
      evidence: params.evidence,
    });

    if (params.flagCells !== false) {
      for (const ev of params.evidence) {
        if (ev.columnIndex >= 0 && ev.dataRowIndex >= 1) {
          cellFlags.push({
            id: `${id}-r${ev.rowNumber}-c${ev.columnIndex}`,
            issueType: params.issueType,
            severity: params.severity,
            columnIndex: ev.columnIndex,
            columnName: ev.columnName,
            rowNumber: ev.rowNumber,
            dataRowIndex: ev.dataRowIndex,
            rawValue: ev.rawValue,
            downstreamRisk: params.downstreamRisk,
            message: ev.detail,
          });
        }
      }
    }
  };

  if (hadBom) {
    addIssueGroup({
      issueType: 'utf8-bom-detected',
      severity: 'low',
      columnIndex: null,
      columnName: '(file)',
      title: 'UTF-8 Byte Order Mark (BOM) detected at start of file',
      downstreamRisk: 'First column header matching failure in naive CLI/SQL parsers',
      guidance: 'Strip leading \\uFEFF before strict header matching or save as UTF-8 without BOM.',
      evidence: [
        {
          rowNumber: headerRowIdx + 1,
          dataRowIndex: 0,
          columnIndex: 0,
          columnName: paddedHeaders[0],
          rawValue: `\\uFEFF${rawHeaders[0] ?? ''}`,
          detail: 'File begins with UTF-8 BOM (0xEF 0xBB 0xBF).',
        },
      ],
      flagCells: false,
    });
  }

  // PapaParse syntax / quote errors
  const quoteErrors = parsed.errors.filter((e) => e.type === 'Quotes');
  if (quoteErrors.length > 0) {
    addIssueGroup({
      issueType: 'malformed-quoting',
      severity: 'critical',
      columnIndex: null,
      columnName: '(structure)',
      title: `Malformed CSV quoting (${quoteErrors.length} parser warning${quoteErrors.length === 1 ? '' : 's'})`,
      downstreamRisk: 'Merged rows, shifted columns, and silent record loss during import',
      guidance: 'Verify unescaped double quotes inside cells or missing closing quotes.',
      evidence: quoteErrors.slice(0, 20).map((err) => ({
        rowNumber: (err.row ?? 0) + 1,
        dataRowIndex: Math.max(0, (err.row ?? 0) - headerRowIdx),
        columnIndex: 0,
        columnName: '(structure)',
        rawValue: err.code,
        detail: err.message,
      })),
      flagCells: false,
    });
  }

  // Blank or duplicate header checks
  const blankHeaderIndices = rawHeaders
    .map((h, idx) => ({ h, idx }))
    .filter(({ h }) => h.trim() === '');
  if (blankHeaderIndices.length > 0) {
    addIssueGroup({
      issueType: 'blank-header',
      severity: 'high',
      columnIndex: null,
      columnName: '(headers)',
      title: `Blank column header name (${blankHeaderIndices.length} column${blankHeaderIndices.length === 1 ? '' : 's'})`,
      downstreamRisk: 'Keyless JSON objects or failed schema mapping on import',
      guidance: 'Assign explicit snake_case or canonical names to every header column.',
      evidence: blankHeaderIndices.map(({ idx }) => ({
        rowNumber: headerRowIdx + 1,
        dataRowIndex: 0,
        columnIndex: idx,
        columnName: paddedHeaders[idx],
        rawValue: '""',
        detail: `Column #${idx + 1} header is blank; assigned placeholder "${paddedHeaders[idx]}".`,
      })),
      flagCells: false,
    });
  }

  const headerGroups = new Map<string, number[]>();
  rawHeaders.forEach((h, idx) => {
    const norm = h.trim().toLowerCase();
    if (!norm) return;
    const list = headerGroups.get(norm) ?? [];
    list.push(idx);
    headerGroups.set(norm, list);
  });

  for (const [normHeader, indices] of headerGroups.entries()) {
    if (indices.length > 1) {
      addIssueGroup({
        issueType: 'duplicate-header',
        severity: 'critical',
        columnIndex: indices[1],
        columnName: rawHeaders[indices[0]].trim(),
        title: `Duplicate header "${rawHeaders[indices[0]].trim()}" across columns ${indices.map((i) => `#${i + 1}`).join(', ')}`,
        downstreamRisk: 'Silent column overwrite when parsing rows into objects/JSON',
        guidance: 'Rename duplicate columns distinctly before importing into SQL, CRM, or RAG pipelines.',
        evidence: indices.map((colIdx) => ({
          rowNumber: headerRowIdx + 1,
          dataRowIndex: 0,
          columnIndex: colIdx,
          columnName: paddedHeaders[colIdx],
          rawValue: rawHeaders[colIdx],
          normalizedValue: normHeader,
          detail: `Header "${rawHeaders[colIdx]}" collides with another column at index ${colIdx + 1}.`,
        })),
        flagCells: false,
      });
    }
  }

  // Blank interior rows & jagged row checks
  const blankRows = rows.filter((r) => r.isBlankRow);
  if (blankRows.length > 0) {
    addIssueGroup({
      issueType: 'blank-row',
      severity: 'low',
      columnIndex: null,
      columnName: '(structure)',
      title: `${blankRows.length} blank row${blankRows.length === 1 ? '' : 's'} inside CSV body`,
      downstreamRisk: 'Premature EOF or null-record insertion in strict importers',
      guidance: 'Remove empty separator lines before automated pipeline ingestion.',
      evidence: blankRows.map((r) => ({
        rowNumber: r.rowNumber,
        dataRowIndex: r.dataRowIndex,
        columnIndex: 0,
        columnName: '(row)',
        rawValue: '(empty row)',
        detail: `Line ${r.rowNumber} has no non-whitespace values.`,
      })),
      flagCells: false,
    });
  }

  const jaggedRows = rows.filter((r) => r.isJagged);
  if (jaggedRows.length > 0) {
    addIssueGroup({
      issueType: 'jagged-row-length',
      severity: 'critical',
      columnIndex: null,
      columnName: '(structure)',
      title: `${jaggedRows.length} row${jaggedRows.length === 1 ? '' : 's'} with mismatched column count (expected ${headers.length})`,
      downstreamRisk: 'Shifted values, dropped trailing fields, or broken schema mapping',
      guidance: 'Inspect unquoted delimiters or missing cells in flagged rows.',
      evidence: jaggedRows.map((r) => ({
        rowNumber: r.rowNumber,
        dataRowIndex: r.dataRowIndex,
        columnIndex: Math.min(r.cells.length - 1, Math.max(0, headers.length - 1)),
        columnName: '(row)',
        rawValue: `${r.cells.length} cells`,
        detail: `Row ${r.rowNumber} has ${r.cells.length} fields instead of header count ${headers.length}.`,
      })),
      flagCells: false,
    });
  }

  // Per-column deep semantic audit
  const nonBlankRows = rows.filter((r) => !r.isBlankRow);
  const columnProfiles: ColumnProfile[] = [];

  for (let colIdx = 0; colIdx < maxColumns; colIdx += 1) {
    const colName = paddedHeaders[colIdx];
    const analyses: Array<{ row: ParsedCsvRow; raw: string; analysis: CellAnalysis }> = [];

    for (const row of nonBlankRows) {
      const raw = row.cells[colIdx] ?? '';
      analyses.push({ row, raw, analysis: analyzeCellValue(raw) });
    }

    const kindCounts = new Map<CellKind, number>();
    const rawValuesSet = new Set<string>();
    let emptyCount = 0;

    for (const entry of analyses) {
      const k = entry.analysis.kind;
      kindCounts.set(k, (kindCounts.get(k) ?? 0) + 1);
      if (k === 'empty') {
        emptyCount += 1;
      } else {
        rawValuesSet.add(entry.raw);
      }
    }

    const nonEmptyCount = analyses.length - emptyCount;
    const dominantKindEntry = Array.from(kindCounts.entries())
      .filter(([k]) => k !== 'empty' && k !== 'error' && k !== 'null-sentinel')
      .sort((a, b) => b[1] - a[1])[0];
    const dominantType = dominantKindEntry ? dominantKindEntry[0] : 'empty';

    // 1. Edge whitespace
    const edgeWhitespaceEv: CellEvidence[] = [];
    // 2. Invisible unicode
    const invisibleEv: CellEvidence[] = [];
    // 3. Mojibake
    const mojibakeEv: CellEvidence[] = [];
    // 4. Formula injection
    const formulaEv: CellEvidence[] = [];
    // 5. Spreadsheet errors
    const errorEv: CellEvidence[] = [];
    // 6. Scientific notation
    const scientificEv: CellEvidence[] = [];
    // 7. Null sentinels
    const sentinelKinds = new Map<string, CellEvidence[]>();
    // 8. Dates
    const dmyEvidence: Array<{ row: ParsedCsvRow; raw: string; detail: string }> = [];
    const mdyEvidence: Array<{ row: ParsedCsvRow; raw: string; detail: string }> = [];
    const ambiguousDateEv: CellEvidence[] = [];
    const invalidDateEv: CellEvidence[] = [];
    const isoDateEv: CellEvidence[] = [];
    const dateSeparators = new Set<string>();
    const dateYearDigitStyles = new Set<number>();

    // 9. Numeric formats & decimals
    const usDecimals: CellEvidence[] = [];
    const euDecimals: CellEvidence[] = [];
    const numericCount =
      (kindCounts.get('integer') ?? 0) +
      (kindCounts.get('decimal-us') ?? 0) +
      (kindCounts.get('decimal-eu') ?? 0) +
      (kindCounts.get('currency') ?? 0);

    // 10. Leading zeros & normalized keys
    const paddedZeroRows: CellEvidence[] = [];
    const unpaddedIntRows: CellEvidence[] = [];
    const normMap = new Map<string, Array<{ row: ParsedCsvRow; raw: string }>>();

    // 11. Email & Phone
    const badEmails: CellEvidence[] = [];
    const phoneWithCountry: CellEvidence[] = [];
    const phoneWithoutCountry: CellEvidence[] = [];

    for (const { row, raw, analysis } of analyses) {
      if (analysis.hasEdgeWhitespace && analysis.kind !== 'empty') {
        edgeWhitespaceEv.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          normalizedValue: analysis.trimmed,
          detail: `Leading/trailing whitespace around "${analysis.trimmed}" in "${colName}".`,
        });
      }

      if (analysis.hasInvisibleChars) {
        invisibleEv.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          normalizedValue: analysis.trimmed,
          detail: `Contains invisible Unicode/control character (e.g. ZWSP, NBSP, or BOM) in "${colName}".`,
        });
      }

      if (analysis.hasMojibake) {
        mojibakeEv.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `Suspected UTF-8/Latin-1 encoding corruption ("${raw}") in "${colName}".`,
        });
      }

      if (analysis.hasFormulaPrefix) {
        formulaEv.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `Cell starts with spreadsheet formula trigger ("${raw[0]}") — risk of formula execution or stripping on export.`,
        });
      }

      if (analysis.kind === 'error') {
        errorEv.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `Spreadsheet formula error literal "${analysis.trimmed}" exported directly into CSV.`,
        });
      }

      if (analysis.kind === 'empty') {
        const list = sentinelKinds.get('(empty)') ?? [];
        list.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: '""',
          detail: `Empty string cell in "${colName}".`,
        });
        sentinelKinds.set('(empty)', list);
      } else if (analysis.kind === 'null-sentinel') {
        const tokenKey = analysis.trimmed.toLowerCase();
        const list = sentinelKinds.get(tokenKey) ?? [];
        list.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `Null sentinel string "${analysis.trimmed}" in "${colName}".`,
        });
        sentinelKinds.set(tokenKey, list);
      }

      if (analysis.kind === 'scientific') {
        scientificEv.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `Scientific notation "${analysis.trimmed}" — likely irreversible Excel precision loss on numeric ID/SKU.`,
        });
      }

      if (analysis.kind === 'iso-date' && analysis.isoMatch) {
        const { year, month, day } = analysis.isoMatch;
        if (!isValidCalendarDate(year, month, day)) {
          invalidDateEv.push({
            rowNumber: row.rowNumber,
            dataRowIndex: row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: raw,
            detail: `Impossible ISO calendar date "${analysis.trimmed}".`,
          });
        } else {
          isoDateEv.push({
            rowNumber: row.rowNumber,
            dataRowIndex: row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: raw,
            detail: `ISO 8601 date "${analysis.trimmed}".`,
          });
        }
      }

      if (analysis.kind === 'numeric-date' && analysis.dateMatch) {
        const { part1, part2, year, separator, yearDigits } = analysis.dateMatch;
        dateSeparators.add(separator);
        dateYearDigitStyles.add(yearDigits);

        if (part1 === 0 || part2 === 0 || part1 > 31 || part2 > 31 || (part1 > 12 && part2 > 12)) {
          invalidDateEv.push({
            rowNumber: row.rowNumber,
            dataRowIndex: row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: raw,
            detail: `Out-of-range numeric date "${analysis.trimmed}".`,
          });
        } else if (part1 > 12 && part2 <= 12) {
          if (!isValidCalendarDate(year, part2, part1)) {
            invalidDateEv.push({
              rowNumber: row.rowNumber,
              dataRowIndex: row.dataRowIndex,
              columnIndex: colIdx,
              columnName: colName,
              rawValue: raw,
              detail: `Invalid DMY calendar date "${analysis.trimmed}".`,
            });
          } else {
            dmyEvidence.push({
              row,
              raw,
              detail: `First component ${part1} > 12 proves Day-First (DD/MM) format.`,
            });
          }
        } else if (part2 > 12 && part1 <= 12) {
          if (!isValidCalendarDate(year, part1, part2)) {
            invalidDateEv.push({
              rowNumber: row.rowNumber,
              dataRowIndex: row.dataRowIndex,
              columnIndex: colIdx,
              columnName: colName,
              rawValue: raw,
              detail: `Invalid MDY calendar date "${analysis.trimmed}".`,
            });
          } else {
            mdyEvidence.push({
              row,
              raw,
              detail: `Second component ${part2} > 12 proves Month-First (MM/DD) format.`,
            });
          }
        } else if (part1 !== part2) {
          ambiguousDateEv.push({
            rowNumber: row.rowNumber,
            dataRowIndex: row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: raw,
            detail: `"${analysis.trimmed}" is valid as both DD/MM and MM/DD (both components <= 12).`,
          });
        }
      }

      if (analysis.kind === 'decimal-us') {
        usDecimals.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `US/dot-decimal format "${analysis.trimmed}".`,
        });
      } else if (analysis.kind === 'decimal-eu') {
        euDecimals.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `European/comma-decimal format "${analysis.trimmed}".`,
        });
      }

      if (analysis.kind === 'integer') {
        if (/^0\d+$/.test(analysis.trimmed)) {
          paddedZeroRows.push({
            rowNumber: row.rowNumber,
            dataRowIndex: row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: raw,
            detail: `Zero-padded identifier "${analysis.trimmed}".`,
          });
        } else {
          unpaddedIntRows.push({
            rowNumber: row.rowNumber,
            dataRowIndex: row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: raw,
            detail: `Unpadded integer "${analysis.trimmed}".`,
          });
        }
      }

      if (analysis.kind !== 'empty' && analysis.kind !== 'error' && analysis.kind !== 'null-sentinel') {
        const key = canonicalKeyValue(raw);
        if (key) {
          const list = normMap.get(key) ?? [];
          list.push({ row, raw });
          normMap.set(key, list);
        }
      }

      if (
        (analysis.kind === 'email' || (EMAIL_HEADER_REGEX.test(colName) && analysis.kind !== 'empty' && analysis.kind !== 'error' && analysis.kind !== 'null-sentinel')) &&
        !STRICT_EMAIL_REGEX.test(analysis.trimmed) &&
        !EMAIL_LIKE_REGEX.test(analysis.trimmed)
      ) {
        badEmails.push({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `Malformed email syntax "${analysis.trimmed}" (missing valid TLD or invalid characters).`,
        });
      }

      if (analysis.kind === 'phone' || (PHONE_HEADER_REGEX.test(colName) && analysis.kind === 'integer')) {
        if (analysis.trimmed.startsWith('+')) {
          phoneWithCountry.push({
            rowNumber: row.rowNumber,
            dataRowIndex: row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: raw,
            detail: `International phone with country prefix "${analysis.trimmed}".`,
          });
        } else {
          phoneWithoutCountry.push({
            rowNumber: row.rowNumber,
            dataRowIndex: row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: raw,
            detail: `Phone "${analysis.trimmed}" lacks an explicit +country prefix.`,
          });
        }
      }
    }

    // Emit column-level findings
    if (scientificEv.length > 0) {
      const isIdentifierCol = ID_HEADER_REGEX.test(colName);
      addIssueGroup({
        issueType: 'excel-scientific-notation',
        severity: isIdentifierCol ? 'critical' : 'high',
        columnIndex: colIdx,
        columnName: colName,
        title: `Excel scientific-notation truncation in "${colName}" (${scientificEv.length} cell${scientificEv.length === 1 ? '' : 's'})`,
        downstreamRisk: 'Irreversible SKU / barcode / ID digit loss (trailing digits zeroed)',
        guidance: 'Do not re-save in Excel; recover original source text or import column explicitly as Text.',
        evidence: scientificEv,
      });
    }

    // Date resolution analysis
    let inferredDateConvention: ColumnProfile['inferredDateConvention'];
    if (invalidDateEv.length > 0) {
      addIssueGroup({
        issueType: 'invalid-calendar-date',
        severity: 'high',
        columnIndex: colIdx,
        columnName: colName,
        title: `Impossible calendar date in "${colName}" (${invalidDateEv.length} cell${invalidDateEv.length === 1 ? '' : 's'})`,
        downstreamRisk: 'Parser crash or silent null coercion on import',
        guidance: 'Correct invalid day/month bounds manually before parsing.',
        evidence: invalidDateEv,
      });
    }

    if (dmyEvidence.length > 0 && mdyEvidence.length > 0) {
      inferredDateConvention = 'CONFLICT';
      addIssueGroup({
        issueType: 'date-format-conflict',
        severity: 'critical',
        columnIndex: colIdx,
        columnName: colName,
        title: `Conflicting DD/MM and MM/DD date orders inside "${colName}"`,
        downstreamRisk: 'Guaranteed silent day/month inversion across rows',
        guidance: 'Both DD/MM (>12 first) and MM/DD (>12 second) appear in this column. Disambiguate at source and re-export as YYYY-MM-DD.',
        evidence: [
          ...dmyEvidence.map((d) => ({
            rowNumber: d.row.rowNumber,
            dataRowIndex: d.row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: d.raw,
            detail: d.detail,
          })),
          ...mdyEvidence.map((m) => ({
            rowNumber: m.row.rowNumber,
            dataRowIndex: m.row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: m.raw,
            detail: m.detail,
          })),
          ...ambiguousDateEv,
        ],
      });
    } else if (ambiguousDateEv.length > 0 && dmyEvidence.length === 0 && mdyEvidence.length === 0) {
      inferredDateConvention = 'AMBIGUOUS';
      addIssueGroup({
        issueType: 'ambiguous-date-order',
        severity: 'high',
        columnIndex: colIdx,
        columnName: colName,
        title: `Unresolvable DD/MM vs MM/DD dates in "${colName}" (${ambiguousDateEv.length} row${ambiguousDateEv.length === 1 ? '' : 's'})`,
        downstreamRisk: 'Silent day/month swapping (e.g. 04/05/2026 read as Apr 5 instead of May 4)',
        guidance: 'No row has a component > 12 to prove day-first vs month-first. Left un-mutated intentionally; verify locale and convert to ISO YYYY-MM-DD.',
        evidence: ambiguousDateEv,
      });
    } else if (dmyEvidence.length > 0 || mdyEvidence.length > 0) {
      const winner = dmyEvidence.length > 0 ? 'DMY' : 'MDY';
      inferredDateConvention = winner;
      if (ambiguousDateEv.length > 0) {
        const witness = (dmyEvidence[0] ?? mdyEvidence[0]);
        addIssueGroup({
          issueType: 'date-order-inferred',
          severity: 'low',
          columnIndex: colIdx,
          columnName: colName,
          title: `Dates in "${colName}" inferred as ${winner === 'DMY' ? 'DD/MM' : 'MM/DD'} via row ${witness.row.rowNumber} ("${witness.raw}")`,
          downstreamRisk: 'Locale assumption relies on a single witness row if file combines sources',
          guidance: `Confirm all ${ambiguousDateEv.length} ambiguous dates match ${winner === 'DMY' ? 'DD/MM' : 'MM/DD'} before normalizing to YYYY-MM-DD.`,
          evidence: ambiguousDateEv.map((ev) => ({
            ...ev,
            detail: `${ev.detail} Column inferred ${winner} from row ${witness.row.rowNumber} ("${witness.raw}").`,
          })),
        });
      }
    } else if (isoDateEv.length > 0) {
      inferredDateConvention = 'ISO';
    }

    if (
      (isoDateEv.length > 0 && (dmyEvidence.length + mdyEvidence.length + ambiguousDateEv.length > 0)) ||
      dateSeparators.size > 1 ||
      dateYearDigitStyles.size > 1
    ) {
      addIssueGroup({
        issueType: 'mixed-date-formats',
        severity: 'medium',
        columnIndex: colIdx,
        columnName: colName,
        title: `Mixed date formatting styles in "${colName}"`,
        downstreamRisk: 'Partial parse failures or inconsistent sorting when treated as strings',
        guidance: 'Standardize all dates to ISO 8601 (YYYY-MM-DD).',
        evidence: [...isoDateEv, ...ambiguousDateEv].slice(0, 12),
      });
    }

    // Leading-zero truncation risk (e.g., 00123 alongside 123 or 124)
    if (paddedZeroRows.length > 0 && unpaddedIntRows.length > 0) {
      addIssueGroup({
        issueType: 'leading-zero-truncation-risk',
        severity: ID_HEADER_REGEX.test(colName) ? 'critical' : 'high',
        columnIndex: colIdx,
        columnName: colName,
        title: `Mixed zero-padded and unpadded IDs in "${colName}"`,
        downstreamRisk: 'Broken lookup/join keys after Excel auto-strips leading zeros',
        guidance: 'Preserve leading zeros as text strings and reconcile unpadded values against source IDs.',
        evidence: [...paddedZeroRows, ...unpaddedIntRows],
      });
    }

    // Normalized key collisions (distinct raw strings collapsing under trim/case/zero normalization)
    const isLikelyKeyCol =
      ID_HEADER_REGEX.test(colName) ||
      EMAIL_HEADER_REGEX.test(colName) ||
      (nonEmptyCount >= 3 && rawValuesSet.size / nonEmptyCount >= 0.65);

    if (isLikelyKeyCol) {
      for (const [normKey, occurrences] of normMap.entries()) {
        const distinctRaws = Array.from(new Set(occurrences.map((o) => o.raw)));
        if (distinctRaws.length > 1) {
          const ev: CellEvidence[] = occurrences.map((o) => ({
            rowNumber: o.row.rowNumber,
            dataRowIndex: o.row.dataRowIndex,
            columnIndex: colIdx,
            columnName: colName,
            rawValue: o.raw,
            normalizedValue: normKey,
            detail: `"${o.raw}" normalizes to "${normKey}" alongside ${distinctRaws.filter((d) => d !== o.raw).map((d) => `"${d}"`).join(', ')}.`,
          }));
          addIssueGroup({
            issueType: 'normalized-key-collision',
            severity: ID_HEADER_REGEX.test(colName) || EMAIL_HEADER_REGEX.test(colName) ? 'critical' : 'high',
            columnIndex: colIdx,
            columnName: colName,
            title: `Normalized key collision in "${colName}" (${distinctRaws.map((d) => `"${d}"`).join(' vs ')})`,
            downstreamRisk: 'Lookup mismatch, duplicate account import, or AI RAG entity split/merge',
            guidance: `Decide canonical representation for "${normKey}" and deduplicate before join or import.`,
            evidence: ev,
          });
        }
      }
    }

    if (edgeWhitespaceEv.length > 0) {
      addIssueGroup({
        issueType: 'trailing-whitespace',
        severity: ID_HEADER_REGEX.test(colName) ? 'high' : 'medium',
        columnIndex: colIdx,
        columnName: colName,
        title: `Leading/trailing whitespace in "${colName}" (${edgeWhitespaceEv.length} cell${edgeWhitespaceEv.length === 1 ? '' : 's'})`,
        downstreamRisk: 'Exact-string join misses and hidden duplicate categories',
        guidance: 'Trim edge spaces explicitly only after checking for key collisions.',
        evidence: edgeWhitespaceEv,
      });
    }

    if (invisibleEv.length > 0) {
      addIssueGroup({
        issueType: 'invisible-unicode',
        severity: 'high',
        columnIndex: colIdx,
        columnName: colName,
        title: `Invisible Unicode / control characters in "${colName}" (${invisibleEv.length} cell${invisibleEv.length === 1 ? '' : 's'})`,
        downstreamRisk: 'Invisible lookup mismatches and broken regex/ID validation',
        guidance: 'Strip zero-width spaces (U+200B), non-breaking spaces (U+00A0), and control bytes.',
        evidence: invisibleEv,
      });
    }

    if (mojibakeEv.length > 0) {
      addIssueGroup({
        issueType: 'encoding-mojibake',
        severity: 'high',
        columnIndex: colIdx,
        columnName: colName,
        title: `Character encoding corruption (mojibake) in "${colName}" (${mojibakeEv.length} cell${mojibakeEv.length === 1 ? '' : 's'})`,
        downstreamRisk: 'Garbled customer names, broken search tokens, and corrupted embeddings',
        guidance: 'Re-export source file as UTF-8 instead of Windows-1252/Latin-1 misinterpretation.',
        evidence: mojibakeEv,
      });
    }

    if (formulaEv.length > 0) {
      addIssueGroup({
        issueType: 'formula-injection',
        severity: 'critical',
        columnIndex: colIdx,
        columnName: colName,
        title: `Spreadsheet formula injection risk in "${colName}" (${formulaEv.length} cell${formulaEv.length === 1 ? '' : 's'})`,
        downstreamRisk: 'Formula execution or phone-prefix stripping when opened in Excel/Sheets',
        guidance: 'Prefix untrusted leading =, +, -, @ cells with a single quote or reject formula payloads.',
        evidence: formulaEv,
      });
    }

    if (errorEv.length > 0) {
      addIssueGroup({
        issueType: 'spreadsheet-error',
        severity: 'high',
        columnIndex: colIdx,
        columnName: colName,
        title: `Spreadsheet error literals in "${colName}" (${errorEv.length} cell${errorEv.length === 1 ? '' : 's'})`,
        downstreamRisk: 'Silent string contamination in numeric/lookup columns',
        guidance: 'Repair upstream Excel/Sheets formulas (#N/A, #VALUE!, #REF!) before exporting CSV.',
        evidence: errorEv,
      });
    }

    if (sentinelKinds.size > 1) {
      const sentinelNames = Array.from(sentinelKinds.keys());
      const allSentinelEv = Array.from(sentinelKinds.values()).flat();
      addIssueGroup({
        issueType: 'null-sentinel-mix',
        severity: 'medium',
        columnIndex: colIdx,
        columnName: colName,
        title: `Inconsistent missing-value sentinels in "${colName}" (${sentinelNames.join(', ')})`,
        downstreamRisk: 'Nullable filters miss literal "N/A" or "null" strings',
        guidance: 'Normalize all missing representations to empty cells or a single explicit NULL token.',
        evidence: allSentinelEv,
      });
    }

    if (usDecimals.length > 0 && euDecimals.length > 0) {
      addIssueGroup({
        issueType: 'decimal-locale-conflict',
        severity: 'critical',
        columnIndex: colIdx,
        columnName: colName,
        title: `Conflicting US (.) and European (,) decimal separators in "${colName}"`,
        downstreamRisk: '100x magnitude error (1.299,00 parsed as 1.299 or rejected)',
        guidance: 'Standardize all numbers to ungrouped dot-decimal format (e.g. 1299.00).',
        evidence: [...usDecimals, ...euDecimals],
      });
    }

    if (nonEmptyCount >= 3 && numericCount / nonEmptyCount >= 0.6) {
      const strayTextEv = analyses
        .filter(({ analysis }) => analysis.kind === 'string' && !analysis.hasFormulaPrefix)
        .map(({ row, raw, analysis }) => ({
          rowNumber: row.rowNumber,
          dataRowIndex: row.dataRowIndex,
          columnIndex: colIdx,
          columnName: colName,
          rawValue: raw,
          detail: `Non-numeric text "${analysis.trimmed}" inside predominantly numeric column "${colName}".`,
        }));
      if (strayTextEv.length > 0) {
        addIssueGroup({
          issueType: 'mixed-column-type',
          severity: 'high',
          columnIndex: colIdx,
          columnName: colName,
          title: `Numeric type drift in "${colName}" (${strayTextEv.length} stray text cell${strayTextEv.length === 1 ? '' : 's'})`,
          downstreamRisk: 'Database numeric cast failure or dropped rows during ETL',
          guidance: 'Replace placeholder text (e.g. "TBD") with empty cells or valid numeric values.',
          evidence: strayTextEv,
        });
      }
    }

    if (badEmails.length > 0) {
      addIssueGroup({
        issueType: 'email-format-issue',
        severity: 'high',
        columnIndex: colIdx,
        columnName: colName,
        title: `Malformed email address${badEmails.length === 1 ? '' : 'es'} in "${colName}" (${badEmails.length})`,
        downstreamRisk: 'CRM import rejection or failed customer invite delivery',
        guidance: 'Correct missing domain TLD or illegal characters before CRM upload.',
        evidence: badEmails,
      });
    }

    if (phoneWithoutCountry.length > 0 && (phoneWithCountry.length > 0 || PHONE_HEADER_REGEX.test(colName))) {
      addIssueGroup({
        issueType: 'phone-format-drift',
        severity: phoneWithCountry.length > 0 ? 'medium' : 'low',
        columnIndex: colIdx,
        columnName: colName,
        title: `Phone numbers missing explicit +country code in "${colName}" (${phoneWithoutCountry.length})`,
        downstreamRisk: 'Ambiguous international dialing or CRM phone validation rejection',
        guidance: 'Confirm default country code and format as E.164 (+country...) explicitly rather than guessing.',
        evidence: phoneWithoutCountry,
      });
    }

    const colFlags = cellFlags.filter((f) => f.columnIndex === colIdx);
    const highestSeverity = colFlags.reduce<IssueSeverity | 'clean'>((acc, flag) => {
      if (acc === 'clean') return flag.severity;
      return SEVERITY_WEIGHT[flag.severity] > SEVERITY_WEIGHT[acc] ? flag.severity : acc;
    }, 'clean');

    columnProfiles.push({
      index: colIdx,
      name: colName,
      nonEmptyCount,
      emptyCount,
      uniqueRawCount: rawValuesSet.size,
      dominantType,
      inferredDateConvention,
      issueCount: colFlags.length,
      highestSeverity,
    });
  }

  // Duplicate normalized full rows
  const rowSignatures = new Map<string, ParsedCsvRow[]>();
  for (const row of nonBlankRows) {
    const sig = row.cells.map((c) => canonicalKeyValue(c)).join('\u0001');
    const list = rowSignatures.get(sig) ?? [];
    list.push(row);
    rowSignatures.set(sig, list);
  }
  for (const groupRows of rowSignatures.values()) {
    if (groupRows.length > 1) {
      addIssueGroup({
        issueType: 'duplicate-normalized-row',
        severity: 'high',
        columnIndex: null,
        columnName: '(rows)',
        title: `Duplicate normalized row across lines ${groupRows.map((r) => r.rowNumber).join(', ')}`,
        downstreamRisk: 'Double-counted metrics or duplicate CRM records',
        guidance: 'Verify whether repeated rows represent distinct events or export duplicates.',
        evidence: groupRows.map((r) => ({
          rowNumber: r.rowNumber,
          dataRowIndex: r.dataRowIndex,
          columnIndex: 0,
          columnName: '(row)',
          rawValue: r.cells.slice(0, 3).join(' | '),
          detail: `Row ${r.rowNumber} matches another row after whitespace/case/zero normalization.`,
        })),
        flagCells: false,
      });
    }
  }

  issueGroups.sort((a, b) => {
    if (b.profileRelevance !== a.profileRelevance) {
      return b.profileRelevance - a.profileRelevance;
    }
    if (SEVERITY_WEIGHT[b.severity] !== SEVERITY_WEIGHT[a.severity]) {
      return SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity];
    }
    return b.affectedRows.length - a.affectedRows.length;
  });

  const cellFlagsByCoord: Record<string, CellFlag[]> = {};
  const rowFlagsByRowNumber: Record<number, CellFlag[]> = {};

  for (const flag of cellFlags) {
    const coord = `${flag.rowNumber}:${flag.columnIndex}`;
    cellFlagsByCoord[coord] = [...(cellFlagsByCoord[coord] ?? []), flag];
    rowFlagsByRowNumber[flag.rowNumber] = [...(rowFlagsByRowNumber[flag.rowNumber] ?? []), flag];
  }

  const criticalCount = issueGroups.filter((g) => g.severity === 'critical').length;
  const highCount = issueGroups.filter((g) => g.severity === 'high').length;
  const mediumCount = issueGroups.filter((g) => g.severity === 'medium').length;
  const lowCount = issueGroups.filter((g) => g.severity === 'low').length;

  const flaggedRowNumbers = new Set<number>();
  for (const g of issueGroups) {
    for (const r of g.affectedRows) {
      if (r > headerRowIdx + 1) {
        flaggedRowNumbers.add(r);
      }
    }
  }
  const cleanRowCount = Math.max(0, rows.length - flaggedRowNumbers.size);

  const verdict: TriageSummary['verdict'] =
    criticalCount > 0 ? 'blocked' : highCount + mediumCount > 0 ? 'review-required' : 'clean';

  return {
    ok: true,
    schemaVersion: '1.0',
    summary: {
      profile,
      detectedDelimiter,
      delimiterLabel: delimiterDisplayName(detectedDelimiter),
      hadBom,
      totalDataRows: rows.length,
      totalColumns: maxColumns,
      totalIssues: issueGroups.length,
      totalFlaggedCells: cellFlags.length,
      criticalCount,
      highCount,
      mediumCount,
      lowCount,
      cleanRowCount,
      verdict,
    },
    headers: paddedHeaders,
    columns: columnProfiles,
    rows,
    issueGroups,
    cellFlags,
    cellFlagsByCoord,
    rowFlagsByRowNumber,
  };
}

/**
 * Renders a human-readable Markdown root-cause tree linking each issue group to affected rows and raw evidence.
 */
export function renderMarkdownReport(report: TriageReport): string {
  const { summary, issueGroups, columns } = report;
  const lines: string[] = [
    '# CSV Ambiguity & Silent-Damage Triage Report',
    '',
    `- **Verdict**: \`${summary.verdict.toUpperCase()}\` (Profile: \`${summary.profile}\`)`,
    `- **Delimiter**: ${summary.delimiterLabel} | **Rows**: ${summary.totalDataRows} | **Columns**: ${summary.totalColumns}`,
    `- **Issue Groups**: ${summary.totalIssues} (Critical: ${summary.criticalCount}, High: ${summary.highCount}, Medium: ${summary.mediumCount}, Low: ${summary.lowCount})`,
    `- **Clean Rows**: ${summary.cleanRowCount} / ${summary.totalDataRows}`,
    '',
    '## Root-Cause Triage Tree',
    '',
  ];

  if (issueGroups.length === 0) {
    lines.push('- No silent-damage or ambiguity patterns detected across all columns.');
  } else {
    for (const group of issueGroups) {
      lines.push(
        `- **[${group.severity.toUpperCase()}] \`${group.id}\` — ${group.title}**`,
      );
      lines.push(`  - Downstream risk: ${group.downstreamRisk}`);
      lines.push(`  - Guidance: ${group.guidance}`);
      lines.push(`  - Affected lines: ${group.affectedRows.join(', ')}`);
      for (const ev of group.evidence.slice(0, 8)) {
        lines.push(`  - Line ${ev.rowNumber} (\`${ev.columnName}\`): \`${ev.rawValue}\` — ${ev.detail}`);
      }
      if (group.evidence.length > 8) {
        lines.push(`  - ...and ${group.evidence.length - 8} more occurrences`);
      }
    }
  }

  lines.push('', '## Column Profiles', '', '| Column | Dominant Type | Date Order | Non-Empty | Flagged Cells | Highest Severity |', '| --- | --- | --- | ---: | ---: | --- |');
  for (const col of columns) {
    lines.push(
      `| \`${col.name.replace(/\|/g, '\\|')}\` | ${col.dominantType} | ${col.inferredDateConvention ?? '—'} | ${col.nonEmptyCount} | ${col.issueCount} | ${col.highestSeverity} |`,
    );
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Renders the deterministic machine-readable JSON evidence tree for ETL/CI/AI pipelines.
 */
export function renderJsonEvidence(report: TriageReport): string {
  const payload = {
    schemaVersion: report.schemaVersion,
    summary: report.summary,
    columns: report.columns,
    rootCauseTree: report.issueGroups.map((g) => ({
      id: g.id,
      issueType: g.issueType,
      severity: g.severity,
      column: g.columnName,
      title: g.title,
      downstreamRisk: g.downstreamRisk,
      guidance: g.guidance,
      affectedRows: g.affectedRows,
      evidence: g.evidence,
    })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/**
 * Serializes a non-destructive CSV preserving every original raw value verbatim,
 * appending a `_triage_flags` review column.
 */
export function renderAnnotatedCsv(report: TriageReport): string {
  const outHeaders = [...report.headers, '_triage_flags'];
  const outRows = report.rows.map((row) => {
    const paddedCells = Array.from({ length: report.headers.length }, (_, idx) => row.cells[idx] ?? '');
    const flags = report.rowFlagsByRowNumber[row.rowNumber] ?? [];
    const structuralNotes: string[] = [];
    if (row.isBlankRow) structuralNotes.push('[LOW] blank-row');
    if (row.isJagged) {
      structuralNotes.push(`[CRITICAL] jagged-row-length (${row.cells.length} != ${report.headers.length})`);
    }
    const cellNotes = flags.map(
      (f) => `[${f.severity.toUpperCase()}] ${f.issueType} (${f.columnName}): ${f.message}`,
    );
    const combined = [...structuralNotes, ...cellNotes];
    return [...paddedCells, combined.length > 0 ? combined.join(' | ') : 'OK'];
  });

  return serializeCsvGrid([outHeaders, ...outRows]);
}
