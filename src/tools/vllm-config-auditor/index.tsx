import { useEffect, useMemo, useState } from 'react';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Info,
  Share2,
  Terminal,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  auditVllmConfig,
  formatBytesCompact,
  formatGiB,
  GPU_PROFILES,
  MODEL_PROFILES,
  parseVllmCommand,
  VLLM_PRESETS,
  type KvCacheDtype,
  type QuantMethod,
  type Severity,
  type VllmInputs,
  type WeightDtype,
} from './vllm-engine';

const DEFAULT_PRESET = VLLM_PRESETS[0];
const SAMPLE_BROKEN_ID = 'kv-valueerror-14b';

type ExportTab = 'cli' | 'compose' | 'k8s' | 'brief';

const NUMERIC_KEYS: Array<keyof VllmInputs> = [
  'paramsB',
  'numLayers',
  'hiddenSize',
  'qHeads',
  'kvHeads',
  'headDim',
  'nativeCtx',
  'gpuVramGiB',
  'gpuComputeCap',
  'tensorParallelSize',
  'pipelineParallelSize',
  'gpuMemoryUtilization',
  'maxModelLen',
  'maxNumSeqs',
  'maxNumBatchedTokens',
  'swapSpaceGiB',
  'cpuOffloadGiB',
  'avgRequestTokens',
  'avgSharedPrefixTokens',
  'port',
];

const BOOL_KEYS: Array<keyof VllmInputs> = [
  'enablePrefixCaching',
  'enforceEager',
  'trustRemoteCode',
  'offlineMode',
];

function readInputsFromHash(): VllmInputs | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.startsWith('state=')) return null;
  try {
    const raw = decompressFromEncodedURIComponent(hash.slice('state='.length));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Record<keyof VllmInputs, unknown>>;
    const merged: VllmInputs = { ...DEFAULT_PRESET.inputs };
    const target = merged as unknown as Record<keyof VllmInputs, unknown>;
    for (const key of NUMERIC_KEYS) {
      const val = parsed[key];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        target[key] = val;
      }
    }
    for (const key of BOOL_KEYS) {
      const val = parsed[key];
      if (typeof val === 'boolean') {
        target[key] = val;
      }
    }
    if (typeof parsed.modelId === 'string') merged.modelId = parsed.modelId;
    if (typeof parsed.modelName === 'string') merged.modelName = parsed.modelName;
    if (typeof parsed.gpuId === 'string') merged.gpuId = parsed.gpuId;
    if (typeof parsed.host === 'string') merged.host = parsed.host;
    if (parsed.blockSize === 16 || parsed.blockSize === 32) merged.blockSize = parsed.blockSize;
    if (['auto', 'float16', 'bfloat16', 'fp8'].includes(String(parsed.dtype))) {
      merged.dtype = parsed.dtype as WeightDtype;
    }
    if (['none', 'awq', 'gptq', 'fp8', 'nvfp4', 'bitsandbytes-8', 'bitsandbytes-4'].includes(String(parsed.quantization))) {
      merged.quantization = parsed.quantization as QuantMethod;
    }
    if (['auto', 'fp8', 'fp8_e4m3', 'fp8_e5m2'].includes(String(parsed.kvCacheDtype))) {
      merged.kvCacheDtype = parsed.kvCacheDtype as KvCacheDtype;
    }
    return merged;
  } catch {
    return null;
  }
}

interface NumInputProps {
  id: string;
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (next: number) => void;
}

function NumInput({ id, label, value, min = 0, max, step = 1, onChange }: NumInputProps) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const num = Number(e.target.value);
          if (!Number.isFinite(num)) return;
          const clamped = max !== undefined ? Math.min(max, Math.max(min, num)) : Math.max(min, num);
          onChange(clamped);
        }}
        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 font-mono-data text-sm text-[var(--color-foreground)] ui-transition focus:border-[var(--color-accent)]"
      />
    </div>
  );
}

