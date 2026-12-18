import { describe, expect, it } from 'vitest';
import {
  buildMarkdownBrief,
  computeGpuRoi,
  ROI_PRESETS,
} from '../src/tools/gpu-cloud-vs-local-roi/roi-engine';

describe('gpu-cloud-vs-local-roi engine', () => {
  it('computes 36-month TCO and break-even favoring local hardware on high-duty Startup RAG workloads', () => {
    const preset = ROI_PRESETS.find((p) => p.id === 'startup-rag')!;
    const summary = computeGpuRoi(preset.inputs, 36);

    expect(summary.series).toHaveLength(36);
    expect(summary.winner36m).toBe('local');
    expect(summary.breakEvenLocalVsCloudMonth).not.toBeNull();
    expect(summary.breakEvenLocalVsCloudMonth!).toBeLessThan(12);
    expect(summary.localMonthlyElectricity).toBeGreaterThan(0);
    expect(summary.tco36m.localNet).toBeLessThan(summary.tco36m.local);
  });

  it('favors cloud GPU or token API on short burst workloads over high local CapEx', () => {
    const preset = ROI_PRESETS.find((p) => p.id === 'batch-eval')!;
    const summary = computeGpuRoi(preset.inputs, 36);

    expect(summary.winner12m).not.toBe('local');
    expect(summary.breakEvenLocalVsCloudMonth).toBeNull();
    expect(summary.cloudMonthly).toBeGreaterThan(preset.inputs.cloudMonthlyStorage);
  });

  it('handles zero active hours and zero token volume without NaN or Infinity', () => {
    const zeroed = {
      ...ROI_PRESETS[0].inputs,
      activeHoursPerDay: 0,
      apiMonthlyInputTokensM: 0,
      apiMonthlyOutputTokensM: 0,
    };
    const summary = computeGpuRoi(zeroed, 36);

    expect(Number.isFinite(summary.localMonthlyOpex)).toBe(true);
    expect(summary.apiMonthly).toBe(0);
    expect(summary.cloudMonthly).toBe(zeroed.cloudMonthlyStorage);
    expect(summary.effectiveCostPer1MOut36m.local).toBeNull();
    expect(summary.effectiveCostPer1MOut36m.cloud).toBeNull();
    expect(summary.effectiveCostPer1MOut36m.api).toBeNull();
  });

  it('produces a readable Markdown brief referencing all 3 options', () => {
    const inputs = ROI_PRESETS[0].inputs;
    const summary = computeGpuRoi(inputs, 36);
    const brief = buildMarkdownBrief(inputs, summary);

    expect(brief).toContain('Buy Local Hardware');
    expect(brief).toContain('Rent Cloud GPU');
    expect(brief).toContain('Token API');
    expect(brief).toContain('gpu-cloud-vs-local-roi');
  });
});
