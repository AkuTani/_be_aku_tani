import { Test } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PlantsService } from './plants.service.js';
import { PLANT_PROFILE_GENERATOR } from '../ai/plant-profile.generator.js';
import { PlantPhotoFinder } from './plant-photo.finder.js';
import { BmkgService } from '../bmkg/bmkg.service.js';
import { PlantSourceService } from '../plant-sources/plant-source.service.js';
import { profileFromEvidence } from './plant-profile.from-evidence.js';
import { PlantEvidence } from '../plant-sources/plant-source.types.js';

describe('PlantsService', () => {
  let service: PlantsService;
  const prisma = {
    plantAlias: {
      findUnique: vi.fn(),
      createMany: vi.fn(),
    },
    plant: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
  };

  const generator = { generate: vi.fn() };
  const photos = { find: vi.fn() };
  const bmkg = { getWeather: vi.fn() };
  const sources = { resolve: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        PlantsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PLANT_PROFILE_GENERATOR, useValue: generator },
        { provide: PlantPhotoFinder, useValue: photos },
        { provide: BmkgService, useValue: bmkg },
        { provide: PlantSourceService, useValue: sources },
      ],
    }).compile();

    service = module.get(PlantsService);
  });

  it('finds a plant through its alias', async () => {
    prisma.plantAlias.findUnique.mockResolvedValue({
      plant: { id: 1, canonical_name: 'padi' },
    });

    await expect(service.findByName(' Padi ')).resolves.toEqual({
      id: 1,
      canonical_name: 'padi',
    });
    expect(prisma.plantAlias.findUnique).toHaveBeenCalledWith({
      where: { alias: 'padi' },
      include: { plant: true },
    });
  });

  it('creates a grounded plant from source evidence', async () => {
    const evidence: PlantEvidence = {
      query: 'padi',
      grounding: 'FULL',
      scientific_name: 'Oryza sativa',
      family: 'Poaceae',
      aliases: ['oryza sativa', 'padi'],
      facts: ['Nama ilmiah: Oryza sativa.', 'Suhu optimal: 20–30°C.'],
      values: {
        temp_min_c: {
          value: 20,
          source: 'ECOCROP',
          field: 'TOPMN',
          url: 'https://ecocrop.fao.org',
        },
        temp_max_c: {
          value: 30,
          source: 'ECOCROP',
          field: 'TOPMX',
          url: 'https://ecocrop.fao.org',
        },
        light_need: {
          value: 'FULL_SUN',
          source: 'ECOCROP',
          field: 'LIOPMN',
          url: 'https://ecocrop.fao.org',
          derivation: 'very bright -> FULL_SUN',
        },
        suitable_months: {
          value: '1,4,10,11,12',
          source: 'CLAUDE_SEARCH',
          field: 'suitable_months',
          url: 'https://www.fao.org/giews/countrybrief/country.jsp?code=IDN',
          verified: false,
          confidence: 'HIGH',
          model: 'test-model',
          prompt_version: 'planting-months-v1',
        },
      },
      citations: [],
    };

    prisma.plantAlias.findUnique.mockResolvedValue(null);
    sources.resolve.mockResolvedValue(evidence);
    generator.generate.mockResolvedValue({
      profile: profileFromEvidence(evidence),
      modelId: 'test-model',
      promptVersion: 'plant-profile-v3',
    });
    prisma.plant.create.mockResolvedValue({ id: 10 });
    prisma.plant.findUniqueOrThrow.mockResolvedValue({
      id: 10,
      canonical_name: 'padi',
      photo_url: 'https://example.com/padi.jpg',
      aliases: [],
    });

    await expect(service.resolvePlant('padi')).resolves.toMatchObject({
      id: 10,
      canonical_name: 'padi',
    });

    expect(prisma.plant.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          canonical_name: 'padi',
          temp_min_c: 20,
          temp_max_c: 30,
          light_need: 'FULL_SUN',
          suitable_months: '1,4,10,11,12',
          source: 'GROUNDED',
          source_refs: expect.objectContaining({
            grounding: 'FULL',
            scientific_name: 'Oryza sativa',
            values: expect.objectContaining({
              light_need: expect.objectContaining({
                value: 'FULL_SUN',
                field: 'LIOPMN',
                derivation: 'very bright -> FULL_SUN',
              }),
            }),
          }),
        }),
      }),
    );
  });

  it('regrounds an existing plant in place', async () => {
    const evidence: PlantEvidence = {
      query: 'padi',
      grounding: 'FULL',
      scientific_name: 'Oryza sativa',
      family: 'Poaceae',
      aliases: ['padi', 'oryza sativa'],
      facts: [
        'Nama ilmiah: Oryza sativa.',
        'Suhu optimal: 20–30°C.',
        'Bulan tanam yang dianjurkan: 3, 4, 5, 6, 8, 9, 10, 11, 12.',
      ],
      values: {
        temp_min_c: {
          value: 20,
          source: 'ECOCROP',
          field: 'TOPMN',
          url: 'https://ecocrop.fao.org',
        },
        temp_max_c: {
          value: 30,
          source: 'ECOCROP',
          field: 'TOPMX',
          url: 'https://ecocrop.fao.org',
        },
        light_need: {
          value: 'FULL_SUN',
          source: 'ECOCROP',
          field: 'LIOPMN',
          url: 'https://ecocrop.fao.org',
          derivation: 'very bright -> FULL_SUN',
        },
        suitable_months: {
          value: '3,4,5,6,8,9,10,11,12',
          source: 'CLAUDE_SEARCH',
          field: 'suitable_months',
          url: 'https://www.fao.org/4/Y4347E/y4347e0x.htm',
          verified: false,
        },
      },
      citations: [],
    };

    const oldPlant = {
      id: 15,
      canonical_name: 'padi',
      scientific_name: 'Oryza sativa',
      description: 'Profil lama',
      temp_min_c: 20,
      temp_max_c: 35,
      humidity_min_pct: 60,
      humidity_max_pct: 90,
      wind_max_kmh: 30,
      rain_tolerance: 'HEAVY',
      water_need: 'HIGH',
      light_need: null,
      suitable_months: null,
      soil_notes: null,
      photo_url: 'https://example.com/padi.jpg',
      source: 'AI',
      source_refs: null,
      verified: true,
      verified_by_id: 1,
      model_id: 'old-model',
      prompt_version: 'plant-profile-v2',
      aliases: [{ alias: 'padi' }],
    };
    const updatedPlant = {
      ...oldPlant,
      temp_max_c: 30,
      humidity_min_pct: null,
      humidity_max_pct: null,
      wind_max_kmh: null,
      rain_tolerance: null,
      water_need: null,
      light_need: 'FULL_SUN',
      suitable_months: '3,4,5,6,8,9,10,11,12',
      source: 'GROUNDED',
      source_refs: { grounding: 'FULL' },
      verified: false,
      verified_by_id: null,
      model_id: 'test-model',
      prompt_version: 'plant-profile-v3',
    };

    prisma.plant.findUniqueOrThrow
      .mockResolvedValueOnce(oldPlant)
      .mockResolvedValueOnce(updatedPlant);
    sources.resolve.mockResolvedValue(evidence);
    generator.generate.mockResolvedValue({
      profile: profileFromEvidence(evidence),
      modelId: 'test-model',
      promptVersion: 'plant-profile-v3',
    });
    prisma.plant.update.mockResolvedValue(updatedPlant);
    prisma.plantAlias.createMany.mockResolvedValue({ count: 2 });

    await expect(service.regroundPlant(15)).resolves.toMatchObject({
      id: 15,
      source: 'GROUNDED',
      light_need: 'FULL_SUN',
      suitable_months: '3,4,5,6,8,9,10,11,12',
    });

    expect(prisma.plant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 15 },
        data: expect.objectContaining({
          temp_min_c: 20,
          temp_max_c: 30,
          humidity_min_pct: null,
          humidity_max_pct: null,
          wind_max_kmh: null,
          rain_tolerance: null,
          water_need: null,
          light_need: 'FULL_SUN',
          suitable_months: '3,4,5,6,8,9,10,11,12',
          source: 'GROUNDED',
          source_refs: expect.objectContaining({
            grounding: 'FULL',
            scientific_name: 'Oryza sativa',
          }),
          verified: false,
          verified_by_id: null,
          model_id: 'test-model',
          prompt_version: 'plant-profile-v3',
        }),
      }),
    );
    expect(prisma.plantAlias.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          { plant_id: 15, alias: 'padi' },
          { plant_id: 15, alias: 'oryza sativa' },
        ]),
      }),
    );
  });

  it('stores the canonical name as an alias', async () => {
    prisma.plant.create.mockResolvedValue({ id: 1, canonical_name: 'padi' });

    await service.createPlant({
      canonical_name: 'Padi',
      scientific_name: 'Oryza sativa',
      aliases: ['padi sawah', 'Padi'],
      description: 'Tanaman pangan utama.',
      temp_min_c: 20,
      temp_max_c: 35,
      humidity_min_pct: 60,
      humidity_max_pct: 90,
      wind_max_kmh: 30,
      rain_tolerance: 'MODERATE',
      water_need: 'HIGH',
      light_need: 'FULL_SUN',
      suitable_months: '11,12,1,2',
      source: 'CURATED',
    });

    expect(prisma.plant.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          canonical_name: 'padi',
          aliases: {
            create: [
              { alias: 'padi' },
              { alias: 'oryza sativa' },
              { alias: 'padi sawah' },
            ],
          },
        }),
      }),
    );
  });

  it('returns the existing plant when the alias is already taken', async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: '7.10.1' },
    );
    prisma.plant.create.mockRejectedValue(duplicate);
    prisma.plantAlias.findUnique.mockResolvedValue({
      plant: { id: 4, canonical_name: 'padi' },
    });
    prisma.plant.findUniqueOrThrow.mockResolvedValue({
      id: 4,
      canonical_name: 'padi',
      aliases: [{ alias: 'padi' }],
    });

    await expect(
      service.createPlant({
        canonical_name: 'padi',
        description: 'Tanaman pangan utama.',
        temp_min_c: 20,
        temp_max_c: 35,
        humidity_min_pct: 60,
        humidity_max_pct: 90,
        wind_max_kmh: 30,
        rain_tolerance: 'MODERATE',
        water_need: 'HIGH',
        light_need: 'FULL_SUN',
        suitable_months: '11,12,1,2',
        source: 'AI',
      }),
    ).resolves.toMatchObject({ id: 4, canonical_name: 'padi' });
  });

  it('separates suitable, partial, and unknown days', async () => {
    const daySlots = (date: string) =>
      Array.from({ length: 8 }, (_, index) => ({
        local_datetime: `${date} ${String(index * 3).padStart(2, '0')}:00:00`,
        t: 30,
        hu: 70,
        ws: 5,
        weather_desc: 'Cerah',
        tp: 0,
      }));

    prisma.plant.findUnique.mockResolvedValue({
      id: 1,
      canonical_name: 'padi',
      verified: false,
      photo_url: null,
      temp_min_c: 20,
      temp_max_c: 35,
      humidity_min_pct: 60,
      humidity_max_pct: 90,
      wind_max_kmh: 25,
      rain_tolerance: 'MODERATE',
      light_need: 'FULL_SUN',
      suitable_months: '12',
    });
    prisma.plant.findMany.mockResolvedValue([]);
    bmkg.getWeather.mockResolvedValue({
      lokasi: {
        adm4: '31.75.09.1001',
        timezone: 'Asia/Jakarta',
      },
      data: [
        {
          cuaca: [daySlots('2026-12-03').slice(3), daySlots('2026-12-04')],
        },
      ],
    });

    const result = await service.checkSuitabilityForecast(
      1,
      '31.75.09.1001',
      3,
      new Date('2026-12-03T00:00:00Z'),
    );

    expect(result.days[0].status).toBe('suitable');
    expect(result.days[0].warnings).toContain('partial_day');
    expect(result.days[1].status).toBe('suitable');
    expect(result.days[2].status).toBe('unknown');
    expect(result.summary).toMatchObject({
      suitableDays: 2,
      unknownDays: 1,
      partialDays: 1,
    });
  });

  it('marks marginal days from grounded absolute temperature and light', async () => {
    prisma.plant.findUnique.mockResolvedValue({
      id: 1,
      canonical_name: 'padi',
      scientific_name: 'Oryza sativa',
      source: 'GROUNDED',
      verified: false,
      photo_url: null,
      temp_min_c: 20,
      temp_max_c: 30,
      humidity_min_pct: null,
      humidity_max_pct: null,
      wind_max_kmh: null,
      rain_tolerance: null,
      light_need: 'FULL_SUN',
      suitable_months: '12',
      source_refs: {
        grounding: 'FULL',
        values: {
          temp_absolute_min_c: { value: 10 },
          temp_absolute_max_c: { value: 36 },
        },
      },
    });
    prisma.plant.findMany.mockResolvedValue([]);
    bmkg.getWeather.mockResolvedValue({
      lokasi: {
        adm4: '31.75.09.1001',
        timezone: 'Asia/Jakarta',
      },
      data: [
        {
          cuaca: [
            [
              {
                local_datetime: '2026-12-13 10:00:00',
                t: 31,
                hu: 75,
                ws: 5,
                weather_desc: 'Berawan',
                tp: 0,
              },
              {
                local_datetime: '2026-12-13 13:00:00',
                t: 32,
                hu: 70,
                ws: 6,
                weather_desc: 'Cerah',
                tp: 0,
              },
              {
                local_datetime: '2026-12-13 16:00:00',
                t: 29,
                hu: 80,
                ws: 4,
                weather_desc: 'Hujan Ringan',
                tp: 1,
              },
            ],
          ],
        },
      ],
    });

    const result = await service.checkSuitabilityForecast(
      1,
      '31.75.09.1001',
      1,
      new Date('2026-12-13T00:00:00Z'),
    );

    expect(result.days[0].status).toBe('suitable');
    expect(result.days[0].warnings).toEqual(
      expect.arrayContaining(['marginal_conditions', 'incomplete_profile']),
    );
    expect(result.summary.marginalDays).toBe(1);
    expect(result.plant).toMatchObject({
      source: 'GROUNDED',
      light_need: 'FULL_SUN',
      suitable_months: '12',
      grounding: 'FULL',
    });
  });
});
