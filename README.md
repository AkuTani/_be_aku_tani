# 🌱 AkuTani Backend

AkuTani merupakan aplikasi pertanian berbasis Artificial Intelligence (AI) dan Machine Learning yang membantu petani dalam menentukan kesesuaian tanaman, memperoleh informasi cuaca, mendeteksi hama, serta mendapatkan rekomendasi penanganan hama.

Repository ini berisi Backend REST API, pengembangan model Machine Learning, dan layanan inferensi untuk aplikasi AkuTani.

## 🚀 Features

- **Authentication** — Registrasi, login, dan manajemen profil pengguna.
- **Plant Identification** — Identifikasi dan pencarian informasi tanaman berdasarkan nama.
- **Plant Suitability** — Analisis kesesuaian tanaman berdasarkan kondisi lingkungan.
- **Weather Forecast** — Informasi prakiraan cuaca terintegrasi BMKG.
- **Pest Detection** — Deteksi hama melalui gambar menggunakan YOLO11s.
- **Pest Recommendation** — Rekomendasi penanganan hama berbasis AI.
- **AI Chatbot** — Asisten virtual untuk konsultasi seputar pertanian.
- **Scan History** — Riwayat hasil deteksi hama pengguna.

## 🧠 Metode yang Digunakan

### 1. YOLO11s (You Only Look Once)

AkuTani menggunakan algoritma YOLO11s dengan pendekatan Deep Learning untuk melakukan Object Detection pada gambar yang diunggah pengguna.

Model dilatih menggunakan dataset AgroPest-12 yang terdiri dari 12 kelas objek. Hasil deteksi mencakup nama objek, tingkat keyakinan (confidence score), dan koordinat lokasi objek (bounding box).

#### Konfigurasi Model

| Parameter | Configuration |
|---|---|
| Model | YOLO11s |
| Dataset | AgroPest-12 |
| Total Classes | 12 |
| Training Data | 11.494 Images |
| Validation Data | 1.095 Images |
| Testing Data | 546 Images |
| Image Size | 640 × 640 |
| Max Epochs | 50 |
| Early Stopping | Epoch 46 |
| Best Epoch | 26 |
| Batch Size | 32 |
| Framework | Ultralytics |
| GPU | NVIDIA Tesla T4 |

#### Hasil Evaluasi Model

| Metric | Result |
|---|---:|
| Precision | 87,55% |
| Recall | 69,07% |
| mAP@50 | 76,88% |
| mAP@50-95 | 46,15% |
| Macro F1-Score | 76,01% |

Hasil evaluasi diperoleh menggunakan 546 gambar pada data pengujian AgroPest-12.

#### Kelas Deteksi

| No | Class | Nama Indonesia |
|---|---|---|
| 1 | Ants | Semut |
| 2 | Bees | Lebah |
| 3 | Beetles | Kumbang |
| 4 | Caterpillars | Ulat |
| 5 | Earthworms | Cacing Tanah |
| 6 | Earwigs | Cocopet |
| 7 | Grasshoppers | Belalang |
| 8 | Moths | Ngengat |
| 9 | Slugs | Siput Telanjang |
| 10 | Snails | Siput |
| 11 | Wasps | Tawon |
| 12 | Weevils | Kumbang Moncong |

> Beberapa organisme yang terdeteksi memiliki peran yang bermanfaat bagi ekosistem pertanian. Rekomendasi penanganan disesuaikan dengan kategori organisme.

### 2. Rule-Based System

Metode Rule-Based System digunakan untuk menentukan kesesuaian tanaman dengan membandingkan kebutuhan agronomi tanaman dan kondisi cuaca dari BMKG.

Parameter yang digunakan meliputi:

- Suhu udara (Temperature)
- Kelembapan udara (Humidity)
- Curah hujan (Rainfall)
- Kecepatan angin (Wind Speed)
- Intensitas cahaya (Light Requirement)
- Bulan tanam (Planting Month)

### 3. Generative AI

AkuTani mengintegrasikan Google Gemini dan Anthropic Claude untuk mendukung beberapa fitur berikut:

- Pembuatan deskripsi tanaman berdasarkan sumber data.
- Pencarian informasi bulan tanam.
- Rekomendasi penanganan hama.
- Konsultasi pertanian melalui AI Chatbot.

## 🛠️ Tech Stack

| Component | Technology |
|---|---|
| Backend Framework | NestJS |
| Programming Language | TypeScript, Python |
| Database | MySQL / MariaDB |
| ORM | Prisma |
| Authentication | JWT, Passport, bcrypt |
| Machine Learning | YOLO11s, Ultralytics |
| Inference Service | FastAPI |
| Inference Runtime | ONNX Runtime |
| Generative AI | Google Gemini, Anthropic Claude |
| Image Processing | Sharp |
| Storage | Local Storage, AWS S3 |
| Rate Limiting | NestJS Throttler, Redis |
| API Documentation | Swagger |
| Testing | Vitest, Pytest |

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[Client Application] --> B[NestJS REST API]

    B --> C[(MySQL Database)]
    B --> D[BMKG API]
    B --> E[Generative AI]
    B --> F[FastAPI Inference Service]
    B --> G[Local Storage / AWS S3]
    B --> H[Plant Data Sources]

    E --> I[Google Gemini]
    E --> J[Anthropic Claude]

    F --> K[YOLO11s]

    H --> L[GBIF]
    H --> M[FAO ECOCROP]
