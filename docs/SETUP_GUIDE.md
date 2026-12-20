# Sentinel-SLM Reproducible Setup, Training & Deployment Guide

This guide covers exact commands to run dataset preparation, GPU QLoRA fine-tuning, evaluation, FastAPI serving, and Paytm Sentinel app integration.

---

## 1. Environment Requirements

| Task | Hardware | Notes |
| :--- | :--- | :--- |
| Dataset prep & rule baseline eval | Any CPU (Python 3.11+) | Zero external dependencies |
| QLoRA fine-tuning (`Qwen/Qwen3-1.7B`) | GPU 6–8 GB VRAM (e.g., RTX 3060 / T4) | Auto-selected when VRAM < 10 GB |
| QLoRA fine-tuning (`Qwen/Qwen3-4B`) | GPU 12–16+ GB VRAM (e.g., L4 / A100 / RTX 4080) | Primary recommended target |

---

## 2. Dataset Preparation & Validation (Works Right Now on CPU)

```bash
# Generate normalized, deduplicated, group-split JSONL files
python3 training/prepare_dataset.py

# Optional: merge a licensed public Indian scam/Indic JSONL dataset
# python3 training/prepare_dataset.py --external-jsonl path/to/licensed_data.jsonl

# Run strict schema, evidence grounding, and leakage checks
python3 training/validate_dataset.py

# Run baseline deterministic rule evaluator (saves JSON + Markdown report)
python3 training/evaluate.py --backend rules
```

---

## 3. GPU Training (Google Colab / Local CUDA Workstation)

```bash
# Install ML & serving dependencies
pip install -r deployment/requirements.txt

# Verify SFT formatting without loading weights
python3 training/train.py --dry-run

# Run full QLoRA fine-tuning (auto-detects bf16/fp16 and VRAM)
python3 training/train.py \
  --model-config configs/model_config.yaml \
  --training-config configs/training_config.yaml

# Low-VRAM fallback (explicitly train Qwen3-1.7B)
python3 training/train.py --base-model Qwen/Qwen3-1.7B
```

After training completes honestly, the adapter and `run_manifest.json` are saved to:
- `checkpoints/sentinel-slm-lora/best/`
- `checkpoints/sentinel-slm-lora/run_manifest.json`

---

## 4. Evaluate the Trained SLM Adapter

```bash
python3 training/evaluate.py \
  --backend slm \
  --base-model Qwen/Qwen3-4B \
  --adapter-path checkpoints/sentinel-slm-lora/best \
  --out-json results/slm_eval.json \
  --out-md results/SLM_EVALUATION_REPORT.md
```

---

## 5. Optional: Merge LoRA Adapter & Export GGUF

```bash
python3 training/export_model.py \
  --base-model Qwen/Qwen3-4B \
  --adapter-path checkpoints/sentinel-slm-lora/best \
  --output-dir checkpoints/sentinel-slm-merged
```

---

## 6. Run the FastAPI Inference Service

```bash
# Local Python run
SENTINEL_SLM_API_KEY="your-strong-random-token" \
uvicorn deployment.app:app --host 0.0.0.0 --port 8000

# Or via Docker Compose
SENTINEL_SLM_API_KEY="your-strong-random-token" \
docker compose -f deployment/docker-compose.yml up --build
```

Privacy & security defaults:
- `SENTINEL_LOG_RAW_MESSAGES=false` (raw messages are never logged)
- `SENTINEL_ENABLE_DOCS=false` (OpenAPI UI disabled unless opted in)
- Rate limit: 60 req/min per IP (`SENTINEL_RATE_LIMIT_PER_MIN`)

---

## 7. Connect Paytm Sentinel Express App

Add these variables to your local `.env` (see `.env.example`):

```env
SENTINEL_SLM_URL=http://127.0.0.1:8000
SENTINEL_SLM_API_KEY=your-strong-random-token
```

Restart the web app. The Express backend automatically cascades:
1. **`SENTINEL_SLM_URL`** (`sentinel-slm` when a trained LoRA adapter is loaded, or `slm-service-rules` if serving the rule baseline)
2. **`GROQ_API_KEY`** (`groq-free`, default `openai/gpt-oss-20b` — free tier primary)
3. **`OPENROUTER_API_KEY`** (`openrouter-free`, default `openrouter/free` — free auto-router fallback)
4. **Optional `OPENAI_API_KEY` / `GEMINI_API_KEY`** (`openai-fallback` / `gemini-fallback`)
5. **Built-in multilingual rule engine** (`rule-based-fallback`)

Check `/api/health`, `/api/ai/health?probe=1`, or **Settings → Data & Privacy** to verify the exact active engine honestly.
