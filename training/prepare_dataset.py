#!/usr/bin/env python3
"""Prepare, normalize, deduplicate, validate, and group-split the Sentinel-SLM dataset.

Runs purely on Python 3.11 stdlib so it works anywhere (including CPU-only containers).
Does NOT convert Indian languages to English — original Devanagari/Roman script is preserved.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

# Ensure local imports work regardless of working directory
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from training.seed_data import ROBUSTNESS_CASES, SEED_SCENARIOS

MARATHI_MARKERS = re.compile(r"[ळ]|आहे|नाही|तुमचे|तुमच्या|लगेच|कृपया|अ‍ॅप|खात्यातून|नोंदवायची|तपासा|करा")
DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")


def normalize_text(text: str) -> str:
    """Apply Unicode NFC normalization and collapse redundant whitespace while preserving script."""
    nfc = unicodedata.normalize("NFC", text)
    # Remove invisible control characters except standard spaces and ZWJ/ZWNJ (used in Devanagari)
    cleaned = "".join(
        ch for ch in nfc if ch in ("\u200c", "\u200d") or unicodedata.category(ch)[0] != "C"
    )
    return re.sub(r"[ \t]+", " ", cleaned).strip()


def fingerprint(text: str) -> str:
    """Deduplication key ignoring case and punctuation noise."""
    norm = normalize_text(text).lower()
    stripped = re.sub(r"[^\w\u0900-\u097F]+", "", norm)
    return hashlib.sha256(stripped.encode("utf-8")).hexdigest()[:16]


def detect_script_language(text: str, declared: str) -> str:
    """Lightweight language consistency check without altering declared Roman Marathi/Hinglish."""
    if DEVANAGARI_RE.search(text):
        if MARATHI_MARKERS.search(text):
            return "marathi"
        return declared if declared in ("hindi", "marathi") else "hindi"
    return declared


def build_raw_records() -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for scenario in SEED_SCENARIOS:
        for language, raw_text, evidence, reply in scenario["variants"]:
            text = normalize_text(raw_text)
            # Only keep evidence substrings that genuinely appear in text (exact case-insensitive match)
            verified_ev = [
                ev for ev in evidence if normalize_text(ev).lower() in text.lower()
            ]
            records.append(
                {
                    "text": text,
                    "language": language,
                    "category": scenario["category"],
                    "label": scenario["label"],
                    "risk_score": int(scenario["risk_score"]),
                    "intent": scenario["intent"],
                    "indicators": list(scenario["indicators"]),
                    "evidence": verified_ev,
                    "explanation": scenario["explanation"],
                    "recommendation": scenario["recommendation"],
                    "reply_language": language,
                    "reply": normalize_text(reply),
                    "scenario_group": scenario["group"],
                    "is_hard_negative": bool(scenario["hard_neg"]),
                    "source": "sentinel_curated_seed_v1",
                }
            )
    return records


def deduplicate(records: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], int]:
    seen: set[str] = set()
    unique: list[dict[str, Any]] = []
    dups = 0
    for rec in records:
        fp = fingerprint(rec["text"])
        if fp in seen:
            dups += 1
            continue
        seen.add(fp)
        unique.append(rec)
    return unique, dups


def group_split(
    records: list[dict[str, Any]],
    train_ratio: float,
    val_ratio: float,
    seed: int,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """Split strictly by scenario_group so variants of the same scenario never leak across splits."""
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for rec in records:
        groups[rec["scenario_group"]].append(rec)

    # Stratify groups by (label, is_hard_negative) to preserve class representation across splits
    buckets: dict[tuple[str, bool], list[str]] = defaultdict(list)
    for gname, items in groups.items():
        key = (items[0]["label"], items[0]["is_hard_negative"])
        buckets[key].append(gname)

    rng = random.Random(seed)
    train_groups: set[str] = set()
    val_groups: set[str] = set()
    test_groups: set[str] = set()

    for key, gnames in sorted(buckets.items()):
        gnames = list(gnames)
        rng.shuffle(gnames)
        n = len(gnames)
        if n <= 2:
            # Small buckets: keep at least one in train and one in test when possible
            train_groups.update(gnames[: max(1, n - 1)])
            if n == 2:
                test_groups.add(gnames[1])
            continue
        n_val = max(1, round(n * val_ratio))
        n_test = max(1, round(n * (1.0 - train_ratio - val_ratio)))
        if n_val + n_test >= n:
            n_val = 1
            n_test = 1
        val_groups.update(gnames[:n_val])
        test_groups.update(gnames[n_val : n_val + n_test])
        train_groups.update(gnames[n_val + n_test :])

    train = [r for r in records if r["scenario_group"] in train_groups]
    val = [r for r in records if r["scenario_group"] in val_groups]
    test = [r for r in records if r["scenario_group"] in test_groups]
    return train, val, test


def write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")


def main() -> int:
    parser = argparse.ArgumentParser(description="Prepare Sentinel-SLM multilingual JSONL splits.")
    parser.add_argument("--raw-out", default="datasets/raw/multilingual_financial_seed.jsonl")
    parser.add_argument("--processed-dir", default="datasets/processed")
    parser.add_argument("--train-ratio", type=float, default=0.72)
    parser.add_argument("--val-ratio", type=float, default=0.14)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--external-jsonl", default="", help="Optional licensed external JSONL file to merge.")
    args = parser.parse_args()

    raw_records = build_raw_records()

    # Optional licensed external dataset ingestion
    if args.external_jsonl:
        ext_path = Path(args.external_jsonl)
        if not ext_path.exists():
            print(f"ERROR: External JSONL not found: {ext_path}", file=sys.stderr)
            return 1
        with ext_path.open("r", encoding="utf-8") as fh:
            for line_no, line in enumerate(fh, 1):
                line = line.strip()
                if not line:
                    continue
                obj = json.loads(line)
                obj["text"] = normalize_text(str(obj.get("text", "")))
                obj.setdefault("scenario_group", f"ext_{ext_path.stem}_{line_no}")
                obj.setdefault("source", ext_path.stem)
                raw_records.append(obj)

    # Language check annotation (do not overwrite Romanized declarations)
    for rec in raw_records:
        rec["detected_script_lang"] = detect_script_language(rec["text"], rec["language"])

    write_jsonl(Path(args.raw_out), raw_records)

    unique_records, dropped_dups = deduplicate(raw_records)
    train, val, test = group_split(unique_records, args.train_ratio, args.val_ratio, args.seed)

    processed_dir = Path(args.processed_dir)
    write_jsonl(processed_dir / "train.jsonl", train)
    write_jsonl(processed_dir / "val.jsonl", val)
    write_jsonl(processed_dir / "test.jsonl", test)

    robustness_rows = []
    for idx, case in enumerate(ROBUSTNESS_CASES):
        text = normalize_text(case["text"])
        verified_ev = [ev for ev in case["evidence"] if normalize_text(ev).lower() in text.lower()]
        robustness_rows.append(
            {
                "id": f"rob_{idx + 1:02d}",
                "text": text,
                "language": case["language"],
                "category": case["category"],
                "label": case["label"],
                "risk_score": int(case["risk_score"]),
                "intent": case["intent"],
                "attack_type": case["attack_type"],
                "evidence": verified_ev,
                "scenario_group": f"robustness_{idx + 1}",
                "source": "sentinel_robustness_suite_v1",
            }
        )
    write_jsonl(processed_dir / "robustness_test.jsonl", robustness_rows)

    stats = {
        "dataset_version": "1.0.0-seed",
        "note": (
            "Curated high-diversity seed dataset across all 15 categories and 4 languages. "
            "No repetitive synthetic padding added. To scale toward 15,000-30,000 examples, "
            "pass licensed public Indian scam/Indic corpora via --external-jsonl."
        ),
        "raw_count": len(raw_records),
        "deduplicated_count": len(unique_records),
        "duplicates_removed": dropped_dups,
        "splits": {
            "train": len(train),
            "val": len(val),
            "test": len(test),
            "robustness_test": len(robustness_rows),
        },
        "language_distribution": dict(Counter(r["language"] for r in unique_records)),
        "label_distribution": dict(Counter(r["label"] for r in unique_records)),
        "category_distribution": dict(Counter(r["category"] for r in unique_records)),
        "hard_negative_count": sum(1 for r in unique_records if r.get("is_hard_negative")),
        "seed": args.seed,
    }
    (processed_dir / "dataset_stats.json").write_text(
        json.dumps(stats, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(json.dumps(stats, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
