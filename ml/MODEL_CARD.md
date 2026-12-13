# Model Card — AkuTani Pest Detection

## Ringkasan

- Nama: `aku-tani-pest-yolo11n`
- Versi: `1.0.0`
- Tanggal: 2026-12-13
- Task: object detection (bounding box)
- Arsitektur: YOLO11n
- Input: 640 × 640
- Jumlah kelas: 12
- Framework: Ultralytics 8.4.234
- Torch: 2.11.0+cu130
- Lisensi model: AGPL-3.0

## Dataset

- Nama: AgroPest-12
- Train / Valid / Test: 11.494 / 1.095 / 546
- Sumber: Kaggle `rupankarmajumdar/crop-pests-dataset`
- Lisensi dataset: MIT
- Sitasi: Rupankar Majumdar, “AgroPest-12: A 12-Class Image Dataset of Crop Insects and Pests,” Kaggle, 2025.

## Training

- GPU: Kaggle Tesla T4
- Epochs: 50
- Best epoch: 33
- Batch: 32
- Image size: 640
- Seed: 42
- AMP: Ya

## Metrik Test

| Metrik    | Nilai |
| --------- | ----: |
| Precision | 0.777 |
| Recall    | 0.748 |
| mAP50     | 0.751 |
| mAP50-95  | 0.441 |
| Macro F1  | 0.757 |

Kelas terbaik: Wasps, Weevils, Bees, Moths.

Kelas terlemah: Earthworms, Caterpillars, Ants, Grasshoppers.

## External Validation

- 20 gambar: 12 positif, 8 negatif
- YOLO11n F1: 0.909 pada confidence 0.25
- YOLO11s F1: 0.483 pada confidence 0.25
- YOLO11s menghasilkan false positive pada 5 dari 8 daun sehat
- Field test foto HP: **belum dijalankan**

## Pemilihan Model

YOLO11n dipilih sebagai kandidat sementara karena performa external validation
jauh lebih baik daripada YOLO11s. Keputusan final menunggu field test foto HP.

## Keterbatasan

- Domain shift antara gambar Kaggle dan foto lapangan.
- Dataset berisi 12 kelas fauna umum, bukan semua hama Indonesia.
- Bees, Earthworms, dan Wasps bukan hama.
- Hama kecil dan objek terhalang daun berisiko tidak terdeteksi.
- Field test foto HP belum dilakukan.
- External validation hanya 20 gambar dan tidak memiliki bounding box ground truth.
- Lisensi Ultralytics AGPL-3.0; penggunaan komersial perlu ditinjau.

## Artefak

- `ml/artifacts/yolo11n/best.pt`
- `ml/artifacts/yolo11n/best.onnx`
- `ml/classes.json`
- SHA256 `best.pt`: `92410c9438abeddeaa257136c7f4af08b596169b7cb605f7dbed0834e0dc9582`
- SHA256 `best.onnx`: `d465b7bc000d93e78692a7bcd6c867f196babb904ece72a65afd11ab22e1d4b8`

## Contoh Penggunaan

```python
from ultralytics import YOLO

model = YOLO("ml/artifacts/yolo11n/best.onnx")
results = model("foto.jpg", imgsz=640, conf=0.25)
```
