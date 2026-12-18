export type ArchitectureFamily = 'dense-gqa' | 'moe' | 'hybrid-swa' | 'mla';

export type WeightQuantId =
  | 'IQ2_XXS'
  | 'IQ3_XS'
  | 'Q3_K_M'
  | 'IQ4_XS'
  | 'Q4_K_M'
  | 'Q5_K_M'
  | 'Q6_K'
  | 'Q8_0'
  | 'BF16';

export type KvCacheQuantId = 'f16' | 'q8_0' | 'q4_0';

export interface WeightQuantSpec {
  id: WeightQuantId;
  label: string;
  bpw: number;
  qualityNote: string;
  tier: 'extreme' | 'compact' | 'sweet-spot' | 'high' | 'lossless';
}

export interface KvCacheQuantSpec {
  id: KvCacheQuantId;
  label: string;
  bytesPerElem: number;
  requiresFlashAttn: boolean;
  note: string;
}

export interface ModelSpec {
  id: string;
  name: string;
  family: ArchitectureFamily;
  totalParamsB: number;
  activeParamsB: number;
  numLayers: number;
  numAttentionHeads: number;
  numKvHeads: number;
  headDim: number;
  hiddenSize: number;
  maxContext: number;
  /** Hybrid sliding-window attention (e.g. Gemma 3 / Mistral hybrid) */
  slidingAttentionLayers?: number;
  slidingWindow?: number;
  /** Multi-Head Latent Attention (e.g. DeepSeek V3 / R1) */
  kvLoraRank?: number;
  qkRopeHeadDim?: number;
}

export interface HardwareSpec {
  id: string;
  name: string;
  unifiedMemory: boolean;
  gpuCount: number;
  vramPerGpuGiB: number;
  systemRamGiB: number;
  vramBandwidthGBs: number;
  ramBandwidthGBs: number;
  osReserveGiB: number;
}

export interface CalculationOptions {
  model: ModelSpec;
  hardware: HardwareSpec;
  weightQuant: WeightQuantId;
  kvQuant: KvCacheQuantId;
  contextLength: number;
  parallelSlots: number;
  flashAttention: boolean;
}

export type FitStatus = 'fits-vram' | 'fits-unified' | 'partial-offload' | 'oom';

export interface MemoryEstimate {
  status: FitStatus;
  statusLabel: string;
  statusDetail: string;
  weightsGiB: number;
  weightsFileGB: number;
  kvCacheGiB: number;
  kvF16BaselineGiB: number;
  kvSavingsPercent: number;
  kvBytesPerToken: number;
  runtimeOverheadGiB: number;
  totalRequiredGiB: number;
  totalVramGiB: number;
  usableVramGiB: number;
  usableSystemRamGiB: number;
  vramHeadroomGiB: number;
  gpuLayers: number;
  totalLayers: number;
  gpuFraction: number;
  vramAllocatedGiB: number;
  ramSpilloverGiB: number;
  estimatedTokPerSec: number;
  peakGpuTokPerSec: number;
  maxFittingContext: number;
  notes: string[];
}

export interface QuantComparisonRow {
  quant: WeightQuantSpec;
  weightsGiB: number;
  totalRequiredGiB: number;
  status: FitStatus;
  gpuLayers: number;
  totalLayers: number;
  estimatedTokPerSec: number;
  maxFittingContext: number;
}

export interface ContextCurvePoint {
  contextLength: number;
  label: string;
  f16TotalGiB: number;
  q8TotalGiB: number;
  q4TotalGiB: number;
}

export interface RuntimeCommands {
  llamaCpp: string;
  ollamaEnv: string;
  ollamaModelfileNote: string;
}

