BRANCH:

main
--> Login
--> Register
--> BMKG API

feat/recommendation-engine
--> Branch AI Alta

feat/gemini-test-integrate
--> Branch AI Test Andre (Pake Gemini)

## ADR-001 — Runtime Inference Hama

- **Status:** Accepted
- **Tanggal:** 2026-12-12
- **Konteks:** Model YOLO dilatih dan diekspor di Python; backend utama NestJS 12; service inference tidak boleh public; Ultralytics berlisensi AGPL-3.0.
- **Keputusan:** Python 3.12 + FastAPI + Ultralytics sebagai service terpisah di `inference/`. NestJS memanggil `POST /predict` (multipart) dan `GET /health` melalui HTTP internal.
- **Konsekuensi:**
  - Perlu service/container Python tambahan (RAM sekitar 1 GB).
  - Model di-load sekali saat startup dan di-warmup.
  - Response memakai bbox normalized 0–1 dan `model_version`.
  - Perlu timeout, retry, dan contract test di NestJS.
  - AGPL: aman untuk open-source/akademik; komersial perlu lisensi Ultralytics atau model permisif.
- **Alternatif ditolak:**
  - ONNX Runtime di NestJS: preprocessing, NMS, dan post-processing harus dibuat manual.
  - Hosted API: biaya, privasi, dan vendor lock-in.
