# AkuTani — Where the AI Goes (and where it must not)

Design note for wiring Claude into `_be_aku_tani-main`, based on the PKM-AI proposal
("AkuTani: Sistem Rekomendasi Tanaman Berbasis Generative AI").

## 1. What the proposal asks for vs. what the repo has

Proposal pipeline (page 3–4), 7 steps:

| # | Step in proposal | Reality check |
|---|---|---|
| 1 | Input (keyword + lokasi from user profile) | `User` has **no location column**. `adm4` must be added. |
| 2 | Cek Plants (table MySQL) | No `crops` table exists yet. |
| 2a | Profil AI (Claude → JSON) — enrich unknown crop | Good use of an LLM. Must be cached, not per-request. |
| 2b | "Simpan (check then save)" — is it a plant? | Better as a `generateObject` boolean, not free-text validation. |
| 3 | Cuaca (BMKG) | `GET api.bmkg.go.id/publik/prakiraan-cuaca?adm4=…` works (verified). |
| 4 | Prompt (profil + cuaca) | Should send **computed evidence**, not raw arrays. |
| 5 | Claude → JSON (kecocokan) | Should **explain** a verdict, not invent it. |
| 6 | Validasi (format) | Schema validation is free; label validation should be structural. |
| 7 | Output | Shape is fine. |

Current repo state: NestJS 12 + Prisma 7 (MySQL via `@prisma/adapter-mariadb`), ESM,
`users` module only, no `.env`, no AI/weather modules.

## 2. The core recommendation: 3 AI jobs, 1 deterministic core

The mistake most teams make here is asking the LLM to *be* the decision. Then you get
non-reproducible answers, hallucinated numbers, and nothing to evaluate in "Hasil dan
Pembahasan". Split the work:

```
┌──────────────────────── deterministic (TypeScript, unit-tested) ────────────────┐
│  input guard → crop lookup → weather aggregate → suitability score → verdict    │
└───────────────────────────────────────┬─────────────────────────────────────────┘
                                        │ evidence (numbers + limiting factors)
┌───────────────────────────────────────▼─────────────────────────────────────────┐
│  Claude: fill knowledge gaps (new crop) · reject non-plants · write the reason   │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### AI job 1 — Crop knowledge bootstrap (proposal step 2a)
Runs **once per unknown crop name**, result is stored forever. Highest value, lowest
volume, cheapest.

### AI job 2 — "Is this actually a crop?" (proposal step 2b)
`{ isCrop: boolean, canonicalName, confidence }`. One cheap call, only on cache miss.
Not a guardrail bolted on after the fact — it *is* the guardrail.

### AI job 3 — Explanation layer (proposal steps 5–6)
Input: crop thresholds + daily weather summary + rule-engine verdict and score.
Output: Indonesian reason, planting-window advice, weather summary, cautions.

### What stays deterministic
The verdict (`Bisa ditanam` / `Kurang cocok` / `Tidak disarankan`) and the score come
from thresholds, not from the model. Reasons:

- **Reproducible** — same crop + same forecast = same answer. Required for a paper.
- **Testable** — `suitability.rules.ts` is a pure function; test every branch.
- **No hallucinated numbers** — the model never produces a temperature.
- **Cheap** — no LLM call needed for the verdict itself.
- **The proposal already wants a fixed label set** (step 6). Rules give that for free.

If the paper *needs* Claude to decide, run Claude as a second opinion and **clamp**:

```ts
// recommendation.service.ts
const rulesVerdict = scoreSuitability(crop, forecast);      // authoritative
const aiVerdict = await ai.judge(crop, forecast);           // logged, not trusted
if (aiVerdict.verdict !== rulesVerdict.label) {
  // log the disagreement — this IS your evaluation data for the paper
}
return rulesVerdict;
```

That gives you an "LLM vs. rules agreement rate" table for the discussion section,
which is far more publishable than "the AI answered".

## 3. Target pipeline (one request)

```
POST /api/recommendations   { cropName: "kangkung" }   @UseGuards(JwtAuthGuard)

 1. DTO validation (Zod pipe)               → 400 if empty / absurd length / weird chars
 2. resolve user's adm4                     → 400 "isi lokasi dulu" if missing
 3. resolve crop
      a. crops table hit (alias/canonical)  → continue
      b. miss → Claude generateObject       → CropProfileSchema
         → sanity check ranges (pH 0–14, temp −5–55, humidity 0–100, days 1–1825)
         → isCrop false?                      → 422 "Tanaman tidakvalid / tidak dikenali"
         → upsert crop (source = AI, reviewed = false) → continue
 4. weather: BMKG prakiraan-cuaca by adm4, cached 30–60 min
      → aggregate 3-day / 3-hourly slots into daily features
 5. score: pure function → { score, label, limitingFactors[], bestWindow }
 6. explain: Claude generateObject → NarrativeSchema (reason, advice[], weatherSummary)
      → prompt is given ONLY the computed numbers; "do not introduce new figures"
 7. validate: schema (automatic) + model verdict must equal rules verdict
 8. persist recommendation row (audit + eval + analytics) → return DTO
