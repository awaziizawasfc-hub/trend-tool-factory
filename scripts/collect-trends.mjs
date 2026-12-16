import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadAllTools, loadRejectedTopics } from '../src/lib/catalog';
import { collectCandidates, rankCandidates } from '../src/lib/trend-collector';

const DEFAULT_OUT_PATH = '.tmp/trend-candidates.json';
const DEFAULT_TIMEOUT_MS = 10_000;
const USER_AGENT = 'trend-tool-factory/0.1.0 (+https://github.com/awaziizawasfc-hub/trend-tool-factory)';

export function parseArgs(argv) {
  const opts = {
    out: DEFAULT_OUT_PATH,
    outExplicit: false,
    stdoutOnly: false,
    toolsDir: undefined,
    rejectedDir: undefined,
    limit: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    let flag = arg;
    let inlineValue;
    const eqIdx = arg.indexOf('=');
    if (arg.startsWith('--') && eqIdx !== -1) {
      flag = arg.slice(0, eqIdx);
      inlineValue = arg.slice(eqIdx + 1);
    }

    const takeValue = () => {
      if (inlineValue !== undefined) return inlineValue;
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        throw new Error(`Missing value for flag ${flag}`);
      }
      i += 1;
      return next;
    };

    switch (flag) {
      case '--out':
        opts.out = takeValue();
        opts.outExplicit = true;
        break;
      case '--stdout':
        if (inlineValue !== undefined) {
          throw new Error('--stdout does not accept a value');
        }
        opts.stdoutOnly = true;
        break;
      case '--tools-dir':
        opts.toolsDir = takeValue();
        break;
      case '--rejected-dir':
        opts.rejectedDir = takeValue();
        break;
      case '--limit': {
        const raw = takeValue();
        const parsed = Number.parseInt(raw, 10);
        if (!Number.isInteger(parsed) || parsed <= 0 || String(parsed) !== raw.trim()) {
          throw new Error(`Invalid --limit value "${raw}"; expected a positive integer`);
        }
        opts.limit = parsed;
        break;
      }
      default:
        throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  return opts;
}

export function createFetchJson(timeoutMs = DEFAULT_TIMEOUT_MS) {
  return async function fetchJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new Error(`Request timed out after ${timeoutMs}ms for ${url}`)),
      timeoutMs,
    );
    const isGithub = url.includes('api.github.com');

    try {
      const headers = {
        'User-Agent': USER_AGENT,
        Accept: isGithub ? 'application/vnd.github+json' : 'application/json',
        ...(isGithub ? { 'X-GitHub-Api-Version': '2022-11-28' } : {}),
      };
      const response = await fetch(url, { headers, signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText} for ${url}`);
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  };
}

export async function runCollectTrends({
  argv = process.argv.slice(2),
  cwd = process.cwd(),
  fetchJson = createFetchJson(),
  silent = false,
} = {}) {
  const opts = parseArgs(argv);
  const resolvedToolsDir = opts.toolsDir ? path.resolve(cwd, opts.toolsDir) : undefined;
  const resolvedRejectedDir = opts.rejectedDir ? path.resolve(cwd, opts.rejectedDir) : undefined;

  const [existingTools, rejectedTopics] = await Promise.all([
    loadAllTools(resolvedToolsDir),
    loadRejectedTopics(resolvedRejectedDir),
  ]);

  const collected = await collectCandidates({
    fetchJson,
    existingTools,
    rejectedTopics,
  });

  const ranked = rankCandidates(collected.candidates);
  const candidates = opts.limit !== undefined ? ranked.slice(0, opts.limit) : ranked;

  const payload = {
    generatedAt: new Date().toISOString(),
    count: candidates.length,
    warnings: collected.warnings,
    candidates,
  };

  const serialized = `${JSON.stringify(payload, null, 2)}\n`;
  const shouldWriteFile = opts.out !== '-' && !(opts.stdoutOnly && !opts.outExplicit);

  if (shouldWriteFile) {
    const outPath = path.resolve(cwd, opts.out);
    await mkdir(path.dirname(outPath), { recursive: true });
    await writeFile(outPath, serialized, 'utf8');
  }

  if (!silent) {
    process.stdout.write(serialized);
  }

  return payload;
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  runCollectTrends().catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  });
}
