#!/usr/bin/env python3
"""Evaluasi field test foto HP untuk model deteksi hama AkuTani.

Membaca ml/field-test/hp/manifest.csv, menjalankan model pada beberapa
confidence, lalu menulis results.csv dan summary.json di folder yang sama.

Contoh:
    python ml/scripts/field_test.py
    python ml/scripts/field_test.py --model inference/models/best.onnx \
        --confs 0.25,0.40,0.50
"""

from __future__ import annotations

import argparse
import csv
import json
import statistics
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

CLASSES = [
    "Ants",
    "Bees",
    "Beetles",
    "Caterpillars",
    "Earthworms",
    "Earwigs",
    "Grasshoppers",
    "Moths",
    "Slugs",
    "Snails",
    "Wasps",
    "Weevils",
]
VALID_LABELS = set(CLASSES) | {"none"}
IMG_EXT = {".jpg", ".jpeg", ".png", ".webp"}
MANIFEST_FIELDS = [
    "file",
    "label",
    "plant",
    "location",
    "phone",
    "light",
    "notes",
]
RESULT_FIELDS = [
    "file",
    "gt",
    "conf",
    "pred",
    "pred_score",
    "n_boxes",
    "outcome",
    "pred_labels",
]


def fail(message: str) -> "NoReturn":
    print(f"ERROR: {message}", file=sys.stderr)
    raise SystemExit(2)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--root",
        type=Path,
        default=Path("ml/field-test/hp"),
        help="Folder field test (berisi manifest.csv dan images/).",
    )
    parser.add_argument(
        "--model",
        type=Path,
        default=Path("inference/models/best.onnx"),
        help="Path model .onnx atau .pt.",
    )
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--iou", type=float, default=0.5)
    parser.add_argument(
        "--confs",
        default="0.25,0.40,0.50",
        help="Daftar confidence dipisah koma.",
    )
    return parser.parse_args()


