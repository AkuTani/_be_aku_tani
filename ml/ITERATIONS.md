# Iterasi Model — AgroPest-12

Dokumen ini membandingkan baseline YOLO11n dengan iterasi pertama YOLO11s
pada test set yang sama: 546 gambar, 12 kelas. Test set tidak diubah.

## Setup

| Item                 | Nilai                                |
| -------------------- | ------------------------------------ |
| Dataset              | AgroPest-12                          |
| Train / Valid / Test | 11.494 / 1.095 / 546                 |
| Input size           | 640                                  |
| Seed                 | 42                                   |
| GPU                  | Kaggle Tesla T4 16 GB                |
| Ultralytics          | 8.4.234 (YOLO11n), 8.4.235 (YOLO11s) |
| Torch                | 2.11.0+cu130                         |
| AMP                  | Ya                                   |
| Batch                | 32                                   |

## Hasil Test

| Run       | Model   | Epochs | Best epoch | Precision | Recall | mAP50 | mAP50-95 | Macro F1 |
| --------- | ------- | -----: | ---------: | --------: | -----: | ----: | -------: | -------: |
| Baseline  | YOLO11n |     50 |         33 |     0.777 |  0.748 | 0.751 |    0.441 |    0.757 |
| Iterasi 1 | YOLO11s |     46 |         26 |     0.876 |  0.691 | 0.769 |    0.461 |    0.760 |

Catatan:

- YOLO11s berhenti lebih awal pada epoch 46 karena EarlyStopping (`patience=20`).
- Model terbaik YOLO11s tersimpan dari epoch 26.
- Macro F1 dihitung dari F1 per kelas pada threshold F1 terbaik masing-masing kelas.
- Precision/Recall di tabel adalah nilai pada operating point evaluasi Ultralytics,
  bukan threshold deployment final.

## Per-class AP50-95

| Kelas        | YOLO11n | YOLO11s | Selisih |
| ------------ | ------: | ------: | ------: |
| Ants         |   0.285 |   0.340 |  +0.054 |
| Bees         |   0.422 |   0.424 |  +0.002 |
| Beetles      |   0.388 |   0.396 |  +0.008 |
| Caterpillars |   0.264 |   0.239 |  −0.025 |
| Earthworms   |   0.213 |   0.268 |  +0.054 |
| Earwigs      |   0.335 |   0.409 |  +0.074 |
| Grasshoppers |   0.318 |   0.346 |  +0.028 |
| Moths        |   0.744 |   0.764 |  +0.020 |
| Slugs        |   0.393 |   0.397 |  +0.005 |
| Snails       |   0.599 |   0.640 |  +0.041 |
| Wasps        |   0.621 |   0.627 |  +0.007 |
| Weevils      |   0.704 |   0.688 |  −0.016 |

YOLO11s menang di 10 dari 12 kelas. Peningkatan terbesar ada di Earwigs,
Ants, Earthworms, dan Snails. Penurunan terjadi di Caterpillars dan Weevils.

## Per-class F1

| Kelas        | YOLO11n | YOLO11s |
| ------------ | ------: | ------: |
| Ants         |   0.765 |   0.809 |
| Bees         |   0.918 |   0.850 |
| Beetles      |   0.669 |   0.710 |
| Caterpillars |   0.545 |   0.479 |
| Earthworms   |   0.452 |   0.574 |
| Earwigs      |   0.716 |   0.714 |
| Grasshoppers |   0.677 |   0.653 |
| Moths        |   0.911 |   0.940 |
| Slugs        |   0.666 |   0.619 |
| Snails       |   0.842 |   0.846 |
| Wasps        |   0.966 |   0.966 |
| Weevils      |   0.962 |   0.961 |

## Analisis

- mAP50-95 naik 0,020 atau sekitar 4,8% secara relatif.
- Precision naik 0,099; false positive berkurang.
- Recall turun 0,057; YOLO11s lebih sering melewatkan hama.
- Macro F1 hampir sama: 0,757 vs 0,760.
- Penurunan recall terbesar ada di Caterpillars, Bees, Earwigs, dan Slugs.
- Kenaikan AP terbesar ada di Earwigs, Ants, Earthworms, dan Snails.

Trade-off utama:

- YOLO11s lebih konservatif: lebih sedikit salah tuduh, tetapi lebih banyak
  hama yang terlewat.
- YOLO11n lebih sensitif: lebih banyak hama tertangkap, tetapi lebih banyak
  false positive.

## External Validation 20 Gambar

Kedua model diuji pada 20 gambar eksternal: 12 positif dari iNaturalist dan 8
daun sehat dari PlantVillage. Evaluasi dilakukan pada level gambar.

| Model | Confidence | TP | FP | FN | TN | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| YOLO11n | 0.25 | 10 | 0 | 2 | 8 | 1.000 | 0.833 | 0.909 |
| YOLO11n | 0.40 | 10 | 0 | 2 | 8 | 1.000 | 0.833 | 0.909 |
| YOLO11s | 0.25 | 7 | 10 | 5 | 3 | 0.412 | 0.583 | 0.483 |
| YOLO11s | 0.40 | 6 | 7 | 6 | 4 | 0.462 | 0.500 | 0.480 |

Hasil ini berlawanan dengan test Kaggle. YOLO11s lebih baik di test Kaggle,
tetapi YOLO11n jauh lebih baik pada 20 gambar eksternal. YOLO11s menghasilkan
false positive pada 5 dari 8 daun sehat.

Detail: `ml/FIELD_TEST.md`.

## Keputusan

- Kandidat awal berdasarkan test Kaggle: YOLO11s.
- Setelah external validation: **kandidat sementara YOLO11n**.
- Alasan: F1 external 0,909 vs 0,483; precision 1,000 vs 0,412; tidak ada false
  positive pada 8 daun sehat.
- YOLO11s belum dipilih meskipun mAP Kaggle lebih tinggi.
- Keputusan final menunggu field test 20–50 foto HP.
- Threshold awal YOLO11n: 0.25–0.40.
- Catatan: sampel external hanya 20 gambar; jangan jadikan satu-satunya dasar
  keputusan.

## Artefak

YOLO11n:

- Ringkasan: `ml/results/baseline-summary.json`
- Metrik test: `ml/results/test-metrics.json`
- Per-class: `ml/results/test-per-class.csv`
- Gambar: `ml/results/figures/yolo11n/`
- Bobot: `ml/runs/baseline-yolo11n-e50/weights/best.pt` (gitignored)

YOLO11s:

- Ringkasan: `ml/results/baseline-yolo11s-e50.json`
- Metrik test: `ml/results/iterations/yolo11s/test-metrics.json`
- Per-class: `ml/results/iterations/yolo11s/test-per-class.csv`
- Gambar: `ml/results/figures/yolo11s/`
- Bobot: `ml/runs/baseline-yolo11s-e50/weights/best.pt` (gitignored)