```

Steps 3b and 6 are the only model calls. Steady state after warm-up: **one call per
request**, ~1–2k input tokens.

## 4. Schema (Prisma)

```prisma
model User {
  // ...existing
  adm4          String?        @db.VarChar(20)     // BMKG region code, e.g. 31.71.01.1001
  regionName    String?        @db.VarChar(150)    // "Gambir, Jakarta Pusat" (display only)
  recommendations Recommendation[]
}

model Crop {
  id            Int      @id @default(autoincrement())
  name          String   @unique @db.VarChar(100)   // canonical: "kangkung"
  nameEn        String?  @db.VarChar(100)
  latinName     String?  @db.VarChar(150)
  category      String?  @db.VarChar(50)            // sayur, padi-padian, buah, umbi

  // thresholds used by the rules engine
  tempMinC      Float?                              // toleransi suhu
  tempMaxC      Float?
  humidityMin   Float?                              // %
  humidityMax   Float?
  rainfallMinMm Float?                              // mm/day, see §6 caveat
  rainfallMaxMm Float?
  phMin         Float?
  phMax         Float?
  sunHoursMin   Float?
  growDaysMin   Int?
  growDaysMax   Int?

  waterNeed     WaterNeed?                          // enum: RENDAH | SEDANG | TINGGI
  notes         String?  @db.Text

  source        CropSource @default(SEED)           // SEED | AI
  reviewed      Boolean    @default(false)          // human-vetted AI data
  promptVersion String?    @db.VarChar(20)

  aliases       CropAlias[]
  recommendations Recommendation[]
  created_at    DateTime @default(now())
  updated_at    DateTime @updatedAt

  @@map("crops")
}

model CropAlias {
  id     Int    @id @default(autoincrement())
  cropId Int
  alias  String @unique @db.VarChar(100)            // "water spinach", "kangkung air"
  crop   Crop   @relation(fields: [cropId], references: [id], onDelete: Cascade)
  @@map("crop_aliases")
}

model Recommendation {
  id             Int      @id @default(autoincrement())
  userId         Int
  cropId         Int
  adm4           String   @db.VarChar(20)

  verdict        Verdict                           // BISA | KURANG_COCOK | TIDAK_DISARANKAN
  score          Int
  limitingFactors Json?                            // string[]
  bestWindowStart DateTime?
  bestWindowEnd   DateTime?

  narrative      Json                              // the validated Claude object
  weatherSnapshot Json                             // what the model actually saw

  model          String   @db.VarChar(60)
  promptVersion  String   @db.VarChar(20)
  inputTokens    Int?
  outputTokens   Int?
  latencyMs      Int?
  costUsd        Decimal? @db.Decimal(10, 6)

  user           User     @relation(fields: [userId], references: [id])
  crop           Crop     @relation(fields: [cropId], references: [id])
  created_at     DateTime @default(now())

  @@index([userId, created_at])
  @@map("recommendations")
}

enum WaterNeed      { RENDAH SEDANG TINGGI }
enum CropSource     { SEED AI }
enum Verdict        { BISA KURANG_COCOK TIDAK_DISARANKAN }
```

Note: `datasource db { provider = "mysql" }` has no `url` in this repo — it comes from
the `PrismaMariaDb` adapter in `prisma.service.ts`, so keep credentials in `.env`
(`MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USERNAME`, `MYSQL_PASSWORD`, `MYSQL_DB`) — that
file does not exist yet.

## 5. Module layout

Matches the existing `src/<feature>/{*.module,*.controller,*.service}.ts` convention,
relative imports with `.js`.

```
src/
  ai/
    ai.module.ts               AiModule.forRootAsync (models: default + fast)
    schemas/
      crop-profile.schema.ts   Zod (single source of truth: AI output + DB write)
      narrative.schema.ts
    prompts.ts                 versioned prompt strings (rec-v1, crop-v1)
  crops/
    crops.module.ts
    crops.controller.ts        GET /api/crops, GET /api/crops/:id
    crops.service.ts           lookup, alias normalisation, listing
    crop-resolver.service.ts   DB hit → AI bootstrap → validate → persist
  weather/
    weather.module.ts
    weather.service.ts         cache + orchestration
    bmkg.client.ts             HTTP, timeout, error mapping
    weather.aggregate.ts       pure: slots → daily features
    weather.types.ts
  recommendations/
    recommendations.module.ts
    recommendations.controller.ts   POST /api/recommendations, GET /api/recommendations
    recommendations.service.ts      the 8-step orchestrator
    suitability.rules.ts            pure scoring + verdict
    recommendation.mapper.ts        entity → response DTO
    dto/recommendation-request.dto.ts