function severityMeta(severity: Severity) {
  switch (severity) {
    case 'critical':
      return {
        label: 'CRITICAL',
        border: 'border-[#ef4444]',
        text: 'text-[var(--color-destructive-text)]',
        badge: 'bg-[#ef4444]/20 text-[var(--color-destructive-text)] border border-[#ef4444]/60',
        Icon: XCircle,
      };
    case 'warning':
      return {
        label: 'WARN',
        border: 'border-[#f59e0b]',
        text: 'text-[#fbbf24]',
        badge: 'bg-[#f59e0b]/15 text-[#fbbf24] border border-[#f59e0b]/50',
        Icon: AlertTriangle,
      };
    case 'ok':
      return {
        label: 'PASS',
        border: 'border-[var(--color-accent)]',
        text: 'text-[var(--color-accent)]',
        badge: 'bg-[#22c55e]/15 text-[var(--color-accent)] border border-[#22c55e]/50',
        Icon: CheckCircle2,
      };
    default:
      return {
        label: 'INFO',
        border: 'border-[var(--color-border)]',
        text: 'text-[#7dd3fc]',
        badge: 'bg-[#38bdf8]/15 text-[#7dd3fc] border border-[#38bdf8]/50',
        Icon: Info,
      };
  }
}

export default function VllmConfigAuditor() {
  const [inputs, setInputs] = useState<VllmInputs>(DEFAULT_PRESET.inputs);
  const [activePreset, setActivePreset] = useState<string>(DEFAULT_PRESET.id);
  const [commandText, setCommandText] = useState<string>(DEFAULT_PRESET.command);
  const [parseFeedback, setParseFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [exportTab, setExportTab] = useState<ExportTab>('cli');
  const [copied, setCopied] = useState<'none' | 'output' | 'url'>('none');

  useEffect(() => {
    const fromHash = readInputsFromHash();
    if (fromHash) {
      setInputs(fromHash);
      setActivePreset('custom');
    }
  }, []);

  const audit = useMemo(() => auditVllmConfig(inputs), [inputs]);

  const activeExportContent =
    exportTab === 'cli'
      ? audit.fixedCliCommand
      : exportTab === 'compose'
        ? audit.dockerComposeYaml
        : exportTab === 'k8s'
          ? audit.k8sArgsYaml
          : audit.markdownBrief;

  function updateField<K extends keyof VllmInputs>(key: K, value: VllmInputs[K]) {
    setActivePreset('custom');
    setInputs((prev) => ({ ...prev, [key]: value }));
  }

  function applyPreset(presetId: string) {
    const preset = VLLM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePreset(preset.id);
    setInputs({ ...preset.inputs });
    setCommandText(preset.command);
    setParseFeedback({ ok: true, text: `Loaded preset: ${preset.label}` });
  }

  function handleModelChange(modelId: string) {
    const profile = MODEL_PROFILES.find((m) => m.id === modelId);
    if (!profile) return;
    setActivePreset('custom');
    setInputs((prev) => ({
      ...prev,
      modelId: profile.id,
      modelName: profile.id === 'custom' ? prev.modelName : profile.repoId,
      paramsB: profile.paramsB,
      numLayers: profile.numLayers,
      hiddenSize: profile.hiddenSize,
      qHeads: profile.qHeads,
      kvHeads: profile.kvHeads,
      headDim: profile.headDim,
      nativeCtx: profile.nativeCtx,
    }));
  }

  function handleGpuChange(gpuId: string) {
    const profile = GPU_PROFILES.find((g) => g.id === gpuId);
    if (!profile) return;
    setActivePreset('custom');
    setInputs((prev) => ({
      ...prev,
      gpuId: profile.id,
      gpuVramGiB: profile.id === 'custom' ? prev.gpuVramGiB : profile.usableVramGiB,
      gpuComputeCap: profile.id === 'custom' ? prev.gpuComputeCap : profile.computeCap,
    }));
  }

  function handleParseCommand() {
    const res = parseVllmCommand(commandText);
    setParseFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setActivePreset('custom');
      setInputs((prev) => ({ ...prev, ...res.inputs }));
    }
  }

  function handleApplyFixes() {
    setActivePreset('custom');
    setInputs({ ...audit.recommendedInputs });
    setCommandText(audit.fixedCliCommand);
    setParseFeedback({ ok: true, text: `Applied ${audit.diffRows.length} recommended flag fix(es).` });
  }

  async function copyText(text: string, kind: 'output' | 'url') {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied('none'), 1800);
    } catch {
      setCopied('none');
    }
  }

  function handleShareUrl() {
    const encoded = compressToEncodedURIComponent(JSON.stringify(inputs));
    const url = `${window.location.origin}${window.location.pathname}#state=${encoded}`;
    window.history.replaceState(null, '', `#state=${encoded}`);
    void copyText(url, 'url');
  }

  function handleDownloadJson() {
    const payload = {
      inputs,
      status: audit.status,
      metrics: {
        totalGpus: audit.totalGpus,
        usableVramPerGpuGiB: audit.usableVramPerGpuGiB,
        weightsPerGpuGiB: audit.weightsPerGpuGiB,
        runtimeOverheadPerGpuGiB: audit.runtimeOverheadPerGpuGiB,
        freeForKvPerGpuGiB: audit.freeForKvPerGpuGiB,
        kvBytesPerTokenFull: audit.kvBytesPerTokenFull,
        kvBlockBytesPerRank: audit.kvBlockBytesPerRank,
        totalKvBlocks: audit.totalKvBlocks,
        totalKvTokenCapacity: audit.totalKvTokenCapacity,
        maxSeqsAtMaxLen: audit.maxSeqsAtMaxLen,
        maxSeqsWithPrefixAtAvg: audit.maxSeqsWithPrefixAtAvg,
      },
      findings: audit.findings,
      diffRows: audit.diffRows,
      recommendedCommand: audit.fixedCliCommand,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vllm-config-audit.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Stacked VRAM bar math (per GPU, binary GiB)
  const barTotalGiB = Math.max(
    inputs.gpuVramGiB,
    audit.weightsPerGpuGiB + audit.runtimeOverheadPerGpuGiB + audit.safetyMarginPerGpuGiB,
    1,
  );
  const pct = (val: number) => Math.max(0, (val / barTotalGiB) * 100);
  const weightsPct = pct(audit.weightsPerGpuGiB);
  const graphsPct = pct(audit.cudaGraphsAndNcclGiB);
  const actPct = pct(audit.activationPeakGiB);
  const kvPct = pct(audit.freeForKvPerGpuGiB);
  const marginPct = pct(audit.safetyMarginPerGpuGiB);

  // Concurrency curve inline SVG
  const chartW = 620;
  const chartH = 210;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const curve = audit.concurrencyCurve;
  const maxSeqPlot = Math.max(
    10,
    ...curve.flatMap((p) => [p.bf16MaxSeqs, p.fp8MaxSeqs, p.prefixMaxSeqs]),
  );
  const xAt = (idx: number) =>
    curve.length <= 1 ? padL : padL + (idx / (curve.length - 1)) * innerW;
  const yAt = (val: number) => padT + innerH - (val / maxSeqPlot) * innerH;
  const toLine = (pick: (p: (typeof curve)[number]) => number) =>
    curve.map((p, idx) => `${xAt(idx).toFixed(1)},${yAt(pick(p)).toFixed(1)}`).join(' ');

  const statusTone =
    audit.status === 'fail'
      ? { label: 'FAIL — BOOT ERROR', border: 'border-[#ef4444]', text: 'text-[var(--color-destructive-text)]' }
      : audit.status === 'warn'
        ? { label: 'WARN — TUNING NEEDED', border: 'border-[#f59e0b]', text: 'text-[#fbbf24]' }
        : { label: 'PASS — HEALTHY', border: 'border-[var(--color-accent)]', text: 'text-[var(--color-accent)]' };

  return (
    <div className="space-y-5">
      {/* Preset & Sample Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {VLLM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              aria-pressed={activePreset === preset.id}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ui-transition ${
                activePreset === preset.id
                  ? 'border-[var(--color-accent)] bg-[var(--color-muted)] text-[var(--color-foreground)]'
                  : 'border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:border-[var(--color-border)] hover:text-[var(--color-foreground)]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          data-testid="sample-btn"
          onClick={() => applyPreset(SAMPLE_BROKEN_ID)}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--color-on-accent)] ui-transition hover:bg-[var(--color-accent-hover)]"
        >
          <Terminal aria-hidden="true" className="h-3.5 w-3.5" />
          Audit Broken 14B Sample
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Parser & Controls */}
        <div className="space-y-4 lg:col-span-5 min-w-0">
          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="vllm-command-input" className="text-sm font-semibold text-[var(--color-foreground)]">
                Paste <span className="font-mono-data">vllm serve</span> Command
              </label>
              <button
                type="button"
                onClick={handleParseCommand}
                className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] px-2.5 py-1 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
              >
                Parse Flags
              </button>
            </div>
            <textarea
              id="vllm-command-input"
              rows={4}
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              spellCheck={false}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2.5 font-mono-data text-xs leading-relaxed text-[var(--color-foreground)] focus:border-[var(--color-accent)]"
            />
            {parseFeedback && (
              <p
                role="status"
                aria-live="polite"
                className={`text-xs ${parseFeedback.ok ? 'text-[var(--color-accent)]' : 'text-[var(--color-destructive-text)]'}`}
              >
                {parseFeedback.text}
              </p>
            )}
          </section>

          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">Model &amp; GPU Cluster</h2>

            <div className="space-y-2.5">
              <div>
                <label htmlFor="model-select" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Model Architecture
                </label>
                <select
                  id="model-select"
                  value={inputs.modelId}
                  onChange={(e) => handleModelChange(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)] focus:border-[var(--color-accent)]"
                >
                  {MODEL_PROFILES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.paramsB}B)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="gpu-select" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  GPU Profile (binary GiB usable)
                </label>
                <select
                  id="gpu-select"
                  value={inputs.gpuId}
                  onChange={(e) => handleGpuChange(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)] focus:border-[var(--color-accent)]"
                >
                  {GPU_PROFILES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <NumInput id="tp-size" label="Tensor Parallel (TP)" value={inputs.tensorParallelSize} min={1} max={16} onChange={(v) => updateField('tensorParallelSize', Math.round(v))} />
              <NumInput id="pp-size" label="Pipeline Parallel (PP)" value={inputs.pipelineParallelSize} min={1} max={8} onChange={(v) => updateField('pipelineParallelSize', Math.round(v))} />
              <NumInput id="gpu-vram" label="Usable VRAM / GPU (GiB)" value={inputs.gpuVramGiB} min={4} max={256} step={0.5} onChange={(v) => updateField('gpuVramGiB', v)} />
              <NumInput id="gpu-util" label="gpu-memory-utilization" value={inputs.gpuMemoryUtilization} min={0.1} max={1.0} step={0.01} onChange={(v) => updateField('gpuMemoryUtilization', v)} />
            </div>

            <details className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-2.5">
              <summary className="text-xs font-medium text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]">
                Custom Architecture Overrides ({inputs.numLayers}L · {inputs.qHeads}Q/{inputs.kvHeads}KV · d={inputs.headDim})
              </summary>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <NumInput id="params-b" label="Params (B)" value={inputs.paramsB} min={0.5} max={1000} step={0.1} onChange={(v) => updateField('paramsB', v)} />
                <NumInput id="num-layers" label="Hidden Layers" value={inputs.numLayers} min={1} max={256} onChange={(v) => updateField('numLayers', Math.round(v))} />
                <NumInput id="q-heads" label="Query Heads" value={inputs.qHeads} min={1} max={256} onChange={(v) => updateField('qHeads', Math.round(v))} />
                <NumInput id="kv-heads" label="KV Heads" value={inputs.kvHeads} min={1} max={256} onChange={(v) => updateField('kvHeads', Math.round(v))} />
                <NumInput id="head-dim" label="Head Dim" value={inputs.headDim} min={32} max={512} step={16} onChange={(v) => updateField('headDim', Math.round(v))} />
                <NumInput id="hidden-size" label="Hidden Size" value={inputs.hiddenSize} min={256} max={32768} step={256} onChange={(v) => updateField('hiddenSize', Math.round(v))} />
              </div>
            </details>
          </section>

          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">Serving &amp; PagedAttention Flags</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="quant-select" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Quantization
                </label>
                <select
                  id="quant-select"
                  value={inputs.quantization}
                  onChange={(e) => updateField('quantization', e.target.value as QuantMethod)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)] focus:border-[var(--color-accent)]"
                >
                  <option value="none">None (BF16/FP16)</option>
                  <option value="awq">AWQ (4-bit)</option>
                  <option value="gptq">GPTQ (4-bit)</option>
                  <option value="fp8">FP8 (8-bit)</option>
                  <option value="nvfp4">NVFP4 (4-bit)</option>
                  <option value="bitsandbytes-8">BitsAndBytes 8-bit</option>
                  <option value="bitsandbytes-4">BitsAndBytes 4-bit</option>
                </select>
              </div>

              <div>
                <label htmlFor="kv-dtype-select" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  KV Cache Dtype
                </label>
                <select
                  id="kv-dtype-select"
                  value={inputs.kvCacheDtype}
                  onChange={(e) => updateField('kvCacheDtype', e.target.value as KvCacheDtype)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-sm text-[var(--color-foreground)] focus:border-[var(--color-accent)]"
                >
                  <option value="auto">auto (BF16/FP16)</option>
                  <option value="fp8">fp8 (2× KV pool)</option>
                  <option value="fp8_e4m3">fp8_e4m3</option>
                  <option value="fp8_e5m2">fp8_e5m2</option>
                </select>
              </div>

              <NumInput id="max-model-len" label="--max-model-len" value={inputs.maxModelLen} min={512} max={1048576} step={1024} onChange={(v) => updateField('maxModelLen', Math.round(v))} />
              <NumInput id="max-num-seqs" label="--max-num-seqs" value={inputs.maxNumSeqs} min={1} max={4096} step={1} onChange={(v) => updateField('maxNumSeqs', Math.round(v))} />
              <NumInput id="max-batched" label="--max-num-batched-tokens" value={inputs.maxNumBatchedTokens} min={512} max={65536} step={1024} onChange={(v) => updateField('maxNumBatchedTokens', Math.round(v))} />
              <div>
                <label htmlFor="block-size-select" className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  --block-size
                </label>
                <select
                  id="block-size-select"
                  value={inputs.blockSize}
                  onChange={(e) => updateField('blockSize', Number(e.target.value) === 32 ? 32 : 16)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 font-mono-data text-sm text-[var(--color-foreground)] focus:border-[var(--color-accent)]"
                >
                  <option value={16}>16 tokens</option>
                  <option value={32}>32 tokens</option>
                </select>
              </div>
              <NumInput id="avg-req-tokens" label="Avg request tokens" value={inputs.avgRequestTokens} min={256} max={262144} step={512} onChange={(v) => updateField('avgRequestTokens', Math.round(v))} />
              <NumInput id="shared-prefix" label="Shared prefix tokens" value={inputs.avgSharedPrefixTokens} min={0} max={65536} step={256} onChange={(v) => updateField('avgSharedPrefixTokens', Math.round(v))} />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {(
                [
                  ['enablePrefixCaching', '--enable-prefix-caching'],
                  ['enforceEager', '--enforce-eager'],
                  ['offlineMode', 'HF_HUB_OFFLINE=1'],
                  ['trustRemoteCode', '--trust-remote-code'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  htmlFor={`chk-${key}`}
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-2.5 py-1.5 font-mono-data text-xs text-[var(--color-foreground)] whitespace-nowrap"
                >
                  <input
                    id={`chk-${key}`}
                    type="checkbox"
                    checked={inputs[key]}
                    onChange={(e) => updateField(key, e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#22c55e]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Audit Report */}
        <div data-testid="tool-output" className="space-y-4 lg:col-span-7 min-w-0">
          {/* KPI Verdict Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className={`rounded-lg border ${statusTone.border} bg-[var(--color-card)] p-4`}>
              <p className="font-mono-data text-xs text-[var(--color-muted-foreground)]">Startup Verdict</p>
              <p className={`mt-1 text-base font-bold ${statusTone.text}`}>{statusTone.label}</p>
              <p className="mt-0.5 font-mono-data text-xs text-[var(--color-muted-foreground)]">
                {audit.totalGpus}× GPU · TP={inputs.tensorParallelSize} PP={inputs.pipelineParallelSize}
              </p>
            </div>

            <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4">
              <p className="font-mono-data text-xs text-[var(--color-muted-foreground)]">PagedAttention KV Pool</p>
              <p className="mt-1 font-mono-data text-base font-bold text-[var(--color-foreground)] tabular-nums">
                {audit.totalKvTokenCapacity.toLocaleString()} tok
              </p>
              <p className="mt-0.5 font-mono-data text-xs text-[var(--color-muted-foreground)] tabular-nums">
                {audit.totalKvBlocks.toLocaleString()} blocks ({formatBytesCompact(audit.kvBlockBytesPerRank)}/blk)
              </p>
            </div>

            <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4">
              <p className="font-mono-data text-xs text-[var(--color-muted-foreground)]">Safe Concurrency (avg)</p>
              <p className="mt-1 font-mono-data text-base font-bold text-[var(--color-foreground)] tabular-nums">
                {audit.maxSeqsWithPrefixAtAvg} reqs
              </p>
              <p className="mt-0.5 font-mono-data text-xs text-[var(--color-muted-foreground)] tabular-nums">
                vs {inputs.maxNumSeqs} configured · {audit.maxSeqsAtMaxLen} @ max len
              </p>
            </div>
          </div>

          {/* Per-GPU VRAM Allocation Bar */}
          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
                Per-GPU Memory Budget (binary GiB)
              </h2>
              <span className="font-mono-data text-xs text-[var(--color-muted-foreground)] tabular-nums">
                {formatGiB(audit.usableVramPerGpuGiB)} usable / {formatGiB(inputs.gpuVramGiB)} total
              </span>
            </div>

            <div
              role="img"
              aria-label={`Per-GPU VRAM breakdown: Weights ${formatGiB(audit.weightsPerGpuGiB)}, CUDA Graphs and NCCL ${formatGiB(audit.cudaGraphsAndNcclGiB)}, Activations ${formatGiB(audit.activationPeakGiB)}, KV Cache Pool ${formatGiB(audit.freeForKvPerGpuGiB)}, Safety Margin ${formatGiB(audit.safetyMarginPerGpuGiB)}`}
              className="flex h-6 w-full overflow-hidden rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)]"
            >
              <div style={{ width: `${weightsPct}%` }} className="bg-[#38bdf8]" title={`Weights: ${formatGiB(audit.weightsPerGpuGiB)}`} />
              <div style={{ width: `${graphsPct}%` }} className="bg-[#a78bfa]" title={`CUDA Graphs + NCCL: ${formatGiB(audit.cudaGraphsAndNcclGiB)}`} />
              <div style={{ width: `${actPct}%` }} className="bg-[#fbbf24]" title={`Activations: ${formatGiB(audit.activationPeakGiB)}`} />
              {audit.deficitPerGpuGiB > 0 ? (
                <div style={{ width: `${pct(audit.deficitPerGpuGiB)}%` }} className="bg-[#ef4444]" title={`OOM Deficit: ${formatGiB(audit.deficitPerGpuGiB)}`} />
              ) : (
                <div style={{ width: `${kvPct}%` }} className="bg-[#22c55e]" title={`KV Cache Pool: ${formatGiB(audit.freeForKvPerGpuGiB)}`} />
              )}
              <div style={{ width: `${marginPct}%` }} className="bg-[#334155]" title={`Safety Margin: ${formatGiB(audit.safetyMarginPerGpuGiB)}`} />
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[#38bdf8]" aria-hidden="true" />
                <span className="font-mono-data text-[var(--color-muted-foreground)] tabular-nums">
                  Wts {formatGiB(audit.weightsPerGpuGiB)}
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[#a78bfa]" aria-hidden="true" />
                <span className="font-mono-data text-[var(--color-muted-foreground)] tabular-nums">
                  Graph {formatGiB(audit.cudaGraphsAndNcclGiB)}
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[#fbbf24]" aria-hidden="true" />
                <span className="font-mono-data text-[var(--color-muted-foreground)] tabular-nums">
                  Act {formatGiB(audit.activationPeakGiB)}
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-sm ${audit.deficitPerGpuGiB > 0 ? 'bg-[#ef4444]' : 'bg-[#22c55e]'}`}
                  aria-hidden="true"
                />
                <span className="font-mono-data text-[var(--color-muted-foreground)] tabular-nums">
                  {audit.deficitPerGpuGiB > 0 ? `OOM -${formatGiB(audit.deficitPerGpuGiB)}` : `KV ${formatGiB(audit.freeForKvPerGpuGiB)}`}
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[#334155]" aria-hidden="true" />
                <span className="font-mono-data text-[var(--color-muted-foreground)] tabular-nums">
                  Rsv {formatGiB(audit.safetyMarginPerGpuGiB)}
                </span>
              </div>
            </div>

            <p className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
              KV/token (full model): {formatBytesCompact(audit.kvBytesPerTokenFull)} · per rank: {formatBytesCompact(audit.kvBytesPerTokenPerRank)} · block ({inputs.blockSize} tok): {formatBytesCompact(audit.kvBlockBytesPerRank)}
            </p>
          </section>

          {/* Diagnostics */}
          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
              Diagnostics ({audit.findings.length})
            </h2>
            <ul className="space-y-2">
              {audit.findings.map((finding) => {
                const meta = severityMeta(finding.severity);
                const Icon = meta.Icon;
                return (
                  <li
                    key={finding.id}
                    className={`rounded-md border border-[var(--color-border-subtle)] border-l-4 ${meta.border} bg-[var(--color-background)] p-3`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${meta.text}`} />
                      <span className={`rounded px-1.5 py-0.5 font-mono-data text-[10px] font-semibold ${meta.badge}`}>
                        {meta.label}
                      </span>
                      <span className="text-xs font-semibold text-[var(--color-foreground)]">{finding.title}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted-foreground)]">{finding.detail}</p>
                    {finding.fixHint && (
                      <p className="mt-1 font-mono-data text-xs text-[var(--color-foreground)]">
                        Fix: {finding.fixHint}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Auto-Fix Diff Table */}
          {audit.diffRows.length > 0 && (
            <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
                  Recommended Flag Diff ({audit.diffRows.length})
                </h2>
                <button
                  type="button"
                  onClick={handleApplyFixes}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-accent)] bg-[#22c55e]/15 px-3 py-1 text-xs font-semibold text-[var(--color-accent)] ui-transition hover:bg-[#22c55e]/25"
                >
                  <Wrench aria-hidden="true" className="h-3.5 w-3.5" />
                  Apply Fixes
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[460px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border-subtle)] text-[var(--color-muted-foreground)]">
                      <th className="py-1.5 pr-3 font-medium">Flag</th>
                      <th className="py-1.5 pr-3 font-medium">Current</th>
                      <th className="py-1.5 pr-3 font-medium">Recommended</th>
                      <th className="py-1.5 font-medium">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-subtle)]">
                    {audit.diffRows.map((row) => (
                      <tr key={row.flag}>
                        <td className="py-2 pr-3 font-mono-data text-[var(--color-foreground)] whitespace-nowrap">{row.flag}</td>
                        <td className="py-2 pr-3 font-mono-data text-[var(--color-destructive-text)] whitespace-nowrap">{row.current}</td>
                        <td className="py-2 pr-3 font-mono-data text-[var(--color-accent)] whitespace-nowrap">{row.recommended}</td>
                        <td className="py-2 text-[var(--color-muted-foreground)]">{row.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Concurrency Curve (Inline SVG) */}
          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
                Max Concurrent Requests by Context Length
              </h2>
              <div className="flex flex-wrap items-center gap-3 font-mono-data text-[11px] text-[var(--color-muted-foreground)]">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#94a3b8]" aria-hidden="true" />BF16 KV</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#38bdf8]" aria-hidden="true" />FP8 KV</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#22c55e]" aria-hidden="true" />FP8 + Prefix</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                role="img"
                aria-label="Concurrency curve comparing BF16 KV cache, FP8 KV cache, and FP8 with prefix caching across context lengths"
                className="h-auto w-full min-w-[300px]"
              >
                <title>Max concurrent requests by context length</title>
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padT + innerH - t * innerH;
                  const val = Math.round(t * maxSeqPlot);
                  return (
                    <g key={t}>
                      <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#334155" strokeDasharray={t === 0 ? '' : '3 3'} />
                      <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#94a3b8" className="font-mono-data">
                        {val}
                      </text>
                    </g>
                  );
                })}
                {curve.map((pt, idx) => (
                  <text
                    key={pt.contextTokens}
                    x={xAt(idx)}
                    y={chartH - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fill="#94a3b8"
                    className="font-mono-data"
                  >
                    {pt.contextTokens >= 1024 ? `${Math.round(pt.contextTokens / 1024)}K` : pt.contextTokens}
                  </text>
                ))}
                {curve.length > 1 && (
                  <>
                    <polyline fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="4 3" points={toLine((p) => p.bf16MaxSeqs)} />
                    <polyline fill="none" stroke="#38bdf8" strokeWidth="2" points={toLine((p) => p.fp8MaxSeqs)} />
                    <polyline fill="none" stroke="#22c55e" strokeWidth="2.5" points={toLine((p) => p.prefixMaxSeqs)} />
                  </>
                )}
              </svg>
            </div>
          </section>

          {/* Hardened Export Tabs */}
          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Export format">
                {(
                  [
                    ['cli', 'Fixed CLI'],
                    ['compose', 'docker-compose'],
                    ['k8s', 'Kubernetes'],
                    ['brief', 'Markdown Brief'],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={exportTab === tab}
                    onClick={() => setExportTab(tab)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium ui-transition ${
                      exportTab === tab
                        ? 'border-[var(--color-accent)] bg-[var(--color-muted)] text-[var(--color-foreground)]'
                        : 'border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void copyText(activeExportContent, 'output')}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
                >
                  {copied === 'output' ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
                  {copied === 'output' ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  aria-label="Download JSON audit report"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
                >
                  <Download aria-hidden="true" className="h-3.5 w-3.5" />
                  JSON
                </button>
                <button
                  type="button"
                  onClick={handleShareUrl}
                  aria-label="Share configuration URL"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
                >
                  {copied === 'url' ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" /> : <Share2 aria-hidden="true" className="h-3.5 w-3.5" />}
                  {copied === 'url' ? 'Link Copied' : 'Share'}
                </button>
              </div>
            </div>

            <pre className="max-h-72 overflow-x-auto overflow-y-auto rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3 font-mono-data text-xs leading-relaxed text-[var(--color-foreground)]">
              <code>{activeExportContent}</code>
            </pre>

            <p className="text-xs text-[var(--color-muted-foreground)]">
              Next step: compare single-GPU GGUF offload in{' '}
              <a href="/tools/llm-vram-context-lab/" className="text-[var(--color-accent)] underline underline-offset-2 hover:text-[var(--color-accent-hover)]">
                Local LLM VRAM &amp; KV Cache Lab
              </a>{' '}
              or check 36-month hardware payback in{' '}
              <a href="/tools/gpu-cloud-vs-local-roi/" className="text-[var(--color-accent)] underline underline-offset-2 hover:text-[var(--color-accent-hover)]">
                GPU Cloud vs. Local Hardware ROI
              </a>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
