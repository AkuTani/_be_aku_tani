# Dataset — AgroPest-12

## Identitas

| Field        | Nilai                                                               |
| ------------ | ------------------------------------------------------------------- |
| Nama         | AgroPest-12: Image Dataset for Crop Pest Detection                  |
| Slug Kaggle  | `rupankarmajumdar/crop-pests-dataset`                               |
| URL          | https://www.kaggle.com/datasets/rupankarmajumdar/crop-pests-dataset |
| Lisensi      | MIT (metadata Kaggle)                                               |
| Task         | Object detection (YOLO bbox); sekunder: classification              |
| Jumlah kelas | 12                                                                  |
| Ukuran       | ~537 MB                                                             |
| Versi        | 1, update 2025-09-17                                                |
| Split        | train / valid / test                                                |
| Diakses      | 2026-12-12                                                          |

**Sitasi:** Rupankar Majumdar, “AgroPest-12: A 12-Class Image Dataset of Crop Insects and Pests,” Kaggle, 2025.

## Kelas

|  ID | Nama         | Terjemahan           | Relevansi indikatif     |
| --: | ------------ | -------------------- | ----------------------- |
|   0 | Ants         | Semut                | Campuran                |
|   1 | Bees         | Lebah                | Bukan hama (polinator)  |
|   2 | Beetles      | Kumbang              | Campuran                |
|   3 | Caterpillars | Ulat                 | Hama                    |
|   4 | Earthworms   | Cacing tanah         | Bukan hama              |
|   5 | Earwigs      | Cocopet              | Campuran                |
|   6 | Grasshoppers | Belalang             | Hama                    |
|   7 | Moths        | Ngengat              | Campuran (larva = ulat) |
|   8 | Slugs        | Siput tanpa cangkang | Hama                    |
|   9 | Snails       | Siput bercangkang    | Hama                    |
|  10 | Wasps        | Tawon                | Bukan hama (predator)   |
|  11 | Weevils      | Kumbang moncong      | Hama                    |

## Jumlah data

| Split | Images | Labels |
| ----- | -----: | -----: |
| train |  11502 |  11502 |
| valid |   1095 |   1095 |
| test  |    546 |    546 |

## Format label

YOLO detection: `class_id x_center y_center width height`, koordinat normalized 0–1.

## Catatan teknis

- `data.yaml` bawaan memakai path relatif `../train/images`; gunakan `ml/data/agropest12.yaml` dengan `path` absolut.
- Dataset berisi 12 kelas fauna umum, bukan semuanya hama tanaman.
- Kelas `Bees`, `Earthworms`, dan `Wasps` tidak boleh diberi rekomendasi pengendalian.
- Lisensi MIT; tetap cantumkan sitasi.

## Risiko

- Domain shift: foto Kaggle belum tentu mewakili foto HP pengguna.
- Class imbalance: dicek di F1-3.
- Tidak ada kelas hama spesifik Indonesia seperti wereng, thrips, atau aphid.
- Kualitas bbox/label perlu diaudit di F1-3.

## Rencana F1

- Audit distribusi kelas, duplikat pHash, gambar rusak, dan pasangan image-label.
- Pertahankan split bawaan untuk baseline.
- Train baseline `yolo11n` dengan `ml/data/agropest12.yaml`.