export type ParseConfigResult =
  | {
      ok: true;
      spec: ModelSpec;
      summary: string;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

const GIB = 1024 ** 3;
const GB_DECIMAL = 1_000_000_000;

export const WEIGHT_QUANTS: WeightQuantSpec[] = [
  {
    id: 'IQ2_XXS',
    label: 'IQ2_XXS (~2.06 bpw)',
    bpw: 2.06,
    qualityNote: 'Extreme compression; noticeable reasoning loss',
    tier: 'extreme',
  },
  {
    id: 'IQ3_XS',
    label: 'IQ3_XS (~3.30 bpw)',
    bpw: 3.3,
    qualityNote: 'Tight VRAM fit; moderate perplexity increase',
    tier: 'compact',
  },
  {
    id: 'Q3_K_M',
    label: 'Q3_K_M (~3.91 bpw)',
    bpw: 3.91,
    qualityNote: 'Viable fallback when 4-bit slightly overflows',
    tier: 'compact',
  },
  {
    id: 'IQ4_XS',
    label: 'IQ4_XS (~4.25 bpw)',
    bpw: 4.25,
    qualityNote: 'Compact 4-bit i-quant with strong efficiency',
    tier: 'sweet-spot',
  },
  {
    id: 'Q4_K_M',
    label: 'Q4_K_M (~4.85 bpw)',
    bpw: 4.85,
    qualityNote: 'Default sweet spot for local quality vs VRAM',
    tier: 'sweet-spot',
  },
  {
    id: 'Q5_K_M',
    label: 'Q5_K_M (~5.69 bpw)',
    bpw: 5.69,
    qualityNote: 'Low quantization drift for coding & tool calls',
    tier: 'high',
  },
  {
    id: 'Q6_K',
    label: 'Q6_K (~6.56 bpw)',
    bpw: 6.56,
    qualityNote: 'Near-FP16 fidelity at ~41% of FP16 size',
    tier: 'high',
  },
  {
    id: 'Q8_0',
    label: 'Q8_0 (~8.50 bpw)',
    bpw: 8.5,
    qualityNote: 'Practically lossless; includes block scale overhead',
    tier: 'lossless',
  },
  {
    id: 'BF16',
    label: 'BF16 / FP16 (16.0 bpw)',
    bpw: 16.0,
    qualityNote: 'Full unquantized 16-bit weights',
    tier: 'lossless',
  },
];

export const KV_CACHE_FORMATS: KvCacheQuantSpec[] = [
  {
    id: 'f16',
    label: 'F16 (16-bit, 2.0 B/elem)',
    bytesPerElem: 2.0,
    requiresFlashAttn: false,
    note: 'Default precision; highest memory growth with context',
  },
  {
    id: 'q8_0',
    label: 'Q8_0 (8-bit, 1.0625 B/elem)',
    bytesPerElem: 34 / 32,
    requiresFlashAttn: true,
    note: '~47% smaller KV cache; negligible quality impact with Flash Attention',
  },
  {
    id: 'q4_0',
    label: 'Q4_0 (4-bit, 0.5625 B/elem)',
    bytesPerElem: 18 / 32,
    requiresFlashAttn: true,
    note: '~72% smaller KV cache; enables massive contexts, test perplexity on needle retrieval',
  },
];

export const STANDARD_CONTEXT_STEPS = [4096, 8192, 16384, 32768, 65536, 131072, 262144];

export function getWeightQuantSpec(id: WeightQuantId): WeightQuantSpec {
  return WEIGHT_QUANTS.find((q) => q.id === id) ?? WEIGHT_QUANTS[4];
}

export function getKvQuantSpec(id: KvCacheQuantId): KvCacheQuantSpec {
  return KV_CACHE_FORMATS.find((q) => q.id === id) ?? KV_CACHE_FORMATS[0];
}

function clampPositive(value: number, fallback: number, min = 0): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, value);
}

/**
 * Computes KV cache bytes across Standard GQA/MHA, Hybrid Sliding-Window Attention, and MLA.
 */
