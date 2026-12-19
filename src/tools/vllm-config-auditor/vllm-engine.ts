export type WeightDtype = 'auto' | 'float16' | 'bfloat16' | 'fp8';
export type QuantMethod = 'none' | 'awq' | 'gptq' | 'fp8' | 'nvfp4' | 'bitsandbytes-8' | 'bitsandbytes-4';
export type KvCacheDtype = 'auto' | 'fp8' | 'fp8_e4m3' | 'fp8_e5m2';
export type Severity = 'critical' | 'warning' | 'info' | 'ok';

export interface ModelProfile {
  id: string;
  label: string;
  repoId: string;
  paramsB: number;
  numLayers: number;
  hiddenSize: number;
  qHeads: number;
  kvHeads: number;
  headDim: number;
  nativeCtx: number;
  hybridSwa?: boolean;
  note?: string;
}

export interface GpuProfile {
  id: string;
  label: string;
  usableVramGiB: number;
  computeCap: number;
  approxHourlyUsd: number;
}

export interface VllmInputs {
  modelId: string;
  modelName: string;
  paramsB: number;
  numLayers: number;
  hiddenSize: number;
  qHeads: number;
  kvHeads: number;
  headDim: number;
  nativeCtx: number;
  gpuId: string;
  gpuVramGiB: number;
  gpuComputeCap: number;
  tensorParallelSize: number;
  pipelineParallelSize: number;
  dtype: WeightDtype;
  quantization: QuantMethod;
  kvCacheDtype: KvCacheDtype;
  gpuMemoryUtilization: number;
  maxModelLen: number;
  maxNumSeqs: number;
  maxNumBatchedTokens: number;
  blockSize: 16 | 32;
  swapSpaceGiB: number;
  cpuOffloadGiB: number;
  enablePrefixCaching: boolean;
  enforceEager: boolean;
  trustRemoteCode: boolean;
  offlineMode: boolean;
  avgRequestTokens: number;
  avgSharedPrefixTokens: number;
  port: number;
  host: string;
}

export interface VllmPreset {
  id: string;
  label: string;
  description: string;
  command: string;
  inputs: VllmInputs;
}

export interface DiagnosticFinding {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  fixHint?: string;
}

export interface ConcurrencyPoint {
  contextTokens: number;
  bf16MaxSeqs: number;
  fp8MaxSeqs: number;
  prefixMaxSeqs: number;
}

export interface ConfigDiffRow {
  flag: string;
  current: string;
  recommended: string;
  reason: string;
}

export interface VllmAuditResult {
  status: 'pass' | 'warn' | 'fail';
  totalGpus: number;
  weightBytesPerParam: number;
  totalWeightsGiB: number;
  weightsPerGpuGiB: number;
  usableVramPerGpuGiB: number;
  safetyMarginPerGpuGiB: number;
  cudaGraphsAndNcclGiB: number;
  activationPeakGiB: number;
  runtimeOverheadPerGpuGiB: number;
  freeForKvPerGpuGiB: number;
  deficitPerGpuGiB: number;
  effectiveKvHeadsPerRank: number;
  kvHeadsReplicated: boolean;
  kvBytesPerTokenFull: number;
  kvBytesPerTokenPerRank: number;
  kvBlockBytesPerRank: number;
  totalKvBlocks: number;
  totalKvTokenCapacity: number;
  maxModelLenFits: boolean;
  recommendedMaxModelLen: number;
  maxSeqsAtMaxLen: number;
  maxSeqsAtAvgLen: number;
  maxSeqsWithPrefixAtAvg: number;
  oversubscriptionRatio: number;
  prefixSavingsGiBPer10Seqs: number;
  findings: DiagnosticFinding[];
  concurrencyCurve: ConcurrencyPoint[];
  diffRows: ConfigDiffRow[];
  recommendedInputs: VllmInputs;
  fixedCliCommand: string;
  dockerComposeYaml: string;
  k8sArgsYaml: string;
  markdownBrief: string;
}

export interface ParseCommandResult {
  ok: boolean;
  inputs: Partial<VllmInputs>;
  matchedModelId?: string;
  parsedFlags: string[];
  unknownFlags: string[];
  message: string;
}

const GIB = 1024 ** 3;
const MIB = 1024 ** 2;
const KIB = 1024;

export const MODEL_PROFILES: ModelProfile[] = [
  {
    id: 'llama-3.1-8b',
    label: 'Llama 3.1 8B Instruct',
    repoId: 'meta-llama/Llama-3.1-8B-Instruct',
    paramsB: 8.03,
    numLayers: 32,
    hiddenSize: 4096,
    qHeads: 32,
    kvHeads: 8,
    headDim: 128,
    nativeCtx: 131072,
  },
  {
    id: 'qwen-2.5-14b',
    label: 'Qwen 2.5 14B Instruct',
    repoId: 'Qwen/Qwen2.5-14B-Instruct',
    paramsB: 14.77,
    numLayers: 48,
    hiddenSize: 5120,
    qHeads: 40,
    kvHeads: 8,
    headDim: 128,
    nativeCtx: 131072,
  },
  {
    id: 'mistral-small-24b',
    label: 'Mistral Small 24B (2501)',
    repoId: 'mistralai/Mistral-Small-24B-Instruct-2501',
    paramsB: 23.6,
    numLayers: 40,
    hiddenSize: 5120,
    qHeads: 32,
    kvHeads: 8,
    headDim: 128,
    nativeCtx: 32768,
  },
  {
    id: 'gemma-3-27b',
    label: 'Gemma 3 27B IT',
    repoId: 'google/gemma-3-27b-it',
    paramsB: 27.4,
    numLayers: 62,
    hiddenSize: 5376,
    qHeads: 32,
    kvHeads: 16,
    headDim: 128,
    nativeCtx: 131072,
    hybridSwa: true,
    note: 'Hybrid 5:1 sliding-window attention (1024 window). Full-KV estimate below is conservative worst-case.',
  },
  {
    id: 'qwen-2.5-32b',
    label: 'Qwen 2.5 32B Instruct',
    repoId: 'Qwen/Qwen2.5-32B-Instruct',
    paramsB: 32.5,
    numLayers: 64,
    hiddenSize: 5120,
    qHeads: 40,
    kvHeads: 8,
    headDim: 128,
    nativeCtx: 131072,
  },
  {
    id: 'llama-3.3-70b',
    label: 'Llama 3.3 70B Instruct',
    repoId: 'meta-llama/Llama-3.3-70B-Instruct',
    paramsB: 70.6,
    numLayers: 80,
    hiddenSize: 8192,
    qHeads: 64,
    kvHeads: 8,
    headDim: 128,
    nativeCtx: 131072,
  },
  {
    id: 'qwen-2.5-72b',
    label: 'Qwen 2.5 72B Instruct',
    repoId: 'Qwen/Qwen2.5-72B-Instruct',
    paramsB: 72.7,
    numLayers: 80,
    hiddenSize: 8192,
    qHeads: 64,
    kvHeads: 8,
    headDim: 128,
    nativeCtx: 131072,
  },
  {
    id: 'custom',
    label: 'Custom Transformer',
    repoId: 'org/custom-model',
    paramsB: 14,
    numLayers: 40,
    hiddenSize: 5120,
    qHeads: 40,
    kvHeads: 8,
    headDim: 128,
    nativeCtx: 32768,
  },
];

