# Audit Dataset AgroPest-12

- Dibuat: `2026-12-12T09:59:01+00:00`
- Data root: `/Users/rutherford/Development/_be_aku_tani/ml/data/raw`
- Hash: pHash 64-bit, ambang near-duplicate: `6`

## Ringkasan

| Split | Gambar | Label | Box | Label kosong | Label hilang | Gambar hilang | Rusak |
|---|---:|---:|---:|---:|---:|---:|---:|
| train | 11502 | 11502 | 15282 | 3 | 0 | 0 | 0 |
| valid | 1095 | 1095 | 1341 | 0 | 0 | 0 | 0 |
| test | 546 | 546 | 689 | 0 | 0 | 0 | 0 |
| **total** | **13143** | **13143** | **17312** | **3** | - | - | **0** |

## Distribusi Kelas

| ID | Kelas | train | valid | test | total |
|---:|---|---:|---:|---:|---:|
| 0 | Ants | 2231 | 178 | 87 | 2496 |
| 1 | Bees | 1596 | 110 | 44 | 1750 |
| 2 | Beetles | 1058 | 100 | 44 | 1202 |
| 3 | Caterpillars | 1740 | 139 | 93 | 1972 |
| 4 | Earthworms | 1083 | 72 | 40 | 1195 |
| 5 | Earwigs | 1182 | 104 | 73 | 1359 |
| 6 | Grasshoppers | 1071 | 102 | 55 | 1228 |
| 7 | Moths | 1062 | 101 | 47 | 1210 |
| 8 | Slugs | 918 | 91 | 51 | 1060 |
| 9 | Snails | 1199 | 107 | 50 | 1356 |
| 10 | Wasps | 1167 | 132 | 47 | 1346 |
| 11 | Weevils | 975 | 105 | 58 | 1138 |

## Temuan

- Baris label tidak valid: **0**
- Class ID di luar rentang: **0**
- BBox di luar 0–1: **0**
- BBox degenerate (lebar/tinggi ≤ 0): **0**
- Gambar korup: **0**

- Label kosong `train` (3): `slug-282-_jpg.rf.5f6074ccbe7eafd8f3ee405c312e0951`, `slug-282-_jpg.rf.9d88ec66f2fbf9f7b9b3919165d49632`, `slug-282-_jpg.rf.e7bb0a44539ffb50022c142019fe0737`

## Duplikat dan Leakage

- Grup duplikat exact: **104**
- Grup duplikat exact lintas split: **4**
- Pasangan near-duplicate lintas split (≤ 6): **6**
  - train ↔ test: 5
  - train ↔ valid: 1

Contoh pasangan lintas split:

| Split A | Gambar A | Split B | Gambar B | Distance |
|---|---|---|---|---:|
| train | `moth-220-_jpg.rf.92c7e85a9b39a8bad9c578144ed75301` | valid | `moth-241-_jpg.rf.d8c66fc664a51ec9191d90ae8a1df02c` | 0 |
| train | `Weevil-468-_jpg.rf.f29ac0b0732f3aaaef210a3d19655982` | test | `Weevil-469-_jpg.rf.4313ba8b6e1498d9f1e2cc1bd08a4825` | 0 |
| train | `bees-215-_jpg.rf.63e643d61a13f99eeb4ad8f83cd8f3ed` | test | `bees-213-_jpg.rf.b84a53668eb4298be41d81b270428049` | 0 |
| train | `beetle-304-_jpg.rf.3200ba5c38618d69427d9e7fb147bb14` | test | `earwig-152-_jpg.rf.387666e54d75008d02a86a68381f0185` | 6 |
| train | `slug-48-_jpg.rf.33ec758a183a5ebdb9833c258f450bbe` | test | `slug-93-_jpg.rf.57196a9227831aadb00bba97e6c8e59e` | 0 |
| train | `slug-48-_jpg.rf.a16a45a49b99c6c68f3bfad3a7b2912a` | test | `slug-93-_jpg.rf.57196a9227831aadb00bba97e6c8e59e` | 4 |

## Rekomendasi

1. Hapus dari `train` gambar yang duplikat dengan `valid`/`test`; jangan mengubah `test` agar evaluasi tetap bersih.
2. Tentukan apakah label kosong dipertahankan sebagai background atau dibuang.
3. Perbaiki atau buang baris label yang tidak valid sebelum training.
4. Periksa kembali pasangan near-duplicate dengan distance kecil; kemungkinan besar itu augmented copy atau frame yang sama.
5. Setelah audit bersih, lanjut ke training baseline YOLO11n.
