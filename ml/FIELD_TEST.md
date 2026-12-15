# Field Test — AgroPest-12

## Status

- External validation 20 gambar: **selesai** (2026-12-13).
- Field test foto HP 20–50 gambar: **belum**.

External validation bukan pengganti field test. Hasilnya dipakai sebagai
peringatan awal sebelum mengumpulkan foto HP asli.

## Protokol External Validation

| Item           | Nilai                                        |
| -------------- | -------------------------------------------- |
| Jumlah gambar  | 20                                           |
| Positif        | 12, satu per kelas                           |
| Negatif        | 8 daun sehat                                 |
| Sumber positif | iNaturalist                                  |
| Sumber negatif | PlantVillage                                 |
| Input size     | 640                                          |
| Confidence     | 0.25, 0.40, 0.50                             |
| Device         | Apple M2 MPS                                 |
| Evaluasi       | Image-level, tanpa bounding box ground truth |

File sumber dan atribusi: `ml/field-test/external/manifest.csv`.

## Hasil External Validation

### YOLO11n

| Confidence |  TP |  FP |  FN |  TN | Precision | Recall |    F1 |
| ---------: | --: | --: | --: | --: | --------: | -----: | ----: |
|       0.25 |  10 |   0 |   2 |   8 |     1.000 |  0.833 | 0.909 |
|       0.40 |  10 |   0 |   2 |   8 |     1.000 |  0.833 | 0.909 |
|       0.50 |   9 |   0 |   3 |   8 |     1.000 |  0.750 | 0.857 |

### YOLO11s

| Confidence |  TP |  FP |  FN |  TN | Precision | Recall |    F1 |
| ---------: | --: | --: | --: | --: | --------: | -----: | ----: |
|       0.25 |   7 |  10 |   5 |   3 |     0.412 |  0.583 | 0.483 |
|       0.40 |   6 |   7 |   6 |   4 |     0.462 |  0.500 | 0.480 |
|       0.50 |   5 |   6 |   7 |   4 |     0.455 |  0.417 | 0.435 |

## Temuan

- YOLO11n mendeteksi 10 dari 12 kelas positif tanpa false positive pada 8 daun
  sehat.
- YOLO11n melewatkan `Grasshoppers` dan `Snails`.
- YOLO11s hanya mendeteksi 7 dari 12 kelas positif.
- YOLO11s menghasilkan false positive pada 5 dari 8 daun sehat, terutama
  `Caterpillars` dan `Moths`.
- YOLO11s juga salah kelas pada `Caterpillars`, `Grasshoppers`, `Moths`,
  `Snails`, dan `Weevils`.
- Peringkat pada external validation **berlawanan** dengan test Kaggle.
  YOLO11s lebih baik di test Kaggle, tetapi YOLO11n jauh lebih baik pada foto
  eksternal.

## Interpretasi

- Domain shift nyata: foto iNaturalist dan daun PlantVillage berbeda dari gambar
  Kaggle.
- YOLO11s tampaknya lebih sensitif terhadap tekstur daun dan pola latar,
  sehingga menghasilkan false positive pada daun sehat.
- YOLO11n lebih konservatif dan lebih stabil pada 20 gambar ini.
- Sampel hanya 20 gambar; hasil ini sinyal awal, bukan kesimpulan final.

## Keputusan Sementara

- **Kandidat sementara: YOLO11n.**
- YOLO11s belum dipilih meskipun mAP Kaggle lebih tinggi.
- Keputusan final menunggu field test 20–50 foto HP.
- Threshold awal YOLO11n: 0.25–0.40.

## Artefak

- Gambar eksternal: `ml/field-test/external/images/` (gitignored)
- Manifest: `ml/field-test/external/manifest.csv`
- Hasil per gambar: `ml/field-test/external/results.csv`
- Ringkasan: `ml/field-test/external/summary.json`
- Prediksi YOLO11n: `ml/field-test/runs/yolo11n-external/` (gitignored)

## Keterbatasan

- Positif sebagian besar close-up, bukan foto HP dari jarak normal.
- Negatif berasal dari laboratorium, bukan kebun.
- Tidak ada bounding box ground truth.
- Hanya 20 gambar.
- Belum mewakili kondisi lapangan Indonesia.
