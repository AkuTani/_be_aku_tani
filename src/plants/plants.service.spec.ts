import { Test } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PlantsService } from './plants.service.js';
import { PLANT_PROFILE_GENERATOR } from '../ai/plant-profile.generator.js';
import { PlantPhotoFinder } from './plant-photo.finder.js';
import { BmkgService } from '../bmkg/bmkg.service.js';

describe('PlantsService', () => {
  let service: PlantsService;
  const prisma = {
    plantAlias: {
      findUnique: vi.fn(),
    },
    plant: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findMany: vi.fn(),
    },
  };

  const generator = { generate: vi.fn() };
  const photos = { find: vi.fn() };
  const bmkg = { getWeather: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        PlantsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PLANT_PROFILE_GENERATOR, useValue: generator },
        { provide: PlantPhotoFinder, useValue: photos },
        { provide: BmkgService, useValue: bmkg },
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
});