```

## 📊 Data Sources

| Source | Description |
|---|---|
| [BMKG](https://www.bmkg.go.id/) | Data prakiraan cuaca |
| [GBIF](https://www.gbif.org/) | Data taksonomi dan nama ilmiah tanaman |
| [FAO ECOCROP](https://ecocrop.fao.org/) | Data kebutuhan agronomi tanaman |
| [AgroPest-12](https://www.kaggle.com/datasets/rupankarmajumdar/crop-pests-dataset) | Dataset pelatihan model deteksi hama |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Referensi gambar tanaman |

## 📂 Project Structure

```text
├── src/
│   ├── ai/              # Integrasi Generative AI
│   ├── bmkg/            # Integrasi cuaca BMKG
│   ├── chat/            # AI Chatbot
│   ├── pests/           # Deteksi dan rekomendasi hama
│   ├── plant-sources/   # Sumber data tanaman
│   ├── plants/          # Profil dan kesesuaian tanaman
│   ├── prisma/          # Database service
│   ├── users/           # Authentication dan pengguna
│   └── main.ts          # Application entry point
├── prisma/              # Database schema dan migrations
├── inference/           # YOLO inference service
├── ml/                  # Training dan evaluasi model
├── data/                # Data referensi tanaman
├── scripts/             # Utility scripts
└── test/                # End-to-end testing
```

## ⚙️ Installation

### Prerequisites

- Node.js
- npm
- Python 3.12
- MySQL / MariaDB
- Gemini API Key dan/atau Anthropic API Key

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Configuration

Buat file `.env` pada root project.

```env
# Server
PORT=3000
CORS_ORIGIN=http://localhost:3001

# Database
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USERNAME=root
MYSQL_PASSWORD=
MYSQL_DB=aku_tani

DATABASE_URL=mysql://root:@localhost:3306/aku_tani

# Authentication
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d

# AI Provider
AI_PROVIDER=gemini

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=your_gemini_model

ANTHROPIC_API_KEY=your_anthropic_api_key
ANTHROPIC_MODEL=your_anthropic_model

# YOLO Inference
PEST_INFERENCE_URL=http://127.0.0.1:8000

# Storage
STORAGE_DRIVER=local
```

Sesuaikan konfigurasi database, API key, dan model AI dengan environment masing-masing.

### 3. Database Setup

Buat database MySQL.

```sql
CREATE DATABASE aku_tani;
```

Jalankan migrasi dan generate Prisma Client.

```bash
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

Build aplikasi dan jalankan seeding katalog hama.

```bash
npm run build
npm run pests:seed
```

### 4. Run Backend

```bash
npm run start:dev
```

Backend akan berjalan pada `http://localhost:3000`.

### 5. Run YOLO Inference Service

Siapkan model YOLO11s yang telah diekspor ke format ONNX pada lokasi berikut:

```text
inference/models/yolo11s/best.onnx
```

Buat file `inference/.env` berdasarkan `inference/.env.example` dan sesuaikan konfigurasi model.

```env
PEST_MODEL_PATH=models/yolo11s/best.onnx
PEST_DEVICE=auto
PEST_CONFIDENCE_THRESHOLD=0.35
PEST_IOU_THRESHOLD=0.5
PEST_IMGSZ=640
```

Jalankan perintah berikut pada terminal terpisah dari root project (macOS/Linux).

```bash
python3.12 -m venv .venv
source .venv/bin/activate

pip install -r inference/requirements.txt

cd inference

python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Inference service akan berjalan pada `http://127.0.0.1:8000`.

> File model `.onnx` dan `.pt` tidak disertakan dalam repository Git dan perlu disiapkan secara terpisah.

## 📖 API Documentation

Dokumentasi REST API tersedia melalui Swagger setelah backend dijalankan.

- **Backend API:** http://localhost:3000
- **Swagger UI:** http://localhost:3000/api/docs
- **Inference Health Check:** http://127.0.0.1:8000/health

## 🧪 Testing

```bash
# Unit Testing
npm run test

# End-to-End Testing
npm run test:e2e

# Test Coverage
npm run test:cov

# Linting
npm run lint
```

## 📚 Additional Documentation

- [System Architecture](./ARCHITECTURE.md)
- [Machine Learning](./ml/README.md)
- [Dataset Documentation](./ml/DATASET.md)
- [Model Evaluation & Comparison](./ml/ITERATIONS.md)
- [YOLO11s Test Metrics](./ml/results/iterations/yolo11s/test-metrics.json)
- [Inference Service](./inference/README.md)
