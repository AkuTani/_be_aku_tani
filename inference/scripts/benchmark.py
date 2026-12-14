"""Benchmark latency inferensi model hama AkuTani.

Jalankan dari folder inference/:
    python scripts/benchmark.py
    python scripts/benchmark.py --device cpu
    python scripts/benchmark.py --device mps
    python scripts/benchmark.py --device cuda:0
    python scripts/benchmark.py --image ../ml/field-test/external/images/pos_11_wasps.jpeg
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from pathlib import Path

from PIL import Image, ImageOps
from ultralytics import YOLO

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.predictor import resolve_device  # noqa: E402


def p95(values: list[float]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, int(len(ordered) * 0.95))
    return ordered[index]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--model",
        type=Path,
        default=ROOT / "models" / "best.onnx",
        help="Path model (.onnx atau .pt).",
    )
    parser.add_argument(
        "--image",
        type=Path,
        default=ROOT / "test" / "fixtures" / "wasp.jpg",
        help="Gambar uji. Kalau tidak ada, pakai gambar sintetis 1280x960.",
    )
    parser.add_argument(
        "--device",
        default="cpu",
        help="cpu, mps, cuda:0, atau auto.",
    )
    parser.add_argument("--runs", type=int, default=30)
    parser.add_argument("--warmup", type=int, default=5)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--conf", type=float, default=0.35)
    parser.add_argument("--iou", type=float, default=0.5)
    parser.add_argument("--max-det", type=int, default=20)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    model_path: Path = args.model
    if not model_path.exists():
        raise SystemExit(f"Model tidak ditemukan: {model_path}")

    device = resolve_device(args.device, model_path=model_path)
    model = YOLO(str(model_path))

    if args.image.is_file():
        with Image.open(args.image) as raw:
            image = ImageOps.exif_transpose(raw).convert("RGB")
        source = str(args.image)
    else:
        print(
            f"Warning: gambar tidak ditemukan: {args.image}; "
            "memakai gambar sintetis 1280x960.",
            file=sys.stderr,
        )
        image = Image.new("RGB", (1280, 960), (114, 114, 114))
        source = "synthetic 1280x960"

    for _ in range(max(0, args.warmup)):
        model.predict(
            image,
            imgsz=args.imgsz,
            conf=args.conf,
            iou=args.iou,
            max_det=args.max_det,
            device=device,
            verbose=False,
        )

    times: list[float] = []
    for _ in range(max(1, args.runs)):
        started = time.perf_counter()
        model.predict(
            image,
            imgsz=args.imgsz,
            conf=args.conf,
            iou=args.iou,
            max_det=args.max_det,
            device=device,
            verbose=False,
        )
        times.append((time.perf_counter() - started) * 1000)

    result = {
        "model": str(model_path),
        "source": source,
        "device": device,
        "imgsz": args.imgsz,
        "conf": args.conf,
        "iou": args.iou,
        "max_det": args.max_det,
        "warmup": args.warmup,
        "runs": args.runs,
        "mean_ms": round(statistics.mean(times), 1),
        "p50_ms": round(statistics.median(times), 1),
        "p95_ms": round(p95(times), 1),
        "min_ms": round(min(times), 1),
        "max_ms": round(max(times), 1),
    }

    output = json.dumps(result, indent=2)
    print(output)
    (ROOT / "benchmark.json").write_text(output + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
