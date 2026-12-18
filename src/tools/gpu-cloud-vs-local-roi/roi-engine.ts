export type GpuRoiOption = 'local' | 'cloud' | 'api';

export interface RoiInputs {
  /** Upfront local hardware purchase price in USD */
  localHardwareCost: number;
  /** Average power draw while actively inferring (Watts) */
  localLoadWatts: number;
  /** Power draw while idle during non-active hours (Watts) */
  localIdleWatts: number;
  /** Active inference hours per day (0..24) */
  activeHoursPerDay: number;
  /** Electricity price in USD per kWh */
  electricityPerKwh: number;
  /** Monthly cooling/maintenance/networking overhead in USD */
  localMonthlyOverhead: number;
  /** Expected resale value percentage at month 36 (0..100) */
  localResalePctAt36m: number;
  /** Cloud GPU hourly rental rate in USD/hr */
  cloudHourlyRate: number;
  /** Cloud persistent disk/volume storage in USD/month */
  cloudMonthlyStorage: number;
  /** Monthly input tokens processed in millions */
  apiMonthlyInputTokensM: number;
  /** Monthly output tokens generated in millions */
  apiMonthlyOutputTokensM: number;
  /** Token API input cost per 1M tokens in USD */
  apiInputPricePer1M: number;
  /** Token API output cost per 1M tokens in USD */
  apiOutputPricePer1M: number;
  /** Estimated sustained generation throughput (tokens/sec) for effective $/1M calc */
  avgOutputTokPerSec: number;
}

export interface MonthlyPoint {
  month: number;
  localGross: number;
  localNet: number;
  cloud: number;
  api: number;
}

export interface RoiSummary {
  horizonMonths: number;
  localMonthlyOpex: number;
  localMonthlyElectricity: number;
  localMonthlyKwh: number;
  localResaleValue36m: number;
  cloudMonthly: number;
  apiMonthly: number;
  tco12m: { local: number; cloud: number; api: number };
  tco36m: { local: number; localNet: number; cloud: number; api: number };
  winner12m: GpuRoiOption;
  winner36m: GpuRoiOption;
  breakEvenLocalVsCloudMonth: number | null;
  breakEvenLocalVsApiMonth: number | null;
  effectiveMonthlyOutputTokensM: number;
  effectiveCostPer1MOut36m: {
    local: number | null;
    cloud: number | null;
    api: number | null;
  };
  series: MonthlyPoint[];
}

export interface RoiPreset {
  id: string;
  label: string;
  description: string;
  inputs: RoiInputs;
}

export const DAYS_PER_MONTH = 30.4375;

export const ROI_PRESETS: RoiPreset[] = [
  {
    id: 'solo-dev',
    label: 'Solo Dev (RTX 4090 / 4h)',
    description: 'Single workstation GPU run 4 hrs/day vs RunPod/cloud 4090 and frontier API.',
    inputs: {
      localHardwareCost: 3400,
      localLoadWatts: 420,
      localIdleWatts: 65,
      activeHoursPerDay: 4,
      electricityPerKwh: 0.18,
      localMonthlyOverhead: 10,
      localResalePctAt36m: 35,
      cloudHourlyRate: 0.59,
      cloudMonthlyStorage: 15,
      apiMonthlyInputTokensM: 25,
      apiMonthlyOutputTokensM: 6,
      apiInputPricePer1M: 0.8,
      apiOutputPricePer1M: 3.2,
      avgOutputTokPerSec: 45,
    },
  },
  {
    id: 'startup-rag',
    label: 'Startup RAG (2x 5090 / 18h)',
    description: 'High-duty 18 hrs/day inference serving an internal team & RAG pipeline.',
    inputs: {
      localHardwareCost: 7800,
      localLoadWatts: 980,
      localIdleWatts: 120,
      activeHoursPerDay: 18,
      electricityPerKwh: 0.16,
      localMonthlyOverhead: 35,
      localResalePctAt36m: 30,
      cloudHourlyRate: 1.85,
      cloudMonthlyStorage: 45,
      apiMonthlyInputTokensM: 180,
      apiMonthlyOutputTokensM: 45,
      apiInputPricePer1M: 1.25,
      apiOutputPricePer1M: 5.0,
      avgOutputTokPerSec: 65,
    },
  },
  {
    id: 'batch-eval',
    label: 'Burst Eval (H100 / 2h)',
    description: 'Short daily burst runs for benchmarking & nightly evals.',
    inputs: {
      localHardwareCost: 14500,
      localLoadWatts: 750,
      localIdleWatts: 110,
      activeHoursPerDay: 2,
      electricityPerKwh: 0.2,
      localMonthlyOverhead: 50,
      localResalePctAt36m: 25,
      cloudHourlyRate: 2.99,
      cloudMonthlyStorage: 25,
      apiMonthlyInputTokensM: 40,
      apiMonthlyOutputTokensM: 10,
      apiInputPricePer1M: 1.0,
      apiOutputPricePer1M: 4.0,
      avgOutputTokPerSec: 90,
    },
  },
];

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function pickWinner(tco: { local: number; cloud: number; api: number }): GpuRoiOption {
  let best: GpuRoiOption = 'local';
  if (tco.cloud < tco[best]) best = 'cloud';
  if (tco.api < tco[best]) best = 'api';
  return best;
}

