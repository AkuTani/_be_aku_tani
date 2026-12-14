from __future__ import annotations

import argparse
import csv
import json
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from itertools import combinations
from pathlib import Path

import numpy as np
import yaml
from PIL import Image

if not hasattr(np, "bitwise_count"):
    raise SystemExit("Skrip ini membutuhkan numpy >= 2.0 (np.bitwise_count).")

SPLITS = ("train", "valid", "test")
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
HASH_SIZE = 8
HASH_INPUT_SIZE = 32  


def dct_matrix(n: int) -> np.ndarray:
    """Matriks DCT-II orthonormal n x n."""
    k = np.arange(n, dtype=np.float64)[:, None]
    i = np.arange(n, dtype=np.float64)[None, :]
    alpha = np.full((n, 1), np.sqrt(2.0 / n), dtype=np.float64)
    alpha[0, 0] = np.sqrt(1.0 / n)
    return alpha * np.cos(np.pi * k * (2.0 * i + 1.0) / (2.0 * n))


_DCT = dct_matrix(HASH_INPUT_SIZE)


def phash64(path: Path) -> int:
    """Perceptual hash 64-bit. Semakin kecil Hamming distance, semakin mirip."""
    with Image.open(path) as image:
        gray = image.convert("L").resize(
            (HASH_INPUT_SIZE, HASH_INPUT_SIZE), Image.Resampling.LANCZOS
        )
        pixels = np.asarray(gray, dtype=np.float64)
    coeffs = _DCT @ pixels @ _DCT.T
    low = coeffs[:HASH_SIZE, :HASH_SIZE]
    median = float(np.median(low.ravel()[1:]))
    bits = (low > median).ravel()
    return int.from_bytes(np.packbits(bits).tobytes(), "big")


@dataclass
class SplitAudit:
    split: str
    images: int = 0
    labels: int = 0
    boxes: int = 0
    empty_labels: list[str] = field(default_factory=list)
    missing_labels: list[str] = field(default_factory=list)
    missing_images: list[str] = field(default_factory=list)
    duplicate_stems: list[str] = field(default_factory=list)
    corrupt: list[dict[str, str]] = field(default_factory=list)
    malformed_lines: list[str] = field(default_factory=list)
    bad_class: list[str] = field(default_factory=list)
    bad_bbox: list[str] = field(default_factory=list)
    degenerate_bbox: list[str] = field(default_factory=list)
    class_counts: Counter[int] = field(default_factory=Counter)
    hashes: dict[str, int] = field(default_factory=dict)


def load_class_names(path: Path) -> tuple[list[str], int | None]:
    if not path.is_file():
        return [], None
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    names = data.get("names")
    if isinstance(names, dict):
        names = [names[key] for key in sorted(names, key=lambda value: int(value))]
    elif not isinstance(names, list):
        names = []
    names = [str(name) for name in names]
    nc = data.get("nc")
    nc = int(nc) if nc is not None else (len(names) or None)
    return names, nc


def audit_split(root: Path, split: str, nc: int | None) -> SplitAudit:
    image_dir = root / split / "images"
    label_dir = root / split / "labels"
    result = SplitAudit(split=split)

    if not image_dir.is_dir():
        raise SystemExit(f"Folder gambar tidak ditemukan: {image_dir}")

    images: dict[str, Path] = {}
    for path in sorted(image_dir.iterdir()):
        if path.is_file() and path.suffix.lower() in IMAGE_EXTS:
            if path.stem in images:
                result.duplicate_stems.append(path.stem)
            images[path.stem] = path

    labels: dict[str, Path] = {}
    if label_dir.is_dir():
        for path in sorted(label_dir.iterdir()):
            if path.is_file() and path.suffix.lower() == ".txt":
                labels[path.stem] = path

    result.images = len(images)
    result.labels = len(labels)
    result.missing_labels = sorted(set(images) - set(labels))
    result.missing_images = sorted(set(labels) - set(images))

    for stem, path in images.items():
        try:
            result.hashes[stem] = phash64(path)
        except Exception as exc: 
            result.corrupt.append(
                {
                    "image": str(path.relative_to(root)),
                    "error": f"{type(exc).__name__}: {exc}",
                }
            )

    for stem, path in labels.items():
        try:
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError as exc:
            result.malformed_lines.append(f"{path.name}: {exc}")
            continue

        content = [line for line in lines if line.strip()]
        if not content:
            result.empty_labels.append(stem)
            continue

        for line_number, line in enumerate(content, start=1):
            parts = line.split()
            where = f"{path.name}:{line_number}"
            if len(parts) != 5:
                result.malformed_lines.append(where)
                continue
            try:
                class_id = int(parts[0])
                x, y, width, height = (float(value) for value in parts[1:])
            except ValueError:
                result.malformed_lines.append(where)
                continue
            if class_id < 0 or (nc is not None and class_id >= nc):
                result.bad_class.append(where)
                continue
            if not all(0.0 <= value <= 1.0 for value in (x, y, width, height)):
                result.bad_bbox.append(where)
                continue
            if width <= 0.0 or height <= 0.0:
                result.degenerate_bbox.append(where)
                continue
            result.boxes += 1
            result.class_counts[class_id] += 1

    return result


