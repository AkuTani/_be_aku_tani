# Audit Dataset AgroPest-12

- Dibuat: `2026-12-12T11:14:28+00:00`
- Data root: `/kaggle/working/data`
- Hash: pHash 64-bit, ambang near-duplicate: `6`

## Ringkasan

| Split | Gambar | Label | Box | Label kosong | Label hilang | Gambar hilang | Rusak |
|---|---:|---:|---:|---:|---:|---:|---:|
| train | 11494 | 11494 | 15277 | 0 | 0 | 0 | 0 |
| valid | 1095 | 1095 | 1341 | 0 | 0 | 0 | 0 |
| test | 546 | 546 | 689 | 0 | 0 | 0 | 0 |
| **total** | **13135** | **13135** | **17307** | **0** | - | - | **0** |

## Distribusi Kelas

| ID | Kelas | train | valid | test | total |
|---:|---|---:|---:|---:|---:|
| 0 | Ants | 2231 | 178 | 87 | 2496 |
| 1 | Bees | 1595 | 110 | 44 | 1749 |
| 2 | Beetles | 1058 | 100 | 44 | 1202 |
| 3 | Caterpillars | 1740 | 139 | 93 | 1972 |
| 4 | Earthworms | 1083 | 72 | 40 | 1195 |
| 5 | Earwigs | 1182 | 104 | 73 | 1359 |
| 6 | Grasshoppers | 1071 | 102 | 55 | 1228 |
| 7 | Moths | 1061 | 101 | 47 | 1209 |
| 8 | Slugs | 916 | 91 | 51 | 1058 |
| 9 | Snails | 1199 | 107 | 50 | 1356 |
| 10 | Wasps | 1167 | 132 | 47 | 1346 |
| 11 | Weevils | 974 | 105 | 58 | 1137 |

## Temuan

- Baris label tidak valid: **0**
- Class ID di luar rentang: **0**
- BBox di luar 0–1: **0**
- BBox degenerate (lebar/tinggi ≤ 0): **0**
- Gambar korup: **0**


## Duplikat dan Leakage

- Grup duplikat exact: **100**
- Grup duplikat exact lintas split: **0**
- Pasangan near-duplicate lintas split (≤ 6): **1**
  - train ↔ test: 1

Contoh pasangan lintas split:

| Split A | Gambar A | Split B | Gambar B | Distance |
|---|---|---|---|---:|
| train | `beetle-304-_jpg.rf.3200ba5c38618d69427d9e7fb147bb14` | test | `earwig-152-_jpg.rf.387666e54d75008d02a86a68381f0185` | 6 |

## Rekomendasi

1. Hapus dari `train` gambar yang duplikat dengan `valid`/`test`; jangan mengubah `test` agar evaluasi tetap bersih.
2. Tentukan apakah label kosong dipertahankan sebagai background atau dibuang.
3. Perbaiki atau buang baris label yang tidak valid sebelum training.
4. Periksa kembali pasangan near-duplicate dengan distance kecil; kemungkinan besar itu augmented copy atau frame yang sama.
5. Setelah audit bersih, lanjut ke training baseline YOLO11n.
