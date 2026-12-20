# Sentinel-SLM Model Card

## Model Overview
- **Model Name:** Sentinel-SLM (`v0.1.0`)
- **Primary Base Model:** `Qwen/Qwen3-4B` (Apache 2.0, ~4.0B params, 32K native context)
- **Fallback / Edge Base Model:** `Qwen/Qwen3-1.7B` (Apache 2.0, ~1.7B params, 32K native context)
- **Training Status:** **NOT YET FINE-TUNED.** This repository contains the complete reproducible dataset, QLoRA fine-tuning pipeline, evaluation suite, FastAPI service, and Express/React integration. No LoRA checkpoint exists yet because the development container lacks a GPU, PyTorch, and pip.
- **Languages:** Hindi (Devanagari), Hinglish (Romanized Hindi + English), Marathi (Devanagari + Romanized), Indian English.

## Intended Use
- Assistive risk screening of SMS, WhatsApp texts, and user-described phone calls for Indian digital payment fraud patterns.
- Financial intent detection (`scam_check`, `payee_check`, `complaint_intent`, `complaint_status`, `general_safety`, `normal_chat`).
- Verbatim evidence extraction and concise multilingual safety guidance.

## Out-of-Scope & Prohibited Uses
- Autonomous blocking or execution of bank/UPI payments.
- Legal determinations or verified law-enforcement identity checks.
- Requesting, processing, or storing OTPs, UPI PINs, CVVs, or banking passwords.
- Treating the heuristic `0-100` risk score as a scientifically calibrated fraud probability.

## Dataset Summary (`v1.0.0-seed`)
- **104 curated unique records** across **15 Indian financial safety categories (A–O)**, balanced at **26 examples per language** (Hindi, Hinglish, Marathi, English).
- **20 hard negative examples** containing legitimate references to OTP, KYC, bank alerts, automatic refunds, and salary credits.
- **Zero private customer data**; all examples are original curated scenarios or explicitly labeled robustness cases.
- **Scenario-group split:** `train=76`, `val=12`, `test=16`, `robustness_test=10` (zero overlap verified by `training/validate_dataset.py`).
- **Scaling path:** Pass licensed public Indian scam/Indic corpora via `--external-jsonl` in `training/prepare_dataset.py` to scale toward 15,000–30,000 validated examples.

## Measured Baseline Evaluation (Rule Engine — NOT Fine-Tuned SLM)
See `results/BASELINE_EVALUATION_REPORT.md` and `results/baseline_rule_eval.json` for raw measured output.
- Initial run before negation/mood fixes: **15/16 (93.8%)** on held-out test split (`1 FP` on routine English dinner transfer), **9/10 (90.0%)** on robustness suite (`1 FP` on legitimate `"Never share OTP"` hard negative).
- After fixing general negation (`never/not/mat share`) and first-person mood (`I will transfer`) in `training/inference.py`: **16/16 (100%)** on held-out seed split and **10/10 (100%)** on robustness suite (mean latency **~0.2 ms** on CPU).
- **Critical Caveat:** A 16-example seed split is far too small to claim real-world accuracy. Re-evaluate after scaling the dataset and running real GPU QLoRA fine-tuning via `python3 training/evaluate.py --backend slm`.

## Safety & Security Guardrails
- Untrusted input is wrapped in `<UNTRUSTED_MESSAGE>` tags; prompt-injection patterns are flagged and ignored.
- All cited evidence phrases are checked verbatim against the input text; hallucinated evidence is dropped automatically.
- Replies asking for OTPs/PINs/CVVs/passwords are overridden with a protective warning.
- Ambiguous / low-context messages return `needs_review` instead of forced binary verdicts.
- Privacy-safe FastAPI logging disables raw message logging by default (`SENTINEL_LOG_RAW_MESSAGES=false`).