export const GPU_PROFILES: GpuProfile[] = [
  { id: 'rtx-3060', label: 'RTX 3060 12GB (11.7 GiB usable)', usableVramGiB: 11.7, computeCap: 8.6, approxHourlyUsd: 0.14 },
  { id: 'l4', label: 'NVIDIA L4 24GB (22.5 GiB usable)', usableVramGiB: 22.5, computeCap: 8.9, approxHourlyUsd: 0.44 },
  { id: 'rtx-4090', label: 'RTX 3090 / 4090 24GB (23.6 GiB usable)', usableVramGiB: 23.6, computeCap: 8.9, approxHourlyUsd: 0.59 },
  { id: 'rtx-5090', label: 'RTX 5090 32GB (31.5 GiB usable)', usableVramGiB: 31.5, computeCap: 12.0, approxHourlyUsd: 0.89 },
  { id: 'a100-40', label: 'NVIDIA A100 40GB (39.6 GiB usable)', usableVramGiB: 39.6, computeCap: 8.0, approxHourlyUsd: 1.19 },
  { id: 'l40s', label: 'NVIDIA L40S 48GB (44.9 GiB usable)', usableVramGiB: 44.9, computeCap: 8.9, approxHourlyUsd: 1.14 },
  { id: 'a6000', label: 'RTX A6000 48GB (47.5 GiB usable)', usableVramGiB: 47.5, computeCap: 8.6, approxHourlyUsd: 0.79 },
  { id: 'a100-80', label: 'NVIDIA A100 80GB (79.2 GiB usable)', usableVramGiB: 79.2, computeCap: 8.0, approxHourlyUsd: 1.69 },
  { id: 'h100-80', label: 'NVIDIA H100 80GB (79.2 GiB usable)', usableVramGiB: 79.2, computeCap: 9.0, approxHourlyUsd: 2.89 },
  { id: 'h200-141', label: 'NVIDIA H200 141GB (139.8 GiB usable)', usableVramGiB: 139.8, computeCap: 9.0, approxHourlyUsd: 3.99 },
  { id: 'custom', label: 'Custom GPU VRAM (GiB)', usableVramGiB: 23.6, computeCap: 8.9, approxHourlyUsd: 1.0 },
];

export const VLLM_PRESETS: VllmPreset[] = [
  {
    id: 'agent-l40s',
    label: 'Agent Loop (8B / L40S)',
    description: 'Healthy single-GPU serving config with prefix caching enabled for repeated system prompts.',
    command: `vllm serve meta-llama/Llama-3.1-8B-Instruct \\
  --dtype bfloat16 \\
  --kv-cache-dtype fp8 \\
  --max-model-len 32768 \\
  --max-num-seqs 64 \\
  --max-num-batched-tokens 8192 \\
  --gpu-memory-utilization 0.90 \\
  --enable-prefix-caching \\
  --port 8000`,
    inputs: {
      modelId: 'llama-3.1-8b',
      modelName: 'meta-llama/Llama-3.1-8B-Instruct',
      paramsB: 8.03,
      numLayers: 32,
      hiddenSize: 4096,
      qHeads: 32,
      kvHeads: 8,
      headDim: 128,
      nativeCtx: 131072,
      gpuId: 'l40s',
      gpuVramGiB: 44.9,
      gpuComputeCap: 8.9,
      tensorParallelSize: 1,
      pipelineParallelSize: 1,
      dtype: 'bfloat16',
      quantization: 'none',
      kvCacheDtype: 'fp8',
      gpuMemoryUtilization: 0.9,
      maxModelLen: 32768,
      maxNumSeqs: 64,
      maxNumBatchedTokens: 8192,
      blockSize: 16,
      swapSpaceGiB: 4,
      cpuOffloadGiB: 0,
      enablePrefixCaching: true,
      enforceEager: false,
      trustRemoteCode: false,
      offlineMode: false,
      avgRequestTokens: 4096,
      avgSharedPrefixTokens: 1536,
      port: 8000,
      host: '0.0.0.0',
    },
  },
  {
    id: 'kv-valueerror-14b',
    label: 'KV ValueError (14B / A6000)',
    description: 'Reproduces the max_model_len > KV pool boot error and default max_num_seqs=1024 oversubscription.',
    command: `vllm serve Qwen/Qwen2.5-14B-Instruct \\
  --dtype bfloat16 \\
  --gpu-memory-utilization 0.90 \\
  --max-model-len 131072 \\
  --max-num-seqs 1024 \\
  --max-num-batched-tokens 16384 \\
  --trust-remote-code \\
  --port 8000`,
    inputs: {
      modelId: 'qwen-2.5-14b',
      modelName: 'Qwen/Qwen2.5-14B-Instruct',
      paramsB: 14.77,
      numLayers: 48,
      hiddenSize: 5120,
      qHeads: 40,
      kvHeads: 8,
      headDim: 128,
      nativeCtx: 131072,
      gpuId: 'a6000',
      gpuVramGiB: 47.5,
      gpuComputeCap: 8.6,
      tensorParallelSize: 1,
      pipelineParallelSize: 1,
      dtype: 'bfloat16',
      quantization: 'none',
      kvCacheDtype: 'auto',
      gpuMemoryUtilization: 0.9,
      maxModelLen: 131072,
      maxNumSeqs: 1024,
      maxNumBatchedTokens: 16384,
      blockSize: 16,
      swapSpaceGiB: 4,
      cpuOffloadGiB: 0,
      enablePrefixCaching: false,
      enforceEager: false,
      trustRemoteCode: true,
      offlineMode: false,
      avgRequestTokens: 8192,
      avgSharedPrefixTokens: 2048,
      port: 8000,
      host: '0.0.0.0',
    },
  },
  {
    id: 'oom-32b-4090',
    label: 'Weight OOM (32B / 2×4090)',
    description: 'Weights exceed usable VRAM before KV allocation — auto-fix recommends AWQ quantization.',
    command: `vllm serve Qwen/Qwen2.5-32B-Instruct \\
  --tensor-parallel-size 2 \\
  --dtype bfloat16 \\
  --gpu-memory-utilization 0.95 \\
  --max-model-len 32768 \\
  --max-num-seqs 256 \\
  --max-num-batched-tokens 8192 \\
  --port 8000`,
    inputs: {
      modelId: 'qwen-2.5-32b',
      modelName: 'Qwen/Qwen2.5-32B-Instruct',
      paramsB: 32.5,
      numLayers: 64,
      hiddenSize: 5120,
      qHeads: 40,
      kvHeads: 8,
      headDim: 128,
      nativeCtx: 131072,
      gpuId: 'rtx-4090',
      gpuVramGiB: 23.6,
      gpuComputeCap: 8.9,
      tensorParallelSize: 2,
      pipelineParallelSize: 1,
      dtype: 'bfloat16',
      quantization: 'none',
      kvCacheDtype: 'auto',
      gpuMemoryUtilization: 0.95,
      maxModelLen: 32768,
      maxNumSeqs: 256,
      maxNumBatchedTokens: 8192,
      blockSize: 16,
      swapSpaceGiB: 4,
      cpuOffloadGiB: 0,
      enablePrefixCaching: false,
      enforceEager: false,
      trustRemoteCode: false,
      offlineMode: false,
      avgRequestTokens: 4096,
      avgSharedPrefixTokens: 1024,
      port: 8000,
      host: '0.0.0.0',
    },
  },
  {
    id: 'prod-70b-h100',
    label: 'Prod Cluster (70B AWQ / 2×H100)',
    description: 'High-concurrency multi-tenant deployment with AWQ weights and FP8 KV cache.',
    command: `HF_HUB_OFFLINE=1 vllm serve meta-llama/Llama-3.3-70B-Instruct-AWQ \\
  --tensor-parallel-size 2 \\
  --quantization awq \\
  --kv-cache-dtype fp8 \\
  --gpu-memory-utilization 0.92 \\
  --max-model-len 32768 \\
  --max-num-seqs 128 \\
  --max-num-batched-tokens 8192 \\
  --enable-prefix-caching \\
  --port 8000`,
    inputs: {
      modelId: 'llama-3.3-70b',
      modelName: 'meta-llama/Llama-3.3-70B-Instruct-AWQ',
      paramsB: 70.6,
      numLayers: 80,
      hiddenSize: 8192,
      qHeads: 64,
      kvHeads: 8,
      headDim: 128,
      nativeCtx: 131072,
      gpuId: 'h100-80',
      gpuVramGiB: 79.2,
      gpuComputeCap: 9.0,
      tensorParallelSize: 2,
      pipelineParallelSize: 1,
      dtype: 'auto',
      quantization: 'awq',
      kvCacheDtype: 'fp8',
      gpuMemoryUtilization: 0.92,
      maxModelLen: 32768,
      maxNumSeqs: 128,
      maxNumBatchedTokens: 8192,
      blockSize: 16,
      swapSpaceGiB: 4,
      cpuOffloadGiB: 0,
      enablePrefixCaching: true,
      enforceEager: false,
      trustRemoteCode: false,
      offlineMode: true,
      avgRequestTokens: 6144,
      avgSharedPrefixTokens: 2048,
      port: 8000,
      host: '0.0.0.0',
    },
  },
];

