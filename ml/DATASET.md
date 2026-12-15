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
