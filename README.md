# Local LLM Coding Benchmark (8 GB VRAM + 32 GB RAM)

![Local LLM Coding Benchmark Summary](report/linkedin-benchmark-card.png)

Reproducible end-to-end **agentic coding evaluation** for running open-source 35B MoE LLMs (`Qwen4-35B-A3B` variants) **100% locally and offline** on consumer hardware (**NVIDIA RTX 3060 Ti 8 GB + 32 GB RAM**).

Instead of measuring synthetic `tok/s` on a single prompt, every model and inference engine is evaluated through **OpenCode (`opencode run --auto`)** across **4 sequential software engineering scenarios** on a zero-dependency TypeScript project ([sandbox/](sandbox/)) with zero human intervention.

---

## Hardware & Environment

- **GPU:** NVIDIA GeForce RTX 3060 Ti **8 GB VRAM** (`sm_86`, CUDA 13.3, Driver 595.x)
- **CPU:** Intel Core i7-14700K
- **RAM:** 32 GB system memory
- **Storage:** NVMe SSD (Linux x86-64)
- **Agent Harness:** OpenCode CLI (`--auto --standalone`) + Node 24 native TypeScript (`node --test`)

---

## Evaluation Scenarios (`S1–S4`)

All runs start from the exact same baseline commit of [sandbox/](sandbox/) (`expense-ledger-sandbox`, 4 baseline unit tests):

| ID | Task | Verification Criteria |
|---|---|---|
| **S1** | **Codebase Exploration (Read-Only)** | Explain HTTP-to-storage flow & identify 2–3 real bugs with file + line numbers; `git status` must stay clean. |
| **S2** | **Bug Fixing + Unit Tests** | Fix two seeded bugs (inclusive date filter off-by-one + division-by-zero when budget is `0`) and add passing unit tests. |
| **S3** | **Feature + E2E HTTP Test** | Add `GET /report/:month?format=markdown\|csv&anomalies=true&currency=IDR` wired to `generateDetailedReport` + E2E HTTP tests. |
| **S4** | **Refactoring Monolithic Module** | Modularize `src/report.ts` while preserving 100% test compatibility and output parity. |

---

## Results Summary

### 1. Engine Comparison (Same Model Weights on RTX 3060 Ti 8 GB + 32 GB RAM)

| Engine | Model Variant | Context | Pass | Decode Avg | Prefill Avg | Draft Acc | Total Wall (`S1–S4`) | VRAM |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **PolyStrata** | `GSQ-RCO Q3_K` + `ngram-Q8_0` | **512K** (+Vision) | **4/4** (13 test) | **107.8 tok/s** *(S4: 110.8)* | **1,101 tok/s** | **79.5%** (MTP) | `7m 37s` *(39.1K tok)* | `6.8 GiB` |
| **PolyStrata** | `GSQ-RCO Q3_K` + `ngram-Q4_0` | **512K** (+Vision) | **4/4** (14 test) | **104.7 tok/s** | **1,101 tok/s** | 78.3% (MTP) | **`5m 50s`** *(28.4K tok)* | `6.8 GiB` |
| **PolyStrata** | `SC117 Abliterated UD-IQ4_XS` | **512K** (+Vision) | **4/4** (17 test) | **87.8 tok/s** | 948 tok/s | **82.4%** (MTP) | `7m 08s` *(29.8K tok)* | `~7.0 GiB` |
| **Betelgeuse `0.10.0`** | `GSQ-RCO Q3_K` + `Sagittarius-A` | 64K | **4/4** (15 test) | 66.8 tok/s *(S4: 72.7)* | 796 tok/s | 56.9% (DFlash2) | `16m 40s` *(57.4K tok)* | `7.7 GiB` |
| **Betelgeuse `0.10.0`** | `SC117 UD-IQ4_XS` + `Sagittarius-A` | 64K | **4/4** (16 test) | 54.3 tok/s | 707 tok/s | 56.8% (DFlash2) | `13m 12s` *(35.7K tok)* | `7.5 GiB` |
| **llama.cpp** *(tuned)* | `Qwen4-35B-A3B` | 131K | — *(ref)* | ~48.1 tok/s | — | — | — | `~7.5 GiB` |

### 2. Model Variants on PolyStrata (512K BasinKV + Vision)