export function formatGiB(gib: number): string {
  if (!Number.isFinite(gib)) return '0.00 GiB';
  return `${gib.toFixed(gib >= 100 ? 1 : 2)} GiB`;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes >= GIB) return `${(bytes / GIB).toFixed(2)} GiB`;
  if (bytes >= MIB) return `${(bytes / MIB).toFixed(2)} MiB`;
  return `${(bytes / KIB).toFixed(1)} KiB`;
}

export function getWeightBytesPerParam(dtype: WeightDtype, quantization: QuantMethod): number {
  switch (quantization) {
    case 'awq':
    case 'gptq':
      return 0.58; // 4-bit weights + group_size=128 fp16 scales/zeros
    case 'nvfp4':
      return 0.56;
    case 'bitsandbytes-4':
      return 0.55;
    case 'fp8':
      return 1.02;
    case 'bitsandbytes-8':
      return 1.05;
    case 'none':
    default:
      return dtype === 'fp8' ? 1.02 : 2.0;
  }
}

export function getKvDtypeBytes(kvCacheDtype: KvCacheDtype): number {
  return kvCacheDtype === 'auto' ? 2 : 1;
}

function matchModelByName(name: string): ModelProfile | undefined {
  const lower = name.toLowerCase();
  if (lower.includes('llama-3.1-8b') || lower.includes('llama3.1-8b')) return MODEL_PROFILES.find((m) => m.id === 'llama-3.1-8b');
  if (lower.includes('llama-3.3-70b') || lower.includes('llama-3.1-70b') || lower.includes('70b')) return MODEL_PROFILES.find((m) => m.id === 'llama-3.3-70b');
  if (lower.includes('qwen2.5-14b') || lower.includes('qwen-2.5-14b') || lower.includes('14b')) return MODEL_PROFILES.find((m) => m.id === 'qwen-2.5-14b');
  if (lower.includes('qwen2.5-32b') || lower.includes('qwen-2.5-32b') || lower.includes('32b')) return MODEL_PROFILES.find((m) => m.id === 'qwen-2.5-32b');
  if (lower.includes('qwen2.5-72b') || lower.includes('qwen-2.5-72b') || lower.includes('72b')) return MODEL_PROFILES.find((m) => m.id === 'qwen-2.5-72b');
  if (lower.includes('mistral-small') || lower.includes('24b')) return MODEL_PROFILES.find((m) => m.id === 'mistral-small-24b');
  if (lower.includes('gemma-3-27b') || lower.includes('27b')) return MODEL_PROFILES.find((m) => m.id === 'gemma-3-27b');
  return undefined;
}