```

Keep the Anthropic/`AiService` calls behind `CropResolverService` and
`RecommendationService`. Nothing else in the app should import an SDK — that keeps the
swap to a different provider a one-file change.

## 6. What BMKG actually gives you (verified today against the live endpoint)

`GET https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=31.71.01.1001` →

```jsonc
{
  "lokasi": { "adm4": "31.71.01.1001", "desa": "Gambir", "kecamatan": "Gambir",
              "kotkab": "Kota Adm. Jakarta Pusat", "provinsi": "DKI Jakarta",
              "lat": -6.1763, "lon": 106.8267, "timezone": "Asia/Jakarta" },
  "data": [{
    "lokasi": { ... },
    "cuaca": [                    // ← 3 groups = 3 days
      [ { "utc_datetime": "2026-11-16T13:00:00Z", "local_datetime": "2026-11-16 20:00:00",
          "t": 28,        // °C
          "hu": 83,       // humidity %
          "tp": 0.2,      // precipitation mm for this ~3h slot
          "weather": 1,   // code
          "weather_desc": "Cerah",
          "tcc": 58,      // cloud cover %
          "ws": 5,        // wind km/h
          "wd": "S" } ],
      [ ... ], [ ... ]
    ]
  }]
}
```

Four things that break naive implementations:

1. **`tp` is per-slot, not per-day.** Sum the slots within a local date before comparing
   to daily `rainfallMinMm/MaxMm`. Never compare `tp` to a monthly figure.
2. **Horizon is 3 days.** The proposal promises "hari ini / besok / minggu depan".
   Day 3 is the edge of the forecast. Say "minggu depan" and you are guessing. Either
   drop it, or label it as seasonal/climatological guidance and source it separately
   (BMKG ZOM/rainfall normals, or historical reanalysis) — with different wording so
   farmers can tell forecast from climatology.
3. **No soil data.** `prakiraan-cuaca` has no N/P/K, no pH, no soil type. The papers the
   proposal cites (Vats & Aggarwal 2024) use soil features. So either
   (a) ask the farmer once for soil pH/type in their profile — cheap, and it makes the
   recommendation defensibly better, or (b) state clearly in the paper that AkuTani is
   climate-only. Do not let the abstract imply soil analysis.
4. **Early warnings are not in this API.** `…/publik/peringatan-dini-cuaca` and
   `…/publik/nowcast` both 404. Nowcast lives on `bmkg.go.id/alerts` / `data.bmkg.go.id`
   feeds. Verify the exact feed before promising "peringatan dini" in the paper, and put
   it behind a `WeatherProvider` interface so a dead feed degrades to "no warnings"
   instead of a 500.

Also: the user picks a location by `adm4`, and there is no BMKG search endpoint. Seed a
`regions` table (adm4, desa, kecamatan, kotkab, provinsi — the payload above has all five)
from a public Kemendagri/BPS dataset and **validate a sample against the live API**,
because BMKG's codes are not guaranteed to be identical. Load `adm4` into `User` from
that picker, not by free text.

## 7. The rules engine (`suitability.rules.ts`)

Pure, no I/O, no Nest decorators, trivially unit-testable.

```ts
export type DailyWeather = {
  date: string;            // "2026-11-17" (Asia/Jakarta)
  tempMinC: number;
  tempMaxC: number;
  humidityAvg: number;
  rainfallMm: number;      // summed tp for the local day
  extreme: boolean;        // ≥ 50 mm/day, ≥ 35 °C, wind ≥ 40 km/h…
};

