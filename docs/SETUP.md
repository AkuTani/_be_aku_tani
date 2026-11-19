# AkuTani — Setup, Endpoints, and What Is (Not) Implemented

Status as of 16 Nov 2026. Architecture rationale lives in
[`AI_INTEGRATION.md`](./AI_INTEGRATION.md); this file is the operational view.

## 1. What runs today

The full pipeline works **without any AI credentials**:

```
PATCH /api/users/profile  { adm4 }        # validated against BMKG, names stored
POST  /api/recommendations { cropName }   # 201 with verdict + reason + window
```

The verdict comes from `suitability.rules.ts` (deterministic, unit-tested). The
text comes from `TemplateNarrativeProvider` until an Anthropic key exists.

## 2. Enabling Claude later — config only, no code change

```ini
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=<exact model id from the Anthropic docs>
```

`RecommendationsModule` chooses the narrator at boot:

- both variables set → `ClaudeNarrativeProvider`
- either one missing → `TemplateNarrativeProvider`

If Claude fails at request time (timeout, 429, non-JSON, schema violation,
headline that contradicts the rules engine), `RecommendationsService.narrate()`
catches it, logs it, and answers with the template. The API never 500s because
the model is unavailable. Every row stores `narrativeSource`, `model`,
`promptVersion`, token counts and latency, so "template vs. Claude" is
measurable per row.

## 3. First run

```bash
# 1. .env already exists with a generated JWT_SECRET; fill in the MySQL parts:
#    MYSQL_*  for the app, DATABASE_URL for the Prisma CLI (both, separately)

npx prisma migrate dev     # crops, crop_aliases, recommendations + user columns
                           # also seeds 49 crops and their aliases
npm run start:dev
```

Verify:

```bash
POST /api/users/register            { "username": "...", "email": "...", "password": "..." }
POST /api/users/login               → access_token
PATCH /api/users/profile  (Bearer)  { "adm4": "31.71.01.1001" }
POST /api/recommendations (Bearer)  { "cropName": "kangkung" }
```

Or skip the typing: import
[`postman/AkuTani.postman_collection.json`](./postman/AkuTani.postman_collection.json)
(18 requests, run top to bottom). The walkthrough, expected status codes and a
troubleshooting table are in [`postman/README.md`](./postman/README.md).

## 4. Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/users/register` | – | register |
| POST | `/api/users/login` | – | JWT |
| GET | `/api/users/profile` | JWT | current user, incl. region names |
| PATCH | `/api/users/profile` | JWT | set `adm4` + optional `soilPh`, `soilType` |
| GET | `/api/crops?q=` | – | crop list / search |
| GET | `/api/crops/:id` | – | one crop with thresholds |
| POST | `/api/recommendations` | JWT | `{ "cropName": "kangkung" }` |
| GET | `/api/recommendations?take=` | JWT | own history, newest first |
| GET | `/api/recommendations/:id` | JWT | one own recommendation |

`POST /api/recommendations` response (proposal step 7):

```jsonc
{
  "id": 1,
  "crop": { "id": 1, "name": "kangkung", "nameEn": "water spinach", "category": "sayur" },
  "location": { "adm4": "31.71.01.1001", "label": "Gambir, Kota Adm. Jakarta Pusat" },
  "verdict": "BISA",
  "verdictLabel": "Bisa ditanam",
  "score": 92,
  "headline": "Bisa ditanam",
  "reason": "kangkung dinilai bisa ditanam untuk Gambir, ...",
  "advice": ["Waktu tanam terbaik: 17 Nov 2026.", "..."],
  "weatherSummary": "17 Nov 2026: Cerah Berawan, 24-29°C, kelembapan 70%, hujan 3 mm",
  "cautions": [],
  "limitingFactors": [],
  "bestWindow": { "start": "2026-11-17", "end": "2026-11-18" },
  "perDay": [{ "date": "2026-11-17", "score": 100, "verdict": "BISA", "tempMinC": 24, "tempMaxC": 29, "rainfallMm": 3, "notes": [] }],
  "narrative": { "source": "TEMPLATE", "model": null, "promptVersion": "template-v1", "latencyMs": 0, "inputTokens": null, "outputTokens": null },
  "weather": { "fetchedAt": "2026-11-16T13:02:11.000Z", "stale": false },
  "createdAt": "2026-11-16T13:02:11.000Z"
}
```

## 5. Updating the crop knowledge base

`prisma/data/crops.json` is the source of truth for the 49 seeded crops. Edit
thresholds there, then generate a new migration:

```bash
npm run crops:sql > prisma/migrations/$(date +%Y%m%d%H%M%S)_update_crops/migration.sql
```

The generator validates ranges (pH 0–14, humidity 0–100 %, temp −10…55 °C,
rainfall 0–50 mm/day, min ≤ max) and refuses to emit SQL if a value is a typo.
The seed is idempotent (`ON DUPLICATE KEY UPDATE`), so re-applying updates rows
in place.

Seed values are indicative, drawn from general agronomic guidance for Indonesian
varieties and marked `reviewed = false`. **Verify them against a reference
(Balitkultura, Balitsa, or your local penyuluh) before the paper claims
accuracy.**

## 6. Deliberately not implemented

| Item | Why | Seam |
|---|---|---|
| AI crop bootstrap (proposal 2a) | needs an API key; highest risk of invented agronomy | `CropResolverService.resolve()` — documented TODO |
| Chat follow-up ("kenapa?") | phase 2 | stored `recommendations` row is the context |
| Seasonal / week-2 guidance | BMKG forecast is 3 days | `ForecastBundle.days` |
| Soil in the scorer | data is optional and incomplete | `CropThresholds`, add a `soil` factor |

## 7. Known limitations to state honestly in the paper

1. Forecast horizon is **3 days**; "minggu depan" is not forecast data.
2. `rainfallMinMm/MaxMm` describe preferred **daily rainfall**, not total crop
   water requirement — a proxy, not a water-balance model.
3. BMKG exposes **no soil data**; `soil_ph` / `soil_type` are collected but not
   yet used by the scorer.
4. Early warnings (peringatan dini) are **not** on the public JSON endpoint;
   only `prakiraan-cuaca` is wired.
5. Thresholds are expert-consensus starting points, not calibrated per plot.
