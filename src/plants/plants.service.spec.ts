import { Test } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PlantsService } from './plants.service.js';

describe('PlantsService', () => {
  let service: PlantsService;
  const prisma = {
    plantAlias: {
      findUnique: vi.fn(),
    },
    plant: {
      create: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        PlantsService,
        { provide: PrismaService, useValue: prisma },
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
      canonicalName: 'Padi',
      scientificName: 'Oryza sativa',
      aliases: ['padi sawah', 'Padi'],
      description: 'Tanaman pangan utama.',
      tempMinC: 20,
      tempMaxC: 35,
      humidityMinPct: 60,
      humidityMaxPct: 90,
      windMaxKmh: 30,
      rainTolerance: 'MODERATE',
      waterNeed: 'HIGH',
      lightNeed: 'FULL_SUN',
      suitableMonths: '11,12,1,2',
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
        canonicalName: 'padi',
        description: 'Tanaman pangan utama.',
        tempMinC: 20,
        tempMaxC: 35,
        humidityMinPct: 60,
        humidityMaxPct: 90,
        windMaxKmh: 30,
        rainTolerance: 'MODERATE',
        waterNeed: 'HIGH',
        lightNeed: 'FULL_SUN',
        suitableMonths: '11,12,1,2',
        source: 'AI',
      }),
    ).resolves.toMatchObject({ id: 4, canonical_name: 'padi' });
  });
});
