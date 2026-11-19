# Testing AkuTani in Postman

`AkuTani.postman_collection.json` in this folder is the whole API: 18 requests in
5 folders, with tests and automatic variable capture.

- `Login` stores the JWT in `{{token}}` — no copy-pasting.
- `Search crop` stores the first match in `{{cropId}}`.
- `Create recommendation` stores the new row id in `{{recommendationId}}`.

## 0. Before you open Postman

Two things must be true, or every request fails the same way.

```bash
# 1. The database exists and has the tables + the 49 seeded crops
npm run db:migrate          # first time; needs DATABASE_URL in .env

# 2. The API is running
npm run start:dev
```

`.env` has two database settings and **both** must be correct: `DATABASE_URL`
(used by the Prisma CLI, i.e. migrations) and `MYSQL_*` (used by the running
app). Getting one right and one wrong is the most common failure.

Check the server is up:

```bash
curl http://localhost:3000/
# → Hello World!
```

If `PORT` in `.env` is not 3000, change `baseUrl` in the collection variables
after importing.

## 1. Import

1. Postman → **Import** → **Files** → choose
   `docs/postman/AkuTani.postman_collection.json`.
2. Open the collection → **Variables** tab → confirm `baseUrl` is
   `http://localhost:3000`.

Auth is configured once at the collection level as
`Bearer {{token}}`, so individual requests need no headers. The three requests
that must *not* send a token (Register, both Logins, `No token (401)`) override
it to **No Auth** themselves.

## 2. Run order

Run the folders top to bottom — the order matters because later requests use
variables set by earlier ones.

| # | Folder | Request | Expect | What it proves |
|---|---|---|---|---|
| 1 | 0 · Health | `GET /` | **200** `Hello World!` | Server is up on the right port |
| 2 | 1 · Auth | Register | **201** (or **409** on a re-run) | Validation + bcrypt + no password leak |
| 3 | 1 · Auth | Login → stores token | **200** + `access_token` | JWT issued; `{{token}}` now set |
| 4 | 1 · Auth | Login by username | **200** | Identifier can be email *or* username |
| 5 | 2 · Profile | Get profile | **200**, `adm4: null` | Guard accepts the token |
| 6 | 2 · Profile | Set location (adm4) | **200**, region names filled | adm4 validated against BMKG |
| 7 | 2 · Profile | Wrong format | **400** | DTO regex rejects `3171` |
| 8 | 2 · Profile | Unknown region | **404** | BMKG doesn't know `99.99.99.9999` |
| 9 | 3 · Crops | List crops | **200**, ≥ 41 items | Seed migration ran |
| 10 | 3 · Crops | Search `kangkung` | **200**, ≥ 1 item | Name/alias/English search |
| 11 | 3 · Crops | Crop detail | **200** with thresholds | Thresholds are readable |
| 12 | 4 · Recommendations | Create | **201** verdict + reason + window | The full pipeline |
| 13 | 4 · Recommendations | History | **200**, newest first | Rows are scoped to the caller |
| 14 | 4 · Recommendations | Detail | **200**, same id | Stored narrative + weather snapshot |
| 15 | 4 · Recommendations | No location set | **400** `Lokasi belum diatur…` | Step 1 gate (self-contained, see below) |
| 16 | 4 · Recommendations | Unknown crop | **422** `Tanaman tidak valid` | Proposal step 2 fallback |
| 17 | 4 · Recommendations | Too-short name | **400** | DTO length rule |
| 18 | 4 · Recommendations | No token | **401** | The guard is real |

Request 15 registers its own throwaway user (`fresh<timestamp>`) in a
pre-request script, because the main user already has an `adm4` by then and
would legitimately return **201**.

## 3. What a good response looks like

`POST /api/recommendations { "cropName": "kangkung" }` → **201**:

```jsonc
{
  "verdict": "BISA",
  "verdictLabel": "Bisa ditanam",
  "score": 92,
  "headline": "Bisa ditanam",
  "reason": "kangkung dinilai bisa ditanam untuk Gambir, Kota Adm. Jakarta Pusat …",
  "advice": ["Waktu tanam terbaik: 17 Nov 2026.", "…"],
  "weatherSummary": "17 Nov 2026: Cerah Berawan, 24-29°C, kelembapan 70%, hujan 3 mm",
  "cautions": [],
  "limitingFactors": [],
  "bestWindow": { "start": "2026-11-17", "end": "2026-11-18" },
  "perDay": [{ "date": "2026-11-17", "score": 100, "verdict": "BISA", "rainfallMm": 3, "notes": [] }],
  "narrative": { "source": "TEMPLATE", "model": null, "promptVersion": "template-v1", "latencyMs": 0 },
  "weather": { "fetchedAt": "2026-11-16T13:02:11.000Z", "stale": false }
}
```

