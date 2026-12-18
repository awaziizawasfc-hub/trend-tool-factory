import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  decideReleaseAction,
  scanToolSourceSecurity,
  validateChangedPaths,
} from '../src/lib/ci-guardrails';
import { loadAllMeetings, loadAllTools, loadRejectedTopics } from '../src/lib/catalog';
import {
  MeetingMinutesSchema,
  RejectedTopicSchema,
  RunLogSchema,
  ToolMetaSchema,
} from '../src/lib/schemas';

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.bmp',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.wasm',
]);

function parseArgs(argv) {
  const opts = {
    branch: '',
    filesRaw: undefined,
    qualityReport: undefined,
    autoMerge: false,
    toolsDir: undefined,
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
      case '--branch':
        opts.branch = takeValue();
        break;
      case '--files':
        opts.filesRaw = takeValue();
        break;
      case '--quality-report':
        opts.qualityReport = takeValue();
        break;
      case '--auto-merge': {
        const val = takeValue().toLowerCase();
        if (val !== 'true' && val !== 'false') {
          throw new Error(`Invalid --auto-merge value "${val}"; expected true or false`);
        }
        opts.autoMerge = val === 'true';
        break;
      }
      case '--tools-dir':
        opts.toolsDir = takeValue();
        break;
      default:
        throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  if (!opts.branch) {
    throw new Error('Missing required --branch argument');
  }
  if (opts.filesRaw === undefined) {
    throw new Error('Missing required --files argument');
  }

  const changedFiles = opts.filesRaw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  return { ...opts, changedFiles };
}

async function readAndValidateJson(filePath, schema, label) {
  const raw = await readFile(filePath, 'utf8');
  let parsedJson;
  try {
    parsedJson = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in ${label}: ${err.message}`);
  }
  const result = schema.safeParse(parsedJson);
  if (!result.success) {
    throw new Error(`Schema validation failed in ${label}: ${result.error.message}`);
  }
  return result.data;
}

async function collectFilesRecursively(dirPath, baseDir, collected) {
  let entries;
  try {
    entries = await readdir(dirPath, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return;
    }
    throw err;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const absPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await collectFilesRecursively(absPath, baseDir, collected);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) {
        continue;
      }
      const relPosix = path.relative(baseDir, absPath).replace(/\\/g, '/');
      if (!collected.has(relPosix)) {
        collected.set(relPosix, await readFile(absPath, 'utf8'));
      }
    }
  }
}

function emitAndExit(payload) {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  if (!payload.ok || payload.action === 'fail') {
    process.exitCode = 1;
  }
}

function emitInvalidFailure(errors, autoMerge = false) {
  const decision = decideReleaseAction({
    kind: 'tool',
    hardGatesPassed: false,
    autoMergeEnabled: autoMerge,
  });
  emitAndExit({
    ok: false,
    kind: 'invalid',
    hardGatesPassed: false,
    ...decision,
    errors,
    violations: [],
  });
}

async function validateToolBranch({
  cwd,
  slug,
  normalizedChanged,
  resolvedToolsDir,
  hasCustomToolsDir,
  catalogTools,
  errors,
  violations,
}) {
  let ideationScore;
  const expectedMetaRel = `data/tools/${slug}.json`;

  if (normalizedChanged.includes(expectedMetaRel)) {
    const cwdMetaPath = path.resolve(cwd, expectedMetaRel);
    const targetMetaPath =
      !existsSync(cwdMetaPath) && hasCustomToolsDir
        ? path.join(resolvedToolsDir, `${slug}.json`)
        : cwdMetaPath;

    try {
      const meta = await readAndValidateJson(targetMetaPath, ToolMetaSchema, expectedMetaRel);
      if (meta.slug !== slug) {
        errors.push(`Tool metadata slug "${meta.slug}" does not match branch slug "${slug}"`);
      } else {
        ideationScore = meta.ideation_score;
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  } else {
    const existingMeta = catalogTools.find((tool) => tool.slug === slug);
    if (existingMeta) {
      ideationScore = existingMeta.ideation_score;
    } else {
      errors.push(`Missing tool metadata file ${expectedMetaRel}`);
    }
  }

  const filesToScan = new Map();
  const changedToolFiles = normalizedChanged.filter((filePath) =>
    filePath.startsWith(`src/tools/${slug}/`),
  );

  for (const relPath of changedToolFiles) {
    if (BINARY_EXTENSIONS.has(path.extname(relPath).toLowerCase())) {
      continue;
    }
    try {
      filesToScan.set(relPath, await readFile(path.resolve(cwd, relPath), 'utf8'));
    } catch (err) {
      errors.push(
        `Failed to read changed tool source ${relPath}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  await collectFilesRecursively(path.resolve(cwd, 'src/tools', slug), cwd, filesToScan);

  const scanResult = scanToolSourceSecurity(
    Array.from(filesToScan.entries()).map(([filePath, content]) => ({
      path: filePath,
      content,
    })),
  );
  if (!scanResult.ok) {
    violations.push(...scanResult.violations);
    errors.push(`Security scan found ${scanResult.violations.length} violation(s) in src/tools/${slug}`);
  }

  for (const relPath of normalizedChanged) {
    if (relPath.startsWith('data/meetings/')) {
      try {
        await readAndValidateJson(path.resolve(cwd, relPath), MeetingMinutesSchema, relPath);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
  }

  return ideationScore;
}

async function validatePivotBranch({ cwd, normalizedChanged, errors, violations }) {
  let hasPivotMeeting = false;
  const toolFilesToScan = [];

  for (const relPath of normalizedChanged) {
    const absPath = path.resolve(cwd, relPath);
    try {
      if (relPath.startsWith('data/meetings/') && relPath.endsWith('.json')) {
        const meeting = await readAndValidateJson(absPath, MeetingMinutesSchema, relPath);
        if (meeting.decision === 'pivot') {
          hasPivotMeeting = true;
        }
      } else if (relPath.startsWith('data/tools/') && relPath.endsWith('.json')) {
        await readAndValidateJson(absPath, ToolMetaSchema, relPath);
      } else if (relPath.startsWith('data/rejected/') && relPath.endsWith('.json')) {
        await readAndValidateJson(absPath, RejectedTopicSchema, relPath);
      } else if (relPath.startsWith('data/runs/') && relPath.endsWith('.json')) {
        await readAndValidateJson(absPath, RunLogSchema, relPath);
      } else if (
        relPath.startsWith('src/tools/') &&
        !BINARY_EXTENSIONS.has(path.extname(relPath).toLowerCase()) &&
        existsSync(absPath)
      ) {
        toolFilesToScan.push({
          path: relPath,
          content: await readFile(absPath, 'utf8'),
        });
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (!hasPivotMeeting) {
    errors.push(
      'Pivot branch must include a valid data/meetings/YYYY-MM-DD.json record with decision="pivot"',
    );
  }

  if (toolFilesToScan.length > 0) {
    const scanResult = scanToolSourceSecurity(toolFilesToScan);
    if (!scanResult.ok) {
      violations.push(...scanResult.violations);
      errors.push(`Security scan found ${scanResult.violations.length} violation(s) in pivot tool changes`);
    }
  }
}

async function validateLogBranch({ cwd, normalizedChanged, errors }) {
  try {
    await loadRejectedTopics(path.resolve(cwd, 'data/rejected'));
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  for (const relPath of normalizedChanged) {
    if (!relPath.endsWith('.json')) {
      errors.push(`Log branch file must be .json: ${relPath}`);
      continue;
    }
    const absPath = path.resolve(cwd, relPath);
    try {
      if (relPath.startsWith('data/rejected/')) {
        await readAndValidateJson(absPath, RejectedTopicSchema, relPath);
      } else if (relPath.startsWith('data/runs/')) {
        await readAndValidateJson(absPath, RunLogSchema, relPath);
      } else if (relPath.startsWith('data/meetings/')) {
        await readAndValidateJson(absPath, MeetingMinutesSchema, relPath);
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
}

async function readQualityReport({ cwd, qualityReport, pathResult, errors }) {
  try {
    const rawReport = await readFile(path.resolve(cwd, qualityReport), 'utf8');
    const report = JSON.parse(rawReport);

    if (typeof report?.hardGatesPassed !== 'boolean') {
      throw new Error(`Invalid quality report "${qualityReport}": missing boolean hardGatesPassed`);
    }

    if (typeof report.slug === 'string' && pathResult.kind === 'tool' && report.slug !== pathResult.slug) {
      errors.push(`Quality report slug "${report.slug}" does not match branch slug "${pathResult.slug}"`);
    }

    let qualityHardGatesPassed = report.hardGatesPassed;
    if (!qualityHardGatesPassed) {
      const failureList = Array.isArray(report.failures)
        ? report.failures.filter((f) => typeof f === 'string')
        : [];
      errors.push(
        failureList.length > 0
          ? `Quality report hard gates failed: ${failureList.join('; ')}`
          : 'Quality report hard gates failed',
      );
    }

    const rawScore =
      report.score !== undefined
        ? report.score
        : report.ci_quality_score !== undefined
          ? report.ci_quality_score
          : report.ciQualityScore;

    if (rawScore === undefined) {
      if (qualityHardGatesPassed) {
        throw new Error(`Invalid quality report "${qualityReport}": missing numeric score`);
      }
      return { qualityHardGatesPassed: false, ciQualityScore: undefined };
    }

    if (typeof rawScore !== 'number' || !Number.isFinite(rawScore) || rawScore < 0 || rawScore > 100) {
      throw new Error(
        `Invalid quality report "${qualityReport}": score must be a finite number between 0 and 100`,
      );
    }

    return { qualityHardGatesPassed, ciQualityScore: rawScore };
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
    return { qualityHardGatesPassed: false, ciQualityScore: undefined };
  }
}

async function main() {
  const cwd = process.cwd();
  let parsedArgs;
  try {
    parsedArgs = parseArgs(process.argv.slice(2));
  } catch (err) {
    emitInvalidFailure([err instanceof Error ? err.message : String(err)]);
    return;
  }

  const { branch, changedFiles, qualityReport, autoMerge, toolsDir } = parsedArgs;
  const resolvedToolsDir = path.resolve(cwd, toolsDir ?? 'data/tools');
  const pathResult = validateChangedPaths(branch, changedFiles);
  const errors = [...pathResult.errors];
  const violations = [];

  if (pathResult.kind === 'invalid') {
    emitInvalidFailure(errors, autoMerge);
    return;
  }

  let catalogTools = [];
  try {
    catalogTools = await loadAllTools(resolvedToolsDir);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  if (pathResult.ok) {
    try {
      await loadAllMeetings(path.resolve(cwd, 'data/meetings'));
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  const normalizedChanged = changedFiles.map((filePath) => filePath.replace(/\\/g, '/'));
  let ideationScore;

  if (pathResult.ok && pathResult.kind === 'tool' && pathResult.slug) {
    ideationScore = await validateToolBranch({
      cwd,
      slug: pathResult.slug,
      normalizedChanged,
      resolvedToolsDir,
      hasCustomToolsDir: toolsDir !== undefined,
      catalogTools,
      errors,
      violations,
    });
  } else if (pathResult.ok && pathResult.kind === 'pivot') {
    await validatePivotBranch({ cwd, normalizedChanged, errors, violations });
  } else if (pathResult.ok && pathResult.kind === 'log') {
    await validateLogBranch({ cwd, normalizedChanged, errors });
  }

  let qualityHardGatesPassed = true;
  let ciQualityScore;
  if (qualityReport) {
    const reportResult = await readQualityReport({ cwd, qualityReport, pathResult, errors });
    qualityHardGatesPassed = reportResult.qualityHardGatesPassed;
    ciQualityScore = reportResult.ciQualityScore;
  }

  const hardGatesPassed = errors.length === 0 && violations.length === 0 && qualityHardGatesPassed;
  const decision = decideReleaseAction({
    kind: pathResult.kind,
    hardGatesPassed,
    ideationScore,
    ciQualityScore,
    autoMergeEnabled: autoMerge,
  });

  emitAndExit({
    ok: hardGatesPassed && decision.action !== 'fail',
    kind: pathResult.kind,
    ...(pathResult.slug ? { slug: pathResult.slug } : {}),
    hardGatesPassed,
    ...(ideationScore !== undefined ? { ideationScore } : {}),
    ...(ciQualityScore !== undefined ? { ciQualityScore } : {}),
    ...decision,
    errors,
    violations,
  });
}

main().catch((err) => {
  emitInvalidFailure([err instanceof Error ? err.message : String(err)]);
});