function tokenizeCommand(raw: string): string[] {
  const collapsed = raw.replace(/\\\r?\n/g, ' ').replace(/\r?\n/g, ' ').trim();
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < collapsed.length; i += 1) {
    const ch = collapsed[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

const BOOLEAN_FLAGS = new Set([
  'enable-prefix-caching',
  'enforce-eager',
  'trust-remote-code',
  'disable-log-requests',
  'enable-chunked-prefill',
]);

/**
 * Parses a pasted `vllm serve`, `python -m vllm...`, or `docker run ... vllm/vllm-openai` command.
 */
export function parseVllmCommand(raw: string): ParseCommandResult {
  const tokens = tokenizeCommand(raw);
  if (tokens.length === 0) {
    return {
      ok: false,
      inputs: {},
      parsedFlags: [],
      unknownFlags: [],
      message: 'Paste a vllm serve command before parsing.',
    };
  }

  const updates: Partial<VllmInputs> = {};
  const parsedFlags: string[] = [];
  const unknownFlags: string[] = [];
  let matchedModelId: string | undefined;

  if (tokens.some((t) => t === 'HF_HUB_OFFLINE=1' || t === 'TRANSFORMERS_OFFLINE=1')) {
    updates.offlineMode = true;
    parsedFlags.push('HF_HUB_OFFLINE=1');
  }

  // Extract positional model after `vllm serve`
  let startIdx = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i] === 'serve' && i > 0 && tokens[i - 1].includes('vllm')) {
      const next = tokens[i + 1];
      if (next && !next.startsWith('-')) {
        updates.modelName = next;
        parsedFlags.push('model');
        startIdx = i + 2;
      } else {
        startIdx = i + 1;
      }
      break;
    }
  }

  for (let i = startIdx; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (!tok.startsWith('-')) continue;

    let key = tok;
    let val: string | undefined;
    const eqIdx = tok.indexOf('=');
    if (eqIdx !== -1) {
      key = tok.slice(0, eqIdx);
      val = tok.slice(eqIdx + 1);
    }

    const clean = key.replace(/^--?/, '');
    const consumeValue = (): string | undefined => {
      if (val !== undefined) return val;
      const next = tokens[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        i += 1;
        return next;
      }
      return undefined;
    };

    const parseNum = (v: string | undefined): number | undefined => {
      if (v === undefined) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    if (clean === 'model') {
      const v = consumeValue();
      if (v) {
        updates.modelName = v;
        parsedFlags.push('model');
      }
    } else if (clean === 'tensor-parallel-size' || clean === 'tp') {
      const n = parseNum(consumeValue());
      if (n && n >= 1) {
        updates.tensorParallelSize = Math.round(n);
        parsedFlags.push('tensor-parallel-size');
      }
    } else if (clean === 'pipeline-parallel-size' || clean === 'pp') {
      const n = parseNum(consumeValue());
      if (n && n >= 1) {
        updates.pipelineParallelSize = Math.round(n);
        parsedFlags.push('pipeline-parallel-size');
      }
    } else if (clean === 'dtype') {
      const v = consumeValue()?.toLowerCase();
      if (v === 'auto' || v === 'float16' || v === 'bfloat16' || v === 'fp8') {
        updates.dtype = v;
        parsedFlags.push('dtype');
      } else if (v === 'half') {
        updates.dtype = 'float16';
        parsedFlags.push('dtype');
      }
    } else if (clean === 'quantization' || clean === 'q') {
      const v = consumeValue()?.toLowerCase();
      if (v === 'awq' || v === 'gptq' || v === 'fp8' || v === 'nvfp4') {
        updates.quantization = v;
        parsedFlags.push('quantization');
      } else if (v === 'bitsandbytes') {
        updates.quantization = 'bitsandbytes-4';
        parsedFlags.push('quantization');
      } else if (v === 'none') {
        updates.quantization = 'none';
        parsedFlags.push('quantization');
      }
    } else if (clean === 'kv-cache-dtype') {
      const v = consumeValue()?.toLowerCase();
      if (v === 'auto' || v === 'fp8' || v === 'fp8_e4m3' || v === 'fp8_e5m2') {
        updates.kvCacheDtype = v;
        parsedFlags.push('kv-cache-dtype');
      }
    } else if (clean === 'gpu-memory-utilization') {
      const n = parseNum(consumeValue());
      if (n !== undefined && n > 0 && n <= 1) {
        updates.gpuMemoryUtilization = Math.round(n * 100) / 100;
        parsedFlags.push('gpu-memory-utilization');
      }
    } else if (clean === 'max-model-len') {
      const n = parseNum(consumeValue());
      if (n && n >= 256) {
        updates.maxModelLen = Math.round(n);
        parsedFlags.push('max-model-len');
      }
    } else if (clean === 'max-num-seqs') {
      const n = parseNum(consumeValue());
      if (n && n >= 1) {
        updates.maxNumSeqs = Math.round(n);
        parsedFlags.push('max-num-seqs');
      }
    } else if (clean === 'max-num-batched-tokens') {
      const n = parseNum(consumeValue());
      if (n && n >= 64) {
        updates.maxNumBatchedTokens = Math.round(n);
        parsedFlags.push('max-num-batched-tokens');
      }
    } else if (clean === 'block-size') {
      const n = parseNum(consumeValue());
      if (n === 16 || n === 32) {
        updates.blockSize = n;
        parsedFlags.push('block-size');
      }
    } else if (clean === 'swap-space') {
      const n = parseNum(consumeValue());
      if (n !== undefined && n >= 0) {
        updates.swapSpaceGiB = n;
        parsedFlags.push('swap-space');
      }
    } else if (clean === 'cpu-offload-gb') {
      const n = parseNum(consumeValue());
      if (n !== undefined && n >= 0) {
        updates.cpuOffloadGiB = n;
        parsedFlags.push('cpu-offload-gb');
      }
    } else if (clean === 'port') {
      const n = parseNum(consumeValue());
      if (n && n >= 1 && n <= 65535) {
        updates.port = Math.round(n);
        parsedFlags.push('port');
      }
    } else if (clean === 'host') {
      const v = consumeValue();
      if (v) {
        updates.host = v;
        parsedFlags.push('host');
      }
    } else if (clean === 'enable-prefix-caching') {
      updates.enablePrefixCaching = val !== 'false';
      parsedFlags.push('enable-prefix-caching');
    } else if (clean === 'enforce-eager') {
      updates.enforceEager = val !== 'false';
      parsedFlags.push('enforce-eager');
    } else if (clean === 'trust-remote-code') {
      updates.trustRemoteCode = val !== 'false';
      parsedFlags.push('trust-remote-code');
    } else if (BOOLEAN_FLAGS.has(clean)) {
      parsedFlags.push(clean);
    } else if (['served-model-name', 'api-key', 'chat-template', 'reasoning-parser', 'tool-call-parser', 'max-lora-rank', 'limit-mm-per-prompt'].includes(clean)) {
      consumeValue();
      parsedFlags.push(clean);
    } else if (clean && !['p', 'v', 'e', 'd', 'it', 'rm', 'gpus', 'ipc', 'network', 'name'].includes(clean)) {
      unknownFlags.push(tok);
    }
  }

  if (updates.modelName) {
    const matched = matchModelByName(updates.modelName);
    if (matched) {
      matchedModelId = matched.id;
      updates.modelId = matched.id;
      updates.paramsB = matched.paramsB;
      updates.numLayers = matched.numLayers;
      updates.hiddenSize = matched.hiddenSize;
      updates.qHeads = matched.qHeads;
      updates.kvHeads = matched.kvHeads;
      updates.headDim = matched.headDim;
      updates.nativeCtx = matched.nativeCtx;
    }
    if (!updates.quantization && updates.modelName.toLowerCase().includes('awq')) {
      updates.quantization = 'awq';
    } else if (!updates.quantization && updates.modelName.toLowerCase().includes('gptq')) {
      updates.quantization = 'gptq';
    } else if (!updates.quantization && updates.modelName.toLowerCase().includes('fp8')) {
      updates.quantization = 'fp8';
    } else if (!updates.quantization && updates.modelName.toLowerCase().includes('nvfp4')) {
      updates.quantization = 'nvfp4';
    }
  }

  if (parsedFlags.length === 0) {
    return {
      ok: false,
      inputs: {},
      parsedFlags: [],
      unknownFlags,
      message: 'No recognized vllm serve flags found. Expected flags like --tensor-parallel-size, --max-model-len, or --gpu-memory-utilization.',
    };
  }

  const matchedSuffix = matchedModelId ? ` (auto-loaded ${matchedModelId} architecture)` : '';
  return {
    ok: true,
    inputs: updates,
    matchedModelId,
    parsedFlags,
    unknownFlags,
    message: `Parsed ${parsedFlags.length} flag(s)${matchedSuffix}${unknownFlags.length > 0 ? ` · ${unknownFlags.length} unrecognized` : ''}.`,
  };
}

function roundDownToBlockMultiple(tokens: number, blockSize: number): number {
  if (tokens <= 0) return 0;
  if (tokens >= 4096) {
    return Math.floor(tokens / 1024) * 1024;
  }
  return Math.floor(tokens / blockSize) * blockSize;
}

export function buildCliCommand(inputs: VllmInputs): string {
  const lines: string[] = [];
  const prefix = inputs.offlineMode ? 'HF_HUB_OFFLINE=1 ' : '';
  lines.push(`${prefix}vllm serve ${inputs.modelName}`);
  if (inputs.tensorParallelSize > 1) lines.push(`  --tensor-parallel-size ${inputs.tensorParallelSize}`);
  if (inputs.pipelineParallelSize > 1) lines.push(`  --pipeline-parallel-size ${inputs.pipelineParallelSize}`);
  if (inputs.quantization !== 'none') {
    const qFlag = inputs.quantization.startsWith('bitsandbytes') ? 'bitsandbytes' : inputs.quantization;
    lines.push(`  --quantization ${qFlag}`);
  } else {
    lines.push(`  --dtype ${inputs.dtype}`);
  }
  if (inputs.kvCacheDtype !== 'auto') lines.push(`  --kv-cache-dtype ${inputs.kvCacheDtype}`);
  lines.push(`  --gpu-memory-utilization ${inputs.gpuMemoryUtilization.toFixed(2)}`);
  lines.push(`  --max-model-len ${inputs.maxModelLen}`);
  lines.push(`  --max-num-seqs ${inputs.maxNumSeqs}`);
  lines.push(`  --max-num-batched-tokens ${inputs.maxNumBatchedTokens}`);
  if (inputs.blockSize !== 16) lines.push(`  --block-size ${inputs.blockSize}`);
  if (inputs.swapSpaceGiB !== 4) lines.push(`  --swap-space ${inputs.swapSpaceGiB}`);
  if (inputs.cpuOffloadGiB > 0) lines.push(`  --cpu-offload-gb ${inputs.cpuOffloadGiB}`);
  if (inputs.enablePrefixCaching) lines.push(`  --enable-prefix-caching`);
  if (inputs.enforceEager) lines.push(`  --enforce-eager`);
  if (inputs.trustRemoteCode) lines.push(`  --trust-remote-code`);
  if (inputs.host !== '0.0.0.0') lines.push(`  --host ${inputs.host}`);
  lines.push(`  --port ${inputs.port}`);
  return lines.join(' \\\n');
}