The three fields to screenshot for your report:

- `verdict` — decided by `suitability.rules.ts`, not by any AI.
- `perDay` — the numbers behind the verdict.
- `narrative.source` — `TEMPLATE` today, `CLAUDE` once
  `ANTHROPIC_API_KEY` + `ANTHROPIC_MODEL` are set in `.env`.

Everything is also persisted, so you can prove it in the database:

```bash
npm run db:studio        # table `recommendations`
```

## 4. Convincing test inputs

Locations (`adm4`) — put one in `{{adm4}}` and re-run the PATCH:

| adm4 | region | useful for |
|---|---|---|
| `31.71.01.1001` | Gambir, Jakarta Pusat | hot lowland, near the coast |
| `32.73.01.1001` | Bandung | cool highland |
| `35.07.01.2001` | Malang | cool highland, horticulture |

Crops (`cropName`) — put one in `{{cropName}}` and re-run the POST:

| name | expected behaviour |
|---|---|
| `kangkung` | usually `BISA` — tolerant, lowland |
| `jagung` | depends on rainfall band |
| `cabai merah` | humidity/extreme-sensitive |
| `kentang` | cooler highland: `BISA` in Malang/Bandung, worse in Gambir |
| `bawang merah` | wants drier weather |
| `singkong` | alias of `ubi kayu` — proves alias lookup |
| `rice` | English name lookup |
| `pesawat` | **422**, not a crop |

Response time: the first call per region takes ~1–2 s (live BMKG). Repeats
return in ~10 ms from the 30-minute cache.

## 5. Running it unattended (optional)

```bash
npx newman run docs/postman/AkuTani.postman_collection.json
```

Useful for the "Hasil dan Pembahasan" chapter: run it, then read the stored rows
and build your table from `recommendations.verdict`, `score`, `narrativeSource`,
`latencyMs`.

## 6. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `ECONNREFUSED` / `Could not send request` | app not running, or wrong port | `npm run start:dev`; check `PORT` |
| `401 Unauthorized` on a guarded request | `{{token}}` empty or expired (7 days) | re-run **Login**; it overwrites the variable |
| `Can't reach database server` / `PrismaClientInitializationError` | MySQL down, or wrong `MYSQL_*` / `DATABASE_URL` | fix `.env`; these are two separate settings |
| `P1001` at startup | MySQL host/port unreachable | check the service is running (`services.msc`) |
| `GET /api/crops` returns `[]` | migration ran, seed did not | `npm run db:migrate`, or apply the seed migration |
| `Table 'users' doesn't exist` | migrations never applied | `npm run db:migrate` |
| **400** `Kode wilayah BMKG (adm4) harus berformat seperti 31.71.01.1001.` | wrong adm4 shape | use `xx.xx.xx.xxxx` |
| **404** `Kode wilayah BMKG "…" tidak dikenali.` | BMKG doesn't serve that code | copy one from §4 |
| **502** `Data cuaca BMKG sedang tidak dapat diambil…` | BMKG down/timeout (8 s) or your network blocks it | retry; with a warm cache you'd get `weather.stale: true` instead |
| **400** `Lokasi belum diatur…` | user has no `adm4` | run **Set location (adm4)** first |
| **422** `Tanaman tidak valid / "…" tidak dikenali.` | crop not in the seed table (AI bootstrap not wired) | use a name from §4 |
| **409** `User already exists` on Register | user from a previous run | expected; continue with **Login** |
| **400** on Register | username < 3 chars, bad email, or password < 8 chars | adjust `{{username}}` / `{{email}}` / `{{password}}` |
| `narrative.source` is `TEMPLATE` although you set the key | `ANTHROPIC_MODEL` is empty, or the app wasn't restarted | both variables are required; restart after editing `.env` |
| `narrative.source` is still `TEMPLATE` with both set | Claude failed and the request fell back | look at the `Narator … gagal` line in the server log |

## 7. If you change the variables

Collection variables are editable in Postman (**Variables** tab) or by editing
the JSON. Register, Login, and `Set location` all read `{{username}}`,
`{{email}}`, `{{password}}`, `{{adm4}}`, so switching test user or region never
requires touching a request body.