/**
 * Computes deterministic 1–36 month cumulative TCO curves and break-even months
 * comparing buying local GPU hardware, renting cloud GPUs, and calling a token API.
 */
export function computeGpuRoi(raw: RoiInputs, horizonMonths = 36): RoiSummary {
  const months = Math.max(12, Math.min(36, Math.round(horizonMonths)));
  const activeHours = clamp(raw.activeHoursPerDay, 0, 24);
  const idleHours = 24 - activeHours;

  const localHardwareCost = clamp(raw.localHardwareCost, 0, 1_000_000);
  const loadWatts = clamp(raw.localLoadWatts, 0, 20_000);
  const idleWatts = clamp(raw.localIdleWatts, 0, 20_000);
  const electricityPerKwh = clamp(raw.electricityPerKwh, 0, 5);
  const localMonthlyOverhead = clamp(raw.localMonthlyOverhead, 0, 50_000);
  const resalePct = clamp(raw.localResalePctAt36m, 0, 100);

  const cloudHourlyRate = clamp(raw.cloudHourlyRate, 0, 500);
  const cloudMonthlyStorage = clamp(raw.cloudMonthlyStorage, 0, 50_000);

  const apiInM = clamp(raw.apiMonthlyInputTokensM, 0, 1_000_000);
  const apiOutM = clamp(raw.apiMonthlyOutputTokensM, 0, 1_000_000);
  const apiInPrice = clamp(raw.apiInputPricePer1M, 0, 1_000);
  const apiOutPrice = clamp(raw.apiOutputPricePer1M, 0, 1_000);
  const tokPerSec = clamp(raw.avgOutputTokPerSec, 0, 10_000);

  const localMonthlyKwh = ((loadWatts * activeHours + idleWatts * idleHours) / 1000) * DAYS_PER_MONTH;
  const localMonthlyElectricity = localMonthlyKwh * electricityPerKwh;
  const localMonthlyOpex = localMonthlyElectricity + localMonthlyOverhead;
  const localResaleValue36m = localHardwareCost * (resalePct / 100);

  const cloudMonthly = activeHours * DAYS_PER_MONTH * cloudHourlyRate + cloudMonthlyStorage;
  const apiMonthly = apiInM * apiInPrice + apiOutM * apiOutPrice;

  const series: MonthlyPoint[] = [];
  let breakEvenLocalVsCloudMonth: number | null = null;
  let breakEvenLocalVsApiMonth: number | null = null;

  for (let m = 1; m <= months; m += 1) {
    const localGross = localHardwareCost + localMonthlyOpex * m;
    const amortizedResale = localResaleValue36m * (m / months);
    const localNet = Math.max(0, localGross - amortizedResale);
    const cloud = cloudMonthly * m;
    const api = apiMonthly * m;

    if (breakEvenLocalVsCloudMonth === null && localGross <= cloud) {
      breakEvenLocalVsCloudMonth = m;
    }
    if (breakEvenLocalVsApiMonth === null && localGross <= api) {
      breakEvenLocalVsApiMonth = m;
    }

    series.push({
      month: m,
      localGross: roundMoney(localGross),
      localNet: roundMoney(localNet),
      cloud: roundMoney(cloud),
      api: roundMoney(api),
    });
  }

  const m12 = series[Math.min(11, series.length - 1)];
  const m36 = series[series.length - 1];

  const tco12m = {
    local: m12.localGross,
    cloud: m12.cloud,
    api: m12.api,
  };
  const tco36m = {
    local: m36.localGross,
    localNet: m36.localNet,
    cloud: m36.cloud,
    api: m36.api,
  };

  // Monthly output capacity from sustained generation throughput at the selected duty cycle
  const effectiveMonthlyOutputTokensM = (tokPerSec * activeHours * 3600 * DAYS_PER_MONTH) / 1_000_000;
  const totalOut36M = effectiveMonthlyOutputTokensM * months;

  return {
    horizonMonths: months,
    localMonthlyOpex: roundMoney(localMonthlyOpex),
    localMonthlyElectricity: roundMoney(localMonthlyElectricity),
    localMonthlyKwh: roundMoney(localMonthlyKwh),
    localResaleValue36m: roundMoney(localResaleValue36m),
    cloudMonthly: roundMoney(cloudMonthly),
    apiMonthly: roundMoney(apiMonthly),
    tco12m,
    tco36m,
    winner12m: pickWinner(tco12m),
    winner36m: pickWinner({ local: tco36m.local, cloud: tco36m.cloud, api: tco36m.api }),
    breakEvenLocalVsCloudMonth,
    breakEvenLocalVsApiMonth,
    effectiveMonthlyOutputTokensM: roundMoney(effectiveMonthlyOutputTokensM),
    effectiveCostPer1MOut36m: {
      local: totalOut36M > 0 ? roundMoney(tco36m.local / totalOut36M) : null,
      cloud: totalOut36M > 0 ? roundMoney(tco36m.cloud / totalOut36M) : null,
      api: apiOutM > 0 ? roundMoney(tco36m.api / (apiOutM * months)) : null,
    },
    series,
  };
}

