# External Validation Images — AgroPest-12

Folder ini berisi 20 gambar untuk uji awal model di luar dataset AgroPest-12:

- 12 gambar positif, satu per kelas.
- 8 gambar negatif, daun sehat tanpa hama.

## Penting

Ini **bukan field test F1-8 yang sebenarnya**. Foto positif berasal dari
iNaturalist (banyak close-up), sedangkan foto negatif berasal dari PlantVillage
(foto laboratorium dengan latar seragam). Gunakan set ini sebagai *external
validation* untuk melihat apakah model bisa mendeteksi di luar data Kaggle.

Field test tetap harus memakai 20–50 foto HP sendiri, karena tujuan F1-8 adalah
mengukur performa pada domain foto pengguna.

## Isi

Foto positif:

| File | Label | Spesies | Sumber | Lisensi |
|---|---|---|---|---|
| `pos_01_ants.jpeg` | Ants | *Polyergus longicornis* | iNaturalist | CC0 |
| `pos_02_bees.jpg` | Bees | *Apis mellifera* | iNaturalist | CC BY |
| `pos_03_beetles.jpg` | Beetles | *Cheilomenes bidentata* | iNaturalist | CC BY-SA |
| `pos_04_caterpillars.jpg` | Caterpillars | *Danaus plexippus* (larva) | iNaturalist | CC BY |
| `pos_05_earthworms.jpg` | Earthworms | *Bimastos welchi* | iNaturalist | CC BY |
| `pos_06_earwigs.jpg` | Earwigs | *Forficula auricularia* | iNaturalist | CC BY |
| `pos_07_grasshoppers.jpg` | Grasshoppers | *Thericlesiella meridionalis* | iNaturalist | CC BY-SA |
| `pos_08_moths.jpg` | Moths | *Attacus atlas* | iNaturalist | CC BY |
| `pos_09_slugs.jpg` | Slugs | *Limax maximus* | iNaturalist | CC BY |
| `pos_10_snails.jpeg` | Snails | *Cornu aspersum* | iNaturalist | CC BY-SA |
| `pos_11_wasps.jpeg` | Wasps | *Vespa velutina nigrithorax* | iNaturalist | CC BY-SA |
| `pos_12_weevils.jpeg` | Weevils | *Sitophilus* | iNaturalist | CC BY-SA |

Foto negatif:

| File | Label | Sumber |
|---|---|---|
| `neg_01_apple_healthy.JPG` | none | PlantVillage |
| `neg_02_apple_healthy.JPG` | none | PlantVillage |
| `neg_03_blueberry_healthy.JPG` | none | PlantVillage |
| `neg_04_blueberry_healthy.JPG` | none | PlantVillage |
| `neg_05_cherry_(including_sour)_healthy.JPG` | none | PlantVillage |
| `neg_06_cherry_(including_sour)_healthy.JPG` | none | PlantVillage |
| `neg_07_corn_(maize)_healthy.jpg` | none | PlantVillage |
| `neg_08_corn_(maize)_healthy.jpg` | none | PlantVillage |

Detail sumber, URL, lisensi, dan atribusi ada di `manifest.csv`.

## Menjalankan Inference

Dari root repo:

```bash
yolo detect predict \
  model=ml/runs/baseline-yolo11n-e50/weights/best.pt \
  source=ml/field-test/external/images \
  imgsz=640 conf=0.25 save=True \
  project=ml/field-test/runs name=yolo11n-external
```

```bash
yolo detect predict \
  model=ml/runs/baseline-yolo11s-e50/weights/best.pt \
  source=ml/field-test/external/images \
  imgsz=640 conf=0.25 save=True \
  project=ml/field-test/runs name=yolo11s-external
```

## Cara Menilai

Karena gambar tidak memiliki bounding box ground truth, evaluasi dilakukan
pada level gambar:

- **Positif:** dianggap TP jika model mendeteksi kelas yang benar di gambar.
  Jika tidak ada deteksi kelas yang benar, itu FN. Deteksi kelas lain dihitung FP.
- **Negatif:** tidak boleh ada deteksi sama sekali. Jika ada deteksi, itu FP.
  Jika tidak ada deteksi, itu TN.

Rumus:

```text
Precision = TP / (TP + FP)
Recall    = TP / (TP + FN)
F1        = 2 × Precision × Recall / (Precision + Recall)
```

Simpan hasil di `ml/field-test/external/results.csv`.

## Keterbatasan

- Foto positif sebagian besar close-up, bukan foto HP dari jarak normal.
- Foto negatif berasal dari laboratorium, bukan kebun.
- Tidak ada bounding box ground truth.
- Domain shift tetap ada.
- Jangan memakai gambar dari split train/valid/test AgroPest-12.

## Atribusi

- Foto iNaturalist: CC0, CC BY, atau CC BY-SA. Atribusi lengkap ada di
  `manifest.csv`.
- Foto PlantVillage: Mohanty et al. (2016), *Using Deep Learning for
  Image-Based Plant Disease Detection*. Lihat ketentuan dataset PlantVillage.
