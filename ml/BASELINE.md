# Baseline YOLO11n — AgroPest-12

## Setup

- Tanggal: 2026-12-12
- Commit training: f3774db
- Commit evaluasi: 5be783c
- Ultralytics: 8.4.234
- Torch: 2.11.0+cu130
- GPU training: Kaggle Tesla T4
- Epochs / imgsz / batch / seed: 50 / 640 / 32 / 42
- Data: 11.494 train / 1.095 valid / 546 test

## Hasil Test

| Metrik                | Nilai |
| --------------------- | ----: |
| Precision             | 0.777 |
| Recall                | 0.748 |
| mAP50                 | 0.751 |
| mAP50-95              | 0.441 |
| Macro F1              | 0.757 |
| Confidence F1 terbaik | 0.287 |

## Per-class

Detail lengkap: `ml/results/test-per-class.csv`.

Kelas terbaik:

- Wasps: F1 0.966
- Weevils: F1 0.962
- Bees: F1 0.918
- Moths: F1 0.911

Kelas terlemah:

- Earthworms: F1 0.452
- Caterpillars: F1 0.545
- Beetles: F1 0.669
- Slugs: F1 0.666

## Artefak

- Bobot: `ml/runs/baseline-yolo11n-e50/weights/best.pt`
- Metrik: `ml/results/test-metrics.json`
- Per-class: `ml/results/test-per-class.csv`
- Confusion matrix: `ml/results/figures/yolo11n/confusion_matrix_normalized.png`
- F1 curve: `ml/results/figures/yolo11n/BoxF1_curve.png`

## Perbandingan Iterasi

Perbandingan dengan YOLO11s ada di `ml/ITERATIONS.md`.