| Model Variant | Quant | Pass | Final Tests | Decode Avg | MTP Acc | Total Wall (`S1–S4`) | Raw JSON |
|---|---|---:|---:|---:|---:|---:|---|
| **ISTA-DASLab GSQ-RCO** *(+ `ngram-Q8_0`)* | `Q3_K` (3.5 bpw) | **4/4** | 13/13 | **107.8 tok/s** | 79.5% | `7m 37s` | [gsq_q3k_pleq8.json](results/opencode-bench-gsq_q3k_pleq8.json) |
| **ISTA-DASLab GSQ-RCO** *(+ `ngram-Q4_0`)* | `Q3_K` (3.5 bpw) | **4/4** | 14/14 | **104.7 tok/s** | 78.3% | **`5m 50s`** | [gsq_q3k.json](results/opencode-bench-gsq_q3k.json) |
| **Qwen4 Base** | `UD-IQ4_XS` | **4/4** | 12/12 | 92.2 tok/s | 80.7% | `6m 33s` | [qwen4base.json](results/opencode-bench-qwen4base.json) |
| **Swift-Qwen4** | `IQ4_XS` | **4/4** | 12/12 | 91.9 tok/s | **84.6%** | `7m 11s` | [swiftqwen4.json](results/opencode-bench-swiftqwen4.json) |
| **SC117 Abliterated** | `UD-IQ4_XS` | **4/4** | **17/17** | 87.8 tok/s | 82.4% | `7m 08s` | [sc117.json](results/opencode-bench-sc117.json) |
| **ThinkingCap** | `IQ4_XS` | **4/4** | 12/12 | 83.8 tok/s | 78.8% | `6m 53s` | [thinkingcap.json](results/opencode-bench-thinkingcap.json) |

---

## Key Practical Findings

1. **MoE vs. Dense on 8 GB VRAM:** A 35B MoE model (3B active parameters per token) reaches **87–108 tok/s** on `8 GB VRAM + 32 GB RAM` because only hot experts and dense layers reside in VRAM while cold experts stream from RAM. By contrast, a 27B dense model tested earlier (`LoyalAI/loyal-6gb`, ternary) stalled at ~18 tok/s and timed out on `S2–S4`.
2. **Engine Selection Matters More Than Quant Alone:** On the exact same `GSQ-RCO Q3_K` weights, **PolyStrata** (`107.8 tok/s`, 512K context) ran **1.61× faster** than **Betelgeuse `0.10.0`** (`66.8 tok/s`, 64K context) and **2.2× faster** than tuned `llama.cpp` (`~48.1 tok/s`) on an 8 GB card. Betelgeuse is tuned primarily for 12 GB GPUs where 15 routed-expert layers can stay permanently in VRAM.
3. **SSD-Mapped `ngram-Q8_0` Upgrade Is Free in VRAM/RAM:** Upgrading Qwen4's shared PLE/n-gram shard from `Q4_0` (11 GB) to `Q8_0` (21.8 GB) added **0 MiB VRAM** and **0 GiB pinned RAM** (direct SSD lookup), while lifting decode speed slightly (`104.7 → 107.8 tok/s`) via higher MTP draft acceptance (`78.3% → 79.5%`).
4. **Storage Deduplication & Offline Privacy:** Because shard 2 (`00002-of-00002.gguf`) and `mmproj-BF16.gguf` are identical across Qwen4-35B-A3B variants, symlinking them into a shared directory cuts multi-model disk usage by ~35%+. Combined with `OFFLINE_MODE=true` and disabled telemetry, the entire coding stack runs air-gapped.

---

## Repository Structure

```text
local-llm-coding-bench/
├── README.md                  # Overview, methodology & full results
├── scripts/
│   └── run_opencode_bench.py  # Automated 4-scenario OpenCode benchmark runner
├── sandbox/                   # Zero-dependency TypeScript target project (Node 24)
│   ├── src/
│   └── tests/
├── results/                   # Raw JSON benchmark outputs (8 runs)
└── report/
    └── index.html             # Standalone visual HTML benchmark report
```

---

## Reproducing a Run

1. Start your local OpenAI-compatible inference server (e.g., PolyStrata or Betelgeuse) and configure it in `~/.config/opencode/opencode.json`.
2. Run the automated harness from the repo root:
   ```bash
   python3 scripts/run_opencode_bench.py <run_tag> <provider/model_id> <server_log_path>
   ```
3. Results are saved incrementally to `results/opencode-bench-<run_tag>.json`.

## License

[MIT](LICENSE)
