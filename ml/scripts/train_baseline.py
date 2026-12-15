from __future__ import annotations

import argparse
import json
import platform
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import torch


def default_device() -> str:
    if torch.cuda.is_available():
        return "0"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train baseline YOLO11n AgroPest-12")
    parser.add_argument("--model", default="yolo11n.pt", help="Bobot awal")
    parser.add_argument("--data", type=Path, default=Path("ml/data/agropest12.yaml"))
    parser.add_argument("--epochs", type=int, default=50)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--patience", type=int, default=20)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--device", default=default_device())
    parser.add_argument("--project", type=Path, default=Path("ml/runs"))
    parser.add_argument("--name", default="baseline-yolo11n")
    parser.add_argument("--cache", action="store_true", help="Cache gambar di RAM")
    parser.add_argument("--amp", action="store_true", help="Aktifkan AMP (CUDA)")
    parser.add_argument(
        "--eval-test",
        action="store_true",
        help="Evaluasi best.pt di split test setelah training",
    )
    return parser.parse_args()


def metrics_to_dict(metrics: Any) -> dict[str, float]:
    values = getattr(metrics, "results_dict", {}) or {}
    return {str(key): float(value) for key, value in values.items()}


def jsonable(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(key): jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [jsonable(item) for item in value]
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, np.floating):
        return float(value)
    if isinstance(value, np.bool_):
        return bool(value)
    return value


def per_class_ap(metrics: Any) -> dict[str, float]:
    box = getattr(metrics, "box", None)
    if box is None:
        return {}
    names = getattr(metrics, "names", {}) or {}
    index = getattr(box, "ap_class_index", [])
    maps = getattr(box, "maps", [])
    result: dict[str, float] = {}
    for class_id, value in zip(list(index), list(maps)):
        identifier = int(class_id)
        if isinstance(names, dict):
            name = names.get(identifier, str(identifier))
        else:
            name = names[identifier] if identifier < len(names) else str(identifier)
        result[str(name)] = float(value)
    return result


def main() -> None:
    args = parse_args()
    data_path = args.data.resolve()
    if not data_path.is_file():
        raise SystemExit(f"File data YAML tidak ditemukan: {data_path}")

    from ultralytics import YOLO
    import ultralytics

    project = args.project.resolve()
    model = YOLO(args.model)
    model.train(
        data=str(data_path),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        workers=args.workers,
        patience=args.patience,
        seed=args.seed,
        deterministic=True,
        project=str(project),
        name=args.name,
        exist_ok=False,
        pretrained=True,
        plots=True,
        cache=args.cache,
        amp=args.amp,
        verbose=True,
    )

    train_dir = Path(model.trainer.save_dir)
    best_path = train_dir / "weights" / "best.pt"
    if not best_path.is_file():
        raise SystemExit(f"best.pt tidak ditemukan: {best_path}")

    summary: dict[str, Any] = {
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "python": platform.python_version(),
        "torch": torch.__version__,
        "ultralytics": ultralytics.__version__,
        "device": args.device,
        "args": {
            "model": args.model,
            "data": str(data_path),
            "epochs": args.epochs,
            "imgsz": args.imgsz,
            "batch": args.batch,
            "workers": args.workers,
            "patience": args.patience,
            "seed": args.seed,
            "cache": args.cache,
            "amp": args.amp,
        },
        "train": {
            "save_dir": str(train_dir),
            "best": str(best_path),
            "metrics": jsonable(getattr(model.trainer, "metrics", {}) or {}),
        },
    }

    if args.eval_test:
        best_model = YOLO(str(best_path))
        test_metrics = best_model.val(
            data=str(data_path),
            split="test",
            imgsz=args.imgsz,
            batch=args.batch,
            device=args.device,
            project=str(project),
            name=f"{args.name}-test",
            plots=True,
            verbose=True,
        )
        test_dir = Path(
            getattr(test_metrics, "save_dir", project / f"{args.name}-test")
        )
        summary["test"] = {
            "save_dir": str(test_dir),
            "metrics": metrics_to_dict(test_metrics),
            "per_class_map50_95": per_class_ap(test_metrics),
        }

    summary_path = train_dir / "baseline-summary.json"
    summary_path.write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"\nRingkasan training: {summary_path}")


if __name__ == "__main__":
    main()
