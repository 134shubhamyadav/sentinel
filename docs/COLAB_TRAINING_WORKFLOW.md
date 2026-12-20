# Sentinel-SLM Google Colab Training Workflow

> **Honest Status:** **NO trained checkpoint exists yet.** The repository contains a verified QLoRA training pipeline, seed dataset (`104` curated examples across English, Hindi, Hinglish, and Marathi), validation script, baseline rule evaluator, and FastAPI inference wrapper — all tested on CPU. Actual GPU fine-tuning must be run on a CUDA runtime (e.g., Google Colab T4 15 GB or L4 24 GB).

## Hardware Requirements
- **Google Colab Free T4 (15 GB VRAM):** Auto-selects `Qwen/Qwen3-4B` with 4-bit NF4 QLoRA (or explicitly use `--base-model Qwen/Qwen3-1.7B` for faster epochs / lower memory headroom).
- **Colab Pro L4 / A100 (24–40 GB VRAM):** Comfortably trains `Qwen/Qwen3-4B` QLoRA (`configs/training_config.yaml`).

## Copy-Paste Colab Cells

### Cell 1 — Check GPU & Clone Repo
```bash
!nvidia-smi
!git clone <YOUR_GITHUB_REPO_URL> sentinel && cd sentinel
```
*(Or upload the repo zip to Google Drive and unzip into `/content/sentinel`.)*

### Cell 2 — Install ML Dependencies
```bash
!pip install -q torch transformers peft trl datasets bitsandbytes pyyaml accelerate
```

### Cell 3 — Validate Dataset & Dry-Run Formatter
```bash
!python3 training/validate_dataset.py
!python3 training/train.py --dry-run
```
Expected: `status: "VALID"`, `leakage_checks: "PASS"`, `evidence_grounding: "PASS"`, `train: 76`, `val: 12`, `test: 16`, `robustness_test: 10`.

*(Before claiming production-grade accuracy, expand `datasets/` toward 15,000–30,000 licensed, human-verified Indian scam examples using `python3 training/prepare_dataset.py --external-jsonl <path>`.)*

### Cell 4 — Run QLoRA Fine-Tuning
```bash
# Safe low-VRAM run on Colab T4 (~10–20 min on seed set)
!python3 training/train.py --base-model Qwen/Qwen3-1.7B

# Or primary 4B target (requires 12–16+ GB free VRAM)
# !python3 training/train.py --model-config configs/model_config.yaml --training-config configs/training_config.yaml
```
Outputs (only generated after a real completed run):
- `checkpoints/sentinel-slm-lora/best/`
- `checkpoints/sentinel-slm-lora/run_manifest.json`

### Cell 5 — Evaluate Against Held-Out Test Split
```bash
!python3 training/evaluate.py \
  --backend slm \
  --base-model Qwen/Qwen3-1.7B \
  --adapter-path checkpoints/sentinel-slm-lora/best \
  --out-json results/slm_eval.json \
  --out-md results/SLM_EVALUATION_REPORT.md
```
Compare `results/slm_eval.json` directly against `results/baseline_rule_eval.json`.

### Cell 6 — Save Checkpoint to Google Drive
```python
from google.colab import drive
drive.mount('/content/drive')
!cp -r checkpoints/sentinel-slm-lora /content/drive/MyDrive/sentinel-slm-lora
```

### Cell 7 — Serve via FastAPI & Connect to Paytm Sentinel
On your GPU/CPU host:
```bash
SENTINEL_SLM_API_KEY="your-random-secret" \
SENTINEL_BASE_MODEL="Qwen/Qwen3-1.7B" \
SENTINEL_SLM_ADAPTER="checkpoints/sentinel-slm-lora/best" \
uvicorn deployment.app:app --host 0.0.0.0 --port 8000
```
Then set in the web app's `.env`:
```env
SENTINEL_SLM_URL=http://127.0.0.1:8000
SENTINEL_SLM_API_KEY=your-random-secret
```
Restart the web app and check `GET /api/ai/health` — it will report `slm.engineMode: "sentinel-slm"` only when a real trained adapter is loaded.