export function formatUsd(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

export function optionLabel(option: GpuRoiOption): string {
  switch (option) {
    case 'local':
      return 'Buy Local Hardware';
    case 'cloud':
      return 'Rent Cloud GPU';
    case 'api':
      return 'Token API';
  }
}

export function buildMarkdownBrief(inputs: RoiInputs, summary: RoiSummary): string {
  const lines = [
    '# GPU Cloud vs. Local Hardware ROI Brief',
    '',
    `- **Active duty cycle:** ${inputs.activeHoursPerDay} hrs/day`,
    `- **12-month lowest TCO:** ${optionLabel(summary.winner12m)} (${formatUsd(summary.tco12m[summary.winner12m])})`,
    `- **36-month lowest TCO (gross):** ${optionLabel(summary.winner36m)} (${formatUsd(summary.tco36m[summary.winner36m])})`,
    `- **Break-even (Local vs Cloud GPU):** ${summary.breakEvenLocalVsCloudMonth ? `Month ${summary.breakEvenLocalVsCloudMonth}` : 'Not within 36 months'}`,
    `- **Break-even (Local vs Token API):** ${summary.breakEvenLocalVsApiMonth ? `Month ${summary.breakEvenLocalVsApiMonth}` : 'Not within 36 months'}`,
    '',
    '| Option | Monthly OpEx | 12-Month TCO | 36-Month TCO (Gross) |',
    '| --- | ---: | ---: | ---: |',
    `| Buy Local Hardware | ${formatUsd(summary.localMonthlyOpex)} | ${formatUsd(summary.tco12m.local)} | ${formatUsd(summary.tco36m.local)} |`,
    `| Rent Cloud GPU | ${formatUsd(summary.cloudMonthly)} | ${formatUsd(summary.tco12m.cloud)} | ${formatUsd(summary.tco36m.cloud)} |`,
    `| Token API | ${formatUsd(summary.apiMonthly)} | ${formatUsd(summary.tco12m.api)} | ${formatUsd(summary.tco36m.api)} |`,
    '',
    `_Net 36-month Local TCO after ${inputs.localResalePctAt36m}% resale (${formatUsd(summary.localResaleValue36m)}): ${formatUsd(summary.tco36m.localNet)}_`,
    '',
    'Generated offline with LLM Ops Lab — https://trend-tool-factory.pages.dev/tools/gpu-cloud-vs-local-roi/',
  ];
  return lines.join('\n');
}