export function buildDockerCompose(inputs: VllmInputs): string {
  const args: string[] = [
    `--model`,
    inputs.modelName,
    `--gpu-memory-utilization`,
    inputs.gpuMemoryUtilization.toFixed(2),
    `--max-model-len`,
    String(inputs.maxModelLen),
    `--max-num-seqs`,
    String(inputs.maxNumSeqs),
    `--max-num-batched-tokens`,
    String(inputs.maxNumBatchedTokens),
    `--port`,
    String(inputs.port),
  ];
  if (inputs.tensorParallelSize > 1) args.push('--tensor-parallel-size', String(inputs.tensorParallelSize));
  if (inputs.pipelineParallelSize > 1) args.push('--pipeline-parallel-size', String(inputs.pipelineParallelSize));
  if (inputs.quantization !== 'none') {
    args.push('--quantization', inputs.quantization.startsWith('bitsandbytes') ? 'bitsandbytes' : inputs.quantization);
  } else {
    args.push('--dtype', inputs.dtype);
  }
  if (inputs.kvCacheDtype !== 'auto') args.push('--kv-cache-dtype', inputs.kvCacheDtype);
  if (inputs.blockSize !== 16) args.push('--block-size', String(inputs.blockSize));
  if (inputs.cpuOffloadGiB > 0) args.push('--cpu-offload-gb', String(inputs.cpuOffloadGiB));
  if (inputs.enablePrefixCaching) args.push('--enable-prefix-caching');
  if (inputs.enforceEager) args.push('--enforce-eager');
  if (inputs.trustRemoteCode) args.push('--trust-remote-code');

  const gpuCount = Math.max(1, inputs.tensorParallelSize * inputs.pipelineParallelSize);
  const envBlock = inputs.offlineMode
    ? `      - HF_HUB_OFFLINE=1\n      - TRANSFORMERS_OFFLINE=1`
    : `      - HUGGING_FACE_HUB_TOKEN=\${HF_TOKEN:-}`;

  const cmdLines = args.map((a) => `      - "${a}"`).join('\n');
  return `services:
  vllm:
    image: vllm/vllm-openai:latest
    restart: unless-stopped
    ipc: host
    ports:
      - "${inputs.port}:${inputs.port}"
    volumes:
      - ~/.cache/huggingface:/root/.cache/huggingface
    environment:
${envBlock}
    command:
${cmdLines}
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: ${gpuCount}
              capabilities: [gpu]`;
}

export function buildK8sArgs(inputs: VllmInputs): string {
  const gpuCount = Math.max(1, inputs.tensorParallelSize * inputs.pipelineParallelSize);
  const args = [
    `--model=${inputs.modelName}`,
    `--tensor-parallel-size=${inputs.tensorParallelSize}`,
    `--pipeline-parallel-size=${inputs.pipelineParallelSize}`,
    `--gpu-memory-utilization=${inputs.gpuMemoryUtilization.toFixed(2)}`,
    `--max-model-len=${inputs.maxModelLen}`,
    `--max-num-seqs=${inputs.maxNumSeqs}`,
    `--max-num-batched-tokens=${inputs.maxNumBatchedTokens}`,
  ];
  if (inputs.quantization !== 'none') {
    args.push(`--quantization=${inputs.quantization.startsWith('bitsandbytes') ? 'bitsandbytes' : inputs.quantization}`);
  } else {
    args.push(`--dtype=${inputs.dtype}`);
  }
  if (inputs.kvCacheDtype !== 'auto') args.push(`--kv-cache-dtype=${inputs.kvCacheDtype}`);
  if (inputs.enablePrefixCaching) args.push('--enable-prefix-caching');
  if (inputs.enforceEager) args.push('--enforce-eager');

  return `args:
${args.map((a) => `  - "${a}"`).join('\n')}
resources:
  limits:
    nvidia.com/gpu: "${gpuCount}"`;
}

