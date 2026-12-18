import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_CONFIG } from '../src/config/site';
import { loadAllTools } from '../src/lib/catalog';
import { analyzeMetrics } from '../src/lib/metrics-analyzer';

const DEFAULT_OUT = '.tmp/metrics-brief.json';
const DEFAULT_TIMEOUT_MS = 8_000;

function parseArgs(argv) {
  const opts = {
    out: DEFAULT_OUT,
    statsUrl: `${SITE_CONFIG.siteUrl.replace(/\/+$/, '')}/api/stats`,
    toolsDir: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) {
      opts.out = argv[++i];
    } else if (arg.startsWith('--out=')) {
      opts.out = arg.slice('--out='.length);
    } else if (arg === '--stats-url' && argv[i + 1]) {
      opts.statsUrl = argv[++i];
    } else if (arg.startsWith('--stats-url=')) {
      opts.statsUrl = arg.slice('--stats-url='.length);
    } else if (arg === '--tools-dir' && argv[i + 1]) {
      opts.toolsDir = argv[++i];
    } else if (arg.startsWith('--tools-dir=')) {
      opts.toolsDir = arg.slice('--tools-dir='.length);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }
  return opts;
}

async function fetchStats(statsUrl) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new Error(`Timeout after ${DEFAULT_TIMEOUT_MS}ms`)),
    DEFAULT_TIMEOUT_MS,
  );
  try {
    const res = await fetch(statsUrl, {
      headers: { Accept: 'application/json', 'User-Agent': 'trend-tool-factory-metrics/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { payload: null, warning: `Stats endpoint returned HTTP ${res.status}` };
    }
    const data = await res.json();
    return { payload: data };
  } catch (err) {
    return { payload: null, warning: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

export async function runCollectMetrics(argv) {
  const opts = parseArgs(argv);
  const tools = await loadAllTools(opts.toolsDir);
  const { payload, warning } = await fetchStats(opts.statsUrl);
  const brief = analyzeMetrics(payload, tools);
  const output = warning ? { ...brief, warning } : brief;

  const target = path.resolve(process.cwd(), opts.out);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  return output;
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  runCollectMetrics(process.argv.slice(2))
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
