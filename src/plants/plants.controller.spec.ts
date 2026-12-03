import { Test, TestingModule } from '@nestjs/testing';
import { PlantsController } from './plants.controller.js';
import { PlantsService } from './plants.service.js';

describe('PlantsController', () => {
  let controller: PlantsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PlantsController],
      providers: [
        {
          provide: PlantsService,
          useValue: {
            findAll: vi.fn(),
            resolvePlant: vi.fn(),
            checkSuitability: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<PlantsController>(PlantsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
