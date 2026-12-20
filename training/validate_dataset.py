#!/usr/bin/env python3
"""Strict validator for Sentinel-SLM JSONL datasets.

Checks:
1. Required schema fields and types
2. Allowed categories, languages, labels, intents
3. Risk score range [0, 100]
4. Evidence grounding (every listed evidence substring must exist verbatim in text)
5. Zero exact/group leakage between train, val, and test splits
6. Multilingual and hard-negative coverage
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

ALLOWED_LANGUAGES = {"hindi", "hinglish", "marathi", "english"}
ALLOWED_LABELS = {"low_risk", "medium_risk", "high_risk", "needs_review"}
ALLOWED_INTENTS = {
    "scam_check",
    "payee_check",
    "complaint_intent",
    "complaint_status",
    "general_safety",
    "normal_chat",
}
ALLOWED_CATEGORIES = {
    "fake_kyc",
    "otp_theft",
    "upi_collect_fraud",
    "qr_code_scam",
    "fake_customer_support",
    "lottery_reward_scam",
    "refund_scam",
    "screen_sharing_fraud",
    "impersonation_scam",
    "urgent_transfer_request",
    "phishing_link",
    "account_blocking_threat",
    "suspicious_loan_offer",
    "investment_fraud",
    "normal_financial",
}
REQUIRED_FIELDS = {
    "text",
    "language",
    "category",
    "label",
    "risk_score",
    "intent",
    "indicators",
    "explanation",
    "recommendation",
}


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as fh:
        for line_no, raw in enumerate(fh, 1):
            raw = raw.strip()
            if not raw:
                continue
            try:
                rows.append(json.loads(raw))
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}:{line_no}: Invalid JSON ({exc})") from exc
    return rows


def validate_record(rec: dict[str, Any], ctx: str) -> list[str]:
    errors: list[str] = []
    missing = REQUIRED_FIELDS - set(rec.keys())
    if missing:
        errors.append(f"{ctx}: missing fields {sorted(missing)}")
        return errors

    text = str(rec["text"]).strip()
    if len(text) < 4:
        errors.append(f"{ctx}: text too short")
    if rec["language"] not in ALLOWED_LANGUAGES:
        errors.append(f"{ctx}: invalid language '{rec['language']}'")
    if rec["label"] not in ALLOWED_LABELS:
        errors.append(f"{ctx}: invalid label '{rec['label']}'")
    if rec["intent"] not in ALLOWED_INTENTS:
        errors.append(f"{ctx}: invalid intent '{rec['intent']}'")
    if rec["category"] not in ALLOWED_CATEGORIES:
        errors.append(f"{ctx}: invalid category '{rec['category']}'")

    score = rec["risk_score"]
    if not isinstance(score, (int, float)) or not (0 <= score <= 100):
        errors.append(f"{ctx}: risk_score out of range [0,100]: {score}")

    if not isinstance(rec["indicators"], list):
        errors.append(f"{ctx}: indicators must be a list")

    # Verify verbatim evidence grounding (prevent hallucinated evidence in labels)
    evidence = rec.get("evidence", [])
    if isinstance(evidence, list):
        lowered = text.lower()
        for ev in evidence:
            if str(ev).lower() not in lowered:
                errors.append(f"{ctx}: evidence not found verbatim in text: '{ev}'")

    return errors


def check_leakage(splits: dict[str, list[dict[str, Any]]]) -> list[str]:
    errors: list[str] = []
    names = list(splits.keys())
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            a, b = names[i], names[j]
            texts_a = {str(r["text"]).strip().lower() for r in splits[a]}
            texts_b = {str(r["text"]).strip().lower() for r in splits[b]}
            overlap_txt = texts_a & texts_b
            if overlap_txt:
                errors.append(f"LEAKAGE: {len(overlap_txt)} exact text overlaps between {a} and {b}")

            groups_a = {str(r.get("scenario_group", "")) for r in splits[a] if r.get("scenario_group")}
            groups_b = {str(r.get("scenario_group", "")) for r in splits[b] if r.get("scenario_group")}
            overlap_grp = groups_a & groups_b
            if overlap_grp:
                errors.append(f"LEAKAGE: shared scenario_group(s) between {a} and {b}: {sorted(overlap_grp)}")
    return errors


def main() -> int:
    processed = Path("datasets/processed")
    split_files = {
        "train": processed / "train.jsonl",
        "val": processed / "val.jsonl",
        "test": processed / "test.jsonl",
    }

    errors: list[str] = []
    splits: dict[str, list[dict[str, Any]]] = {}

    for name, path in split_files.items():
        if not path.exists():
            errors.append(f"Missing split file: {path}")
            continue
        rows = load_jsonl(path)
        splits[name] = rows
        for idx, rec in enumerate(rows, 1):
            errors.extend(validate_record(rec, f"{name}:{idx}"))

    if len(splits) == 3:
        errors.extend(check_leakage(splits))

        all_rows = splits["train"] + splits["val"] + splits["test"]
        present_langs = {r["language"] for r in all_rows}
        missing_langs = ALLOWED_LANGUAGES - present_langs
        if missing_langs:
            errors.append(f"Coverage gap: missing languages {sorted(missing_langs)}")

        present_cats = {r["category"] for r in all_rows}
        missing_cats = ALLOWED_CATEGORIES - present_cats
        if missing_cats:
            errors.append(f"Coverage gap: missing categories {sorted(missing_cats)}")

    robustness_path = processed / "robustness_test.jsonl"
    rob_count = 0
    if robustness_path.exists():
        rob_rows = load_jsonl(robustness_path)
        rob_count = len(rob_rows)
        for idx, rec in enumerate(rob_rows, 1):
            for ev in rec.get("evidence", []):
                if str(ev).lower() not in str(rec["text"]).lower():
                    errors.append(f"robustness:{idx}: evidence not verbatim: '{ev}'")

    if errors:
        print("DATASET VALIDATION FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(
        json.dumps(
            {
                "status": "VALID",
                "train": len(splits.get("train", [])),
                "val": len(splits.get("val", [])),
                "test": len(splits.get("test", [])),
                "robustness_test": rob_count,
                "leakage_checks": "PASS",
                "evidence_grounding": "PASS",
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
