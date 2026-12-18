import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  FileCode2,
  HardDrive,
  Layers,
  Play,
  Share2,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import {
  HARDWARE_PRESETS,
  INITIAL_SCENARIO,
  MODEL_PRESETS,
  SAMPLE_CONFIG_JSON,
  SAMPLE_SCENARIOS,
  type ScenarioPreset,
} from './samples';
import {
  KV_CACHE_FORMATS,
  WEIGHT_QUANTS,
  buildContextCurve,
  buildQuantComparison,
  buildRuntimeCommands,
  estimateLlmMemory,
  parseHuggingFaceConfigJson,
  type ArchitectureFamily,
  type FitStatus,
  type HardwareSpec,
  type KvCacheQuantId,
  type ModelSpec,
  type WeightQuantId,
} from './vram-engine';

export * from './vram-engine';

const CONTEXT_QUICK_OPTIONS = [4096, 8192, 16384, 32768, 65536, 131072, 262144];

interface PersistedState {
  model: ModelSpec;
  hardware: HardwareSpec;
  weightQuant: WeightQuantId;
  kvQuant: KvCacheQuantId;
  contextLength: number;
  parallelSlots: number;
  flashAttention: boolean;
}

function getModelById(id: string): ModelSpec {
  return MODEL_PRESETS.find((m) => m.id === id) ?? MODEL_PRESETS[0];
}

function getHardwareById(id: string): HardwareSpec {
  return HARDWARE_PRESETS.find((h) => h.id === id) ?? HARDWARE_PRESETS[0];
}

function scenarioToState(scenario: ScenarioPreset): PersistedState {
  return {
    model: { ...getModelById(scenario.modelId) },
    hardware: { ...getHardwareById(scenario.hardwareId) },
    weightQuant: scenario.weightQuant,
    kvQuant: scenario.kvQuant,
    contextLength: scenario.contextLength,
    parallelSlots: scenario.parallelSlots,
    flashAttention: scenario.flashAttention,
  };
}

function decodeHashState(): PersistedState | null {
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
    const rec = parsed as Partial<PersistedState>;
    if (!rec.model || !rec.hardware || typeof rec.contextLength !== 'number') {
      return null;
    }
    return {
      model: { ...MODEL_PRESETS[0], ...rec.model },
      hardware: { ...HARDWARE_PRESETS[0], ...rec.hardware },
      weightQuant: rec.weightQuant ?? 'Q4_K_M',
      kvQuant: rec.kvQuant ?? 'f16',
      contextLength: Math.max(512, Math.round(rec.contextLength)),
      parallelSlots: typeof rec.parallelSlots === 'number' ? Math.max(1, rec.parallelSlots) : 1,
      flashAttention: typeof rec.flashAttention === 'boolean' ? rec.flashAttention : true,
    };
  } catch {
    return null;
  }
}

function encodeShareUrl(state: PersistedState): string {
  const payload = compressToEncodedURIComponent(JSON.stringify(state));
  if (typeof window === 'undefined') {
    return `#s=${payload}`;
  }
  return `${window.location.origin}${window.location.pathname}#s=${payload}`;
}

function formatGiB(value: number): string {
  return `${value.toFixed(2)} GiB`;
}

function formatContextCount(tokens: number): string {
  if (tokens <= 0) return '0';
  if (tokens >= 1024 && tokens % 1024 === 0) {
    return `${tokens / 1024}K`;
  }
  return tokens.toLocaleString('en-US');
}

function statusBadgeStyle(status: FitStatus): string {
  switch (status) {
    case 'fits-vram':
    case 'fits-unified':
      return 'border-[var(--color-accent)] bg-[var(--color-background)] text-[var(--color-accent)]';
    case 'partial-offload':
      return 'border-amber-400/70 bg-[var(--color-background)] text-amber-300';
    case 'oom':
      return 'border-[var(--color-destructive)] bg-[var(--color-background)] text-[var(--color-destructive-text)]';
  }
}

function shortStatusText(status: FitStatus): string {
  switch (status) {
    case 'fits-vram':
      return 'Fits VRAM';
    case 'fits-unified':
      return 'Fits Unified';
    case 'partial-offload':
      return 'Partial Offload';
    case 'oom':
      return 'OOM Risk';
  }
}

