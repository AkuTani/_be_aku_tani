# AkuTani Backend

Backend API AkuTani untuk menyimpan profil tanaman, mengambil prakiraan cuaca BMKG, dan menilai kesesuaian tanaman dengan cuaca di lokasi pengguna.

Dokumentasi ini menjelaskan:

- cara menjalankan backend,
- sumber data dan API yang dipakai,
- alur pengguna dari registrasi/login sampai forecast 3 hari,
- struktur data dan aturan suitability,
- batasan dan troubleshooting.

## Daftar Isi

- [Teknologi](#teknologi)
- [Arsitektur Singkat](#arsitektur-singkat)
- [Sumber Data dan API](#sumber-data-dan-api)
- [Kebutuhan](#kebutuhan)
- [Konfigurasi Environment](#konfigurasi-environment)
- [Menjalankan Backend](#menjalankan-backend)
- [Swagger](#swagger)
- [Alur Pengguna](#alur-pengguna)
- [Daftar API](#daftar-api)
- [Detail API](#detail-api)
- [Model Data](#model-data)
- [Aturan Suitability](#aturan-suitability)
- [Grounding dan Peran AI](#grounding-dan-peran-ai)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Struktur Proyek](#struktur-proyek)
- [Batasan Saat Ini](#batasan-saat-ini)

## Teknologi

| Komponen              | Teknologi                                 |
| --------------------- | ----------------------------------------- |
| Runtime               | Node.js 20+, TypeScript                   |
| Framework             | NestJS 12                                 |
| Database              | MySQL 8 / MariaDB 10.5+                   |
| ORM                   | Prisma 7 dengan `@prisma/adapter-mariadb` |
| Autentikasi           | JWT + Passport                            |
| Validasi              | `class-validator`, `class-transformer`    |
| Dokumentasi           | Swagger / OpenAPI                         |
| Rate limit            | `@nestjs/throttler`, Redis opsional       |
| AI deskripsi          | Claude atau Gemini                        |
| Pencarian bulan tanam | Claude web search                         |
| Cuaca                 | API publik BMKG                           |
| Taksonomi             | GBIF                                      |
| Data agronomi         | FAO ECOCROP                               |
| Foto                  | Wikimedia Commons                         |
| Testing               | Vitest                                    |

## Arsitektur Singkat

```text
Client
  |
  |  register / login
  v
Users API  ---> MySQL
  |
  |  POST /api/plants/resolve
  v
PlantsService
  |
  +--> PlantSourceService
  |      +--> kamus nama Indonesia
  |      +--> GBIF API
  |      +--> ECOCROP (CSV lokal)
  |      +--> Claude web search (suitable_months)
  |
  +--> profileFromEvidence
  +--> Claude/Gemini (description)
  +--> validasi grounding
  +--> MySQL
  +--> Wikimedia Commons (foto)
  |
  |  GET /api/plants/:id/suitability/forecast
  v
Suitability
  +--> BMKG API
  +--> data tanaman dari MySQL
  +--> response forecast 1-3 hari
```

Prinsip utama:

1. Angka agronomi berasal dari ECOCROP atau sumber lain yang tercatat.
2. AI tidak mengisi angka suhu, pH, curah hujan, atau siklus tanam.
3. AI hanya menulis deskripsi dan mencari `suitable_months` dengan sumber.
4. Setiap nilai penting disimpan di `source_refs`.
5. Tanaman yang tidak ditemukan di sumber terpercaya ditolak dengan `422`.

## Sumber Data dan API

### Ringkasan sumber

| Data                                                           | Sumber                                               | Akses               | Dipakai untuk                |
| -------------------------------------------------------------- | ---------------------------------------------------- | ------------------- | ---------------------------- |
| Nama ilmiah, sinonim, nama daerah                              | GBIF `https://api.gbif.org/v1`                       | REST, tanpa API key | Validasi taksonomi dan alias |
| Suhu optimal/absolut, curah hujan, pH, tekstur, siklus, cahaya | FAO ECOCROP                                          | CSV lokal           | Profil agronomi              |
| Bulan tanam                                                    | Claude web search                                    | Anthropic API       | `suitable_months`            |
| Deskripsi tanaman                                              | Claude atau Gemini                                   | API key             | `description`                |
| Prakiraan cuaca                                                | BMKG `https://api.bmkg.go.id/publik/prakiraan-cuaca` | REST, tanpa API key | Suitability dan forecast     |
| Foto tanaman                                                   | Wikimedia Commons                                    | REST, tanpa API key | `photo_url`                  |
| Data tanaman dan user                                          | MySQL                                                | Database            | Penyimpanan                  |
| Rate limit                                                     | Redis                                                | Opsional            | Throttler storage            |
| Chat assistant                                                 | Gemini                                               | API key             | `POST /api/chat`             |
