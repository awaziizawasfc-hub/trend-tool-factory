import { describe, expect, it } from 'vitest';
import {
  auditVllmConfig,
  parseVllmCommand,
  VLLM_PRESETS,
} from './vllm-engine';

describe('vllm-config-auditor engine', () => {
  it('parses multiline vllm serve commands with env vars and flags', () => {
    const cmd = `HF_HUB_OFFLINE=1 vllm serve meta-llama/Llama-3.3-70B-Instruct-AWQ \\
      --tensor-parallel-size 2 \\
      --quantization awq \\
      --kv-cache-dtype=fp8 \\
      --gpu-memory-utilization 0.92 \\
      --max-model-len 32768 \\
      --max-num-seqs 128 \\
      --enable-prefix-caching \\
      --port 8080`;
    const parsed = parseVllmCommand(cmd);
    expect(parsed.ok).toBe(true);
    expect(parsed.matchedModelId).toBe('llama-3.3-70b');
    expect(parsed.inputs.offlineMode).toBe(true);
    expect(parsed.inputs.tensorParallelSize).toBe(2);
    expect(parsed.inputs.quantization).toBe('awq');
    expect(parsed.inputs.kvCacheDtype).toBe('fp8');
    expect(parsed.inputs.gpuMemoryUtilization).toBe(0.92);
    expect(parsed.inputs.maxModelLen).toBe(32768);
    expect(parsed.inputs.maxNumSeqs).toBe(128);
    expect(parsed.inputs.enablePrefixCaching).toBe(true);
    expect(parsed.inputs.port).toBe(8080);
  });

  it('rejects empty commands gracefully', () => {
    const parsed = parseVllmCommand('   ');
    expect(parsed.ok).toBe(false);
    expect(parsed.parsedFlags).toHaveLength(0);
  });

  it('computes exact KV bytes per token for Llama 3.1 8B BF16', () => {
    const preset = VLLM_PRESETS.find((p) => p.id === 'agent-l40s')!;
    const res = auditVllmConfig({ ...preset.inputs, kvCacheDtype: 'auto' });
    // 2 * 32 layers * 8 kvHeads * 128 headDim * 2 bytes = 131,072 bytes (128 KiB)
    expect(res.kvBytesPerTokenFull).toBe(131072);
    expect(res.kvBlockBytesPerRank).toBe(131072 * 16);
    expect(res.status).toBe('pass');
  });

  it('reproduces max_model_len > KV capacity and max_num_seqs oversubscription on Qwen 2.5 14B / A6000', () => {
    const preset = VLLM_PRESETS.find((p) => p.id === 'kv-valueerror-14b')!;
    const res = auditVllmConfig(preset.inputs);
    expect(res.status).toBe('fail');
    expect(res.maxModelLenFits).toBe(false);
    expect(res.findings.some((f) => f.id === 'max-model-len-exceeds-kv')).toBe(true);
    expect(res.findings.some((f) => f.id === 'max-num-seqs-preemption')).toBe(true);
    expect(res.recommendedInputs.maxModelLen).toBeLessThan(preset.inputs.maxModelLen);
    expect(res.recommendedInputs.maxNumSeqs).toBeLessThan(preset.inputs.maxNumSeqs);
    expect(res.recommendedInputs.enablePrefixCaching).toBe(true);
    expect(res.diffRows.length).toBeGreaterThanOrEqual(3);
    expect(res.fixedCliCommand).toContain('--max-model-len');
    expect(res.dockerComposeYaml).toContain('services:');
  });

  it('detects weight OOM on 32B BF16 across 2x RTX 4090 and recommends AWQ', () => {
    const preset = VLLM_PRESETS.find((p) => p.id === 'oom-32b-4090')!;
    const res = auditVllmConfig(preset.inputs);
    expect(res.status).toBe('fail');
    expect(res.deficitPerGpuGiB).toBeGreaterThan(0);
    expect(res.findings.some((f) => f.id === 'oom-weights')).toBe(true);
    expect(res.recommendedInputs.quantization).toBe('awq');
    expect(res.findings.some((f) => f.id === 'gpu-util-high')).toBe(true);
  });

  it('catches TP divisibility crash and KV head replication', () => {
    const preset = VLLM_PRESETS.find((p) => p.id === 'agent-l40s')!;
    const badTp = auditVllmConfig({ ...preset.inputs, tensorParallelSize: 3 });
    expect(badTp.findings.some((f) => f.id === 'tp-qhead-mismatch')).toBe(true);
    expect(badTp.status).toBe('fail');

    const replicated = auditVllmConfig({ ...preset.inputs, tensorParallelSize: 16 });
    expect(replicated.kvHeadsReplicated).toBe(true);
    expect(replicated.findings.some((f) => f.id === 'kv-head-replication')).toBe(true);
  });

  it('halves KV bytes per token with fp8 KV cache and increases concurrency with prefix caching', () => {
    const preset = VLLM_PRESETS.find((p) => p.id === 'agent-l40s')!;
    const bf16 = auditVllmConfig({ ...preset.inputs, kvCacheDtype: 'auto', enablePrefixCaching: false });
    const fp8 = auditVllmConfig({ ...preset.inputs, kvCacheDtype: 'fp8', enablePrefixCaching: false });
    const fp8Prefix = auditVllmConfig({ ...preset.inputs, kvCacheDtype: 'fp8', enablePrefixCaching: true });
    expect(fp8.kvBytesPerTokenFull).toBe(bf16.kvBytesPerTokenFull / 2);
    expect(fp8.totalKvTokenCapacity).toBeGreaterThan(bf16.totalKvTokenCapacity * 1.9);
    expect(fp8Prefix.maxSeqsWithPrefixAtAvg).toBeGreaterThan(fp8.maxSeqsWithPrefixAtAvg);
  });

  it('generates healthy prod 70B AWQ 2xH100 config', () => {
    const preset = VLLM_PRESETS.find((p) => p.id === 'prod-70b-h100')!;
    const res = auditVllmConfig(preset.inputs);
    expect(res.status).toBe('pass');
    expect(res.maxModelLenFits).toBe(true);
    expect(res.totalGpus).toBe(2);
    expect(res.k8sArgsYaml).toContain('nvidia.com/gpu: "2"');
  });
});