export default function LlmVramContextLab() {
  const [state, setState] = useState<PersistedState>(() => scenarioToState(INITIAL_SCENARIO));
  const [sampleIndex, setSampleIndex] = useState(0);
  const [copyShareStatus, setCopyShareStatus] = useState<'idle' | 'copied' | 'hash-only'>('idle');
  const [copiedCmd, setCopiedCmd] = useState<'llama' | 'ollama' | null>(null);
  const [showConfigImport, setShowConfigImport] = useState(false);
  const [configInput, setConfigInput] = useState('');
  const [configStatus, setConfigStatus] = useState<{
    type: 'idle' | 'ok' | 'error';
    message: string;
    warnings?: string[];
  }>({ type: 'idle', message: '' });

  useEffect(() => {
    const restored = decodeHashState();
    if (restored) {
      setState(restored);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const payload = compressToEncodedURIComponent(JSON.stringify(state));
    window.history.replaceState(null, '', `#s=${payload}`);
  }, [state]);

  const estimate = useMemo(() => estimateLlmMemory(state), [state]);
  const quantRows = useMemo(() => buildQuantComparison(state), [state]);
  const contextCurve = useMemo(() => buildContextCurve(state), [state]);
  const runtimeCommands = useMemo(() => buildRuntimeCommands(state, estimate), [state, estimate]);

  const applyScenario = (scenario: ScenarioPreset) => {
    setState(scenarioToState(scenario));
    setCopyShareStatus('idle');
  };

  const handleCycleSample = () => {
    const preset = SAMPLE_SCENARIOS[sampleIndex % SAMPLE_SCENARIOS.length];
    applyScenario(preset);
    setSampleIndex((prev) => (prev + 1) % SAMPLE_SCENARIOS.length);
  };

  const handleCopyShareLink = async () => {
    const shareUrl = encodeShareUrl(state);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopyShareStatus('copied');
      } else {
        setCopyShareStatus('hash-only');
      }
    } catch {
      setCopyShareStatus('hash-only');
    }
  };

  const handleCopyText = async (text: string, which: 'llama' | 'ollama') => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedCmd(which);
        setTimeout(() => setCopiedCmd(null), 2000);
      }
    } catch {
      setCopiedCmd(null);
    }
  };

  const handleImportConfigJson = (rawText = configInput) => {
    const result = parseHuggingFaceConfigJson(rawText);
    if (!result.ok) {
      setConfigStatus({ type: 'error', message: result.error });
      return;
    }
    setState((prev) => ({
      ...prev,
      model: result.spec,
      contextLength: Math.min(prev.contextLength, result.spec.maxContext),
    }));
    setConfigStatus({
      type: 'ok',
      message: result.summary,
      warnings: result.warnings,
    });
  };

  const updateModel = (patch: Partial<ModelSpec>) => {
    setState((prev) => {
      const nextModel = { ...prev.model, ...patch, id: 'custom-model' };
      if (nextModel.family !== 'moe' && nextModel.family !== 'mla') {
        nextModel.activeParamsB = nextModel.totalParamsB;
      }
      return { ...prev, model: nextModel };
    });
    setCopyShareStatus('idle');
  };

  const updateHardware = (patch: Partial<HardwareSpec>) => {
    setState((prev) => ({
      ...prev,
      hardware: { ...prev.hardware, ...patch, id: 'custom-hardware' },
    }));
    setCopyShareStatus('idle');
  };

  // Stacked bar proportions
  const barScaleMax = Math.max(estimate.usableVramGiB, estimate.totalRequiredGiB, 1);
  const weightsPct = Math.min(100, (estimate.weightsGiB / barScaleMax) * 100);
  const kvPct = Math.min(100 - weightsPct, (estimate.kvCacheGiB / barScaleMax) * 100);
  const overheadPct = Math.min(
    100 - weightsPct - kvPct,
    (estimate.runtimeOverheadGiB / barScaleMax) * 100,
  );
  const vramCapPct = Math.min(100, (estimate.usableVramGiB / barScaleMax) * 100);

  // SVG Context Curve geometry
  const svgW = 640;
  const svgH = 220;
  const padL = 50;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxCurveGiB = Math.max(
    estimate.usableVramGiB * 1.15,
    ...contextCurve.map((pt) => pt.f16TotalGiB),
    4,
  );

  const toX = (idx: number) =>
    padL + (idx / Math.max(1, contextCurve.length - 1)) * plotW;
  const toY = (gib: number) =>
    padT + plotH - Math.min(1, Math.max(0, gib / maxCurveGiB)) * plotH;

  const buildPolyline = (getter: (pt: (typeof contextCurve)[number]) => number) =>
    contextCurve.map((pt, idx) => `${toX(idx).toFixed(1)},${toY(getter(pt)).toFixed(1)}`).join(' ');

  const vramLimitY = toY(estimate.usableVramGiB);

  return (
    <div className="space-y-6">
      {/* Top Toolbar & Presets */}
      <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
              Hardware, Model &amp; KV Cache Configuration
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
              Compute exact GGUF weight VRAM, GQA/MLA/Hybrid KV cache growth, GPU layer offload, and memory-bandwidth token speed offline.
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
              {copyShareStatus === 'copied' ? (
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

        <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Quick scenarios">
          <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
            Scenarios:
          </span>
          {SAMPLE_SCENARIOS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyScenario(preset)}
              className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-2.5 py-1 text-xs text-[var(--color-muted-foreground)] ui-transition hover:border-[var(--color-accent)] hover:text-[var(--color-foreground)]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {copyShareStatus === 'hash-only' && (
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]" role="status">
            URL hash updated with compressed configuration. Copy the address bar URL to share.
          </p>
        )}

        {/* 3-Column Input Grid: Hardware / Model / Inference */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Hardware Card */}
          <div className="space-y-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-foreground)]">
                <Cpu aria-hidden="true" className="h-4 w-4 text-[var(--color-accent)]" />
                <span>Target Hardware</span>
              </h3>
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={state.hardware.unifiedMemory}
                  onChange={(e) => updateHardware({ unifiedMemory: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                />
                <span>Unified RAM</span>
              </label>
            </div>

            <div>
              <label
                htmlFor="hw-preset-select"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                Hardware profile
              </label>
              <select
                id="hw-preset-select"
                value={state.hardware.id}
                onChange={(e) => {
                  const hw = getHardwareById(e.target.value);
                  setState((prev) => ({ ...prev, hardware: { ...hw } }));
                }}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)]"
              >
                {HARDWARE_PRESETS.map((hw) => (
                  <option key={hw.id} value={hw.id}>
                    {hw.name}
                  </option>
                ))}
                {state.hardware.id === 'custom-hardware' && (
                  <option value="custom-hardware">Custom Hardware Spec</option>
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {!state.hardware.unifiedMemory ? (
                <>
                  <div>
                    <label
                      htmlFor="hw-vram-input"
                      className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                    >
                      VRAM / GPU (GiB)
                    </label>
                    <input
                      id="hw-vram-input"
                      type="number"
                      min={1}
                      max={1024}
                      step={1}
                      value={state.hardware.vramPerGpuGiB}
                      onChange={(e) =>
                        updateHardware({ vramPerGpuGiB: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="hw-gpu-count"
                      className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                    >
                      GPU count
                    </label>
                    <input
                      id="hw-gpu-count"
                      type="number"
                      min={1}
                      max={16}
                      step={1}
                      value={state.hardware.gpuCount}
                      onChange={(e) =>
                        updateHardware({ gpuCount: Math.max(1, Math.round(Number(e.target.value) || 1)) })
                      }
                      className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                    />
                  </div>
                </>
              ) : (
                <div className="col-span-2">
                  <label
                    htmlFor="hw-unified-ram"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    Total Unified Memory (GiB)
                  </label>
                  <input
                    id="hw-unified-ram"
                    type="number"
                    min={4}
                    max={2048}
                    step={4}
                    value={state.hardware.systemRamGiB}
                    onChange={(e) =>
                      updateHardware({ systemRamGiB: Math.max(4, Number(e.target.value) || 4) })
                    }
                    className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="hw-sys-ram"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  {state.hardware.unifiedMemory ? 'OS wired reserve (GiB)' : 'System RAM (GiB)'}
                </label>
                {state.hardware.unifiedMemory ? (
                  <input
                    id="hw-sys-ram"
                    type="number"
                    min={0}
                    max={256}
                    step={1}
                    value={state.hardware.osReserveGiB}
                    onChange={(e) =>
                      updateHardware({ osReserveGiB: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                  />
                ) : (
                  <input
                    id="hw-sys-ram"
                    type="number"
                    min={4}
                    max={4096}
                    step={4}
                    value={state.hardware.systemRamGiB}
                    onChange={(e) =>
                      updateHardware({ systemRamGiB: Math.max(4, Number(e.target.value) || 4) })
                    }
                    className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="hw-bw-input"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Memory BW (GB/s)
                </label>
                <input
                  id="hw-bw-input"
                  type="number"
                  min={20}
                  max={10000}
                  step={10}
                  value={state.hardware.vramBandwidthGBs}
                  onChange={(e) =>
                    updateHardware({ vramBandwidthGBs: Math.max(20, Number(e.target.value) || 20) })
                  }
                  className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                />
              </div>
            </div>

            {!state.hardware.unifiedMemory && (
              <div>
                <label
                  htmlFor="hw-reserve-input"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  OS / display VRAM reserve (GiB)
                </label>
                <input
                  id="hw-reserve-input"
                  type="number"
                  min={0}
                  max={16}
                  step={0.1}
                  value={state.hardware.osReserveGiB}
                  onChange={(e) =>
                    updateHardware({ osReserveGiB: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                />
              </div>
            )}
          </div>

          {/* Model Architecture Card */}
          <div className="space-y-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-foreground)]">
                <Layers aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--color-accent)]" />
                <span>Model</span>
              </h3>

              <button
                type="button"
                onClick={() => setShowConfigImport((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
              >
                <FileCode2 aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                <span>{showConfigImport ? 'Hide config.json' : 'Paste config.json'}</span>
              </button>
            </div>

            <div>
              <label
                htmlFor="model-preset-select"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                Model architecture preset
              </label>
              <select
                id="model-preset-select"
                value={
                  MODEL_PRESETS.some((m) => m.id === state.model.id)
                    ? state.model.id
                    : 'custom-model'
                }
                onChange={(e) => {
                  const m = getModelById(e.target.value);
                  setState((prev) => ({ ...prev, model: { ...m } }));
                  setConfigStatus({ type: 'idle', message: '' });
                }}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)]"
              >
                {MODEL_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                {!MODEL_PRESETS.some((m) => m.id === state.model.id) && (
                  <option value="custom-model">{state.model.name}</option>
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="model-params-input"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Total params (B)
                </label>
                <input
                  id="model-params-input"
                  type="number"
                  min={0.5}
                  max={2000}
                  step={0.5}
                  value={state.model.totalParamsB}
                  onChange={(e) =>
                    updateModel({ totalParamsB: Math.max(0.5, Number(e.target.value) || 0.5) })
                  }
                  className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                />
              </div>

              <div>
                <label
                  htmlFor="model-family-select"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Attention / FFN type
                </label>
                <select
                  id="model-family-select"
                  value={state.model.family}
                  onChange={(e) => {
                    const family = e.target.value as ArchitectureFamily;
                    updateModel({
                      family,
                      ...(family === 'hybrid-swa' && !state.model.slidingWindow
                        ? {
                            slidingWindow: 1024,
                            slidingAttentionLayers: Math.round(state.model.numLayers * 0.8),
                          }
                        : {}),
                      ...(family === 'mla' && !state.model.kvLoraRank
                        ? { kvLoraRank: 512, qkRopeHeadDim: 64 }
                        : {}),
                    });
                  }}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                >
                  <option value="dense-gqa">Dense (GQA / MHA)</option>
                  <option value="moe">Sparse MoE</option>
                  <option value="hybrid-swa">Hybrid SWA + Global</option>
                  <option value="mla">MLA Latent Cache</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="model-layers-input"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Hidden layers
                </label>
                <input
                  id="model-layers-input"
                  type="number"
                  min={1}
                  max={256}
                  step={1}
                  value={state.model.numLayers}
                  onChange={(e) =>
                    updateModel({ numLayers: Math.max(1, Math.round(Number(e.target.value) || 1)) })
                  }
                  className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                />
              </div>

              <div>
                <label
                  htmlFor="model-kvheads-input"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  KV heads / head_dim
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    id="model-kvheads-input"
                    aria-label="Key-value attention heads"
                    type="number"
                    min={1}
                    max={256}
                    step={1}
                    value={state.model.numKvHeads}
                    onChange={(e) =>
                      updateModel({ numKvHeads: Math.max(1, Math.round(Number(e.target.value) || 1)) })
                    }
                    className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1.5 text-sm text-[var(--color-foreground)]"
                  />
                  <input
                    id="model-headdim-input"
                    aria-label="Attention head dimension"
                    type="number"
                    min={32}
                    max={512}
                    step={32}
                    value={state.model.headDim}
                    onChange={(e) =>
                      updateModel({ headDim: Math.max(32, Math.round(Number(e.target.value) || 64)) })
                    }
                    className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1.5 text-sm text-[var(--color-foreground)]"
                  />
                </div>
              </div>
            </div>

            {(state.model.family === 'moe' || state.model.family === 'mla') && (
              <div className="grid grid-cols-2 gap-3 border-t border-[var(--color-border-subtle)] pt-2.5">
                <div>
                  <label
                    htmlFor="model-active-params"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    Active params (B)
                  </label>
                  <input
                    id="model-active-params"
                    type="number"
                    min={0.5}
                    max={state.model.totalParamsB}
                    step={0.5}
                    value={state.model.activeParamsB}
                    onChange={(e) =>
                      updateModel({ activeParamsB: Math.max(0.5, Number(e.target.value) || 0.5) })
                    }
                    className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                  />
                </div>
                {state.model.family === 'mla' && (
                  <div>
                    <label
                      htmlFor="model-mla-rank"
                      className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                    >
                      MLA kv_lora_rank
                    </label>
                    <input
                      id="model-mla-rank"
                      type="number"
                      min={64}
                      max={4096}
                      step={64}
                      value={state.model.kvLoraRank ?? 512}
                      onChange={(e) =>
                        updateModel({ kvLoraRank: Math.max(64, Number(e.target.value) || 512) })
                      }
                      className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                    />
                  </div>
                )}
              </div>
            )}

            {state.model.family === 'hybrid-swa' && (
              <div className="grid grid-cols-2 gap-3 border-t border-[var(--color-border-subtle)] pt-2.5">
                <div>
                  <label
                    htmlFor="model-swa-layers"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    SWA layers
                  </label>
                  <input
                    id="model-swa-layers"
                    type="number"
                    min={0}
                    max={state.model.numLayers}
                    step={1}
                    value={state.model.slidingAttentionLayers ?? 0}
                    onChange={(e) =>
                      updateModel({
                        slidingAttentionLayers: Math.max(
                          0,
                          Math.min(state.model.numLayers, Math.round(Number(e.target.value) || 0)),
                        ),
                      })
                    }
                    className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="model-swa-window"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    Window size
                  </label>
                  <input
                    id="model-swa-window"
                    type="number"
                    min={256}
                    max={65536}
                    step={256}
                    value={state.model.slidingWindow ?? 1024}
                    onChange={(e) =>
                      updateModel({ slidingWindow: Math.max(256, Number(e.target.value) || 1024) })
                    }
                    className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Inference Settings Card */}
          <div className="space-y-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-foreground)]">
              <Zap aria-hidden="true" className="h-4 w-4 text-[var(--color-accent)]" />
              <span>Quantization &amp; Context</span>
            </h3>

            <div>
              <label
                htmlFor="weight-quant-select"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                Weight quantization (GGUF)
              </label>
              <select
                id="weight-quant-select"
                value={state.weightQuant}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, weightQuant: e.target.value as WeightQuantId }))
                }
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)]"
              >
                {WEIGHT_QUANTS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="kv-quant-select"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                KV cache quantization
              </label>
              <select
                id="kv-quant-select"
                value={state.kvQuant}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, kvQuant: e.target.value as KvCacheQuantId }))
                }
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)]"
              >
                {KV_CACHE_FORMATS.map((kv) => (
                  <option key={kv.id} value={kv.id}>
                    {kv.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="context-length-input"
                  className="text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Context window (tokens)
                </label>
                <span className="font-mono-data text-xs text-[var(--color-accent)]">
                  {state.contextLength.toLocaleString('en-US')}
                </span>
              </div>
              <input
                id="context-length-input"
                type="number"
                min={512}
                max={1048576}
                step={1024}
                value={state.contextLength}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    contextLength: Math.max(512, Math.round(Number(e.target.value) || 4096)),
                  }))
                }
                className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
              />
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Quick context lengths">
                {CONTEXT_QUICK_OPTIONS.map((ctx) => {
                  const active = state.contextLength === ctx;
                  return (
                    <button
                      key={ctx}
                      type="button"
                      onClick={() => setState((prev) => ({ ...prev, contextLength: ctx }))}
                      className={`font-mono-data rounded border px-2 py-0.5 text-xs ui-transition ${
                        active
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent)] font-semibold text-[var(--color-on-accent)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-card)] text-[var(--color-muted-foreground)] hover:border-[var(--color-accent)] hover:text-[var(--color-foreground)]'
                      }`}
                    >
                      {formatContextCount(ctx)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 items-center gap-3 pt-1">
              <div>
                <label
                  htmlFor="parallel-slots-input"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Parallel slots (-np)
                </label>
                <input
                  id="parallel-slots-input"
                  type="number"
                  min={1}
                  max={16}
                  step={1}
                  value={state.parallelSlots}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      parallelSlots: Math.max(1, Math.min(16, Math.round(Number(e.target.value) || 1))),
                    }))
                  }
                  className="font-mono-data w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)]"
                />
              </div>

              <label className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-[var(--color-foreground)]">
                <input
                  type="checkbox"
                  checked={state.flashAttention}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, flashAttention: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[var(--color-accent)]"
                />
                <span>Flash Attention (-fa)</span>
              </label>
            </div>
          </div>
        </div>

        {/* Collapsible Offline HuggingFace config.json Importer */}
        {showConfigImport && (
          <div className="mt-5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="hf-config-textarea"
                className="text-sm font-semibold text-[var(--color-foreground)]"
              >
                Import HuggingFace <code className="text-[var(--color-accent)]">config.json</code> (100% offline)
              </label>
              <button
                type="button"
                onClick={() => {
                  setConfigInput(SAMPLE_CONFIG_JSON);
                  handleImportConfigJson(SAMPLE_CONFIG_JSON);
                }}
                className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-2.5 py-1 text-xs text-[var(--color-muted-foreground)] ui-transition hover:border-[var(--color-accent)] hover:text-[var(--color-foreground)]"
              >
                Try Qwen3 MoE config.json
              </button>
            </div>
            <textarea
              id="hf-config-textarea"
              rows={5}
              value={configInput}
              onChange={(e) => setConfigInput(e.target.value)}
              spellCheck={false}
              placeholder='Paste HuggingFace config.json here (supports num_hidden_layers, num_key_value_heads, kv_lora_rank, layer_types, num_local_experts...)'
              className="font-mono-data mt-2 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleImportConfigJson()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--color-on-accent)] ui-transition hover:bg-[var(--color-accent-hover)]"
              >
                <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Parse &amp; apply architecture</span>
              </button>
              {configStatus.type === 'error' && (
                <p role="alert" className="text-xs text-[var(--color-destructive-text)]">
                  {configStatus.message}
                </p>
              )}
              {configStatus.type === 'ok' && (
                <p role="status" className="text-xs text-[var(--color-accent)]">
                  Applied: {configStatus.message}
                </p>
              )}
            </div>
            {configStatus.warnings && configStatus.warnings.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-[var(--color-muted-foreground)]">
                {configStatus.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Results & Visualizations Workspace */}
      <div
        data-testid="tool-output"
        aria-live="polite"
        className="space-y-6 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-5 sm:p-6"
      >
        {/* Fit Verdict Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeStyle(estimate.status)}`}
              >
                {estimate.statusLabel}
              </span>
              <span className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
                {state.model.name} · {state.weightQuant} · {formatContextCount(state.contextLength)} ctx
              </span>
            </div>
            <p className="text-xl font-semibold text-[var(--color-card-foreground)]">
              Total Required: <span className="font-mono-data text-[var(--color-accent)]">{formatGiB(estimate.totalRequiredGiB)}</span>{' '}
              <span className="text-sm font-normal text-[var(--color-muted-foreground)]">
                / {formatGiB(estimate.usableVramGiB)} usable {state.hardware.unifiedMemory ? 'unified memory' : 'VRAM'}
              </span>
            </p>
            <p className="text-sm text-[var(--color-muted-foreground)]">{estimate.statusDetail}</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-3.5 py-2">
              <div className="text-xs text-[var(--color-muted-foreground)]">Est. Speed</div>
              <div className="font-mono-data text-lg font-bold text-[var(--color-accent)]">
                ~{estimate.estimatedTokPerSec.toFixed(1)} tok/s
              </div>
            </div>
            <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-3.5 py-2">
              <div className="text-xs text-[var(--color-muted-foreground)]">Max Context in VRAM</div>
              <div className="font-mono-data text-lg font-bold text-[var(--color-foreground)]">
                {estimate.maxFittingContext > 0 ? formatContextCount(estimate.maxFittingContext) : 'Overflow'}
              </div>
            </div>
          </div>
        </div>

        {/* Stacked Memory Bar + Breakdown Cards */}
        <div className="space-y-4">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted-foreground)]">
              <span>Memory Allocation Breakdown vs Usable Budget</span>
              <span className="font-mono-data">
                GPU layers: {estimate.gpuLayers}/{estimate.totalLayers}
                {estimate.ramSpilloverGiB > 0
                  ? ` · System RAM spillover: ${formatGiB(estimate.ramSpilloverGiB)}`
                  : ''}
              </span>
            </div>
            <div
              role="img"
              aria-label={`Memory bar: Weights ${formatGiB(estimate.weightsGiB)}, KV cache ${formatGiB(estimate.kvCacheGiB)}, Runtime overhead ${formatGiB(estimate.runtimeOverheadGiB)} against ${formatGiB(estimate.usableVramGiB)} usable VRAM`}
              className="relative h-7 w-full overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-background)]"
            >
              <div className="flex h-full w-full">
                <div
                  style={{ width: `${weightsPct}%` }}
                  className="h-full bg-emerald-500/85"
                  title={`Weights: ${formatGiB(estimate.weightsGiB)}`}
                />
                <div
                  style={{ width: `${kvPct}%` }}
                  className="h-full bg-sky-400/85"
                  title={`KV Cache: ${formatGiB(estimate.kvCacheGiB)}`}
                />
                <div
                  style={{ width: `${overheadPct}%` }}
                  className="h-full bg-amber-400/85"
                  title={`Runtime overhead: ${formatGiB(estimate.runtimeOverheadGiB)}`}
                />
              </div>
              <div
                style={{ left: `${vramCapPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[var(--color-foreground)]"
                title={`Usable VRAM budget: ${formatGiB(estimate.usableVramGiB)}`}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-[var(--color-muted-foreground)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500/85" />
                Weights
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-400/85" />
                KV Cache
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-400/85" />
                Runtime Scratch
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-0.5 bg-[var(--color-foreground)]" />
                Usable Budget ({formatGiB(estimate.usableVramGiB)})
              </span>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3.5">
              <dt className="text-xs text-[var(--color-muted-foreground)]">Model Weights</dt>
              <dd className="font-mono-data mt-1 text-lg font-semibold text-emerald-300">
                {formatGiB(estimate.weightsGiB)}
              </dd>
              <dd className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                ~{estimate.weightsFileGB.toFixed(2)} GB file ({state.weightQuant})
              </dd>
            </div>

            <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3.5">
              <dt className="text-xs text-[var(--color-muted-foreground)]">KV Cache ({state.kvQuant.toUpperCase()})</dt>
              <dd className="font-mono-data mt-1 text-lg font-semibold text-sky-300">
                {formatGiB(estimate.kvCacheGiB)}
              </dd>
              <dd className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                {(estimate.kvBytesPerToken / 1024).toFixed(1)} KiB/tok
                {estimate.kvSavingsPercent > 0 ? ` · ${estimate.kvSavingsPercent}% saved vs F16` : ''}
              </dd>
            </div>

            <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3.5">
              <dt className="text-xs text-[var(--color-muted-foreground)]">Compute &amp; Driver Scratch</dt>
              <dd className="font-mono-data mt-1 text-lg font-semibold text-amber-300">
                {formatGiB(estimate.runtimeOverheadGiB)}
              </dd>
              <dd className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                {state.flashAttention ? 'Flash Attention enabled (-fa on)' : 'Standard attention scratch'}
              </dd>
            </div>

            <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3.5">
              <dt className="text-xs text-[var(--color-muted-foreground)]">Offload &amp; Peak Bandwidth</dt>
              <dd className="font-mono-data mt-1 text-lg font-semibold text-[var(--color-foreground)]">
                {estimate.gpuLayers}/{estimate.totalLayers} layers
              </dd>
              <dd className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                Peak full-GPU: ~{estimate.peakGpuTokPerSec.toFixed(1)} tok/s
              </dd>
            </div>
          </dl>

          {estimate.notes.length > 0 && (
            <ul className="space-y-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-4 py-3 text-xs text-[var(--color-muted-foreground)]">
              {estimate.notes.map((note) => (
                <li key={note} className="flex items-start gap-2">
                  <span aria-hidden="true" className="font-bold text-[var(--color-accent)]">•</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Context Length Scaling SVG Chart */}
        <div className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--color-foreground)]">
                Context Window Scaling Curve (F16 vs Q8_0 vs Q4_0 KV Cache)
              </h3>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Total memory required from 4K to 256K tokens compared against your {formatGiB(estimate.usableVramGiB)} usable VRAM ceiling.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-rose-300">
                <span className="inline-block h-0.5 w-3.5 bg-rose-400" />
                F16 KV
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-300">
                <span className="inline-block h-0.5 w-3.5 bg-sky-400" />
                Q8_0 KV
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <span className="inline-block h-0.5 w-3.5 bg-emerald-400" />
                Q4_0 KV
              </span>
            </div>
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              role="img"
              aria-label="Context length vs required VRAM line chart for F16, Q8_0, and Q4_0 KV cache formats"
              className="h-auto w-full"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padT + plotH * (1 - ratio);
                const val = maxCurveGiB * ratio;
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="#334155"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {val.toFixed(0)}G
                    </text>
                  </g>
                );
              })}

              {/* Usable VRAM Ceiling */}
              <line
                x1={padL}
                y1={vramLimitY}
                x2={svgW - padR}
                y2={vramLimitY}
                stroke="#22c55e"
                strokeDasharray="6 4"
                strokeWidth="1.5"
              />
              <rect
                x={padL + 6}
                y={Math.max(padT + 2, vramLimitY - 17)}
                width="148"
                height="15"
                rx="3"
                fill="#0f172a"
                fillOpacity="0.9"
              />
              <text
                x={padL + 10}
                y={Math.max(padT + 13, vramLimitY - 6)}
                textAnchor="start"
                fill="#4ade80"
                fontSize="10"
                fontFamily="monospace"
              >
                VRAM limit ({estimate.usableVramGiB.toFixed(1)} GiB)
              </text>

              {/* Curves */}
              <polyline
                fill="none"
                stroke="#fb7185"
                strokeWidth="2.2"
                points={buildPolyline((pt) => pt.f16TotalGiB)}
              />
              <polyline
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.2"
                points={buildPolyline((pt) => pt.q8TotalGiB)}
              />
              <polyline
                fill="none"
                stroke="#34d399"
                strokeWidth="2.2"
                points={buildPolyline((pt) => pt.q4TotalGiB)}
              />

              {/* X-Axis Labels & Points */}
              {contextCurve.map((pt, idx) => {
                const x = toX(idx);
                return (
                  <g key={pt.contextLength}>
                    <circle cx={x} cy={toY(pt.f16TotalGiB)} r="3" fill="#fb7185" />
                    <circle cx={x} cy={toY(pt.q8TotalGiB)} r="3" fill="#38bdf8" />
                    <circle cx={x} cy={toY(pt.q4TotalGiB)} r="3" fill="#34d399" />
                    <text
                      x={x}
                      y={svgH - 10}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* All Quantizations Comparison */}
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--color-card-foreground)]">
            <HardDrive aria-hidden="true" className="h-4 w-4 text-[var(--color-accent)]" />
            <span>
              All Quantizations at {formatContextCount(state.contextLength)} Context ({state.kvQuant.toUpperCase()} KV)
            </span>
          </h3>

          {/* Mobile Card View */}
          <ul className="space-y-2.5 sm:hidden" aria-label="Quantization comparison">
            {quantRows.map((row) => {
              const selected = row.quant.id === state.weightQuant;
              return (
                <li
                  key={row.quant.id}
                  className={`rounded-md border p-3 text-xs ${
                    selected
                      ? 'border-[var(--color-accent)] bg-[var(--color-background)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-background)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-data text-sm font-semibold text-[var(--color-foreground)]">
                      {row.quant.id}
                    </span>
                    <span className={`rounded border px-2 py-0.5 font-medium ${statusBadgeStyle(row.status)}`}>
                      {shortStatusText(row.status)}
                    </span>
                  </div>
                  <div className="font-mono-data mt-2 flex flex-wrap justify-between gap-2 text-[var(--color-muted-foreground)]">
                    <span>Total: {formatGiB(row.totalRequiredGiB)}</span>
                    <span>Layers: {row.gpuLayers}/{row.totalLayers}</span>
                    <span>~{row.estimatedTokPerSec.toFixed(1)} tok/s</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[var(--color-muted-foreground)]">
                      Max ctx: {row.maxFittingContext > 0 ? formatContextCount(row.maxFittingContext) : 'Overflow'}
                    </span>
                    {!selected && (
                      <button
                        type="button"
                        onClick={() =>
                          setState((prev) => ({ ...prev, weightQuant: row.quant.id }))
                        }
                        className="rounded border border-[var(--color-border)] px-2 py-0.5 text-xs font-medium text-[var(--color-foreground)] hover:border-[var(--color-accent)]"
                      >
                        Use {row.quant.id}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Desktop Table View */}
          <div className="hidden w-full min-w-0 overflow-x-auto rounded-md border border-[var(--color-border-subtle)] sm:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-background)] text-xs text-[var(--color-muted-foreground)]">
                  <th scope="col" className="px-3 py-2.5 font-medium">Quant</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Weights</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Total VRAM</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Fit Status</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">GPU Layers</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Max Context</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Est. Speed</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {quantRows.map((row) => {
                  const selected = row.quant.id === state.weightQuant;
                  return (
                    <tr
                      key={row.quant.id}
                      className={
                        selected
                          ? 'bg-[var(--color-muted)]'
                          : 'bg-[var(--color-card)] ui-transition hover:bg-[var(--color-muted)]'
                      }
                    >
                      <td className="font-mono-data px-3 py-2.5 font-semibold text-[var(--color-foreground)]">
                        {row.quant.id}
                      </td>
                      <td className="font-mono-data whitespace-nowrap px-3 py-2.5 text-xs text-[var(--color-muted-foreground)]">
                        {formatGiB(row.weightsGiB)}
                      </td>
                      <td className="font-mono-data whitespace-nowrap px-3 py-2.5 font-medium text-[var(--color-foreground)]">
                        {formatGiB(row.totalRequiredGiB)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs">
                        <span className={`rounded border px-2 py-0.5 font-medium ${statusBadgeStyle(row.status)}`}>
                          {shortStatusText(row.status)}
                        </span>
                      </td>
                      <td className="font-mono-data whitespace-nowrap px-3 py-2.5 text-xs text-[var(--color-foreground)]">
                        {row.gpuLayers}/{row.totalLayers}
                      </td>
                      <td className="font-mono-data whitespace-nowrap px-3 py-2.5 text-xs text-[var(--color-accent)]">
                        {row.maxFittingContext > 0 ? formatContextCount(row.maxFittingContext) : 'Overflow'}
                      </td>
                      <td className="font-mono-data whitespace-nowrap px-3 py-2.5 text-xs text-[var(--color-foreground)]">
                        ~{row.estimatedTokPerSec.toFixed(1)} tok/s
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs">
                        {selected ? (
                          <span className="font-semibold text-[var(--color-accent)]">Active</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setState((prev) => ({ ...prev, weightQuant: row.quant.id }))
                            }
                            className="rounded border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1 font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
                          >
                            Apply
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Copy-Ready Runtime Commands */}
        <div className="space-y-3 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-foreground)]">
            <Terminal aria-hidden="true" className="h-4 w-4 text-[var(--color-accent)]" />
            <span>Copy-Ready Runner Flags</span>
          </h3>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="min-w-0 space-y-1.5 rounded border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  llama.cpp (<code className="text-[var(--color-foreground)]">llama-server</code>)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyText(runtimeCommands.llamaCpp, 'llama')}
                  className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
                >
                  {copiedCmd === 'llama' ? (
                    <>
                      <Check aria-hidden="true" className="h-3 w-3 text-[var(--color-accent)]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="font-mono-data overflow-x-auto whitespace-pre-wrap break-words text-xs text-[var(--color-foreground)]">
                <code>{runtimeCommands.llamaCpp}</code>
              </pre>
            </div>

            <div className="min-w-0 space-y-1.5 rounded border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  Ollama Environment &amp; Context
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      `${runtimeCommands.ollamaEnv}\n# Modelfile: ${runtimeCommands.ollamaModelfileNote}`,
                      'ollama',
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
                >
                  {copiedCmd === 'ollama' ? (
                    <>
                      <Check aria-hidden="true" className="h-3 w-3 text-[var(--color-accent)]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="font-mono-data overflow-x-auto whitespace-pre-wrap break-words text-xs text-[var(--color-foreground)]">
                <code>{`${runtimeCommands.ollamaEnv}\n# ${runtimeCommands.ollamaModelfileNote}`}</code>
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