export function computeKvCacheBytes(
  model: ModelSpec,
  contextLength: number,
  kvQuant: KvCacheQuantId,
  parallelSlots: number,
): { bytes: number; f16BaselineBytes: number; bytesPerTokenSingleSlot: number } {
  const ctx = Math.max(128, Math.round(clampPositive(contextLength, 8192, 128)));
  const slots = Math.max(1, Math.round(clampPositive(parallelSlots, 1, 1)));
  const totalLayers = Math.max(1, Math.round(clampPositive(model.numLayers, 32, 1)));
  const kvSpec = getKvQuantSpec(kvQuant);

  let elemSumForAllTokens = 0;

  if (model.family === 'mla' && model.kvLoraRank && model.kvLoraRank > 0) {
    // DeepSeek MLA caches the joint compressed KV latent (kv_lora_rank) + decoupled RoPE key (qk_rope_head_dim) per layer.
    const latentDim = clampPositive(model.kvLoraRank, 512, 16) + clampPositive(model.qkRopeHeadDim ?? 64, 64, 0);
    elemSumForAllTokens = totalLayers * latentDim * ctx;
  } else if (
    model.family === 'hybrid-swa' &&
    model.slidingAttentionLayers !== undefined &&
    model.slidingWindow &&
    model.slidingWindow > 0
  ) {
    const swaLayers = Math.min(totalLayers, Math.max(0, Math.round(model.slidingAttentionLayers)));
    const fullLayers = Math.max(0, totalLayers - swaLayers);
    const kvHeads = Math.max(1, Math.round(clampPositive(model.numKvHeads, 8, 1)));
    const headDim = Math.max(32, Math.round(clampPositive(model.headDim, 128, 32)));
    const swaEffectiveCtx = Math.min(ctx, Math.round(model.slidingWindow));
    const elemsPerLayerToken = 2 * kvHeads * headDim;
    elemSumForAllTokens =
      fullLayers * elemsPerLayerToken * ctx + swaLayers * elemsPerLayerToken * swaEffectiveCtx;
  } else {
    const kvHeads = Math.max(1, Math.round(clampPositive(model.numKvHeads, 8, 1)));
    const headDim = Math.max(32, Math.round(clampPositive(model.headDim, 128, 32)));
    elemSumForAllTokens = totalLayers * 2 * kvHeads * headDim * ctx;
  }

  const bytes = elemSumForAllTokens * kvSpec.bytesPerElem * slots;
  const f16BaselineBytes = elemSumForAllTokens * 2.0 * slots;
  const bytesPerTokenSingleSlot = elemSumForAllTokens * kvSpec.bytesPerElem / ctx;

  return { bytes, f16BaselineBytes, bytesPerTokenSingleSlot };
}

/**
 * Estimates compute graph & CUDA/Metal runtime scratch overhead in GiB.
 */
export function computeRuntimeOverheadGiB(
  model: ModelSpec,
  hardware: HardwareSpec,
  contextLength: number,
  flashAttention: boolean,
): number {
  const gpuCount = Math.max(1, Math.round(clampPositive(hardware.gpuCount, 1, 1)));
  const hidden = Math.max(512, clampPositive(model.hiddenSize, 4096, 512));
  const ctx = Math.max(128, clampPositive(contextLength, 8192, 128));

  // Base driver/CUDA/Metal context per GPU (~0.42 GiB primary + 0.22 GiB each additional GPU)
  const baseContextGiB = 0.42 + Math.max(0, gpuCount - 1) * 0.22;

  // Activation + attention scratch: Flash Attention keeps attention memory O(N) instead of O(N^2) per batch chunk (512 ubatch)
  const ubatch = Math.min(ctx, 512);
  const attnScratchMultiplier = flashAttention ? 1 : 2.15;
  const computeScratchGiB =
    ((hidden * ubatch * 8) / GIB) * attnScratchMultiplier + (ctx / 131_072) * (flashAttention ? 0.22 : 0.65);

  return Math.round((baseContextGiB + computeScratchGiB) * 100) / 100;
}

/**
 * Computes the largest standard or exact context length that fits within usable VRAM.
 */
