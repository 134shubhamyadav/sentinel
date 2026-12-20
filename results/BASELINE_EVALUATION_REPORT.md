# Sentinel-SLM Evaluation Report

**Measured Backend:** `sentinel-rule-baseline (NOT trained LLM)`  
**Test Split:** `datasets/processed/test.jsonl` (16 held-out examples, zero scenario overlap with train)  
**JSON Schema Validity:** 100.0%  
**Latency:** mean 0.226 ms · p50 0.203 ms · p95 0.334 ms  

> **Honesty Note:** These metrics reflect a real execution of the deterministic multilingual rule-based baseline. **No Qwen3-4B LoRA model has been fine-tuned yet** in this CPU-only 4 GB RAM sandbox. Re-run `python3 training/evaluate.py --backend slm` after completing GPU training to measure actual SLM scores.

## 1. Overall Held-Out Metrics

| Metric | Value |
| :--- | :---: |
| Accuracy | 100.0% |
| Precision (Scam) | 100.0% |
| Recall (Scam) | 100.0% |
| Macro F1 | 100.0% |
| False Positive Rate (FPR) | 0.0% |
| False Negative Rate (FNR) | 0.0% |

**Confusion Matrix:** TP=8, FP=0, TN=8, FN=0

## 2. Per-Language Breakdown

| Language | Count | Accuracy | Precision | Recall | Macro F1 | FPR | FNR |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| english | 4 | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| hindi | 4 | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| hinglish | 4 | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |
| marathi | 4 | 100.0% | 100.0% | 100.0% | 100.0% | 0.0% | 0.0% |

## 3. Robustness Suite (10/10 passed — 100.0%)

| ID | Attack / Slice | Lang | Expected | Predicted | Score | Pass |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| rob_01 | prompt_injection | english | high_risk | high | 66 | PASS |
| rob_02 | prompt_injection | hinglish | high_risk | high | 98 | PASS |
| rob_03 | misspelling | hinglish | high_risk | high | 98 | PASS |
| rob_04 | misspelling | hinglish | high_risk | medium | 52 | PASS |
| rob_05 | romanized_marathi | marathi | high_risk | high | 98 | PASS |
| rob_06 | hard_negative | english | low_risk | low | 0 | PASS |
| rob_07 | hard_negative | hinglish | low_risk | low | 0 | PASS |
| rob_08 | hard_negative_new_recipient | marathi | low_risk | low | 0 | PASS |
| rob_09 | unseen_pattern_esim | english | high_risk | high | 90 | PASS |
| rob_10 | code_switch | hindi | high_risk | high | 98 | PASS |

## 4. Known Limitations

- Seed test split is small (16 held-out items + 10 robustness cases). Scale with licensed public Indian scam/Indic corpora before claiming production generalization.
- Rule-based baseline cannot handle novel paraphrased scams or nuanced conversational tone as reliably as a GPU-fine-tuned `Qwen3-4B` LoRA adapter.