export type Suitability = {
  score: number;                                        // 0–100
  label: 'BISA' | 'KURANG_COCOK' | 'TIDAK_DISARANKAN';
  limitingFactors: string[];                            // "suhu malam 12°C < minimum 18°C"
  perDay: Array<{ date: string; score: number; label: ... }>;
  bestWindow: { start: string; end: string } | null;     // first day with score ≥ 70
};
```

Scoring shape (weights sum to 100, each factor contributes its own share and records a
`limitingFactor` when it fails):

| Factor | Weight | How |
|---|---|---|
| Temperature | 30 | penalty per °C outside `tempMinC..tempMaxC` |
| Rainfall | 25 | penalty outside `rainfallMinMm..rainfallMaxMm` per day |
| Humidity | 20 | penalty outside `humidityMin..humidityMax` |
| Extreme events | 15 | any `extreme` day → strong penalty, own factor entry |
| Season/water need | 10 | `waterNeed` vs. forecast rainfall trend |

Verdict bands: `score ≥ 70 → BISA`, `40–69 → KURANG_COCOK`, `< 40 → TIDAK_DISARANKAN`.
Tune once against a handful of seeded crops and freeze the numbers — write them in the
paper as a design decision, not as magic.

Nulls matter: an AI-bootstrapped crop may lack `phMin`. Missing threshold = factor
skipped and score renormalised over present factors, never treated as 0. Otherwise a
thin AI profile silently produces "TIDAK_DISARANKAN" for a perfectly good crop.

## 8. Prompts

Two prompts, both Indonesian, both versioned constants in `src/ai/prompts.ts`, both
stored on the row (`promptVersion`) so old results stay explainable.

**`crop-v1`** — system: "Kamu ahli agronomi tropis Indonesia. Jawab hanya lewat skema.
Jika nama bukan tanaman budidaya, set `isCrop=false` dan kosongkan sisanya." User
payload: the raw keyword + "nama ilmiah jika ada". The Zod schema does the validation:
ranges via `z.number().min().max()`, enum for `waterNeed`.

**`rec-v1`** — system: role + hard constraints, all of them falsifiable:

- "Gunakan **hanya** angka yang diberikan. Jangan menambah, membulatkan ulang, atau
  mengarang angka baru."
- "Keputusan (`verdict`) sudah ditetapkan sistem: `<BISA>`. Jelaskan, jangan ubah."
- "Bahasa Indonesia, maksimal X kalimat, sapa petani dengan 'Anda'."
- "Jangan menyarankan pestisida, dosis kimia, atau merek."
- "Jika ada faktor pembatas, sebutkan sebagai peringatan; jangan menakut-nakuti."

User payload: `{ crop: {name, thresholds}, verdict, score, limitingFactors, daily[] }` —
already aggregated, ~300 tokens, no raw 3-hourly array.

Why `generateObject` and not "please return JSON": the schema *is* step 6 of the
proposal. `AiOutputError` fires on non-conforming output before it can reach the DB, and
TypeScript gets the type for free.

## 9. Failure handling (this is most of the work)

| Failure | Behaviour |
|---|---|
| Claude timeout / 5xx | `fallback` model, then **template narrative** from the rules result. Never 500 a recommendation because the LLM blipped. |
| Claude returns bad JSON | Not retried by `@nestjs/ai` (`AiOutputError`); retry once with a stricter "JSON only" prompt, then template. |
| Claude says `isCrop: false` | 422 `Tanaman tidak valid / tidak dikenali`. |
| Claude invents a crop field | Zod range check rejects → 422, log it. The user sees the same message as a non-plant; the log tells you which is which. |
| BMKG 404 (bad adm4) | 400 `Lokasi tidak dikenali` — not a 500. |
| BMKG down | serve cached value if `< 6 h` (mark `stale: true` in the response), else 503 with a clear Indonesian message. |
| AI call cost spike | `@nestjs/throttler` on `POST /api/recommendations`; per-user daily cap. |

The template narrative is not a cop-out — it is your **baseline**. "AI vs. template"
quality comparison is a results section.

## 10. Cost and latency budget

- Crop bootstrap: ~500 in / 400 out, once per new crop, **permanent cache in MySQL**.
  Seed 30–50 common Indonesian crops (`SEED`, `reviewed: true`) so the demo path almost
  never hits it, and the AI path is the long-tail fallback — which is still exactly what
  the paper claims.
- Recommendation: ~1.2–2k in / 300–500 out, one call.
- Weather cache 30–60 min per `adm4` (`@nestjs/cache-manager`, or a small
  `weather_snapshots` table if you want history for the paper).
- Use `fast` (Haiku-class) for the is-crop check and crop bootstrap; the stronger model
  only for the narrative. `AiModule` models: `{ default: <strong>, fast: { model: <cheap>, fallback: 'default' } }`.
- Record `cost` from the call result on every row — that number goes in the paper.

## 11. Wiring it into Nest (repo-specific)

`app.module.ts` becomes:

```ts
import { anthropic } from '@ai-sdk/anthropic';
import { AiModule } from '@nestjs/ai';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),   // fail fast on missing keys
    AiModule.forRootAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const anthropic = createAnthropic({
          apiKey: config.getOrThrow<string>('ANTHROPIC_API_KEY'),
        });
        return {
          models: {
            default: anthropic(/* strong model id from Anthropic docs */),
            fast: { model: anthropic(/* cheap model id */), fallback: 'default' },
          },
          defaults: { timeout: '30s', retry: { attempts: 3 } },
        };
      },
    }),
    UsersModule, PrismaModule, CropsModule, WeatherModule, RecommendationsModule,
  ],
})
```

Caveat worth knowing: `@nestjs/ai` on npm is **0.0.2** (published 2026-11-05). It gives
you structured output, retries/timeouts, fallbacks, budgets and usage events for free,
and it is the package `AGENTS.md` points at — but at 0.0.x, pin it and keep the two
call sites behind your own services so a breaking release costs one file. If you would
rather not depend on it, the alternative is `ai` + `@ai-sdk/anthropic` directly (same
`generateObject` API surface), or `@anthropic-ai/sdk` with hand-rolled JSON parsing —
in that last case you write the schema validation yourself, and you *must* still have it.

Other Nest pieces that fit, rather than inventing your own:

- `StandardSchemaValidationPipe` with Zod bodies for the new modules (`@Body({ schema })`)
  — reuses the same Zod schemas as the AI output, so request shape and answer shape
  cannot drift. The existing `users` module can keep its `class-validator` DTOs.
- `@nestjs/resilience` on the BMKG client (timeout + circuit breaker).
- `@nestjs/schedule` to pre-warm popular crops and refresh `adm4` weather before peak
  hours — makes the demo feel instant.
- `@nestjs/observe` — you will want the latency/cost of step 6 in production; it is a
  one-command setup and the free tier is enough for a PKM.

## 12. Build order

1. **Schema + seed**: `User.adm4`, `crops`, `crop_aliases`, `regions`; seed 30–50 crops
   by hand. Migration, then `GET /api/crops`.
2. **Weather module**: BMKG client + `weather.aggregate.ts` + cache. Return daily
   features, not raw slots. Unit-test aggregation against a saved payload fixture.
3. **Rules engine**: `suitability.rules.ts` + tests, no AI, no controller. Wire a
   `POST /api/recommendations` that returns verdict + score + factors with a **template**
   narrative. At this point the product already works end-to-end.
4. **AI job 3 (narrative)**: swap the template for Claude behind a config flag, keep the
   template as fallback, store both so you can compare.
5. **AI jobs 1 + 2 (crop bootstrap + is-crop)**: only now, because it is the path with
   the most guardrails and the least demo value.
6. **Evaluation**: script that runs N crop × adm4 combos, records verdict agreement
   (rules vs. Claude), latency, tokens, cost, and a human rating of the narrative. That
   table plus the third-party accuracy numbers already cited is your "Hasil dan
   Pembahasan".
7. **Optional phase 2**: chat follow-up ("kenapa tidak cocok?") using the stored
   recommendation row as context — add `@nestjs/ai` streaming then, not before.

Steps 1–3 give you a defensible, working product; step 4 makes it "generative AI". If
the deadline is tight, ship 1–4 and keep 5 behind a flag.

## 13. Things in the proposal to fix before you code

1. **Step 2b is worded backwards**: "memastikan pengguna tidak menginput hal yang
   berkaitan dengan tanaman" — presumably means *not* related to a plant. Make the
   intent explicit in the paper.
2. **"Minggu depan"** is outside the 3-day forecast horizon (see §6.2).
3. **No soil input** anywhere, but the cited literature is soil-based (see §6.3).
4. **"Peringatan dini"** needs a verified source; the public JSON API does not serve it
   (see §6.4).
5. **Location is required but nowhere to store it** — add `adm4` to `User` and a picker;
   otherwise step 1 of the pipeline cannot run.
6. **Step 6 "validasi"** should be described as *schema + enum validation of a
   system-decided verdict*, not "AI memastikan jawabannya relevan". The former is
   engineering, the latter is hope.

---

Operational details — endpoints, how to enable Claude, how to regenerate the
crop seed, and what is deliberately still missing — are in
[`SETUP.md`](./SETUP.md).
