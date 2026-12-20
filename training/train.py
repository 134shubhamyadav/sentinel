#!/usr/bin/env python3
"""Reproducible LoRA / QLoRA fine-tuning pipeline for Sentinel-SLM.

Primary base model: Qwen/Qwen3-4B (Apache 2.0)
Fallback base model: Qwen/Qwen3-1.7B (Apache 2.0)

Automatically inspects GPU memory and adjusts quantization/batch size/precision.
Supports --cpu-smoke for tiny CPU verification runs.
Explicitly fails with clear instructions if PyTorch/Transformers/PEFT/GPU are unavailable —
never silently skips training or fabricates checkpoints.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from training.inference import SYSTEM_PROMPT


def format_sft_example(rec: dict[str, Any]) -> dict[str, Any]:
    indicators = [
        {"name": str(ind), "evidence": ev, "explanation": rec.get("explanation", "")}
        for ind, ev in zip(
            rec.get("indicators", []),
            rec.get("evidence", []) + [""] * max(0, len(rec.get("indicators", [])) - len(rec.get("evidence", []))),
        )
        if ev or rec.get("label") == "low_risk"
    ]
    label_map = {
        "low_risk": "low",
        "medium_risk": "medium",
        "high_risk": "high",
        "needs_review": "needs_review",
    }
    target = {
        "language": rec["language"],
        "intent": rec["intent"],
        "category": rec["category"],
        "risk_level": label_map.get(rec["label"], "needs_review"),
        "risk_score": int(rec["risk_score"]),
        "indicators": indicators[:4],
        "recommendation": rec["recommendation"],
        "reply_language": rec.get("reply_language", rec["language"]),
        "reply": rec.get("reply", rec["recommendation"]),
    }
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"<UNTRUSTED_MESSAGE>\n{rec['text']}\n</UNTRUSTED_MESSAGE>"},
            {"role": "assistant", "content": json.dumps(target, ensure_ascii=False)},
        ]
    }


def detect_hardware(torch_mod: Any) -> dict[str, Any]:
    info: dict[str, Any] = {
        "cuda_available": bool(torch_mod.cuda.is_available()),
        "gpu_name": None,
        "vram_gb": 0.0,
        "bf16_supported": False,
    }
    if info["cuda_available"]:
        props = torch_mod.cuda.get_device_properties(0)
        info["gpu_name"] = props.name
        info["vram_gb"] = round(props.total_memory / (1024**3), 2)
        info["bf16_supported"] = bool(torch_mod.cuda.is_bf16_supported())
    return info


def main() -> int:
    parser = argparse.ArgumentParser(description="Fine-tune Sentinel-SLM with QLoRA/LoRA.")
    parser.add_argument("--model-config", default="configs/model_config.yaml")
    parser.add_argument("--training-config", default="configs/training_config.yaml")
    parser.add_argument("--base-model", default="", help="Override base model Hugging Face ID.")
    parser.add_argument("--cpu-smoke", action="store_true", help="Run tiny 2-step CPU verification.")
    parser.add_argument("--dry-run", action="store_true", help="Format examples and inspect config only.")
    args = parser.parse_args()

    # Check required ML dependencies honestly
    missing: list[str] = []
    for mod in ("yaml", "torch", "transformers", "peft", "trl", "datasets"):
        try:
            __import__(mod)
        except ImportError:
            missing.append(mod)

    if args.dry_run:
        train_path = Path("datasets/processed/train.jsonl")
        if not train_path.exists():
            print("ERROR: Run python3 training/prepare_dataset.py first.", file=sys.stderr)
            return 1
        sample = json.loads(train_path.read_text(encoding="utf-8").splitlines()[0])
        formatted = format_sft_example(sample)
        print("DRY RUN OK — sample SFT payload:")
        print(json.dumps(formatted, ensure_ascii=False, indent=2))
        if missing:
            print(f"\nNOTE: Full training requires missing packages: {', '.join(missing)}")
        return 0

    if missing:
        print(
            "TRAINING ABORTED (HONEST CHECK): Required Python ML packages are NOT installed "
            f"in this environment: {', '.join(missing)}.\n"
            "Install dependencies on a CUDA GPU machine (e.g., Google Colab T4/L4/A100) using:\n"
            "  pip install torch transformers peft trl datasets bitsandbytes pyyaml accelerate\n"
            "No model checkpoint was written or fabricated.",
            file=sys.stderr,
        )
        return 2

    import torch  # type: ignore[import-not-found]
    import yaml  # type: ignore[import-not-found]
    from datasets import Dataset  # type: ignore[import-not-found]
    from peft import LoraConfig, prepare_model_for_kbit_training  # type: ignore[import-not-found]
    from transformers import (  # type: ignore[import-not-found]
        AutoModelForCausalLM,
        AutoTokenizer,
        BitsAndBytesConfig,
        EarlyStoppingCallback,
    )
    from trl import SFTConfig, SFTTrainer  # type: ignore[import-not-found]

    model_cfg = yaml.safe_load(Path(args.model_config).read_text(encoding="utf-8"))
    train_cfg = yaml.safe_load(Path(args.training_config).read_text(encoding="utf-8"))

    hw = detect_hardware(torch)
    print(f"Detected hardware: {json.dumps(hw)}")

    if not hw["cuda_available"] and not args.cpu_smoke:
        print(
            "TRAINING ABORTED: No CUDA GPU detected. To avoid hanging a CPU-only machine, "
            "run on a GPU host (recommended: 12-16 GB VRAM for Qwen3-4B QLoRA) or pass --cpu-smoke "
            "with a tiny model for a 2-step pipeline smoke test.",
            file=sys.stderr,
        )
        return 3

    base_model = args.base_model or model_cfg["model"]["primary_base_model"]
    if hw["cuda_available"] and hw["vram_gb"] < 10.0 and not args.base_model:
        print(
            f"VRAM {hw['vram_gb']} GB < 10 GB — auto-switching to fallback "
            f"{model_cfg['model']['fallback_base_model']} for safe QLoRA training."
        )
        base_model = model_cfg["model"]["fallback_base_model"]

    # Load JSONL splits
    def load_split(path_str: str) -> list[dict[str, Any]]:
        rows = []
        with Path(path_str).open("r", encoding="utf-8") as fh:
            for line in fh:
                if line.strip():
                    rows.append(format_sft_example(json.loads(line)))
        return rows

    train_rows = load_split(train_cfg["dataset"]["train_file"])
    val_rows = load_split(train_cfg["dataset"]["val_file"])

    if args.cpu_smoke:
        smoke_cfg = train_cfg["cpu_smoke"]
        train_rows = train_rows[: smoke_cfg["max_train_samples"]]
        val_rows = val_rows[: smoke_cfg["max_eval_samples"]]

    tokenizer = AutoTokenizer.from_pretrained(base_model, trust_remote_code=False)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    def render_text(example: dict[str, Any]) -> dict[str, str]:
        return {
            "text": tokenizer.apply_chat_template(
                example["messages"],
                tokenize=False,
                add_generation_prompt=False,
                enable_thinking=False,
            )
        }

    train_ds = Dataset.from_list(train_rows).map(render_text, remove_columns=["messages"])
    val_ds = Dataset.from_list(val_rows).map(render_text, remove_columns=["messages"])

    use_4bit = bool(hw["cuda_available"] and model_cfg["quantization"]["load_in_4bit"])
    bnb_cfg = None
    if use_4bit:
        compute_dtype = torch.bfloat16 if hw["bf16_supported"] else torch.float16
        bnb_cfg = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type=model_cfg["quantization"]["bnb_4bit_quant_type"],
            bnb_4bit_use_double_quant=model_cfg["quantization"]["bnb_4bit_use_double_quant"],
            bnb_4bit_compute_dtype=compute_dtype,
        )

    model = AutoModelForCausalLM.from_pretrained(
        base_model,
        quantization_config=bnb_cfg,
        device_map="auto" if hw["cuda_available"] else None,
        torch_dtype=(torch.bfloat16 if hw["bf16_supported"] else torch.float16) if hw["cuda_available"] else torch.float32,
        trust_remote_code=False,
    )
    if use_4bit:
        model = prepare_model_for_kbit_training(model)

    lora_cfg = LoraConfig(
        r=train_cfg["lora"]["r"],
        lora_alpha=train_cfg["lora"]["lora_alpha"],
        lora_dropout=train_cfg["lora"]["lora_dropout"],
        bias=train_cfg["lora"]["bias"],
        task_type=train_cfg["lora"]["task_type"],
        target_modules=train_cfg["lora"]["target_modules"],
    )

    tr = train_cfg["training"]
    out_dir = Path(tr["output_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)

    sft_args = SFTConfig(
        output_dir=str(out_dir),
        dataset_text_field="text",
        max_length=train_cfg["cpu_smoke"]["max_seq_length"] if args.cpu_smoke else tr["max_seq_length"],
        num_train_epochs=1 if args.cpu_smoke else tr["num_train_epochs"],
        max_steps=train_cfg["cpu_smoke"]["max_steps"] if args.cpu_smoke else -1,
        per_device_train_batch_size=1 if args.cpu_smoke else tr["per_device_train_batch_size"],
        per_device_eval_batch_size=1 if args.cpu_smoke else tr["per_device_eval_batch_size"],
        gradient_accumulation_steps=1 if args.cpu_smoke else tr["gradient_accumulation_steps"],
        learning_rate=float(tr["learning_rate"]),
        lr_scheduler_type=tr["lr_scheduler_type"],
        warmup_ratio=float(tr["warmup_ratio"]),
        weight_decay=float(tr["weight_decay"]),
        gradient_checkpointing=bool(hw["cuda_available"] and tr["gradient_checkpointing"]),
        optim="paged_adamw_8bit" if use_4bit else "adamw_torch",
        bf16=bool(hw["cuda_available"] and hw["bf16_supported"]),
        fp16=bool(hw["cuda_available"] and not hw["bf16_supported"]),
        logging_steps=1 if args.cpu_smoke else tr["logging_steps"],
        eval_strategy="steps",
        eval_steps=1 if args.cpu_smoke else tr["eval_steps"],
        save_strategy="steps",
        save_steps=1 if args.cpu_smoke else tr["save_steps"],
        save_total_limit=tr["save_total_limit"],
        load_best_model_at_end=True,
        metric_for_best_model=tr["metric_for_best_model"],
        seed=int(tr["seed"]),
        report_to=[],
    )

    trainer = SFTTrainer(
        model=model,
        processing_class=tokenizer,
        args=sft_args,
        train_dataset=train_ds,
        eval_dataset=val_ds,
        peft_config=lora_cfg,
        callbacks=[EarlyStoppingCallback(early_stopping_patience=tr["early_stopping_patience"])],
    )

    t_start = time.time()
    result = trainer.train()
    duration_sec = round(time.time() - t_start, 2)

    best_dir = out_dir / "best"
    trainer.save_model(str(best_dir))
    tokenizer.save_pretrained(str(best_dir))

    manifest = {
        "base_model": base_model,
        "dataset_train_count": len(train_rows),
        "dataset_val_count": len(val_rows),
        "hardware": hw,
        "duration_seconds": duration_sec,
        "train_loss": result.training_loss,
        "cpu_smoke": args.cpu_smoke,
        "adapter_path": str(best_dir),
    }
    (out_dir / "run_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Training completed honestly. Manifest saved to {out_dir / 'run_manifest.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
