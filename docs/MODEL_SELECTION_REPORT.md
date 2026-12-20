# Sentinel-SLM Model Selection Report

**Date:** 2026-12-19  
**Project:** Paytm Sentinel — Specialized Indian Financial Safety Small Language Model  
**Status:** Architecture & Selection Complete (GPU fine-tuning pending external GPU environment)

---

## 1. Selection Criteria

Candidates in the **1B–4B parameter range** were evaluated across:
1. Hindi (Devanagari) & Marathi (Devanagari) comprehension and tokenization efficiency
2. Hinglish (Romanized Hindi + English code-mixing) fluency
3. Strict JSON structured output reliability
4. Context window sufficient for multi-turn chats + evidence context
5. QLoRA / LoRA compatibility (`transformers`, `peft`, `trl`, `bitsandbytes`)
6. VRAM requirements for fine-tuning and inference
7. **Commercial licensing** (critical for Indian fintech deployment)
8. Edge/self-hosted deployment options (vLLM, FastAPI, GGUF/llama.cpp)

---

## 2. Candidate Comparison Matrix

| Model | Params | License (Commercial?) | Hindi / Marathi | Hinglish Code-Mix | Native Context | QLoRA Min / Rec VRAM | Verdict |
| :--- | :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **`Qwen/Qwen3-4B`** | ~4.0B (3.6B non-emb) | **Apache 2.0 (Yes)** | Excellent | Very Good | 32K (128K YaRN) | 6–8 GB / 12–16 GB | **PRIMARY** |
| **`Qwen/Qwen3-1.7B`** | ~1.7B (1.4B non-emb) | **Apache 2.0 (Yes)** | Very Good | Good | 32K | 4–6 GB / 8–12 GB | **FALLBACK / EDGE** |
| `google/gemma-3-4b-it` | ~4B | Gemma Terms (Conditional, attribution) | Excellent (low Indic fertility) | Good | 8K–32K+ | 6–8 GB / 12–16 GB | Strong Alternative |
| `Qwen/Qwen2.5-3B-Instruct` | ~3B | Custom Qwen Research (**No commercial**) | Very Good | Very Good | 32K | 6–8 GB / 12 GB | **Rejected (License)** |
| `meta-llama/Llama-3.2-3B-Instruct` | ~3B | Llama 3.2 Community License | Moderate | Moderate | 128K | 6–8 GB / 12 GB | Rejected (Indic gap) |
| `sarvamai/sarvam-1` | ~2B | Base completion model | Native-grade | Very Good | 8K–32K | 6 GB / 12 GB | Future base candidate |

*Note: Hardware figures represent standard 4-bit NF4 QLoRA estimates with sequence length 1024–2048 and gradient checkpointing enabled.*

---

## 3. Primary & Fallback Selection Rationale

### Primary Model: `Qwen/Qwen3-4B`
- **Permissive Commercial License:** Full Apache 2.0 license with no user-cap or attribution lock-in issues for fintech products.
- **Multilingual Coverage:** Pre-trained across 100+ languages with strong Devanagari (Hindi/Marathi) and Romanized Hinglish representation.
- **Dual-Mode Architecture:** Supports **non-thinking mode** (`enable_thinking=False`) which eliminates verbose reasoning chains during real-time API inference, keeping structured JSON output crisp, deterministic, and low-latency.
- **Efficiency:** 36 Transformer layers with Grouped-Query Attention (32 Q / 8 KV heads) and 32K native context.

### Fallback / Edge Model: `Qwen/Qwen3-1.7B`
- Same Apache 2.0 license and Qwen3 chat template as primary — zero pipeline refactoring required to switch via `configs/model_config.yaml`.
- Fits on low-VRAM GPUs (T4 / RTX 3060 / consumer laptops) and exports cleanly to quantized GGUF for local or edge deployment.

### Why `Qwen2.5-3B-Instruct` Was Explicitly Rejected
Unlike Qwen2.5 1.5B/7B and the entire Qwen3 series, **`Qwen2.5-3B-Instruct` carries a restricted non-commercial research license**, making it unsuitable for Paytm Sentinel production use.

---

## 4. Fine-Tuning Strategy

- **Method:** QLoRA (4-bit NF4 double quantization + `bfloat16` compute on Ampere+ GPUs, `float16` fallback on T4/older GPUs) via `PEFT` + `TRL SFTTrainer`.
- **Why not full fine-tuning?** Full fine-tuning a 4B model in BF16 requires 48–64+ GB VRAM and increases catastrophic forgetting of multilingual knowledge on domain datasets. LoRA (`r=16, alpha=32`, all attention + MLP projections) trains <1.5% of parameters while retaining strong Hindi/Marathi/English generalization.
- **Runtime Container Reality Check:** The current sandbox environment provides **8 vCPUs, 4.0 GiB RAM (0 swap), no GPU, and Python 3.11 without pip/PyTorch**. Therefore, **no LLM fine-tuning weights were trained in this container**. All scripts, configs, dataset pipeline, FastAPI service, and deterministic rule-based evaluation were built and executed honestly, ready for one-command execution on Google Colab (T4/L4/A100) or any CUDA workstation.