export function computeMaxFittingContext(options: CalculationOptions): number {
  const { model, hardware, weightQuant, kvQuant, parallelSlots, flashAttention } = options;
  const qSpec = getWeightQuantSpec(weightQuant);
  const totalParamsB = clampPositive(model.totalParamsB, 8, 0.1);
  const weightsGiB = (totalParamsB * 1e9 * (qSpec.bpw / 8)) / GIB;
  const totalVramGiB = hardware.unifiedMemory
    ? clampPositive(hardware.systemRamGiB, 24, 1)
    : clampPositive(hardware.vramPerGpuGiB, 24, 1) * Math.max(1, Math.round(hardware.gpuCount));
  const usableVramGiB = Math.max(0, totalVramGiB - clampPositive(hardware.osReserveGiB, 0.6, 0));

  const baseOverhead = computeRuntimeOverheadGiB(model, hardware, 4096, flashAttention);
  if (weightsGiB + baseOverhead >= usableVramGiB) {
    return 0;
  }

  // Binary search in 512-token steps up to max(model.maxContext, 262,144) (capped at 1M tokens)
  const maxAllowedTokens = Math.min(1_048_576, Math.max(model.maxContext, 262_144));
  let low = 1;
  let high = Math.max(1, Math.floor(maxAllowedTokens / 512));
  let best = 0;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const candidateTokens = mid * 512;
    const kv = computeKvCacheBytes(model, candidateTokens, kvQuant, parallelSlots).bytes / GIB;
    const overhead = computeRuntimeOverheadGiB(model, hardware, candidateTokens, flashAttention);
    if (weightsGiB + kv + overhead <= usableVramGiB) {
      best = candidateTokens;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return best;
}

/**
 * Computes full VRAM, KV cache, partial offload, and tok/s estimates.
 */
export function estimateLlmMemory(options: CalculationOptions): MemoryEstimate {
  const { model, hardware, weightQuant, kvQuant, parallelSlots, flashAttention } = options;
  const contextLength = Math.max(128, Math.round(clampPositive(options.contextLength, 8192, 128)));
  const qSpec = getWeightQuantSpec(weightQuant);
  const totalParamsB = clampPositive(model.totalParamsB, 8, 0.1);
  const activeParamsB = Math.min(totalParamsB, clampPositive(model.activeParamsB, totalParamsB, 0.1));
  const totalLayers = Math.max(1, Math.round(clampPositive(model.numLayers, 32, 1)));
  const gpuCount = Math.max(1, Math.round(clampPositive(hardware.gpuCount, 1, 1)));

  const weightBytes = totalParamsB * 1e9 * (qSpec.bpw / 8);
  const weightsGiB = weightBytes / GIB;
  const weightsFileGB = weightBytes / GB_DECIMAL;

  const kvResult = computeKvCacheBytes(model, contextLength, kvQuant, parallelSlots);
  const kvCacheGiB = kvResult.bytes / GIB;
  const kvF16BaselineGiB = kvResult.f16BaselineBytes / GIB;
  const kvSavingsPercent =
    kvF16BaselineGiB > 0
      ? Math.max(0, Math.round((1 - kvCacheGiB / kvF16BaselineGiB) * 100))
      : 0;

  const runtimeOverheadGiB = computeRuntimeOverheadGiB(model, hardware, contextLength, flashAttention);
  const totalRequiredGiB = weightsGiB + kvCacheGiB + runtimeOverheadGiB;

  const totalVramGiB = hardware.unifiedMemory
    ? clampPositive(hardware.systemRamGiB, 24, 1)
    : clampPositive(hardware.vramPerGpuGiB, 24, 1) * gpuCount;
  const osReserveGiB = clampPositive(hardware.osReserveGiB, 0.6, 0);
  const usableVramGiB = Math.max(0.1, totalVramGiB - osReserveGiB);
  const usableSystemRamGiB = hardware.unifiedMemory
    ? usableVramGiB
    : Math.max(0, clampPositive(hardware.systemRamGiB, 32, 0) - 4);

  const vramHeadroomGiB = usableVramGiB - totalRequiredGiB;

  // Offload calculation
  const layerUnitSlots = totalLayers + 1; // +1 layer equivalent for embed + lm_head
  const perLayerMemoryGiB = (weightsGiB + kvCacheGiB) / layerUnitSlots;

  let gpuLayers = totalLayers;
  let vramAllocatedGiB = totalRequiredGiB;
  let ramSpilloverGiB = 0;
  let status: FitStatus = hardware.unifiedMemory ? 'fits-unified' : 'fits-vram';

  if (totalRequiredGiB <= usableVramGiB) {
    gpuLayers = totalLayers;
    vramAllocatedGiB = totalRequiredGiB;
    ramSpilloverGiB = 0;
    status = hardware.unifiedMemory ? 'fits-unified' : 'fits-vram';
  } else if (hardware.unifiedMemory) {
    gpuLayers = Math.max(
      0,
      Math.min(totalLayers, Math.floor(Math.max(0, usableVramGiB - runtimeOverheadGiB) / perLayerMemoryGiB)),
    );
    ramSpilloverGiB = totalRequiredGiB - usableVramGiB;
    vramAllocatedGiB = usableVramGiB;
    status = 'oom';
  } else {
    const budgetForLayers = Math.max(0, usableVramGiB - runtimeOverheadGiB);
    gpuLayers = Math.max(0, Math.min(totalLayers, Math.floor(budgetForLayers / perLayerMemoryGiB)));
    if (gpuLayers === 0) {
      vramAllocatedGiB = 0;
      ramSpilloverGiB = totalRequiredGiB;
    } else {
      const gpuLayerFraction = gpuLayers / totalLayers;
      vramAllocatedGiB = Math.min(
        usableVramGiB,
        runtimeOverheadGiB + (weightsGiB + kvCacheGiB) * gpuLayerFraction,
      );
      ramSpilloverGiB = Math.max(0, totalRequiredGiB - vramAllocatedGiB);
    }
    status = ramSpilloverGiB <= usableSystemRamGiB ? 'partial-offload' : 'oom';
  }

  const gpuFraction = gpuLayers / totalLayers;

  // Bandwidth-bound token generation estimator (~0.82 efficiency on GPU, ~0.75 on RAM)
  const activeRatio = activeParamsB / totalParamsB;
  const activeBytesPerTokenGiB = weightsGiB * activeRatio + kvCacheGiB * 0.5;
  const activeBytesPerTokenGB = (activeBytesPerTokenGiB * GIB) / GB_DECIMAL;

  const totalGpuBw =
    clampPositive(hardware.vramBandwidthGBs, 500, 10) *
    (gpuCount > 1 && !hardware.unifiedMemory ? Math.pow(gpuCount, 0.88) : 1);
  const ramBw = clampPositive(hardware.ramBandwidthGBs, 60, 10);

  const gpuEfficiency = 0.82;
  const ramEfficiency = 0.72;
  const peakGpuTokPerSec =
    activeBytesPerTokenGB > 0 ? (totalGpuBw * gpuEfficiency) / activeBytesPerTokenGB : 0;

  let estimatedTokPerSec = peakGpuTokPerSec;
  if (gpuFraction < 1 && !hardware.unifiedMemory) {
    const gpuDataGB = activeBytesPerTokenGB * gpuFraction;
    const ramDataGB = activeBytesPerTokenGB * (1 - gpuFraction);
    const stepTimeSec =
      gpuDataGB / (totalGpuBw * gpuEfficiency) + ramDataGB / (ramBw * ramEfficiency);
    estimatedTokPerSec = stepTimeSec > 0 ? 1 / stepTimeSec : 0;
  } else if (status === 'oom' && hardware.unifiedMemory) {
    estimatedTokPerSec = peakGpuTokPerSec * 0.12; // Heavy swap penalty
  }

  const maxFittingContext = computeMaxFittingContext(options);

  let statusLabel = 'Fits 100% in VRAM';
  let statusDetail = `${vramHeadroomGiB.toFixed(2)} GiB headroom left after OS/display reserve (${osReserveGiB.toFixed(1)} GiB).`;

  if (status === 'fits-unified') {
    statusLabel = 'Fits in Unified Memory';
    statusDetail = `${vramHeadroomGiB.toFixed(2)} GiB headroom inside safe wired limit (${usableVramGiB.toFixed(1)} GiB usable).`;
  } else if (status === 'partial-offload') {
    statusLabel = `Partial Offload (${gpuLayers}/${totalLayers} GPU layers)`;
    statusDetail = `${ramSpilloverGiB.toFixed(2)} GiB spills into System RAM; generation slows to ~${estimatedTokPerSec.toFixed(1)} tok/s.`;
  } else if (status === 'oom') {
    const deficit = hardware.unifiedMemory
      ? totalRequiredGiB - usableVramGiB
      : totalRequiredGiB - (usableVramGiB + usableSystemRamGiB);
    statusLabel = 'Exceeds Available Memory (OOM Risk)';
    statusDetail = `Short by ${Math.max(0.1, deficit).toFixed(2)} GiB. Lower quantization, shorten context, or quantize KV cache.`;
  }

  const notes: string[] = [];
  if (kvQuant !== 'f16' && !flashAttention) {
    notes.push('KV cache quantization (Q8_0 / Q4_0) requires Flash Attention enabled in llama.cpp and Ollama.');
  }
  if (model.family === 'moe') {
    notes.push(
      `MoE architecture loads all ${totalParamsB.toFixed(1)}B parameters in memory, while per-token bandwidth speed scales with ${activeParamsB.toFixed(1)}B active parameters.`,
    );
  }
  if (model.family === 'mla') {
    notes.push(
      `MLA compresses KV cache to ${model.kvLoraRank ?? 512}+${model.qkRopeHeadDim ?? 64} dims/layer, slashing memory growth compared to standard GQA.`,
    );
  }
  if (model.family === 'hybrid-swa' && model.slidingWindow) {
    notes.push(
      `Hybrid SWA caps ${model.slidingAttentionLayers ?? 0} local layers at ${model.slidingWindow} tokens; only full-attention layers scale to ${contextLength.toLocaleString()} tokens.`,
    );
  }
  if (!flashAttention && contextLength >= 32_768) {
    notes.push('Enable Flash Attention (-fa) to cut long-context activation scratch overhead.');
  }

  return {
    status,
    statusLabel,
    statusDetail,
    weightsGiB,
    weightsFileGB,
    kvCacheGiB,
    kvF16BaselineGiB,
    kvSavingsPercent,
    kvBytesPerToken: kvResult.bytesPerTokenSingleSlot,
    runtimeOverheadGiB,
    totalRequiredGiB,
    totalVramGiB,
    usableVramGiB,
    usableSystemRamGiB,
    vramHeadroomGiB,
    gpuLayers,
    totalLayers,
    gpuFraction,
    vramAllocatedGiB,
    ramSpilloverGiB,
    estimatedTokPerSec,
    peakGpuTokPerSec,
    maxFittingContext,
    notes,
  };
}

export function buildQuantComparison(options: CalculationOptions): QuantComparisonRow[] {
  return WEIGHT_QUANTS.map((quant) => {
    const est = estimateLlmMemory({ ...options, weightQuant: quant.id });
    return {
      quant,
      weightsGiB: est.weightsGiB,
      totalRequiredGiB: est.totalRequiredGiB,
      status: est.status,
      gpuLayers: est.gpuLayers,
      totalLayers: est.totalLayers,
      estimatedTokPerSec: est.estimatedTokPerSec,
      maxFittingContext: est.maxFittingContext,
    };
  });
}

function formatCtxLabel(ctx: number): string {
  return ctx >= 1024 ? `${Math.round(ctx / 1024)}K` : String(ctx);
}

export function buildContextCurve(options: CalculationOptions): ContextCurvePoint[] {
  return STANDARD_CONTEXT_STEPS.map((ctx) => {
    const f16 = estimateLlmMemory({ ...options, contextLength: ctx, kvQuant: 'f16' }).totalRequiredGiB;
    const q8 = estimateLlmMemory({ ...options, contextLength: ctx, kvQuant: 'q8_0' }).totalRequiredGiB;
    const q4 = estimateLlmMemory({ ...options, contextLength: ctx, kvQuant: 'q4_0' }).totalRequiredGiB;
    return {
      contextLength: ctx,
      label: formatCtxLabel(ctx),
      f16TotalGiB: Math.round(f16 * 100) / 100,
      q8TotalGiB: Math.round(q8 * 100) / 100,
      q4TotalGiB: Math.round(q4 * 100) / 100,
    };
  });
}

export function buildRuntimeCommands(
  options: CalculationOptions,
  estimate: MemoryEstimate,
): RuntimeCommands {
  const { model, kvQuant, contextLength, parallelSlots, flashAttention } = options;
  const effectiveFa = flashAttention || kvQuant !== 'f16';
  const modelFileSlug = model.id.replace(/[^a-z0-9._-]+/gi, '-').toLowerCase();
  const nglFlag = estimate.gpuLayers >= model.numLayers ? '999' : String(estimate.gpuLayers);

  const llamaParts = [
    'llama-server',
    `-m ${modelFileSlug}-${options.weightQuant}.gguf`,
    `-c ${contextLength}`,
    `-ngl ${nglFlag}`,
    effectiveFa ? '-fa on' : '-fa off',
  ];

  if (kvQuant !== 'f16') {
    llamaParts.push(`-ctk ${kvQuant}`, `-ctv ${kvQuant}`);
  }
  if (parallelSlots > 1) {
    llamaParts.push(`-np ${parallelSlots}`);
  }

  const ollamaEnvParts = [
    `OLLAMA_CONTEXT_LENGTH=${contextLength}`,
    `OLLAMA_FLASH_ATTENTION=${effectiveFa ? '1' : '0'}`,
  ];
  if (kvQuant !== 'f16') {
    ollamaEnvParts.push(`OLLAMA_KV_CACHE_TYPE=${kvQuant}`);
  }
  if (parallelSlots > 1) {
    ollamaEnvParts.push(`OLLAMA_NUM_PARALLEL=${parallelSlots}`);
  }

  return {
    llamaCpp: llamaParts.join(' '),
    ollamaEnv: `${ollamaEnvParts.join(' ')} ollama serve`,
    ollamaModelfileNote: `PARAMETER num_ctx ${contextLength}`,
  };
}

function asPositiveNum(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : undefined;
}

/**
 * Parses a pasted HuggingFace `config.json` (zero network requests) into a `ModelSpec`.
 */
export function parseHuggingFaceConfigJson(rawJson: string): ParseConfigResult {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return { ok: false, error: 'Paste a HuggingFace config.json object before importing.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : 'Unable to parse config.json'}`,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Expected a JSON object matching HuggingFace config.json.' };
  }

  const root = parsed as Record<string, unknown>;
  const cfg =
    root.text_config && typeof root.text_config === 'object' && !Array.isArray(root.text_config)
      ? (root.text_config as Record<string, unknown>)
      : root;

  const numLayers = asPositiveNum(cfg.num_hidden_layers) ?? asPositiveNum(cfg.n_layer);
  const numAttentionHeads =
    asPositiveNum(cfg.num_attention_heads) ?? asPositiveNum(cfg.n_head);
  const hiddenSize = asPositiveNum(cfg.hidden_size) ?? asPositiveNum(cfg.n_embd);

  if (!numLayers || !numAttentionHeads || !hiddenSize) {
    return {
      ok: false,
      error:
        'config.json must include num_hidden_layers, num_attention_heads, and hidden_size (or nested text_config).',
    };
  }

  const numKvHeads =
    asPositiveNum(cfg.num_key_value_heads) ??
    asPositiveNum(cfg.num_kv_heads) ??
    numAttentionHeads;
  const headDim =
    asPositiveNum(cfg.head_dim) ?? Math.max(32, Math.round(hiddenSize / numAttentionHeads));
  const intermediateSize = asPositiveNum(cfg.intermediate_size) ?? hiddenSize * 4;
  const vocabSize = asPositiveNum(cfg.vocab_size) ?? 128_000;
  const maxContext = asPositiveNum(cfg.max_position_embeddings) ?? 32_768;

  const warnings: string[] = [];
  const kvLoraRank = asPositiveNum(cfg.kv_lora_rank);
  const qkRopeHeadDim = asPositiveNum(cfg.qk_rope_head_dim) ?? 64;
  const numExperts =
    asPositiveNum(cfg.num_local_experts) ?? asPositiveNum(cfg.n_routed_experts);
  const activeExperts = asPositiveNum(cfg.num_experts_per_tok) ?? 2;
  const moeIntermediate = asPositiveNum(cfg.moe_intermediate_size) ?? intermediateSize;
  const sharedExperts = asPositiveNum(cfg.n_shared_experts) ?? 0;

  // Hybrid / Sliding window detection
  const slidingWindow = asPositiveNum(cfg.sliding_window);
  let slidingAttentionLayers: number | undefined;
  if (Array.isArray(cfg.layer_types)) {
    const swaCount = cfg.layer_types.filter((t) => t === 'sliding_attention').length;
    if (swaCount > 0 && swaCount < numLayers) {
      slidingAttentionLayers = swaCount;
    }
  } else if (
    slidingWindow &&
    asPositiveNum(cfg.sliding_window_pattern) &&
    asPositiveNum(cfg.sliding_window_pattern)! > 1
  ) {
    const pattern = Math.round(asPositiveNum(cfg.sliding_window_pattern)!);
    const fullCount = Math.floor(numLayers / pattern);
    slidingAttentionLayers = numLayers - fullCount;
  }

  let family: ArchitectureFamily = 'dense-gqa';
  if (kvLoraRank) {
    family = 'mla';
  } else if (numExperts && numExperts > 1) {
    family = 'moe';
  } else if (slidingAttentionLayers && slidingAttentionLayers > 0 && slidingWindow) {
    family = 'hybrid-swa';
  }

  // Deterministic parameter estimation from Transformer tensor dimensions
  const embedParams = vocabSize * hiddenSize * (cfg.tie_word_embeddings === true ? 1 : 2);
  const qProj = hiddenSize * (numAttentionHeads * headDim);
  const kvProj = kvLoraRank
    ? hiddenSize * (kvLoraRank + qkRopeHeadDim) + numAttentionHeads * headDim * kvLoraRank
    : hiddenSize * (2 * numKvHeads * headDim);
  const oProj = numAttentionHeads * headDim * hiddenSize;
  const attnParamsPerLayer = qProj + kvProj + oProj;

  // SwiGLU 3-matrix MLP (gate, up, down)
  const singleMlpParams = 3 * hiddenSize * intermediateSize;
  const moeExpertParams = 3 * hiddenSize * moeIntermediate;
  const mlpTotalPerLayer = numExperts
    ? numExperts * moeExpertParams + sharedExperts * moeExpertParams
    : singleMlpParams;
  const mlpActivePerLayer = numExperts
    ? activeExperts * moeExpertParams + sharedExperts * moeExpertParams
    : singleMlpParams;

  const totalParams = embedParams + numLayers * (attnParamsPerLayer + mlpTotalPerLayer);
  const activeParams = embedParams + numLayers * (attnParamsPerLayer + mlpActivePerLayer);

  const totalParamsB = Math.max(0.5, Math.round((totalParams / 1e9) * 10) / 10);
  const activeParamsB = Math.max(0.5, Math.round((activeParams / 1e9) * 10) / 10);

  const modelType =
    typeof cfg.model_type === 'string' && cfg.model_type.trim()
      ? cfg.model_type.trim()
      : 'custom-hf';
  const name = `Imported ${modelType} (~${totalParamsB}B)`;

  if (!numExperts) {
    warnings.push(
      `Estimated ~${totalParamsB}B params from tensor shapes; adjust Total Params if tied embeddings or custom MLP differ.`,
    );
  } else {
    warnings.push(
      `Detected MoE (${numExperts} experts, ${activeExperts} active): ~${totalParamsB}B total / ~${activeParamsB}B active params.`,
    );
  }

  return {
    ok: true,
    spec: {
      id: `imported-${modelType.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      family,
      totalParamsB,
      activeParamsB,
      numLayers: Math.round(numLayers),
      numAttentionHeads: Math.round(numAttentionHeads),
      numKvHeads: Math.round(numKvHeads),
      headDim: Math.round(headDim),
      hiddenSize: Math.round(hiddenSize),
      maxContext: Math.round(maxContext),
      ...(slidingAttentionLayers ? { slidingAttentionLayers, slidingWindow } : {}),
      ...(kvLoraRank ? { kvLoraRank, qkRopeHeadDim } : {}),
    },
    summary: `${name} · ${Math.round(numLayers)}L · ${Math.round(numKvHeads)} KV heads · head_dim ${Math.round(headDim)}`,
    warnings,
  };
}
