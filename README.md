# AkuTani Backend

Backend API untuk AkuTani. Layanan ini menyimpan profil tanaman, mengambil prakiraan cuaca BMKG, dan mencocokkan keduanya untuk menentukan apakah sebuah tanaman layak ditanam di desa pengguna.

## Daftar Isi

- [Teknologi](#teknologi)
- [Kebutuhan](#kebutuhan)
- [Konfigurasi Environment](#konfigurasi-environment)
- [Menjalankan Backend](#menjalankan-backend)
- [Swagger](#swagger)
- [Autentikasi](#autentikasi)
- [Daftar API](#daftar-api)
- [Detail API](#detail-api)
- [Model Data](#model-data)
- [Catatan AI dan BMKG](#catatan-ai-dan-bmkg)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Struktur Proyek](#struktur-proyek)

## Teknologi

| Komponen | Teknologi |
|---|---|
| Runtime | Node.js, TypeScript |
| Framework | NestJS 12 |
| Database | MySQL / MariaDB |
| ORM | Prisma 7 dengan `@prisma/adapter-mariadb` |
| Autentikasi | JWT + Passport |
| Dokumentasi | Swagger / OpenAPI |
| Validasi | `class-validator`, `class-transformer` |
| AI | Gemini atau Claude |
| Cuaca | API publik BMKG |
| Foto | Wikimedia Commons |
| Testing | Vitest |

## Kebutuhan

### Wajib

- Node.js 20 atau lebih baru
- npm
- MySQL 8 atau MariaDB 10.5+
- Database yang sudah dibuat, misalnya `aku_tani`
- Akses internet ke `api.bmkg.go.id`
- Akses internet ke `commons.wikimedia.org` dan `upload.wikimedia.org`
- API key salah satu provider AI:
  - Google AI Studio untuk Gemini, atau
  - Anthropic Console untuk Claude

### Opsional

- Web search aktif di provider AI. Tanpa ini, pembuatan profil tanaman akan ditolak karena profil harus di-ground lewat pencarian.
- Reverse proxy seperti Nginx jika dijalankan di VPS.
- Redis atau cache lain jika nanti ditambahkan caching BMKG.

## Konfigurasi Environment

Buat file `.env` di root proyek.

```dotenv
# Server
PORT=3000
CORS_ORIGIN=http://localhost:3001

# Database runtime
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USERNAME=root
MYSQL_PASSWORD=
MYSQL_DB=aku_tani

# Database untuk Prisma CLI
DATABASE_URL=mysql://root:@localhost:3306/aku_tani

# JWT
JWT_SECRET=ganti-dengan-secret-panjang
JWT_EXPIRES_IN=7d

# AI
AI_PROVIDER=gemini
AI_PROMPT_VERSION=plant-profile-v2
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-sonnet-5
```

### Penjelasan variabel

| Variabel | Wajib | Keterangan |
|---|---|---|
| `PORT` | Tidak | Port server. Default `3000`. |
| `CORS_ORIGIN` | Ya untuk FE | Origin yang diizinkan, dipisah koma. Contoh `http://localhost:3001,http://localhost:5173`. Origin harus sama persis dengan alamat FE. |
| `MYSQL_HOST` | Ya | Host database. |
| `MYSQL_PORT` | Ya | Port database. |
| `MYSQL_USERNAME` | Ya | User database. |
| `MYSQL_PASSWORD` | Ya | Password database. |
| `MYSQL_DB` | Ya | Nama database. |
| `DATABASE_URL` | Ya | Dipakai Prisma CLI untuk migrasi. Runtime memakai `MYSQL_*`. |
| `JWT_SECRET` | Ya | Secret penandatangan JWT. Jangan gunakan nilai contoh. |
| `JWT_EXPIRES_IN` | Tidak | Masa berlaku token. Default `7d`. |
| `AI_PROVIDER` | Ya | `gemini` atau `claude`. |
| `AI_PROMPT_VERSION` | Ya | Versi prompt, misalnya `plant-profile-v2`. |
| `GEMINI_API_KEY` | Jika Gemini | API key Google AI Studio. |
| `GEMINI_MODEL` | Jika Gemini | ID model Gemini. |
| `ANTHROPIC_API_KEY` | Jika Claude | API key Anthropic. |
| `ANTHROPIC_MODEL` | Jika Claude | ID model Claude. |

> Jangan commit `.env`. File ini berisi password database dan API key.

### Storage gambar hasil scan (produksi)

Gambar hasil scan disimpan lewat `PEST_STORAGE` dan URL publiknya dikirim sebagai `image_url` pada response `POST /api/pests/scan`, `GET /api/pests/scans`, dan `GET /api/pests/scans/:id`.

**Opsi 1 — S3 / Cloudflare R2 (disarankan untuk produksi):**

```dotenv
STORAGE_DRIVER=s3
S3_BUCKET=nama-bucket
S3_REGION=auto
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=false
S3_PUBLIC_BASE_URL=https://pub-xxxxx.r2.dev
```

- `S3_PUBLIC_BASE_URL` (atau fallback `STORAGE_PUBLIC_BASE_URL`) wajib diisi saat `STORAGE_DRIVER=s3`; backend akan gagal start dengan pesan jelas jika kosong agar `image_url` tidak diam-diam `null`.
- Bucket/domain publik harus mengizinkan `GET` objek (untuk R2 aktifkan public access atau pasang custom domain; untuk S3 pasang bucket policy read-only untuk prefix `pest-scans/*`).
- Objek diunggah dengan `Cache-Control: public, max-age=31536000, immutable`.

**Opsi 2 — Storage lokal di server/VPS:**

```dotenv
STORAGE_DRIVER=local
STORAGE_LOCAL_DIR=storage
STORAGE_PUBLIC_BASE_URL=https://api.domain-anda.com/storage
```

Saat `STORAGE_PUBLIC_BASE_URL` diisi dan driver `local`, backend otomatis menyajikan folder `STORAGE_LOCAL_DIR` pada path URL tersebut (mis. `/storage`) dengan cache publik. Pastikan reverse proxy meneruskan path tersebut ke backend.

**Local dev:** biarkan `STORAGE_PUBLIC_BASE_URL` kosong. `image_url` bernilai `null` dan frontend memakai placeholder; perilaku ini sengaja tidak diubah.

## Menjalankan Backend

### 1. Install dependency

```bash
npm install
```

### 2. Siapkan database

Buat database terlebih dahulu:

```sql
CREATE DATABASE aku_tani;
```

Jalankan migrasi:

```bash
npx prisma migrate deploy --config prisma7.config.ts
```

Untuk development, jika ingin membuat migrasi baru:

```bash
npx prisma migrate dev --config prisma7.config.ts
```

Generate Prisma Client:

```bash
npx prisma generate --config prisma7.config.ts
```

> Proyek ini memakai nama konfigurasi `prisma7.config.ts`, bukan `prisma.config.ts`, sehingga flag `--config prisma7.config.ts` diperlukan.

### 3. Jalankan server development

```bash
npm run start:dev
```

Server berjalan di:

```text
http://localhost:3000
```

### 4. Jalankan mode production

```bash
npm run build
npm run start:prod
```

### Perintah lain

```bash
npm run start        # tanpa watch
npm run start:debug  # debug mode
npm run format       # prettier
npm run lint         # oxlint
npm test             # unit test
npm run test:watch   # test watch
npm run test:cov     # coverage
npm run test:e2e     # e2e test
```

## Swagger

Dokumentasi interaktif tersedia di:

```text
http://localhost:3000/api/docs
```

Langkah mencoba endpoint privat:

1. Buka Swagger.
2. Jalankan `POST /api/users/register`.
3. Jalankan `POST /api/users/login`.
4. Salin `access_token`.
5. Klik **Authorize** dan tempel token.
6. Jalankan endpoint yang membutuhkan Bearer token.

## Autentikasi

Endpoint privat memakai header:

```http
Authorization: Bearer <access_token>
```

Token didapat dari login:

```bash
curl -X POST http://localhost:3000/api/users/login \
  -H "Content-Type: application/json" \
  -d '{"email":"john.doe@example.com","password":"Password123"}'
```

Contoh respons:

```json
{
  "access_token": "eyJ...",
  "token_type": "Bearer",
  "expires_in": "7d",
  "user": {
    "id": 1,
    "username": "JohnDoe",
    "email": "john.doe@example.com",
    "adm4": "31.72.02.1003"
  },
  "message": "Login successful!"
}
```

`adm4` diambil dari user yang login. Endpoint kesesuaian tanaman tidak menerima `adm4` dari body atau query.

## Daftar API

Base URL development:

```text
http://localhost:3000
```

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/` | Tidak | Health check sederhana |
| POST | `/api/users/register` | Tidak | Registrasi user |
| POST | `/api/users/login` | Tidak | Login dan dapatkan JWT |
| GET | `/api/users/profile` | Bearer | Profil user yang login |
| GET | `/api/bmkg/weather?adm4=...` | Tidak | Prakiraan cuaca BMKG |
| GET | `/api/plants` | Tidak | Daftar semua tanaman |
| POST | `/api/plants/resolve` | Bearer | Cari tanaman atau buat profil dengan AI |
| GET | `/api/plants/:id/suitability` | Bearer | Kesesuaian tanaman untuk 24 jam ke depan |
| GET | `/api/plants/:id/suitability/forecast?days=3` | Bearer | Kesesuaian tanaman untuk 1–3 hari |

## Detail API

### 1. GET `/`

Health check.

```bash
curl http://localhost:3000/
```

Respons:

```text
Hello World!
```

### 2. POST `/api/users/register`

Registrasi user baru.

**Auth:** tidak perlu.

**Body:**

```json
{
  "username": "JohnDoe",
  "email": "john.doe@example.com",
  "password": "Password123",
  "province_id": "31",
  "regency_id": "31.72",
  "district_id": "31.72.02",
  "village_id": "31.72.02.1003",
  "adm4": "31.72.02.1003",
  "address": "Jl. Contoh No. 1"
}
```

**Aturan validasi:**

- `username`: 3–20 karakter.
- `email`: format email valid.
- `password`: minimal 8 karakter.
- `adm4`: harus kode wilayah BMKG yang valid, format `31.72.02.1003`.

**Status:**

- `201 Created` berhasil.
- `409 Conflict` email sudah terdaftar.
- `400 Bad Request` validasi gagal.

Contoh:

```bash
curl -X POST http://localhost:3000/api/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "username":"JohnDoe",
    "email":"john.doe@example.com",
    "password":"Password123",
    "province_id":"31",
    "regency_id":"31.72",
    "district_id":"31.72.02",
    "village_id":"31.72.02.1003",
    "adm4":"31.72.02.1003",
    "address":"Jl. Contoh No. 1"
  }'
```

### 3. POST `/api/users/login`

Login memakai email atau username.

**Auth:** tidak perlu.

**Body:**

```json
{
  "email": "john.doe@example.com",
  "password": "Password123"
}
```

atau:

```json
{
  "username": "JohnDoe",
  "password": "Password123"
}
```

**Status:**

- `200 OK` berhasil.
- `401 Unauthorized` kredensial salah.

### 4. GET `/api/users/profile`

Mengembalikan user yang sedang login.

**Auth:** Bearer token.

```bash
curl http://localhost:3000/api/users/profile \
  -H "Authorization: Bearer $TOKEN"
```

**Status:**

- `200 OK`.
- `401 Unauthorized`.

### 5. GET `/api/bmkg/weather`

Mengambil prakiraan cuaca mentah dari BMKG.

**Auth:** tidak perlu.

**Query:**

| Parameter | Wajib | Contoh | Keterangan |
|---|---|---|---|
| `adm4` | Ya | `31.72.02.1003` | Kode wilayah level desa/kelurahan |

```bash
curl "http://localhost:3000/api/bmkg/weather?adm4=31.72.02.1003"
```

**Status:**

- `200 OK`.
- `400 Bad Request` format `adm4` salah.
- `502 Bad Gateway` BMKG membalas error, termasuk `adm4` yang tidak terdaftar.

> Gunakan kode `adm4` yang benar. `31.72.02.0003` tidak ada di BMKG. Kode yang valid untuk Papanggo adalah `31.72.02.1003`.

### 6. GET `/api/plants`

Mengembalikan semua tanaman beserta alias.

**Auth:** tidak perlu.

```bash
curl http://localhost:3000/api/plants
```

**Status:** `200 OK`.

Contoh ringkas respons:

```json
[
  {
    "id": 1,
    "canonical_name": "padi",
    "scientific_name": "Oryza sativa",
    "temp_min_c": 20,
    "temp_max_c": 35,
    "humidity_min_pct": 60,
    "humidity_max_pct": 90,
    "wind_max_kmh": 25,
    "rain_tolerance": "HEAVY",
    "water_need": "HIGH",
    "light_need": "FULL_SUN",
    "suitable_months": "10,11,12,1,2,3",
    "verified": false,
    "photo_url": "https://...",
    "aliases": [{ "alias": "padi" }]
  }
]
```

### 7. POST `/api/plants/resolve`

Mencari tanaman berdasarkan nama atau alias. Jika belum ada, profil dibuat dengan AI.

**Auth:** Bearer token.

**Body:**

```json
{
  "name": "padi",
  "aliases": ["padi sawah"]
}
```

`aliases` opsional.

```bash
curl -X POST http://localhost:3000/api/plants/resolve \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"padi","aliases":["padi sawah"]}'
```

**Perilaku:**

1. Cari lewat tabel alias.
2. Jika sudah ada, kembalikan record lama.
3. Jika belum ada, panggil Gemini/Claude dengan web search.
4. Validasi hasil AI.
5. Simpan dengan `source = AI` dan `verified = false`.
6. Cari foto dari Wikimedia Commons.

**Status:**

- `201 Created` berhasil, baik record baru maupun record lama.
- `400 Bad Request` output AI tidak valid.
- `401 Unauthorized`.
- `502 Bad Gateway` provider AI gagal atau tidak melakukan pencarian.

> Endpoint ini memanggil AI berbayar. Jangan dipanggil berulang tanpa kebutuhan.

### 8. GET `/api/plants/:id/suitability`

Mencocokkan tanaman dengan prakiraan BMKG untuk 24 jam ke depan.

**Auth:** Bearer token.

**Path parameter:**

| Parameter | Keterangan |
|---|---|
| `id` | ID tanaman |

```bash
curl http://localhost:3000/api/plants/1/suitability \
  -H "Authorization: Bearer $TOKEN"
```

**Sumber lokasi:** `adm4` milik user yang login.

**Status:**

- `200 OK`.
- `401 Unauthorized`.
- `404 Not Found` tanaman tidak ada.
- `502 Bad Gateway` BMKG gagal atau `adm4` user tidak valid.

Contoh respons:

```json
{
  "suitable": true,
  "confidence": "low",
  "warnings": ["unverified_profile"],
  "plant": {
    "id": 1,
    "canonical_name": "padi",
    "verified": false,
    "photo_url": "https://..."
  },
  "location": {
    "adm4": "31.72.02.1003",
    "desa": "Papanggo",
    "kecamatan": "Tanjung Priok",
    "kotkab": "Kota Adm. Jakarta Utara",
    "timezone": "Asia/Jakarta"
  },
  "window": {
    "from": "2026-12-03 22:00:00",
    "to": "2026-12-04 19:00:00",
    "slots": 8
  },
  "checks": [
    {
      "group": "weather",
      "field": "temperature",
      "status": "pass",
      "reason": "Suhu 26–30°C ada di dalam 20–35°C"
    },
    {
      "group": "season",
      "field": "month",
      "status": "pass",
      "reason": "Bulan 12 ada di daftar bulan tanam"
    }
  ]
}
```

**Arti field:**

| Field | Arti |
|---|---|
| `suitable` | `true` jika seluruh pemeriksaan inti lulus |
| `confidence` | `low` jika profil belum diverifikasi, duplikat, atau bulan tanam 1–12 |
| `warnings` | Alasan data perlu diragukan |
| `window.slots` | Jumlah slot 3 jam yang dipakai |
| `checks[].group` | `weather` atau `season` |
| `checks[].status` | `pass`, `fail`, atau `skipped` |

### 9. GET `/api/plants/:id/suitability/forecast`

Mencocokkan tanaman untuk 1–3 hari ke depan.

**Auth:** Bearer token.

**Query:**

| Parameter | Wajib | Nilai | Default |
|---|---|---|---|
| `days` | Tidak | 1–3 | 3 |

```bash
curl "http://localhost:3000/api/plants/1/suitability/forecast?days=3" \
  -H "Authorization: Bearer $TOKEN"
```

**Status:**

- `200 OK`.
- `400 Bad Request` `days` bukan 1–3.
- `401 Unauthorized`.
- `404 Not Found` tanaman tidak ada.
- `502 Bad Gateway` BMKG gagal.

Contoh respons:

```json
{
  "plant": {
    "id": 1,
    "canonical_name": "padi",
    "verified": false,
    "photo_url": null
  },
  "location": {
    "adm4": "31.72.02.1003",
    "desa": "Papanggo"
  },
  "summary": {
    "days": 3,
    "suitableDays": 2,
    "notSuitableDays": 0,
    "unknownDays": 1,
    "partialDays": 1,
    "allSuitable": false
  },
  "days": [
    {
      "date": "2026-12-03",
      "status": "suitable",
      "suitable": true,
      "confidence": "low",
      "warnings": ["unverified_profile", "partial_day"],
      "window": {
        "from": "2026-12-03 22:00:00",
        "to": "2026-12-03 21:00:00",
        "slots": 7
      },
      "checks": []
    },
    {
      "date": "2026-12-04",
      "status": "suitable",
      "suitable": true,
      "confidence": "low",
      "warnings": ["unverified_profile"],
      "window": {
        "from": "2026-12-04 00:00:00",
        "to": "2026-12-04 21:00:00",
        "slots": 8
      },
      "checks": []
    },
    {
      "date": "2026-12-05",
      "status": "unknown",
      "suitable": null,
      "confidence": "unknown",
      "warnings": ["unverified_profile", "no_data"],
      "window": {
        "from": null,
        "to": null,
        "slots": 0
      },
      "checks": []
    }
  ]
}
```

**Arti status per hari:**

| Status | Arti |
|---|---|
| `suitable` | Cuaca dan musim lulus |
| `not_suitable` | Ada pemeriksaan yang gagal |
| `unknown` | BMKG belum menyediakan data untuk tanggal itu |

`partial_day` berarti slot kurang dari 8, biasanya karena hari ini sudah berjalan.

## Model Data

### `User`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | Int | Primary key |
| `username` | String | Unik |
| `email` | String | Unik |
| `password` | String | Hash bcrypt |
| `province_id` | String | Kode provinsi |
| `regency_id` | String | Kode kabupaten/kota |
| `district_id` | String | Kode kecamatan |
| `village_id` | String | Kode desa/kelurahan |
| `adm4` | String | Kode wilayah BMKG |
| `address` | String? | Alamat opsional |
| `created_at` | DateTime | Waktu dibuat |
| `updated_at` | DateTime | Waktu diubah |

### `Plant`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | Int | Primary key |
| `canonical_name` | String | Nama kanonik, unik |
| `scientific_name` | String? | Nama ilmiah |
| `description` | String | Deskripsi |
| `temp_min_c` / `temp_max_c` | Float? | Rentang suhu |
| `humidity_min_pct` / `humidity_max_pct` | Int? | Rentang kelembapan |
| `wind_max_kmh` | Float? | Batas angin |
| `rain_tolerance` | Enum? | `NONE`, `LIGHT`, `MODERATE`, `HEAVY` |
| `water_need` | Enum? | `LOW`, `MEDIUM`, `HIGH` |
| `light_need` | Enum? | `FULL_SUN`, `PARTIAL_SHADE`, `SHADE` |
| `suitable_months` | String? | Bulan tanam, contoh `11,12,1,2` |
| `soil_notes` | String? | Catatan tanah |
| `photo_url` | String? | URL foto Wikimedia |
| `source` | Enum | `AI` atau `CURATED` |
| `verified` | Boolean | Sudah diverifikasi manusia |
| `verified_by_id` | Int? | User yang memverifikasi |
| `model_id` | String? | Model AI yang membuat profil |
| `prompt_version` | String? | Versi prompt |
| `created_at` / `updated_at` | DateTime | Waktu |

Field agronomi nullable karena artikel sumber tidak selalu menyebutkan semuanya. Nilai yang tidak ditemukan sengaja dikosongkan, bukan diisi tebakan.

### `PlantAlias`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | Int | Primary key |
| `plant_id` | Int | Relasi ke `Plant` |
| `alias` | String | Unik |
| `created_at` | DateTime | Waktu dibuat |

## Catatan AI dan BMKG

### AI

- `AI_PROVIDER=gemini` memakai Gemini dengan Google Search.
- `AI_PROVIDER=claude` memakai Claude dengan web search.
- Profil wajib dibuat setelah pencarian. Jika model tidak melakukan pencarian, request ditolak.
- Angka yang tidak didukung sumber dikosongkan.
- Profil AI disimpan dengan `verified = false`.
- `resolve` idempoten: nama yang sudah ada tidak memanggil AI lagi.
- Foto diambil dari Wikimedia Commons, bukan dibuat AI.
- Ganti `AI_PROMPT_VERSION` ketika prompt berubah agar data lama bisa dibedakan.

### BMKG

- Endpoint cuaca memakai `adm4` level desa/kelurahan.
- `adm4` yang tidak ada di BMKG menghasilkan `502`.
- Prakiraan berisi slot 3 jam.
- Endpoint 24 jam memilih slot berdasarkan timestamp, bukan indeks array.
- Endpoint 3 hari mengelompokkan slot berdasarkan tanggal lokal.
- Satuan angin `ws` diperlakukan sebagai km/jam. Perlu verifikasi jika hasil angin terlihat tidak wajar.
- Hari pertama bisa parsial karena sebagian slot sudah lewat.

### Kesesuaian

Pemeriksaan yang dilakukan:

| Field | Sumber | Aturan |
|---|---|---|
| `temperature` | BMKG `t` | Suhu dalam rentang tanaman |
| `humidity` | BMKG `hu` | Kelembapan dalam rentang tanaman |
| `wind` | BMKG `ws` | Angin maksimum ≤ batas tanaman |
| `rain` | BMKG `weather_desc` dan `tp` | Kategori hujan ≤ toleransi |
| `month` | Tanggal lokal | Bulan ada di `suitable_months` |

Toleransi: maksimal 25% slot boleh keluar rentang suhu atau kelembapan. Jika lebih, pemeriksaan gagal.

`water_need` dan `light_need` tidak dibandingkan karena tidak ada di prakiraan cuaca BMKG.

## Testing

Jalankan unit test:

```bash
npm test
```

Test watch:

```bash
npm run test:watch
```

Coverage:

```bash
npm run test:cov
```

E2E:

```bash
npm run test:e2e
```

Lint:

```bash
npm run lint
```

Type check tanpa build:

```bash
npx tsc --noEmit
```

## Troubleshooting

### CORS diblokir browser

Pastikan `CORS_ORIGIN` berisi origin FE, bukan URL BE.

```dotenv
CORS_ORIGIN=http://localhost:3001
```

Restart server setelah mengubah `.env`.

Jika Next.js dan BE sama-sama memakai port 3000, ubah salah satu port. `CORS_ORIGIN` harus mengikuti port FE yang benar-benar dipakai.

### `401 Unauthorized`

- Pastikan header `Authorization: Bearer <token>`.
- Pastikan token belum kedaluwarsa.
- Login ulang jika `JWT_SECRET` berubah.

### `502 Bad Gateway` saat cek suitability

Biasanya `adm4` user tidak valid di BMKG.

Cek:

```bash
curl "http://localhost:3000/api/bmkg/weather?adm4=31.72.02.1003"
```

Jika 404, ganti `adm4` user dengan kode yang valid. Contoh:

- Salah: `31.72.02.0003`
- Benar: `31.72.02.1003`

### `400 Bad Request` saat resolve

Output AI tidak lolos validasi, atau model tidak melakukan pencarian. Cek log server dan pastikan web search aktif di provider.

### Prisma tidak menemukan konfigurasi

Gunakan flag:

```bash
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

### Database tidak bisa diakses

Cek `MYSQL_*` dan `DATABASE_URL`. Runtime memakai `MYSQL_*`, sedangkan Prisma CLI memakai `DATABASE_URL`.

### Foto tidak muncul

- `photo_url` boleh `null` jika foto tidak ditemukan.
- URL foto berasal dari Wikimedia Commons.
- Beberapa foto bisa berupa spesimen herbarium, bukan tanaman hidup.
- Untuk foto hasil scan hama (`image_url`), periksa konfigurasi `STORAGE_DRIVER`, `STORAGE_PUBLIC_BASE_URL`/`S3_PUBLIC_BASE_URL`, dan akses publik bucket/domain.

## Struktur Proyek

```text
prisma/
  migrations/          Migrasi database
  schema.prisma        Skema Prisma
prisma7.config.ts      Konfigurasi Prisma CLI
src/
  ai/                  Provider Gemini/Claude dan prompt profil tanaman
  bmkg/                Integrasi prakiraan cuaca BMKG
  plants/              Tanaman, foto, dan mesin kesesuaian
  prisma/              PrismaService
  users/               Register, login, JWT, profile
  generated/prisma/    Prisma Client hasil generate
test/                  E2E test
```

## Batasan Saat Ini

- Prakiraan hanya tersedia maksimal 3 hari karena mengikuti data BMKG.
- Penilaian 1 bulan belum didukung. Penilaian musiman hanya memakai `suitable_months`.
- Profil tanaman hasil AI belum tentu terverifikasi. Periksa `verified` sebelum dipakai sebagai keputusan final.
- Belum ada rate limit pada endpoint yang memanggil AI.
- Belum ada cache prakiraan BMKG.
- `water_need` dan `light_need` belum ikut dibandingkan dengan cuaca.
