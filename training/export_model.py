#!/usr/bin/env python3
"""Merge a trained Sentinel-SLM LoRA adapter into the base model for deployment.

Outputs merged safetensors and prints GGUF conversion commands for edge deployment.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Merge Sentinel-SLM LoRA adapter.")
    parser.add_argument("--base-model", default="Qwen/Qwen3-4B")
    parser.add_argument("--adapter-path", default="checkpoints/sentinel-slm-lora/best")
    parser.add_argument("--output-dir", default="checkpoints/sentinel-slm-merged")
    args = parser.parse_args()

    adapter = Path(args.adapter_path)
    if not adapter.exists():
        print(
            f"EXPORT ABORTED: Trained LoRA adapter not found at '{adapter}'. "
            "Complete GPU fine-tuning with training/train.py first.",
            file=sys.stderr,
        )
        return 1

    try:
        import torch  # type: ignore[import-not-found]
        from peft import PeftModel  # type: ignore[import-not-found]
        from transformers import AutoModelForCausalLM, AutoTokenizer  # type: ignore[import-not-found]
    except ImportError as exc:
        print(f"EXPORT ABORTED: Missing ML dependency ({exc}).", file=sys.stderr)
        return 2

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    tokenizer = AutoTokenizer.from_pretrained(args.base_model, trust_remote_code=False)
    base = AutoModelForCausalLM.from_pretrained(
        args.base_model,
        torch_dtype=torch.bfloat16 if torch.cuda.is_available() else torch.float32,
        device_map="auto" if torch.cuda.is_available() else None,
        trust_remote_code=False,
    )
    merged = PeftModel.from_pretrained(base, str(adapter)).merge_and_unload()
    merged.save_pretrained(str(out_dir), safe_serialization=True)
    tokenizer.save_pretrained(str(out_dir))

    print(f"Merged model exported to {out_dir}")
    print("\nOptional GGUF Q4_K_M quantization (with llama.cpp):")
    print(f"  python3 llama.cpp/convert_hf_to_gguf.py {out_dir} --outfile {out_dir}/sentinel-slm-f16.gguf")
    print(f"  ./llama.cpp/build/bin/llama-quantize {out_dir}/sentinel-slm-f16.gguf {out_dir}/sentinel-slm-q4_k_m.gguf Q4_K_M")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
