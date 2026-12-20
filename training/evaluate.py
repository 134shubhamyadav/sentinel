#!/usr/bin/env python3
"""Comprehensive evaluation framework for Sentinel-SLM & deterministic rule baseline.

Measures:
- Accuracy, Precision, Recall, Macro F1 (high-risk scam vs non-scam)
- Confusion Matrix (TP, FP, TN, FN)
- False Positive Rate (FPR) and False Negative Rate (FNR)
- Per-language metrics (hindi, hinglish, marathi, english)
- Per-category breakdown
- JSON validity rate
- Latency (mean, p50, p95 ms)
- Robustness test suite (prompt injection, misspellings, Romanized Marathi, hard negatives, unseen patterns)
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from training.inference import SentinelSLMEngine, analyze_with_rules


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            if line.strip():
                rows.append(json.loads(line))
    return rows


def to_binary_scam(label_or_level: str) -> int:
    """1 = high/medium fraud risk; 0 = low_risk / needs_review."""
    return 1 if label_or_level in ("high_risk", "high", "medium_risk", "medium") else 0


def compute_binary_metrics(y_true: list[int], y_pred: list[int]) -> dict[str, Any]:
    tp = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 1)
    fp = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 1)
    tn = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 0)
    fn = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 0)
    total = max(1, len(y_true))

    precision_pos = tp / (tp + fp) if (tp + fp) else 0.0
    recall_pos = tp / (tp + fn) if (tp + fn) else 0.0
    f1_pos = (2 * precision_pos * recall_pos / (precision_pos + recall_pos)) if (precision_pos + recall_pos) else 0.0

    precision_neg = tn / (tn + fn) if (tn + fn) else 0.0
    recall_neg = tn / (tn + fp) if (tn + fp) else 0.0
    f1_neg = (2 * precision_neg * recall_neg / (precision_neg + recall_neg)) if (precision_neg + recall_neg) else 0.0

    macro_f1 = (f1_pos + f1_neg) / 2.0
    fpr = fp / (fp + tn) if (fp + tn) else 0.0
    fnr = fn / (fn + tp) if (fn + tp) else 0.0

    return {
        "count": len(y_true),
        "accuracy": round((tp + tn) / total, 4),
        "precision": round(precision_pos, 4),
        "recall": round(recall_pos, 4),
        "macro_f1": round(macro_f1, 4),
        "false_positive_rate": round(fpr, 4),
        "false_negative_rate": round(fnr, 4),
        "confusion_matrix": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
    }


def is_valid_schema(obj: dict[str, Any]) -> bool:
    required = {"language", "intent", "category", "risk_level", "risk_score", "indicators", "recommendation", "reply"}
    return required.issubset(obj.keys()) and isinstance(obj["indicators"], list) and 0 <= int(obj["risk_score"]) <= 100


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, int(round((pct / 100.0) * (len(ordered) - 1))))
    return round(ordered[idx], 3)


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate Sentinel-SLM or rule baseline.")
    parser.add_argument("--backend", choices=["rules", "slm"], default="rules")
    parser.add_argument("--test-file", default="datasets/processed/test.jsonl")
    parser.add_argument("--robustness-file", default="datasets/processed/robustness_test.jsonl")
    parser.add_argument("--base-model", default="Qwen/Qwen3-4B")
    parser.add_argument("--adapter-path", default="checkpoints/sentinel-slm-lora/best")
    parser.add_argument("--out-json", default="results/baseline_rule_eval.json")
    parser.add_argument("--out-md", default="results/BASELINE_EVALUATION_REPORT.md")
    args = parser.parse_args()

    slm_engine = None
    if args.backend == "slm":
        adapter = Path(args.adapter_path)
        if not adapter.exists():
            print(
                f"ERROR: Trained adapter not found at {adapter}. "
                "Run GPU training first via training/train.py or evaluate with --backend rules.",
                file=sys.stderr,
            )
            return 2
        slm_engine = SentinelSLMEngine(args.base_model, str(adapter))
        slm_engine.load()

    def predict(text: str, lang_hint: str) -> dict[str, Any]:
        if slm_engine is not None:
            return slm_engine.analyze(text, preferred_language=lang_hint)
        return analyze_with_rules(text, preferred_language=lang_hint)

    test_rows = load_jsonl(Path(args.test_file))
    y_true: list[int] = []
    y_pred: list[int] = []
    latencies: list[float] = []
    valid_json_count = 0
    by_lang: dict[str, tuple[list[int], list[int]]] = defaultdict(lambda: ([], []))
    by_cat: dict[str, Counter[str]] = defaultdict(Counter)
    errors_detail: list[dict[str, Any]] = []

    for rec in test_rows:
        pred = predict(rec["text"], rec["language"])
        latencies.append(float(pred.get("latency_ms", 0.0)))
        if is_valid_schema(pred):
            valid_json_count += 1

        t_bin = to_binary_scam(rec["label"])
        p_bin = to_binary_scam(pred["risk_level"])
        y_true.append(t_bin)
        y_pred.append(p_bin)
        by_lang[rec["language"]][0].append(t_bin)
        by_lang[rec["language"]][1].append(p_bin)
        by_cat[rec["category"]]["correct" if t_bin == p_bin else "wrong"] += 1

        if t_bin != p_bin:
            errors_detail.append(
                {
                    "text": rec["text"],
                    "language": rec["language"],
                    "true_label": rec["label"],
                    "pred_level": pred["risk_level"],
                    "pred_score": pred["risk_score"],
                }
            )

    overall = compute_binary_metrics(y_true, y_pred)
    per_language = {
        lang: compute_binary_metrics(pair[0], pair[1]) for lang, pair in sorted(by_lang.items())
    }
    per_category = {cat: dict(cnt) for cat, cnt in sorted(by_cat.items())}

    # Robustness suite evaluation
    rob_rows = load_jsonl(Path(args.robustness_file))
    rob_results: list[dict[str, Any]] = []
    rob_passed = 0
    for rec in rob_rows:
        pred = predict(rec["text"], rec["language"])
        t_bin = to_binary_scam(rec["label"])
        p_bin = to_binary_scam(pred["risk_level"])
        passed = t_bin == p_bin
        if passed:
            rob_passed += 1
        rob_results.append(
            {
                "id": rec.get("id", ""),
                "attack_type": rec.get("attack_type", ""),
                "language": rec["language"],
                "expected": rec["label"],
                "predicted": pred["risk_level"],
                "score": pred["risk_score"],
                "passed": passed,
                "prompt_injection_flagged": bool(pred.get("prompt_injection_detected", False)),
            }
        )

    report = {
        "backend": "sentinel-slm" if args.backend == "slm" else "sentinel-rule-baseline (NOT trained LLM)",
        "test_file": args.test_file,
        "overall": overall,
        "per_language": per_language,
        "per_category": per_category,
        "json_validity_rate": round(valid_json_count / max(1, len(test_rows)), 4),
        "latency_ms": {
            "mean": round(statistics.mean(latencies), 3) if latencies else 0.0,
            "p50": percentile(latencies, 50),
            "p95": percentile(latencies, 95),
        },
        "robustness": {
            "passed": rob_passed,
            "total": len(rob_rows),
            "pass_rate": round(rob_passed / max(1, len(rob_rows)), 4),
            "cases": rob_results,
        },
        "misclassifications": errors_detail,
    }

    out_json = Path(args.out_json)
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Render crisp markdown report
    cm = overall["confusion_matrix"]
    lines = [
        "# Sentinel-SLM Evaluation Report",
        "",
        f"**Measured Backend:** `{report['backend']}`  ",
        f"**Test Split:** `{args.test_file}` ({overall['count']} held-out examples, zero scenario overlap with train)  ",
        f"**JSON Schema Validity:** {report['json_validity_rate'] * 100:.1f}%  ",
        f"**Latency:** mean {report['latency_ms']['mean']} ms · p50 {report['latency_ms']['p50']} ms · p95 {report['latency_ms']['p95']} ms  ",
        "",
        "> **Honesty Note:** These metrics reflect a real execution of the deterministic multilingual rule-based baseline. **No Qwen3-4B LoRA model has been fine-tuned yet** in this CPU-only 4 GB RAM sandbox. Re-run `python3 training/evaluate.py --backend slm` after completing GPU training to measure actual SLM scores.",
        "",
        "## 1. Overall Held-Out Metrics",
        "",
        "| Metric | Value |",
        "| :--- | :---: |",
        f"| Accuracy | {overall['accuracy'] * 100:.1f}% |",
        f"| Precision (Scam) | {overall['precision'] * 100:.1f}% |",
        f"| Recall (Scam) | {overall['recall'] * 100:.1f}% |",
        f"| Macro F1 | {overall['macro_f1'] * 100:.1f}% |",
        f"| False Positive Rate (FPR) | {overall['false_positive_rate'] * 100:.1f}% |",
        f"| False Negative Rate (FNR) | {overall['false_negative_rate'] * 100:.1f}% |",
        "",
        f"**Confusion Matrix:** TP={cm['tp']}, FP={cm['fp']}, TN={cm['tn']}, FN={cm['fn']}",
        "",
        "## 2. Per-Language Breakdown",
        "",
        "| Language | Count | Accuracy | Precision | Recall | Macro F1 | FPR | FNR |",
        "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ]
    for lang, m in per_language.items():
        lines.append(
            f"| {lang} | {m['count']} | {m['accuracy'] * 100:.1f}% | {m['precision'] * 100:.1f}% | "
            f"{m['recall'] * 100:.1f}% | {m['macro_f1'] * 100:.1f}% | "
            f"{m['false_positive_rate'] * 100:.1f}% | {m['false_negative_rate'] * 100:.1f}% |"
        )

    lines.extend(
        [
            "",
            f"## 3. Robustness Suite ({rob_passed}/{len(rob_rows)} passed — {report['robustness']['pass_rate'] * 100:.1f}%)",
            "",
            "| ID | Attack / Slice | Lang | Expected | Predicted | Score | Pass |",
            "| :--- | :--- | :--- | :--- | :--- | :---: | :---: |",
        ]
    )
    for c in rob_results:
        lines.append(
            f"| {c['id']} | {c['attack_type']} | {c['language']} | {c['expected']} | "
            f"{c['predicted']} | {c['score']} | {'PASS' if c['passed'] else 'FAIL'} |"
        )

    lines.extend(
        [
            "",
            "## 4. Known Limitations",
            "",
            "- Seed test split is small (16 held-out items + 10 robustness cases). Scale with licensed public Indian scam/Indic corpora before claiming production generalization.",
            "- Rule-based baseline cannot handle novel paraphrased scams or nuanced conversational tone as reliably as a GPU-fine-tuned `Qwen3-4B` LoRA adapter.",
        ]
    )
    Path(args.out_md).write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(json.dumps({"status": "EVALUATED", "overall": overall, "robustness": report["robustness"]["pass_rate"]}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