def find_duplicates(
    audits: list[SplitAudit], threshold: int, max_pairs: int
) -> tuple[
    list[list[tuple[str, str]]],
    list[list[tuple[str, str]]],
    list[dict[str, object]],
    Counter,
]:
    items = [
        (audit.split, stem, value)
        for audit in audits
        for stem, value in audit.hashes.items()
    ]

    exact: dict[int, list[tuple[str, str]]] = defaultdict(list)
    for split, stem, value in items:
        exact[value].append((split, stem))
    exact_groups = [group for group in exact.values() if len(group) > 1]
    cross_exact_groups = [
        group for group in exact_groups if len({split for split, _ in group}) > 1
    ]

    split_items = {
        split: [
            (stem, value)
            for item_split, stem, value in items
            if item_split == split
        ]
        for split in SPLITS
    }

    near_counts: Counter[tuple[str, str]] = Counter()
    cross_pairs: list[dict[str, object]] = []
    for split_a, split_b in combinations(SPLITS, 2):
        entries_a = split_items[split_a]
        entries_b = split_items[split_b]
        if not entries_a or not entries_b:
            continue
        hashes_a = np.array([value for _, value in entries_a], dtype=np.uint64)
        hashes_b = np.array([value for _, value in entries_b], dtype=np.uint64)
        for start in range(0, len(hashes_a), 512):
            chunk = hashes_a[start : start + 512]
            distances = np.bitwise_count(chunk[:, None] ^ hashes_b[None, :])
            rows, columns = np.nonzero(distances <= threshold)
            for row, column in zip(rows.tolist(), columns.tolist()):
                near_counts[(split_a, split_b)] += 1
                if len(cross_pairs) < max_pairs:
                    cross_pairs.append(
                        {
                            "split_a": split_a,
                            "image_a": entries_a[start + row][0],
                            "split_b": split_b,
                            "image_b": entries_b[column][0],
                            "distance": int(distances[row, column]),
                        }
                    )

    return exact_groups, cross_exact_groups, cross_pairs, near_counts


def truncate(values: list[str], limit: int = 20) -> str:
    if not values:
        return "-"
    shown = ", ".join(f"`{value}`" for value in values[:limit])
    if len(values) > limit:
        shown += f", ... dan {len(values) - limit} lainnya"
    return shown


