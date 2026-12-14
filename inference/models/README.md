# Model Artefak — Inference

Folder ini tempat model untuk service inferensi. File model **tidak** di-commit
(`*.onnx` dan `*.pt` ada di `.gitignore` root).

## File yang diharapkan

```text
inference/models/
  best.onnx     # dipakai service Python (onnxruntime / Ultralytics)
  best.pt       # cadangan untuk evaluasi ulang
  README.md
```

## Dari mana

Artefak baseline `baseline-yolo11n-e50` (AgroPest-12, Ultralytics 8.4.235).

Saat ini file masih berada di `ml/results/`. Pindahkan dengan:

```powershell
cd _be_aku_tani
New-Item -ItemType Directory -Force inference\models | Out-Null
Move-Item ml\results\best.onnx inference\models\best.onnx
Move-Item ml\results\best.pt   inference\models\best.pt
```

## Checksum

```text
best.onnx  SHA-256 D465B7BC000D93E78692A7BCD6C867F196BABB904ECE72A65AFD11AB22E1D4B8
best.pt    SHA-256 92410C9438ABEDDEAA257136C7F4AF08B596169B7CB605F7DBED0834E0DC9582
```

Verifikasi:

```powershell
Get-FileHash inference\models\best.onnx -Algorithm SHA256
Get-FileHash inference\models\best.pt   -Algorithm SHA256
```

## Metadata model

```text
arsitektur : YOLO11n (detect)
kelas      : 12 (lihat ml/classes.json)
input      : 640x640, batch 1, dynamic=False
opset ONNX : 12
lisensi    : AGPL-3.0 (Ultralytics)
status     : provisional — field test foto HP belum dijalankan
```

## Catatan

- Jangan meng-commit file model tanpa keputusan eksplisit (Git LFS atau rilis).
- Untuk Docker, mount folder ini atau salin `best.onnx` saat build.
- Kalau model di-export ulang, perbarui checksum dan `ml/MODEL_CARD.md`.