export function auditVllmConfig(inputs: VllmInputs): VllmAuditResult {
  const tp = Math.max(1, Math.round(inputs.tensorParallelSize));
  const pp = Math.max(1, Math.round(inputs.pipelineParallelSize));
  const totalGpus = tp * pp;
  const numLayers = Math.max(1, Math.round(inputs.numLayers));
  const qHeads = Math.max(1, Math.round(inputs.qHeads));
  const kvHeads = Math.max(1, Math.round(inputs.kvHeads));
  const headDim = Math.max(1, Math.round(inputs.headDim));
  const hiddenSize = Math.max(64, Math.round(inputs.hiddenSize));
  const blockSize = inputs.blockSize === 32 ? 32 : 16;
  const gpuUtil = Math.min(1, Math.max(0.1, inputs.gpuMemoryUtilization));

  const weightBytesPerParam = getWeightBytesPerParam(inputs.dtype, inputs.quantization);
  // +2% buffer for non-quantized embeddings, layernorms, and lm_head
  const totalWeightsBytes = inputs.paramsB * 1e9 * weightBytesPerParam * 1.02;
  const totalWeightsGiB = totalWeightsBytes / GIB;
  const offloadedGiB = Math.min(totalWeightsGiB * 0.9, Math.max(0, inputs.cpuOffloadGiB));
  const weightsPerGpuGiB = (totalWeightsGiB - offloadedGiB) / totalGpus;

  const usableVramPerGpuGiB = inputs.gpuVramGiB * gpuUtil;
  const safetyMarginPerGpuGiB = Math.max(0, inputs.gpuVramGiB - usableVramPerGpuGiB);

  // Runtime non-KV allocations per GPU:
  // 1) CUDA context + NCCL comms buffer + PyTorch allocator fragmentation
  const baseContextAndNcclGiB = 0.65 + (tp > 1 ? 0.35 : 0) + (pp > 1 ? 0.25 : 0);
  // 2) CUDA graphs capture reserve (disabled when --enforce-eager is passed)
  const cudaGraphsGiB = inputs.enforceEager
    ? 0
    : Math.min(2.6, 0.35 + (numLayers / 80) * 0.55 + Math.min(inputs.maxNumSeqs, 256) * 0.005);
  const cudaGraphsAndNcclGiB = baseContextAndNcclGiB + cudaGraphsGiB;

  // 3) Peak prefill activation memory (chunked by max_num_batched_tokens)
  const effectiveBatchedTokens = Math.min(inputs.maxNumBatchedTokens, Math.max(inputs.maxModelLen, 512));
  const activationBytes = effectiveBatchedTokens * hiddenSize * 2 * (12 / Math.max(1, Math.sqrt(tp)));
  const activationPeakGiB = Math.min(5.0, Math.max(0.35, activationBytes / GIB));

  const runtimeOverheadPerGpuGiB = cudaGraphsAndNcclGiB + activationPeakGiB;
  const rawFreeForKvGiB = usableVramPerGpuGiB - weightsPerGpuGiB - runtimeOverheadPerGpuGiB;
  const freeForKvPerGpuGiB = Math.max(0, rawFreeForKvGiB);
  const deficitPerGpuGiB = rawFreeForKvGiB < 0 ? Math.abs(rawFreeForKvGiB) : 0;

  const kvDtypeBytes = getKvDtypeBytes(inputs.kvCacheDtype);
  const effectiveKvHeadsPerRank = Math.max(1, Math.ceil(kvHeads / tp));
  const kvHeadsReplicated = tp > kvHeads;
  const layersPerStage = numLayers / pp;

  const kvBytesPerTokenFull = 2 * numLayers * kvHeads * headDim * kvDtypeBytes;
  const kvBytesPerTokenPerRank = 2 * layersPerStage * effectiveKvHeadsPerRank * headDim * kvDtypeBytes;
  const kvBlockBytesPerRank = kvBytesPerTokenPerRank * blockSize;

  const totalKvBlocks =
    freeForKvPerGpuGiB > 0 && kvBlockBytesPerRank > 0
      ? Math.floor((freeForKvPerGpuGiB * GIB) / kvBlockBytesPerRank)
      : 0;
  // Total token capacity stored across the rank pool (TP shards KV heads; PP splits layers)
  const totalKvTokenCapacity = totalKvBlocks * blockSize;
  const maxModelLenFits = deficitPerGpuGiB === 0 && totalKvTokenCapacity >= inputs.maxModelLen;
  const recommendedMaxModelLen = Math.min(
    inputs.nativeCtx,
    roundDownToBlockMultiple(totalKvTokenCapacity, blockSize),
  );

  const avgReq = Math.max(128, Math.round(inputs.avgRequestTokens));
  const sharedPrefix = Math.min(avgReq - 64, Math.max(0, Math.round(inputs.avgSharedPrefixTokens)));
  const maxSeqsAtMaxLen = inputs.maxModelLen > 0 ? Math.floor(totalKvTokenCapacity / inputs.maxModelLen) : 0;
  const maxSeqsAtAvgLen = Math.floor(totalKvTokenCapacity / avgReq);
  const effectiveUniqueTokens =
    inputs.enablePrefixCaching && sharedPrefix > 0 ? Math.max(128, avgReq - sharedPrefix) : avgReq;
  const maxSeqsWithPrefixAtAvg =
    inputs.enablePrefixCaching && sharedPrefix > 0 && totalKvTokenCapacity > sharedPrefix
      ? Math.floor((totalKvTokenCapacity - sharedPrefix) / effectiveUniqueTokens)
      : maxSeqsAtAvgLen;

  const oversubscriptionRatio =
    maxSeqsWithPrefixAtAvg > 0
      ? inputs.maxNumSeqs / maxSeqsWithPrefixAtAvg
      : inputs.maxNumSeqs > 0
        ? Infinity
        : 0;

  const prefixSavingsGiBPer10Seqs = (sharedPrefix * 9 * kvBytesPerTokenPerRank) / GIB;

  // Build diagnostics
  const findings: DiagnosticFinding[] = [];
  const profile = MODEL_PROFILES.find((m) => m.id === inputs.modelId);

  if (qHeads % tp !== 0) {
    findings.push({
      id: 'tp-qhead-mismatch',
      severity: 'critical',
      title: `Query heads (${qHeads}) not divisible by TP (${tp})`,
      detail: `vLLM crashes at startup unless num_attention_heads (${qHeads}) is evenly divisible by --tensor-parallel-size (${tp}).`,
      fixHint: `Set TP to a divisor of ${qHeads} (e.g., 1, 2, 4, or 8).`,
    });
  } else if (tp <= kvHeads && kvHeads % tp !== 0) {
    findings.push({
      id: 'tp-kvhead-mismatch',
      severity: 'critical',
      title: `KV heads (${kvHeads}) not divisible by TP (${tp})`,
      detail: `Grouped-query attention KV heads (${kvHeads}) cannot be evenly split across --tensor-parallel-size ${tp}.`,
      fixHint: `Use a TP divisor of ${kvHeads}.`,
    });
  } else if (kvHeadsReplicated) {
    findings.push({
      id: 'kv-head-replication',
      severity: 'warning',
      title: `KV cache replicated across TP=${tp} (${kvHeads} KV heads)`,
      detail: `When TP (${tp}) exceeds num_key_value_heads (${kvHeads}), vLLM replicates KV heads across ranks, wasting KV memory efficiency.`,
      fixHint: `Consider lowering TP or using pipeline parallelism (PP) if VRAM permits.`,
    });
  }

  if (deficitPerGpuGiB > 0) {
    findings.push({
      id: 'oom-weights',
      severity: 'critical',
      title: `OOM before KV allocation (-${formatGiB(deficitPerGpuGiB)} / GPU)`,
      detail: `Weights (${formatGiB(weightsPerGpuGiB)}) + runtime overhead (${formatGiB(runtimeOverheadPerGpuGiB)}) exceed usable VRAM (${formatGiB(usableVramPerGpuGiB)} at ${(gpuUtil * 100).toFixed(0)}%).`,
      fixHint: `Enable 4-bit quantization (AWQ/GPTQ/NVFP4), increase TP, add --enforce-eager, or move to higher-VRAM GPUs.`,
    });
  } else if (!maxModelLenFits) {
    findings.push({
      id: 'max-model-len-exceeds-kv',
      severity: 'critical',
      title: `Startup ValueError: max_model_len (${inputs.maxModelLen.toLocaleString()}) > KV capacity (${totalKvTokenCapacity.toLocaleString()})`,
      detail: `vLLM will abort on boot with "The model's max seq len (${inputs.maxModelLen}) is larger than the maximum number of tokens that can be stored in KV cache (${totalKvTokenCapacity})".`,
      fixHint: `Lower --max-model-len to ${recommendedMaxModelLen.toLocaleString()}, switch --kv-cache-dtype fp8, or reduce quantization/TP bottleneck.`,
    });
  }

  if (inputs.maxModelLen > inputs.nativeCtx) {
    findings.push({
      id: 'exceeds-native-ctx',
      severity: 'warning',
      title: `max_model_len exceeds native context (${inputs.nativeCtx.toLocaleString()})`,
      detail: `Serving beyond the model's trained context window risks RoPE degradation unless YaRN scaling is configured.`,
      fixHint: `Cap --max-model-len at ${inputs.nativeCtx.toLocaleString()} or enable explicit RoPE scaling.`,
    });
  }

  if (maxSeqsWithPrefixAtAvg > 0 && inputs.maxNumSeqs > maxSeqsWithPrefixAtAvg * 1.25) {
    findings.push({
      id: 'max-num-seqs-preemption',
      severity: 'warning',
      title: `Concurrency oversubscribed (${inputs.maxNumSeqs} configured vs ${maxSeqsWithPrefixAtAvg} fit at ${avgReq.toLocaleString()} tok avg)`,
      detail: `High default max_num_seqs values (256/1024) ignore KV capacity and can trigger preemption/recomputation storms under bursts (see vLLM issue #72161).`,
      fixHint: `Cap --max-num-seqs around ${Math.max(1, maxSeqsWithPrefixAtAvg)} to match your real KV pool.`,
    });
  }

  if (gpuUtil > 0.94) {
    findings.push({
      id: 'gpu-util-high',
      severity: 'warning',
      title: `gpu-memory-utilization=${gpuUtil.toFixed(2)} leaves only ${formatGiB(safetyMarginPerGpuGiB)} headroom`,
      detail: `Values above 0.94 frequently fail under FlashInfer autotune spikes, NCCL buffers, or sidecar CUDA contexts.`,
      fixHint: `Use 0.88–0.92 for production stability.`,
    });
  } else if (gpuUtil < 0.75) {
    findings.push({
      id: 'gpu-util-low',
      severity: 'info',
      title: `gpu-memory-utilization=${gpuUtil.toFixed(2)} leaves ${formatGiB(safetyMarginPerGpuGiB)} unused`,
      detail: `If this GPU is dedicated to vLLM, raising utilization to 0.88–0.92 expands KV cache concurrency without extra hardware cost.`,
    });
  }

  if (inputs.kvCacheDtype !== 'auto' && inputs.gpuComputeCap < 8.9) {
    findings.push({
      id: 'fp8-compute-cap',
      severity: 'warning',
      title: `FP8 KV cache on compute capability ${inputs.gpuComputeCap.toFixed(1)}`,
      detail: `Native FP8 Tensor Core acceleration requires Ada/Hopper/Blackwell (SM 8.9+). On Ampere (A100/3090), verify software support and accuracy before enabling.`,
      fixHint: `Consider --kv-cache-dtype auto on SM 8.0/8.6 GPUs unless benchmarked.`,
    });
  }

  if (!inputs.enablePrefixCaching && sharedPrefix >= 512) {
    findings.push({
      id: 'prefix-caching-off',
      severity: 'warning',
      title: `Prefix caching disabled with ${sharedPrefix.toLocaleString()} shared prefix tokens`,
      detail: `Enabling --enable-prefix-caching saves ~${formatGiB(prefixSavingsGiBPer10Seqs)} per 10 concurrent requests and avoids repeated prefill latency.`,
      fixHint: `Add --enable-prefix-caching for agent loops, RAG, and shared system prompts.`,
    });
  }

  if (inputs.maxNumBatchedTokens > 16384) {
    findings.push({
      id: 'batched-tokens-high',
      severity: 'info',
      title: `Large max-num-batched-tokens (${inputs.maxNumBatchedTokens.toLocaleString()}) increases activation peak`,
      detail: `Prefill activation scratch is estimated at ${formatGiB(activationPeakGiB)}/GPU. Setting 4096–8192 balances throughput and TTFT jitter.`,
    });
  }

  if (inputs.enforceEager) {
    findings.push({
      id: 'enforce-eager',
      severity: 'info',
      title: `--enforce-eager saves CUDA graph VRAM at decode speed cost`,
      detail: `Disabling CUDA graphs freed ~${formatGiB(Math.min(2.6, 0.35 + (numLayers / 80) * 0.55 + Math.min(inputs.maxNumSeqs, 256) * 0.005))}/GPU, which is great for tight VRAM fits but reduces low-batch tok/s.`,
    });
  }

  if (inputs.trustRemoteCode) {
    findings.push({
      id: 'trust-remote-code',
      severity: 'info',
      title: `--trust-remote-code executes repository Python`,
      detail: `Pin an immutable model commit hash and audit modeling code before running in shared production clusters.`,
    });
  }

  if (!inputs.offlineMode) {
    findings.push({
      id: 'offline-env-tip',
      severity: 'info',
      title: `HF_HUB_OFFLINE=1 not set`,
      detail: `For airgapped or immutable deploys, set HF_HUB_OFFLINE=1 so vLLM boots strictly from cached local weights even if Hugging Face is unreachable.`,
    });
  }

  if (profile?.hybridSwa) {
    findings.push({
      id: 'hybrid-swa',
      severity: 'info',
      title: `Hybrid sliding-window model (${profile.label})`,
      detail: profile.note ?? 'Check your vLLM version for sliding-window KV block allocator savings vs full-KV worst case.',
    });
  }

  if (!findings.some((f) => f.severity === 'critical' || f.severity === 'warning')) {
    findings.push({
      id: 'healthy-config',
      severity: 'ok',
      title: 'Serving configuration clears memory & concurrency checks',
      detail: `PagedAttention pool holds ${totalKvBlocks.toLocaleString()} blocks (${totalKvTokenCapacity.toLocaleString()} tokens) — fits max_model_len (${inputs.maxModelLen.toLocaleString()}) and ${maxSeqsWithPrefixAtAvg} concurrent ${avgReq.toLocaleString()}-token requests.`,
    });
  }

  // Compute concurrency curve comparing BF16 vs FP8 vs FP8 + Prefix Caching
  const kvBytesPerTokBf16Rank = 2 * layersPerStage * effectiveKvHeadsPerRank * headDim * 2;
  const kvBytesPerTokFp8Rank = 2 * layersPerStage * effectiveKvHeadsPerRank * headDim * 1;
  const bf16Capacity =
    freeForKvPerGpuGiB > 0 ? Math.floor((freeForKvPerGpuGiB * GIB) / (kvBytesPerTokBf16Rank * blockSize)) * blockSize : 0;
  const fp8Capacity =
    freeForKvPerGpuGiB > 0 ? Math.floor((freeForKvPerGpuGiB * GIB) / (kvBytesPerTokFp8Rank * blockSize)) * blockSize : 0;

  const curveStops = [1024, 2048, 4096, 8192, 16384, 32768, 65536].filter(
    (s) => s <= Math.max(inputs.maxModelLen, 32768),
  );
  const concurrencyCurve: ConcurrencyPoint[] = curveStops.map((ctx) => {
    const unique = sharedPrefix > 0 && ctx > sharedPrefix ? ctx - sharedPrefix : ctx;
    const prefixSeqs =
      fp8Capacity > sharedPrefix && sharedPrefix > 0
        ? Math.floor((fp8Capacity - sharedPrefix) / Math.max(128, unique))
        : Math.floor(fp8Capacity / ctx);
    return {
      contextTokens: ctx,
      bf16MaxSeqs: Math.floor(bf16Capacity / ctx),
      fp8MaxSeqs: Math.floor(fp8Capacity / ctx),
      prefixMaxSeqs: prefixSeqs,
    };
  });

  // Build recommended auto-fix inputs
  const recommendedInputs: VllmInputs = { ...inputs };
  const diffRows: ConfigDiffRow[] = [];

  if (inputs.gpuMemoryUtilization > 0.92) {
    recommendedInputs.gpuMemoryUtilization = 0.92;
    diffRows.push({
      flag: '--gpu-memory-utilization',
      current: inputs.gpuMemoryUtilization.toFixed(2),
      recommended: '0.92',
      reason: 'Prevents CUDA OOM during autotune & NCCL spikes',
    });
  } else if (inputs.gpuMemoryUtilization < 0.8 && !maxModelLenFits) {
    recommendedInputs.gpuMemoryUtilization = 0.9;
    diffRows.push({
      flag: '--gpu-memory-utilization',
      current: inputs.gpuMemoryUtilization.toFixed(2),
      recommended: '0.90',
      reason: 'Reclaims idle VRAM for KV cache pool',
    });
  }

  if (qHeads % tp !== 0 || (tp <= kvHeads && kvHeads % tp !== 0)) {
    const divisors = [1, 2, 4, 8].filter((d) => qHeads % d === 0 && (d > kvHeads || kvHeads % d === 0));
    const bestTp = divisors.find((d) => d >= tp) ?? divisors[divisors.length - 1] ?? 1;
    recommendedInputs.tensorParallelSize = bestTp;
    diffRows.push({
      flag: '--tensor-parallel-size',
      current: String(tp),
      recommended: String(bestTp),
      reason: `Evenly divides Q (${qHeads}) and KV (${kvHeads}) heads`,
    });
  }

  if (deficitPerGpuGiB > 0 && inputs.quantization === 'none') {
    recommendedInputs.quantization = 'awq';
    recommendedInputs.dtype = 'auto';
    diffRows.push({
      flag: '--quantization',
      current: 'none',
      recommended: 'awq',
      reason: 'Reduces model weights ~3.4x to fit target VRAM',
    });
  } else if (!maxModelLenFits && inputs.kvCacheDtype === 'auto' && inputs.gpuComputeCap >= 8.9) {
    recommendedInputs.kvCacheDtype = 'fp8';
    diffRows.push({
      flag: '--kv-cache-dtype',
      current: 'auto',
      recommended: 'fp8',
      reason: 'Doubles KV cache token capacity on SM 8.9+ GPUs',
    });
  }

  if (inputs.kvCacheDtype !== 'auto' && inputs.gpuComputeCap < 8.9) {
    recommendedInputs.kvCacheDtype = 'auto';
    diffRows.push({
      flag: '--kv-cache-dtype',
      current: inputs.kvCacheDtype,
      recommended: 'auto',
      reason: 'Avoids unsupported native FP8 KV on pre-SM8.9 GPUs',
    });
  }

  if (!inputs.enablePrefixCaching && sharedPrefix >= 512) {
    recommendedInputs.enablePrefixCaching = true;
    diffRows.push({
      flag: '--enable-prefix-caching',
      current: 'off',
      recommended: 'on',
      reason: `Reuses ${sharedPrefix.toLocaleString()}-token shared prefix blocks`,
    });
  }

  if (inputs.maxNumBatchedTokens > 8192) {
    recommendedInputs.maxNumBatchedTokens = 8192;
    diffRows.push({
      flag: '--max-num-batched-tokens',
      current: String(inputs.maxNumBatchedTokens),
      recommended: '8192',
      reason: 'Trims prefill activation spike & tail latency',
    });
  }

  // Re-evaluate safe max_model_len and max_num_seqs under recommended parameters
  const recWeightBpp = getWeightBytesPerParam(recommendedInputs.dtype, recommendedInputs.quantization);
  const recWeightsPerGpu =
    ((recommendedInputs.paramsB * 1e9 * recWeightBpp * 1.02) / GIB - offloadedGiB) /
    (recommendedInputs.tensorParallelSize * recommendedInputs.pipelineParallelSize);
  const recUsable = recommendedInputs.gpuVramGiB * recommendedInputs.gpuMemoryUtilization;
  const recOverhead =
    0.65 +
    (recommendedInputs.tensorParallelSize > 1 ? 0.35 : 0) +
    (recommendedInputs.pipelineParallelSize > 1 ? 0.25 : 0) +
    (recommendedInputs.enforceEager ? 0 : Math.min(2.6, 0.35 + (numLayers / 80) * 0.55 + Math.min(recommendedInputs.maxNumSeqs, 256) * 0.005)) +
    Math.min(5.0, Math.max(0.35, (Math.min(recommendedInputs.maxNumBatchedTokens, Math.max(recommendedInputs.maxModelLen, 512)) * hiddenSize * 2 * 12) / Math.max(1, Math.sqrt(recommendedInputs.tensorParallelSize)) / GIB));
  const recFreeKvGiB = Math.max(0, recUsable - recWeightsPerGpu - recOverhead);
  const recKvBptRank =
    2 * (numLayers / recommendedInputs.pipelineParallelSize) * Math.max(1, Math.ceil(kvHeads / recommendedInputs.tensorParallelSize)) * headDim * getKvDtypeBytes(recommendedInputs.kvCacheDtype);
  const recCapTokens = Math.floor((recFreeKvGiB * GIB) / (recKvBptRank * blockSize)) * blockSize;

  if (recommendedInputs.maxModelLen > recCapTokens && recCapTokens >= 2048) {
    const safeLen = Math.min(recommendedInputs.nativeCtx, roundDownToBlockMultiple(recCapTokens, blockSize));
    diffRows.push({
      flag: '--max-model-len',
      current: String(inputs.maxModelLen),
      recommended: String(safeLen),
      reason: 'Safe max length after applying flag fixes above',
    });
    recommendedInputs.maxModelLen = safeLen;
  }

  const recUnique =
    recommendedInputs.enablePrefixCaching && sharedPrefix > 0 ? Math.max(128, avgReq - sharedPrefix) : avgReq;
  const recSafeSeqs =
    recCapTokens > sharedPrefix
      ? Math.max(1, Math.min(256, Math.floor((recCapTokens - (recommendedInputs.enablePrefixCaching ? sharedPrefix : 0)) / recUnique)))
      : 1;
  if (inputs.maxNumSeqs > recSafeSeqs * 1.25 && recCapTokens > 0) {
    diffRows.push({
      flag: '--max-num-seqs',
      current: String(inputs.maxNumSeqs),
      recommended: String(recSafeSeqs),
      reason: `Matches safe concurrency at ${avgReq.toLocaleString()} avg tokens`,
    });
    recommendedInputs.maxNumSeqs = recSafeSeqs;
  }

  if (!inputs.offlineMode && inputs.trustRemoteCode) {
    recommendedInputs.offlineMode = true;
    diffRows.push({
      flag: 'HF_HUB_OFFLINE',
      current: 'unset',
      recommended: '1',
      reason: 'Pins local cached weights for deterministic boots',
    });
  }

  const fixedCliCommand = buildCliCommand(recommendedInputs);
  const dockerComposeYaml = buildDockerCompose(recommendedInputs);
  const k8sArgsYaml = buildK8sArgs(recommendedInputs);

  const hasCritical = findings.some((f) => f.severity === 'critical');
  const hasWarning = findings.some((f) => f.severity === 'warning');
  const status: 'pass' | 'warn' | 'fail' = hasCritical ? 'fail' : hasWarning ? 'warn' : 'pass';

  const markdownBrief = `## vLLM Serve Audit — ${inputs.modelName}

- **Verdict**: ${status.toUpperCase()} (${totalGpus}× GPU @ ${formatGiB(inputs.gpuVramGiB)} usable, TP=${tp}, PP=${pp})
- **Usable VRAM / GPU**: ${formatGiB(usableVramPerGpuGiB)} (${(gpuUtil * 100).toFixed(0)}% utilization, ${formatGiB(safetyMarginPerGpuGiB)} headroom)
- **Weights / GPU**: ${formatGiB(weightsPerGpuGiB)} (${inputs.quantization !== 'none' ? inputs.quantization.toUpperCase() : inputs.dtype.toUpperCase()})
- **Runtime Overhead / GPU**: ${formatGiB(runtimeOverheadPerGpuGiB)} (CUDA graphs + NCCL ${formatGiB(cudaGraphsAndNcclGiB)}, activations ${formatGiB(activationPeakGiB)})
- **KV Cache Pool**: ${formatGiB(freeForKvPerGpuGiB)} / GPU → **${totalKvBlocks.toLocaleString()} blocks** (${totalKvTokenCapacity.toLocaleString()} tokens @ ${formatBytesCompact(kvBlockBytesPerRank)}/block)
- **Concurrency**: max ${maxSeqsAtMaxLen} @ ${inputs.maxModelLen.toLocaleString()} tok | **${maxSeqsWithPrefixAtAvg} @ ${avgReq.toLocaleString()} tok avg**${inputs.enablePrefixCaching && sharedPrefix > 0 ? ` (with ${sharedPrefix.toLocaleString()} prefix cached)` : ''}

### Findings
${findings.map((f) => `- **[${f.severity.toUpperCase()}]** ${f.title}: ${f.detail}`).join('\n')}

### Recommended Launch Command
\`\`\`bash
${fixedCliCommand}
\`\`\`
`;

  return {
    status,
    totalGpus,
    weightBytesPerParam,
    totalWeightsGiB,
    weightsPerGpuGiB,
    usableVramPerGpuGiB,
    safetyMarginPerGpuGiB,
    cudaGraphsAndNcclGiB,
    activationPeakGiB,
    runtimeOverheadPerGpuGiB,
    freeForKvPerGpuGiB,
    deficitPerGpuGiB,
    effectiveKvHeadsPerRank,
    kvHeadsReplicated,
    kvBytesPerTokenFull,
    kvBytesPerTokenPerRank,
    kvBlockBytesPerRank,
    totalKvBlocks,
    totalKvTokenCapacity,
    maxModelLenFits,
    recommendedMaxModelLen,
    maxSeqsAtMaxLen,
    maxSeqsAtAvgLen,
    maxSeqsWithPrefixAtAvg,
    oversubscriptionRatio,
    prefixSavingsGiBPer10Seqs,
    findings,
    concurrencyCurve,
    diffRows,
    recommendedInputs,
    fixedCliCommand,
    dockerComposeYaml,
    k8sArgsYaml,
    markdownBrief,
  };
}
