import { useEffect, useMemo, useState } from 'react';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { Check, Copy, Download, Share2, Zap } from 'lucide-react';
import {
  buildMarkdownBrief,
  computeGpuRoi,
  formatUsd,
  optionLabel,
  ROI_PRESETS,
  type RoiInputs,
} from './roi-engine';

const DEFAULT_INPUTS: RoiInputs = ROI_PRESETS[0].inputs;

function readInputsFromHash(): RoiInputs | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.startsWith('state=')) return null;
  try {
    const raw = decompressFromEncodedURIComponent(hash.slice('state='.length));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RoiInputs>;
    const merged: RoiInputs = { ...DEFAULT_INPUTS };
    (Object.keys(DEFAULT_INPUTS) as Array<keyof RoiInputs>).forEach((key) => {
      const val = parsed[key];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        merged[key] = val;
      }
    });
    return merged;
  } catch {
    return null;
  }
}

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
}

function NumberField({ id, label, value, step = 1, min = 0, max, onChange }: NumberFieldProps) {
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
          onChange(Number.isFinite(num) ? Math.max(min, num) : min);
        }}
        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 font-mono-data text-sm text-[var(--color-foreground)] ui-transition focus:border-[var(--color-accent)]"
      />
    </div>
  );
}

export default function GpuCloudVsLocalRoi() {
  const [inputs, setInputs] = useState<RoiInputs>(DEFAULT_INPUTS);
  const [activePreset, setActivePreset] = useState<string>(ROI_PRESETS[0].id);
  const [copied, setCopied] = useState<'none' | 'md' | 'url'>('none');

  useEffect(() => {
    const fromHash = readInputsFromHash();
    if (fromHash) {
      setInputs(fromHash);
      setActivePreset('custom');
    }
  }, []);

  const summary = useMemo(() => computeGpuRoi(inputs, 36), [inputs]);
  const markdownBrief = useMemo(() => buildMarkdownBrief(inputs, summary), [inputs, summary]);

  function updateField<K extends keyof RoiInputs>(key: K, value: number) {
    setActivePreset('custom');
    setInputs((prev) => ({ ...prev, [key]: value }));
  }

  function applyPreset(presetId: string) {
    const found = ROI_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePreset(found.id);
    setInputs({ ...found.inputs });
  }

  async function copyText(text: string, kind: 'md' | 'url') {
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
    const blob = new Blob([JSON.stringify({ inputs, summary }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gpu-cloud-vs-local-roi.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Inline SVG 36-month cumulative TCO chart
  const chartW = 640;
  const chartH = 220;
  const padL = 56;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const maxY = Math.max(
    1000,
    ...summary.series.flatMap((p) => [p.localGross, p.cloud, p.api]),
  );
  const xFor = (month: number) => padL + ((month - 1) / Math.max(1, summary.horizonMonths - 1)) * innerW;
  const yFor = (val: number) => padT + innerH - (val / maxY) * innerH;

  const toPolyline = (pick: (p: (typeof summary.series)[number]) => number) =>
    summary.series.map((p) => `${xFor(p.month).toFixed(1)},${yFor(pick(p)).toFixed(1)}`).join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const xTicks = [1, 6, 12, 18, 24, 30, 36];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {ROI_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              aria-pressed={activePreset === preset.id}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium ui-transition ${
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
          onClick={() => applyPreset('startup-rag')}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--color-on-accent)] ui-transition hover:bg-[var(--color-accent-hover)]"
        >
          <Zap aria-hidden="true" className="h-3.5 w-3.5" />
          Load Startup RAG Sample
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5 min-w-0">
          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
              Local GPU Hardware
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <NumberField id="local-capex" label="Hardware CapEx ($)" value={inputs.localHardwareCost} step={100} onChange={(v) => updateField('localHardwareCost', v)} />
              <NumberField id="active-hrs" label="Active hrs / day" value={inputs.activeHoursPerDay} step={0.5} min={0} max={24} onChange={(v) => updateField('activeHoursPerDay', Math.min(24, v))} />
              <NumberField id="load-watts" label="Load draw (W)" value={inputs.localLoadWatts} step={25} onChange={(v) => updateField('localLoadWatts', v)} />
              <NumberField id="idle-watts" label="Idle draw (W)" value={inputs.localIdleWatts} step={10} onChange={(v) => updateField('localIdleWatts', v)} />
              <NumberField id="elec-rate" label="Electricity ($/kWh)" value={inputs.electricityPerKwh} step={0.01} onChange={(v) => updateField('electricityPerKwh', v)} />
              <NumberField id="local-overhead" label="Monthly overhead ($)" value={inputs.localMonthlyOverhead} step={5} onChange={(v) => updateField('localMonthlyOverhead', v)} />
              <NumberField id="resale-pct" label="Resale @ 36m (%)" value={inputs.localResalePctAt36m} step={5} min={0} max={100} onChange={(v) => updateField('localResalePctAt36m', Math.min(100, v))} />
              <NumberField id="tok-sec" label="Avg output (tok/s)" value={inputs.avgOutputTokPerSec} step={5} onChange={(v) => updateField('avgOutputTokPerSec', v)} />
            </div>
          </section>

          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
              Cloud GPU Rental
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <NumberField id="cloud-hr" label="GPU rate ($/hr)" value={inputs.cloudHourlyRate} step={0.05} onChange={(v) => updateField('cloudHourlyRate', v)} />
              <NumberField id="cloud-storage" label="Volume storage ($/mo)" value={inputs.cloudMonthlyStorage} step={5} onChange={(v) => updateField('cloudMonthlyStorage', v)} />
            </div>
          </section>

          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
              Token API Alternative
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <NumberField id="api-in-m" label="Input (M tok / mo)" value={inputs.apiMonthlyInputTokensM} step={5} onChange={(v) => updateField('apiMonthlyInputTokensM', v)} />
              <NumberField id="api-out-m" label="Output (M tok / mo)" value={inputs.apiMonthlyOutputTokensM} step={1} onChange={(v) => updateField('apiMonthlyOutputTokensM', v)} />
              <NumberField id="api-in-price" label="Input ($ / 1M tok)" value={inputs.apiInputPricePer1M} step={0.1} onChange={(v) => updateField('apiInputPricePer1M', v)} />
              <NumberField id="api-out-price" label="Output ($ / 1M tok)" value={inputs.apiOutputPricePer1M} step={0.1} onChange={(v) => updateField('apiOutputPricePer1M', v)} />
            </div>
          </section>
        </div>

        <div data-testid="tool-output" className="space-y-4 lg:col-span-7 min-w-0">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--color-accent)] bg-[var(--color-card)] p-4">
              <p className="font-mono-data text-xs text-[var(--color-accent)]">36-Month Winner</p>
              <p className="mt-1 text-lg font-bold text-[var(--color-foreground)]">
                {optionLabel(summary.winner36m)}
              </p>
              <p className="mt-0.5 font-mono-data text-xs text-[var(--color-muted-foreground)]">
                {formatUsd(summary.tco36m[summary.winner36m])} gross TCO
              </p>
            </div>

            <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4">
              <p className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
                Local vs Cloud Break-Even
              </p>
              <p className="mt-1 font-mono-data text-lg font-bold text-[var(--color-foreground)]">
                {summary.breakEvenLocalVsCloudMonth
                  ? `Month ${summary.breakEvenLocalVsCloudMonth}`
                  : '> 36 mo'}
              </p>
              <p className="mt-0.5 font-mono-data text-xs text-[var(--color-muted-foreground)]">
                {formatUsd(summary.localMonthlyElectricity)}/mo power ({summary.localMonthlyKwh.toFixed(0)} kWh)
              </p>
            </div>

            <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4">
              <p className="font-mono-data text-xs text-[var(--color-muted-foreground)]">
                Local vs API Break-Even
              </p>
              <p className="mt-1 font-mono-data text-lg font-bold text-[var(--color-foreground)]">
                {summary.breakEvenLocalVsApiMonth
                  ? `Month ${summary.breakEvenLocalVsApiMonth}`
                  : '> 36 mo'}
              </p>
              <p className="mt-0.5 font-mono-data text-xs text-[var(--color-muted-foreground)]">
                12m winner: {optionLabel(summary.winner12m)}
              </p>
            </div>
          </div>

          <section className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
                Cumulative 36-Month TCO Curve (USD)
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted-foreground)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#22c55e]" />
                  Local (gross)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#38bdf8]" />
                  Cloud GPU
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#f59e0b]" />
                  Token API
                </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                role="img"
                aria-label="36-month cumulative total cost of ownership chart comparing Local GPU, Cloud GPU, and Token API"
                className="w-full h-auto min-w-[300px]"
              >
                {yTicks.map((ratio) => {
                  const val = maxY * ratio;
                  const y = yFor(val);
                  return (
                    <g key={ratio}>
                      <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#334155" strokeWidth="1" strokeDasharray="3 3" />
                      <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="11" fontFamily="ui-monospace, monospace">
                        {formatUsd(val)}
                      </text>
                    </g>
                  );
                })}
                {xTicks.map((month) => (
                  <text key={month} x={xFor(month)} y={chartH - 8} textAnchor="middle" fill="#94a3b8" fontSize="11" fontFamily="ui-monospace, monospace">
                    M{month}
                  </text>
                ))}
                <polyline fill="none" stroke="#38bdf8" strokeWidth="2.5" points={toPolyline((p) => p.cloud)} />
                <polyline fill="none" stroke="#f59e0b" strokeWidth="2.5" points={toPolyline((p) => p.api)} />
                <polyline fill="none" stroke="#22c55e" strokeWidth="2.5" points={toPolyline((p) => p.localGross)} />
              </svg>
            </div>
          </section>

          <section className="overflow-x-auto rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)]">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[var(--color-border-subtle)] text-xs text-[var(--color-muted-foreground)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Option</th>
                  <th className="px-4 py-2.5 font-medium text-right">Monthly OpEx</th>
                  <th className="px-4 py-2.5 font-medium text-right">12m TCO</th>
                  <th className="px-4 py-2.5 font-medium text-right">36m TCO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)] font-mono-data text-xs sm:text-sm">
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[var(--color-foreground)]">
                    Buy Local Hardware
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-muted-foreground)]">
                    {formatUsd(summary.localMonthlyOpex)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-foreground)]">
                    {formatUsd(summary.tco12m.local)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-foreground)]">
                    {formatUsd(summary.tco36m.local)}
                    <span className="block text-[11px] text-[var(--color-muted-foreground)]">
                      Net resale: {formatUsd(summary.tco36m.localNet)}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[var(--color-foreground)]">
                    Rent Cloud GPU
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-muted-foreground)]">
                    {formatUsd(summary.cloudMonthly)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-foreground)]">
                    {formatUsd(summary.tco12m.cloud)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-foreground)]">
                    {formatUsd(summary.tco36m.cloud)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[var(--color-foreground)]">
                    Token API
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-muted-foreground)]">
                    {formatUsd(summary.apiMonthly)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-foreground)]">
                    {formatUsd(summary.tco12m.api)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[var(--color-foreground)]">
                    {formatUsd(summary.tco36m.api)}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyText(markdownBrief, 'md')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
            >
              {copied === 'md' ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
              {copied === 'md' ? 'Copied Brief' : 'Copy Markdown Brief'}
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
              Export JSON
            </button>

            <button
              type="button"
              onClick={handleShareUrl}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-xs font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)]"
            >
              {copied === 'url' ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-accent)]" /> : <Share2 aria-hidden="true" className="h-3.5 w-3.5" />}
              {copied === 'url' ? 'Copied Share URL' : 'Copy Share URL'}
            </button>

            <a
              href="/tools/llm-vram-context-lab/"
              className="ml-auto text-xs font-medium text-[var(--color-accent)] underline decoration-[var(--color-border)] underline-offset-4 ui-transition hover:text-[var(--color-accent-hover)]"
            >
              Next: Check VRAM &amp; KV Cache fit &rarr;
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
