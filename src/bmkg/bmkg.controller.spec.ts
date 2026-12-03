import { Test, TestingModule } from '@nestjs/testing';
import { BmkgController } from './bmkg.controller.js';
import { BmkgService } from './bmkg.service.js';

describe('BmkgController', () => {
  let controller: BmkgController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BmkgController],
      providers: [{ provide: BmkgService, useValue: { getWeather: vi.fn() } }],
    }).compile();

    controller = module.get<BmkgController>(BmkgController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