def render_report(
    root: Path,
    names: list[str],
    audits: list[SplitAudit],
    exact_groups: list[list[tuple[str, str]]],
    cross_exact_groups: list[list[tuple[str, str]]],
    cross_pairs: list[dict[str, object]],
    near_counts: Counter,
    threshold: int,
    max_pairs: int,
    generated_at: str,
) -> str:
    totals = {
        "images": sum(audit.images for audit in audits),
        "labels": sum(audit.labels for audit in audits),
        "boxes": sum(audit.boxes for audit in audits),
        "empty": sum(len(audit.empty_labels) for audit in audits),
        "corrupt": sum(len(audit.corrupt) for audit in audits),
        "malformed": sum(len(audit.malformed_lines) for audit in audits),
        "bad_class": sum(len(audit.bad_class) for audit in audits),
        "bad_bbox": sum(len(audit.bad_bbox) for audit in audits),
        "degenerate": sum(len(audit.degenerate_bbox) for audit in audits),
    }
    max_class_id = max(
        [class_id for audit in audits for class_id in audit.class_counts] or [0]
    )
    class_count = max(len(names), max_class_id + 1)

    lines: list[str] = [
        "# Audit Dataset AgroPest-12",
        "",
        f"- Dibuat: `{generated_at}`",
        f"- Data root: `{root}`",
        f"- Hash: pHash 64-bit, ambang near-duplicate: `{threshold}`",
        "",
        "## Ringkasan",
        "",
        "| Split | Gambar | Label | Box | Label kosong | Label hilang | Gambar hilang | Rusak |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for audit in audits:
        lines.append(
            f"| {audit.split} | {audit.images} | {audit.labels} | {audit.boxes} | "
            f"{len(audit.empty_labels)} | {len(audit.missing_labels)} | "
            f"{len(audit.missing_images)} | {len(audit.corrupt)} |"
        )
    lines.append(
        f"| **total** | **{totals['images']}** | **{totals['labels']}** | "
        f"**{totals['boxes']}** | **{totals['empty']}** | - | - | **{totals['corrupt']}** |"
    )

    lines += [
        "",
        "## Distribusi Kelas",
        "",
        "| ID | Kelas | train | valid | test | total |",
        "|---:|---|---:|---:|---:|---:|",
    ]
    for class_id in range(class_count):
        name = names[class_id] if class_id < len(names) else f"class_{class_id}"
        values = {
            audit.split: audit.class_counts.get(class_id, 0) for audit in audits
        }
        lines.append(
            f"| {class_id} | {name} | {values['train']} | {values['valid']} | "
            f"{values['test']} | {sum(values.values())} |"
        )

    lines += [
        "",
        "## Temuan",
        "",
        f"- Baris label tidak valid: **{totals['malformed']}**",
        f"- Class ID di luar rentang: **{totals['bad_class']}**",
        f"- BBox di luar 0–1: **{totals['bad_bbox']}**",
        f"- BBox degenerate (lebar/tinggi ≤ 0): **{totals['degenerate']}**",
        f"- Gambar korup: **{totals['corrupt']}**",
        "",
    ]

    for audit in audits:
        if audit.empty_labels:
            lines.append(
                f"- Label kosong `{audit.split}` ({len(audit.empty_labels)}): "
                f"{truncate(audit.empty_labels)}"
            )
    for audit in audits:
        if audit.missing_labels:
            lines.append(
                f"- Gambar tanpa label `{audit.split}` ({len(audit.missing_labels)}): "
                f"{truncate(audit.missing_labels)}"
            )
    for audit in audits:
        if audit.corrupt:
            lines.append(
                f"- Gambar korup `{audit.split}` ({len(audit.corrupt)}): "
                f"{truncate([item['image'] for item in audit.corrupt])}"
            )

    cross_near_total = sum(near_counts.values())
    lines += [
        "",
        "## Duplikat dan Leakage",
        "",
        f"- Grup duplikat exact: **{len(exact_groups)}**",
        f"- Grup duplikat exact lintas split: **{len(cross_exact_groups)}**",
        f"- Pasangan near-duplicate lintas split (≤ {threshold}): **{cross_near_total}**",
    ]
    for (split_a, split_b), count in sorted(near_counts.items()):
        lines.append(f"  - {split_a} ↔ {split_b}: {count}")
    if len(cross_pairs) >= max_pairs:
        lines.append(
            f"- CSV dibatasi {max_pairs} pasangan pertama; angka di atas tetap total."
        )

    examples = cross_pairs[:10]
    if examples:
        lines += [
            "",
            "Contoh pasangan lintas split:",
            "",
            "| Split A | Gambar A | Split B | Gambar B | Distance |",
            "|---|---|---|---|---:|",
        ]
        for pair in examples:
            lines.append(
                f"| {pair['split_a']} | `{pair['image_a']}` | {pair['split_b']} | "
                f"`{pair['image_b']}` | {pair['distance']} |"
            )

    lines += [
        "",
        "## Rekomendasi",
        "",
        "1. Hapus dari `train` gambar yang duplikat dengan `valid`/`test`; jangan "
        "mengubah `test` agar evaluasi tetap bersih.",
        "2. Tentukan apakah label kosong dipertahankan sebagai background atau dibuang.",
        "3. Perbaiki atau buang baris label yang tidak valid sebelum training.",
        "4. Periksa kembali pasangan near-duplicate dengan distance kecil; kemungkinan "
        "besar itu augmented copy atau frame yang sama.",
        "5. Setelah audit bersih, lanjut ke training baseline YOLO11n.",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit dataset YOLO AgroPest-12")
    parser.add_argument("--data-root", type=Path, default=Path("ml/data/raw"))
    parser.add_argument("--out", type=Path, default=Path("ml/audit"))
    parser.add_argument(
        "--data-yaml",
        type=Path,
        default=None,
        help="Default: <data-root>/data.yaml",
    )
    parser.add_argument(
        "--hash-threshold",
        type=int,
        default=6,
        help="Hamming distance maksimum untuk dianggap near-duplicate",
    )
    parser.add_argument(
        "--max-pairs",
        type=int,
        default=5000,
        help="Batas pasangan yang ditulis ke CSV",
    )
    args = parser.parse_args()

    root = args.data_root.resolve()
    if not root.is_dir():
        raise SystemExit(f"Data root tidak ditemukan: {root}")

    yaml_path = args.data_yaml.resolve() if args.data_yaml else root / "data.yaml"
    names, nc = load_class_names(yaml_path)
    audits = [audit_split(root, split, nc) for split in SPLITS]

    for audit in audits:
        if audit.bad_class:
            print(
                f"Peringatan: {len(audit.bad_class)} class ID tidak valid di {audit.split}"
            )

    exact_groups, cross_exact_groups, cross_pairs, near_counts = find_duplicates(
        audits, args.hash_threshold, args.max_pairs
    )

    generated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    args.out.mkdir(parents=True, exist_ok=True)

    report = render_report(
        root=root,
        names=names,
        audits=audits,
        exact_groups=exact_groups,
        cross_exact_groups=cross_exact_groups,
        cross_pairs=cross_pairs,
        near_counts=near_counts,
        threshold=args.hash_threshold,
        max_pairs=args.max_pairs,
        generated_at=generated_at,
    )
    report_path = args.out / "audit-report.md"
    report_path.write_text(report, encoding="utf-8")

    summary = {
        "generated_at": generated_at,
        "data_root": str(root),
        "data_yaml": str(yaml_path),
        "class_names": names,
        "hash": "phash-64",
        "near_duplicate_threshold": args.hash_threshold,
        "splits": {
            audit.split: {
                "images": audit.images,
                "labels": audit.labels,
                "boxes": audit.boxes,
                "empty_labels": audit.empty_labels,
                "missing_labels": audit.missing_labels,
                "missing_images": audit.missing_images,
                "duplicate_stems": audit.duplicate_stems,
                "corrupt": audit.corrupt,
                "malformed_lines": audit.malformed_lines,
                "bad_class": audit.bad_class,
                "bad_bbox": audit.bad_bbox,
                "degenerate_bbox": audit.degenerate_bbox,
                "class_counts": {
                    str(class_id): count
                    for class_id, count in sorted(audit.class_counts.items())
                },
            }
            for audit in audits
        },
        "duplicates": {
            "exact_groups": len(exact_groups),
            "cross_split_exact_groups": len(cross_exact_groups),
            "cross_split_near_pairs": sum(near_counts.values()),
            "cross_split_near_by_pair": {
                f"{split_a}-{split_b}": count
                for (split_a, split_b), count in sorted(near_counts.items())
            },
            "examples": cross_pairs[:50],
        },
    }
    summary_path = args.out / "audit-summary.json"
    summary_path.write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    csv_path = args.out / "cross-split-duplicates.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=["split_a", "image_a", "split_b", "image_b", "distance"],
        )
        writer.writeheader()
        writer.writerows(cross_pairs)

    print(f"Laporan  : {report_path}")
    print(f"Ringkasan: {summary_path}")
    print(f"CSV      : {csv_path}")
    print(
        "Total gambar: "
        f"{sum(audit.images for audit in audits)}, "
        f"box: {sum(audit.boxes for audit in audits)}, "
        f"duplikat exact: {len(exact_groups)}, "
        f"near-duplicate lintas split: {sum(near_counts.values())}"
    )


if __name__ == "__main__":
    main()
