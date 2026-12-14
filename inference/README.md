# AkuTani Inference Service

Service Python (FastAPI + Ultralytics) untuk mendeteksi hama dari foto daun.
Dipanggil oleh backend NestJS melalui HTTP internal.

Status model: **provisional** — field test foto HP belum dijalankan.

## Prasyarat

- Python 3.12
- `uv` (atau venv biasa)
- Model di `inference/models/best.onnx` (lihat `models/README.md`)

## Menjalankan

Dari folder `inference/`:

```powershell
.\run.ps1
```

Atau manual dari root repo:

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv\Scripts\python.exe -r inference\requirements.txt
cd inference
Copy-Item .env.example .env
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Tanpa reload (untuk background/produksi lokal):

```powershell
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Jalankan **satu worker** saja; setiap worker memuat model sendiri.

## Environment

Salin `.env.example` menjadi `.env`. `.env` di-ignore git.

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `PEST_MODEL_PATH` | `models/best.onnx` | Relatif terhadap folder `inference/` atau path absolut |
| `PEST_MODEL_VERSION` | `1.0.0` | Versi model di response |
| `PEST_MODEL_STATUS` | `provisional` | `provisional` / `final` |
| `PEST_CONFIDENCE_THRESHOLD` | `0.35` | Confidence minimum deteksi |
| `PEST_IOU_THRESHOLD` | `0.5` | IoU NMS |
| `PEST_IMGSZ` | `640` | Ukuran input model (fixed 640) |
| `PEST_MAX_IMAGE_MB` | `8` | Batas ukuran upload |
| `PEST_MAX_DIMENSION` | `8000` | Batas lebar/tinggi gambar (px) |
| `PEST_MAX_DETECTIONS` | `20` | Maksimal deteksi per gambar |

## Endpoint

### `GET /health`

200 saat model siap, 503 saat model belum siap.

```json
{
  "status": "ok",
  "ready": true,
  "model_version": "1.0.0",
  "model_status": "provisional",
  "imgsz": 640,
  "classes": ["Ants", "Bees", "Beetles", "Caterpillars", "Earthworms", "Earwigs", "Grasshoppers", "Moths", "Slugs", "Snails", "Wasps", "Weevils"],
  "uptime_s": 12.3
}
```

### `POST /predict`

`multipart/form-data`, field `file`.

```json
{
  "model_version": "1.0.0",
  "model_status": "provisional",
  "image": { "width": 1280, "height": 960 },
  "detections": [
    {
      "label": "Caterpillars",
      "confidence": 0.626,
      "bbox": { "x1": 0.11, "y1": 0.32, "x2": 0.79, "y2": 0.53 }
    }
  ],
  "count": 1,
  "latency_ms": 245
}
```

`bbox` normalized 0–1 terhadap ukuran gambar asli. Tanpa deteksi tetap 200 dengan `detections: []`.

### Error

```json
{ "error": { "code": "INVALID_FILE_TYPE", "message": "Hanya JPEG, PNG, atau WebP." } }
```

| HTTP | Kode | Kapan |
| --- | --- | --- |
| 400 | `EMPTY_FILE`, `INVALID_FILE_TYPE` | File kosong / bukan JPEG, PNG, WebP |
| 413 | `FILE_TOO_LARGE` | Melebihi `PEST_MAX_IMAGE_MB` |
| 422 | `IMAGE_TOO_LARGE`, `UNDECODABLE_IMAGE` | Dimensi berlebih / gambar rusak |
| 503 | `MODEL_NOT_READY` | Model belum siap |
| 500 | `INFERENCE_FAILED` | Error internal saat inferensi |

## Uji manual

```powershell
curl.exe -s http://127.0.0.1:8000/health
curl.exe -s -F "file=@..\ml\field-test\external\images\pos_04_caterpillars.jpg" http://127.0.0.1:8000/predict
curl.exe -s -F "file=@..\ml\scripts\field_test.py" http://127.0.0.1:8000/predict
```

## Test dan benchmark

Dari folder `inference/`:

```powershell
..\.venv\Scripts\python.exe -m pytest
..\.venv\Scripts\python.exe scripts\benchmark.py --image ..\ml\field-test\external\images\pos_04_caterpillars.jpg
```

Benchmark menulis `benchmark.json` (mean, p50, p95).

## Struktur

```text
inference/
  app/
    __init__.py
    config.py       # environment & default
    main.py         # FastAPI, /health, /predict
    predictor.py    # load model sekali, warmup, normalisasi bbox
    schemas.py      # kontrak response
    validation.py   # magic bytes, ukuran, decode aman
  models/
    best.onnx       # gitignored
    best.pt         # gitignored
    README.md
  scripts/
    benchmark.py
  test/
    test_api.py
  requirements.txt
  pytest.ini
  run.ps1
  .env.example
```

## Batasan

- Model dilatih pada AgroPest-12 (12 kelas fauna, bukan semua hama Indonesia).
- Bees, Earthworms, Wasps bukan hama; pemetaan ke katalog dilakukan di NestJS.
- Belum diuji pada foto HP lapangan; status tetap `provisional`.
- Lisensi Ultralytics AGPL-3.0.
