import { Test, TestingModule } from '@nestjs/testing';
import { BmkgController } from './bmkg.controller.js';

describe('BmkgController', () => {
  let controller: BmkgController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BmkgController],
    }).compile();

    controller = module.get<BmkgController>(BmkgController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