def load_manifest(root: Path) -> list[dict]:
    manifest_path = root / "manifest.csv"
    if not manifest_path.exists():
        fail(f"manifest.csv tidak ditemukan di {manifest_path}")

    with manifest_path.open(encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        fieldnames = reader.fieldnames or []
        missing = [name for name in MANIFEST_FIELDS if name not in fieldnames]
        if missing:
            fail(f"kolom manifest kurang: {', '.join(missing)}")
        rows = list(reader)

    if not rows:
        fail("manifest.csv masih kosong. Isi satu baris per foto terlebih dahulu.")

    problems: list[str] = []
    seen: set[str] = set()
    items: list[dict] = []

    for line_no, row in enumerate(rows, start=2):
        file_name = (row.get("file") or "").strip()
        label = (row.get("label") or "").strip()

        if not file_name:
            problems.append(f"baris {line_no}: kolom file kosong")
            continue
        if file_name in seen:
            problems.append(f"baris {line_no}: file duplikat {file_name}")
            continue
        seen.add(file_name)

        image_path = root / "images" / file_name
        if not image_path.exists():
            problems.append(f"baris {line_no}: gambar tidak ditemukan images/{file_name}")
        elif image_path.suffix.lower() not in IMG_EXT:
            problems.append(f"baris {line_no}: format tidak didukung {file_name}")
        if not label:
            problems.append(f"baris {line_no}: label kosong")
        elif label not in VALID_LABELS:
            problems.append(
                f"baris {line_no}: label '{label}' tidak valid "
                f"(pakai salah satu dari 12 kelas atau 'none')"
            )

        items.append({"line": line_no, "image": image_path, "gt": label, "meta": row})

    if problems:
        print("Manifest belum siap:", file=sys.stderr)
        for problem in problems:
            print(f"  - {problem}", file=sys.stderr)
        raise SystemExit(2)

    return items


def p95(values: list[float]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, int(len(ordered) * 0.95))
    return ordered[index]


def main() -> None:
    args = parse_args()
    root: Path = args.root
    model_path: Path = args.model

    if not model_path.exists():
        fail(
            f"model tidak ditemukan: {model_path}. "
            "Pindahkan best.onnx ke inference/models/ atau pakai --model."
        )

    confs = [float(value) for value in args.confs.split(",") if value.strip()]
    if not confs:
        fail("--confs kosong")

    items = load_manifest(root)

    try:
        from PIL import Image, ImageOps
        from ultralytics import YOLO
    except ImportError as error:
        fail(
            f"dependency belum terpasang ({error}). "
            "Jalankan: uv pip install --python .venv\\Scripts\\python.exe "
            '"ultralytics==8.4.235" pillow'
        )

    model = YOLO(str(model_path))
    model_classes = [model.names[index] for index in sorted(model.names)]
    if model_classes != CLASSES:
        print(
            "PERINGATAN: kelas model berbeda dari daftar di script.\n"
            f"  model : {model_classes}\n"
            f"  script: {CLASSES}",
            file=sys.stderr,
        )

    print(f"model      : {model_path}")
    print(f"gambar     : {len(items)}")
    print(f"confidence : {confs}")
    print(f"kelas      : {len(model_classes)}")

    # Warmup supaya pengukuran latency tidak mencampur biaya inisialisasi.
    with Image.open(items[0]["image"]) as warm:
        model.predict(
            ImageOps.exif_transpose(warm).convert("RGB"),
            imgsz=args.imgsz,
            conf=confs[0],
            iou=args.iou,
            verbose=False,
        )

    results: list[dict] = []
    latencies: dict[float, list[float]] = defaultdict(list)

    for item in items:
        with Image.open(item["image"]) as raw:
            image = ImageOps.exif_transpose(raw).convert("RGB")

        for conf in confs:
            started = time.perf_counter()
            prediction = model.predict(
                image,
                imgsz=args.imgsz,
                conf=conf,
                iou=args.iou,
                verbose=False,
            )[0]
            elapsed_ms = (time.perf_counter() - started) * 1000
            latencies[conf].append(elapsed_ms)

            detections = sorted(
                (
                    (model.names[int(box.cls)], float(box.conf))
                    for box in prediction.boxes
                ),
                key=lambda pair: pair[1],
                reverse=True,
            )
            labels = {label for label, _ in detections}
            top_label, top_score = detections[0] if detections else ("", 0.0)
            gt = item["gt"]

            if gt == "none":
                outcome = "TN" if not detections else "FP"
            elif gt in labels:
                outcome = "TP"
            elif detections:
                outcome = "WRONG"
            else:
                outcome = "FN"

            results.append(
                {
                    "file": item["meta"]["file"],
                    "gt": gt,
                    "conf": f"{conf:.2f}",
                    "pred": top_label,
                    "pred_score": f"{top_score:.4f}",
                    "n_boxes": len(detections),
                    "outcome": outcome,
                    "pred_labels": ";".join(
                        f"{label}:{score:.4f}" for label, score in detections
                    ),
                }
            )

    root.mkdir(parents=True, exist_ok=True)
    with (root / "results.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=RESULT_FIELDS)
        writer.writeheader()
        writer.writerows(results)

    by_conf: dict[str, dict] = {}
    per_class: dict[str, dict] = {}
    fp_classes: dict[str, dict] = {}
    latency_summary: dict[str, dict] = {}

    for conf in confs:
        key = f"{conf:.2f}"
        subset = [row for row in results if row["conf"] == key]

        tp = sum(row["outcome"] == "TP" for row in subset)
        fp = sum(row["outcome"] == "FP" for row in subset)
        fn = sum(row["outcome"] == "FN" for row in subset)
        wrong = sum(row["outcome"] == "WRONG" for row in subset)
        tn = sum(row["outcome"] == "TN" for row in subset)

        precision = tp / (tp + fp + wrong) if tp + fp + wrong else 0.0
        recall = tp / (tp + fn + wrong) if tp + fn + wrong else 0.0
        f1 = (
            2 * precision * recall / (precision + recall)
            if precision + recall
            else 0.0
        )

        by_conf[key] = {
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "wrong_class": wrong,
            "tn": tn,
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
        }

        class_rows: dict[str, dict] = {}
        for class_name in CLASSES:
            class_subset = [row for row in subset if row["gt"] == class_name]
            if not class_subset:
                continue
            class_tp = sum(row["outcome"] == "TP" for row in class_subset)
            class_fn = sum(row["outcome"] == "FN" for row in class_subset)
            class_wrong = sum(row["outcome"] == "WRONG" for row in class_subset)
            denominator = class_tp + class_fn + class_wrong
            class_rows[class_name] = {
                "images": len(class_subset),
                "tp": class_tp,
                "fn": class_fn,
                "wrong_class": class_wrong,
                "recall": round(class_tp / denominator, 4) if denominator else 0.0,
            }
        per_class[key] = class_rows

        fp_counter = Counter(
            row["pred"] for row in subset if row["outcome"] == "FP" and row["pred"]
        )
        fp_classes[key] = dict(sorted(fp_counter.items()))

        values = latencies[conf]
        latency_summary[key] = {
            "mean_ms": round(statistics.mean(values), 1) if values else 0.0,
            "p50_ms": round(statistics.median(values), 1) if values else 0.0,
            "p95_ms": round(p95(values), 1) if values else 0.0,
        }

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "model": str(model_path),
        "model_classes": model_classes,
        "imgsz": args.imgsz,
        "iou": args.iou,
        "images": len(items),
        "labels": dict(sorted(Counter(item["gt"] for item in items).items())),
        "by_conf": by_conf,
        "per_class": per_class,
        "fp_on_healthy": fp_classes,
        "latency_ms": latency_summary,
    }

    with (root / "summary.json").open("w", encoding="utf-8") as handle:
        json.dump(summary, handle, indent=2)
        handle.write("\n")

    header = f"{'conf':>5} {'TP':>3} {'FP':>3} {'FN':>3} {'WRONG':>5} {'TN':>3} {'P':>6} {'R':>6} {'F1':>6}"
    print(f"\n{header}")
    for key, metrics in by_conf.items():
        print(
            f"{key:>5} {metrics['tp']:>3} {metrics['fp']:>3} "
            f"{metrics['fn']:>3} {metrics['wrong_class']:>5} {metrics['tn']:>3} "
            f"{metrics['precision']:>6.3f} {metrics['recall']:>6.3f} "
            f"{metrics['f1']:>6.3f}"
        )

    print(f"\nHasil: {root / 'results.csv'}")
    print(f"Ringkasan: {root / 'summary.json'}")


if __name__ == "__main__":
    main()
