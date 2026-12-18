import { describe, expect, it } from 'vitest';
import {
  HARDWARE_PRESETS,
  INITIAL_SCENARIO,
  MODEL_PRESETS,
  SAMPLE_CONFIG_JSON,
} from './samples';
import {
  buildContextCurve,
  buildQuantComparison,
  buildRuntimeCommands,
  computeKvCacheBytes,
  estimateLlmMemory,
  parseHuggingFaceConfigJson,
} from './vram-engine';

describe('llm-vram-context-lab engine', () => {
  it('computes exact GQA KV cache savings across F16, Q8_0, and Q4_0', () => {
    const llama8b = MODEL_PRESETS.find((m) => m.id === 'llama-3.1-8b')!;
    const f16 = computeKvCacheBytes(llama8b, 32768, 'f16', 1);
    const q8 = computeKvCacheBytes(llama8b, 32768, 'q8_0', 1);
    const q4 = computeKvCacheBytes(llama8b, 32768, 'q4_0', 1);

    // Llama 3.1 8B: 32 layers * 2 * 8 KV heads * 128 head_dim * 32768 tokens * 2B = 4 GiB exactly
    expect(f16.bytes).toBe(4 * 1024 ** 3);
    expect(q8.bytes).toBeLessThan(f16.bytes * 0.55);
    expect(q4.bytes).toBeLessThan(f16.bytes * 0.3);
  });

  it('caps sliding-window layers in hybrid attention models like Gemma 3 27B', () => {
    const gemma27b = MODEL_PRESETS.find((m) => m.id === 'gemma-3-27b')!;
    const naiveDenseEquivalent = { ...gemma27b, family: 'dense-gqa' as const };

    const hybridKv = computeKvCacheBytes(gemma27b, 131072, 'f16', 1);
    const naiveKv = computeKvCacheBytes(naiveDenseEquivalent, 131072, 'f16', 1);

    expect(hybridKv.bytes).toBeLessThan(naiveKv.bytes * 0.25);
  });

  it('models DeepSeek MLA compressed latent cache and active-param speed for MoE', () => {
    const deepseek = MODEL_PRESETS.find((m) => m.id === 'deepseek-r1-671b')!;
    const m192 = HARDWARE_PRESETS.find((h) => h.id === 'mac-ultra-192g')!;

    const mlaKv = computeKvCacheBytes(deepseek, 32768, 'f16', 1);
    // 61 layers * (512 + 64) * 32768 * 2B ~= 2.14 GiB
    expect(mlaKv.bytes / 1024 ** 3).toBeCloseTo(2.14, 1);

    const est = estimateLlmMemory({
      model: deepseek,
      hardware: m192,
      weightQuant: 'IQ2_XXS',
      kvQuant: 'f16',
      contextLength: 32768,
      parallelSlots: 1,
      flashAttention: true,
    });
    expect(est.status).toBe('fits-unified');
    // Active 37B/671B gives high tok/s even on unified memory
    expect(est.estimatedTokPerSec).toBeGreaterThan(35);
  });

  it('detects partial GPU offload and memory spillover when VRAM is exceeded', () => {
    const llama8b = MODEL_PRESETS.find((m) => m.id === INITIAL_SCENARIO.modelId)!;
    const rtx4060 = HARDWARE_PRESETS.find((h) => h.id === INITIAL_SCENARIO.hardwareId)!;

    const overflowF16 = estimateLlmMemory({
      model: llama8b,
      hardware: rtx4060,
      weightQuant: 'Q4_K_M',
      kvQuant: 'f16',
      contextLength: 32768,
      parallelSlots: 1,
      flashAttention: true,
    });
    expect(overflowF16.status).toBe('partial-offload');
    expect(overflowF16.gpuLayers).toBeLessThan(llama8b.numLayers);
    expect(overflowF16.ramSpilloverGiB).toBeGreaterThan(0);

    const fitsQ8 = estimateLlmMemory({
      model: llama8b,
      hardware: rtx4060,
      weightQuant: 'Q4_K_M',
      kvQuant: 'q8_0',
      contextLength: 32768,
      parallelSlots: 1,
      flashAttention: true,
    });
    expect(fitsQ8.status).toBe('fits-vram');
    expect(fitsQ8.gpuLayers).toBe(llama8b.numLayers);
    expect(fitsQ8.kvSavingsPercent).toBeGreaterThanOrEqual(45);
  });

  it('parses HuggingFace config.json offline including MoE and nested text_config', () => {
    const moeParsed = parseHuggingFaceConfigJson(SAMPLE_CONFIG_JSON);
    expect(moeParsed.ok).toBe(true);
    if (moeParsed.ok) {
      expect(moeParsed.spec.family).toBe('moe');
      expect(moeParsed.spec.numLayers).toBe(48);
      expect(moeParsed.spec.totalParamsB).toBeGreaterThan(20);
      expect(moeParsed.spec.activeParamsB).toBeLessThan(10);
    }

    const nestedHybrid = parseHuggingFaceConfigJson(
      JSON.stringify({
        text_config: {
          model_type: 'gemma3_text',
          num_hidden_layers: 62,
          num_attention_heads: 32,
          num_key_value_heads: 16,
          head_dim: 128,
          hidden_size: 5376,
          sliding_window: 1024,
          layer_types: Array.from({ length: 62 }, (_, idx) =>
            (idx + 1) % 6 === 0 ? 'full_attention' : 'sliding_attention',
          ),
        },
      }),
    );
    expect(nestedHybrid.ok).toBe(true);
    if (nestedHybrid.ok) {
      expect(nestedHybrid.spec.family).toBe('hybrid-swa');
      expect(nestedHybrid.spec.slidingAttentionLayers).toBe(52);
    }

    expect(parseHuggingFaceConfigJson('{bad json').ok).toBe(false);
    expect(parseHuggingFaceConfigJson('{}').ok).toBe(false);
  });

  it('builds consistent quantization matrices, context curves, and runner flags', () => {
    const qwen32 = MODEL_PRESETS.find((m) => m.id === 'qwen-2.5-coder-32b')!;
    const rtx3090 = HARDWARE_PRESETS.find((h) => h.id === 'rtx-3090-24g')!;
    const opts = {
      model: qwen32,
      hardware: rtx3090,
      weightQuant: 'Q4_K_M' as const,
      kvQuant: 'q8_0' as const,
      contextLength: 65536,
      parallelSlots: 2,
      flashAttention: true,
    };

    const est = estimateLlmMemory(opts);
    const matrix = buildQuantComparison(opts);
    const curve = buildContextCurve(opts);
    const cmds = buildRuntimeCommands(opts, est);

    expect(matrix).toHaveLength(9);
    expect(curve).toHaveLength(7);
    expect(curve[6].f16TotalGiB).toBeGreaterThan(curve[6].q8TotalGiB);
    expect(curve[6].q8TotalGiB).toBeGreaterThan(curve[6].q4TotalGiB);
    expect(cmds.llamaCpp).toContain('-ctk q8_0');
    expect(cmds.llamaCpp).toContain('-np 2');
    expect(cmds.ollamaEnv).toContain('OLLAMA_KV_CACHE_TYPE=q8_0');
  });
});
