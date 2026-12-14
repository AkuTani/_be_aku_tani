# Field Test Foto HP — AkuTani Pest Detection

Folder ini untuk **field test F1-8**: foto asli yang diambil dengan HP di lahan,
bukan gambar dari Kaggle, iNaturalist, atau PlantVillage.

Status saat ini: **belum ada foto**. `ml/field-test/external/` adalah external
validation 20 gambar dan **bukan** field test.

## Struktur

```text
ml/field-test/hp/
  manifest.csv        # daftar foto + label ground truth (di-commit)
  results.csv         # dibuat oleh script evaluasi (di-commit)
  summary.json        # dibuat oleh script evaluasi (di-commit)
  images/             # foto asli (di-ignore git lewat .gitignore lokal)
  README.md
```

## Tempat menaruh foto

Semua foto masuk ke:

```text
ml/field-test/hp/images/
```

Tidak perlu subfolder. Script mencari file berdasarkan kolom `file` di
`manifest.csv`.

Format yang didukung: `.jpg`, `.jpeg`, `.png`, `.webp`.

## Target jumlah

- Minimal **10–15 foto**, ideal **20–50**.
- 3–5 foto per kelas hama yang benar-benar ada di lokasi.
- 5–10 foto daun sehat (`none`).
- 2–5 foto daun rusak tanpa hama (`none`, catat `damage_only` di `notes`).
- Sertakan kelas lemah: Ants, Earthworms, Grasshoppers, Caterpillars.

## Cara mengambil foto

- Pakai HP yang benar-benar akan dipakai pengguna, siang, cahaya alami, tanpa flash.
- Dua jarak per objek: 20–30 cm (close-up) dan 40–60 cm (seluruh daun).
- Background apa adanya: tanah, tangan, mulsa, daun lain.
- Satu foto = satu objek utama. Jangan burst banyak frame objek yang sama.
- Jangan pakai foto dari dataset publik. Field test harus domain pengguna.

## Label yang valid

Salah satu dari 12 kelas model, atau `none`:

```text
Ants, Bees, Beetles, Caterpillars, Earthworms, Earwigs,
Grasshoppers, Moths, Slugs, Snails, Wasps, Weevils, none
```

Aturan:

| Kondisi foto | `label` | `notes` |
| --- | --- | --- |
| Hama terlihat dan yakin spesiesnya | nama kelas | bebas |
| Daun sehat, tidak ada hama | `none` | `healthy` |
| Daun berlubang/rusak, hama tidak terlihat | `none` | `damage_only` |
| Tidak yakin spesiesnya | **jangan masukkan** | — |

Jangan menebak label. Foto yang tidak yakin lebih baik dibuang daripada
merusak metrik.

## Kolom manifest

```csv
file,label,plant,location,phone,light,notes
hp_001.jpg,Caterpillars,cabai,Batu,Poco X3,terang,daun bawah
hp_002.jpg,none,tomat,Batu,Poco X3,terang,healthy
hp_003.jpg,none,cabai,Batu,Redmi 9,redup,damage_only
```

- `file`: nama file di `images/`, harus sama persis.
- `label`: salah satu label valid di atas.
- `plant`, `location`, `phone`, `light`, `notes`: konteks, tidak mempengaruhi metrik.

## Menjalankan evaluasi

Prasyarat:

1. Model ada di `inference/models/best.onnx` (atau lewatkan `--model`).
2. Python 3.12 + Ultralytics.

Model saat ini masih di `ml/results/`. Pindahkan dulu:

```powershell
cd _be_aku_tani
New-Item -ItemType Directory -Force inference\models | Out-Null
Move-Item ml\results\best.onnx inference\models\best.onnx
Move-Item ml\results\best.pt   inference\models\best.pt
```

Buat environment (dari root repo):

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv\Scripts\python.exe "ultralytics==8.4.235" pillow
```

Jalankan:

```powershell
.venv\Scripts\python.exe ml\scripts\field_test.py
```

Opsi:

```powershell
.venv\Scripts\python.exe ml\scripts\field_test.py `
  --root ml\field-test\hp `
  --model inference\models\best.onnx `
  --confs 0.25,0.40,0.50
```

Script akan berhenti dengan pesan jelas kalau:

- `manifest.csv` masih kosong,
- ada file yang tidak ditemukan di `images/`,
- ada label kosong atau tidak valid,
- ada nama file duplikat.

## Output

- `results.csv` — satu baris per gambar per confidence.
- `summary.json` — precision/recall/F1 per confidence, recall per kelas,
  false positive pada daun sehat, dan latency.

## Aturan keputusan

- Model gugur kalau false positive pada daun sehat > 20%.
- Pilih confidence dengan F1 tertinggi dan FP daun sehat <= 10%.
- Kalau YOLO11n dan YOLO11s selisih F1 < 0.03, pilih YOLO11n.
- Setelah hasil ada, perbarui `ml/FIELD_TEST.md` dan `ml/MODEL_CARD.md`
  (status model dari `provisional` menjadi hasil field test sebenarnya).

## Yang di-commit

Masuk git: `manifest.csv`, `results.csv`, `summary.json`, `README.md`, `.gitignore`.
Tidak masuk git: seluruh isi `images/`.
