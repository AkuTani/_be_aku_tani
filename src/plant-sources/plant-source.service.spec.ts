import { UnprocessableEntityException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ClaudePlantingMonthsFinder } from './claude-planting-months.finder.js';
import { EcocropCatalog } from './ecocrop.catalog.js';
import { GbifClient } from './gbif.client.js';
import { IndonesianCropNames } from './indonesian-crop-names.js';
import { PlantSourceService } from './plant-source.service.js';

describe('PlantSourceService', () => {
  const ecocrop = {
    find: vi.fn(),
    findByCommonName: vi.fn(),
  };
  const gbif = {
    matchScientific: vi.fn(),
    findByVernacular: vi.fn(),
    vernacularNames: vi.fn(),
  };
  const months = { find: vi.fn() };

  let service: PlantSourceService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module = await Test.createTestingModule({
      providers: [
        PlantSourceService,
        { provide: EcocropCatalog, useValue: ecocrop },
        { provide: GbifClient, useValue: gbif },
        IndonesianCropNames,
        { provide: ClaudePlantingMonthsFinder, useValue: months },
      ],
    }).compile();

    service = module.get(PlantSourceService);
  });

  it('builds grounded evidence for padi', async () => {
    gbif.matchScientific.mockResolvedValue({
      usage_key: 2703459,
      canonical_name: 'Oryza sativa',
      scientific_name: 'Oryza sativa L.',
      family: 'Poaceae',
    });
    gbif.vernacularNames.mockResolvedValue(['Padi']);
    months.find.mockResolvedValue({
      months: '1,4,10,11,12',
      source_url: 'https://www.fao.org/giews/countrybrief/country.jsp?code=IDN',
      source_title: 'FAO GIEWS Country Brief Indonesia',
      confidence: 'HIGH',
      model: 'test-model',
      prompt_version: 'planting-months-v1',
    });
    ecocrop.find.mockReturnValue({
      code: '1574',
      scientific_name: 'Oryza sativa',
      family: 'Poaceae',
      synonyms: [],
      common_names: ['padi'],
      temp_min_c: 10,
      temp_max_c: 36,
      temp_optimal_min_c: 20,
      temp_optimal_max_c: 30,
      rain_min_mm: 1000,
      rain_max_mm: 4000,
      ph_min: 5,
      ph_max: 8,
      cycle_days_min: 80,
      cycle_days_max: 180,
      soil_texture: 'wide',
      light_optimal_min: 'very bright',
    });

    const evidence = await service.resolve('padi');

    expect(evidence.grounding).toBe('FULL');
    expect(evidence.scientific_name).toBe('Oryza sativa');
    expect(evidence.values.temp_min_c?.value).toBe(20);
    expect(evidence.values.temp_absolute_min_c?.value).toBe(10);
    expect(evidence.values.light_need?.value).toBe('FULL_SUN');
    expect(evidence.values.light_need?.field).toBe('LIOPMN');
    expect(evidence.values.light_need?.derivation).toBe(
      'very bright -> FULL_SUN',
    );
    expect(evidence.values.suitable_months?.value).toBe('1,4,10,11,12');
    expect(evidence.values.suitable_months?.source).toBe('CLAUDE_SEARCH');
    expect(evidence.values.suitable_months?.confidence).toBe('HIGH');
    expect(evidence.values.suitable_months?.model).toBe('test-model');
    expect(evidence.values.suitable_months?.prompt_version).toBe(
      'planting-months-v1',
    );
    expect(evidence.citations.map((item) => item.source)).toEqual(
      expect.arrayContaining(['ECOCROP', 'GBIF', 'CLAUDE_SEARCH']),
    );
  });

  it('rejects names outside trusted sources', async () => {
    gbif.findByVernacular.mockResolvedValue(null);
    gbif.matchScientific.mockResolvedValue(null);
    ecocrop.findByCommonName.mockReturnValue([]);

    await expect(service.resolve('tanaman fiktif')).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });

  it('skips Claude months for preview requests', async () => {
    gbif.matchScientific.mockResolvedValue({
      usage_key: 2703459,
      canonical_name: 'Oryza sativa',
      scientific_name: 'Oryza sativa L.',
      family: 'Poaceae',
    });
    gbif.vernacularNames.mockResolvedValue([]);
    ecocrop.find.mockReturnValue({
      code: '1574',
      scientific_name: 'Oryza sativa',
      family: 'Poaceae',
      synonyms: [],
      common_names: ['padi'],
      temp_optimal_min_c: 20,
      temp_optimal_max_c: 30,
    });

    const evidence = await service.resolve('padi', [], {
      includeAiMonths: false,
    });

    expect(months.find).not.toHaveBeenCalled();
    expect(evidence.values.suitable_months).toBeUndefined();
  });

  it('treats curated months as agronomy when temperatures are absent', async () => {
    gbif.matchScientific.mockResolvedValue({
      usage_key: 2703459,
      canonical_name: 'Oryza sativa',
      scientific_name: 'Oryza sativa L.',
      family: 'Poaceae',
    });
    gbif.vernacularNames.mockResolvedValue([]);
    ecocrop.find.mockReturnValue(null);
    months.find.mockResolvedValue({
      months: '3,4,5,6,8,9,10,11,12',
      source_url: 'https://www.fao.org/4/Y4347E/y4347e0x.htm',
      source_title: 'Indonesia',
      confidence: 'MEDIUM',
      model: 'test-model',
      prompt_version: 'planting-months-v1',
    });

    const evidence = await service.resolve('padi');

    expect(evidence.grounding).toBe('FULL');
    expect(evidence.values.suitable_months?.value).toBe('3,4,5,6,8,9,10,11,12');
  });

  it('resolves a scientific name entered directly', async () => {
    gbif.findByVernacular.mockResolvedValue(null);
    gbif.matchScientific.mockResolvedValue({
      usage_key: 2703459,
      canonical_name: 'Oryza sativa',
      scientific_name: 'Oryza sativa L.',
      family: 'Poaceae',
    });
    gbif.vernacularNames.mockResolvedValue([]);
    months.find.mockResolvedValue(null);
    ecocrop.find.mockReturnValue({
      code: '1574',
      scientific_name: 'Oryza sativa',
      family: 'Poaceae',
      synonyms: [],
      common_names: [],
      temp_optimal_min_c: 20,
      temp_optimal_max_c: 30,
    });

    const evidence = await service.resolve('Oryza sativa');

    expect(evidence.scientific_name).toBe('Oryza sativa');
    expect(evidence.values.temp_min_c?.value).toBe(20);
  });
});
