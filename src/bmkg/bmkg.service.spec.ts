import { Test, TestingModule } from '@nestjs/testing';
import { BmkgService } from './bmkg.service.js';

describe('BmkgService', () => {
  let service: BmkgService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [BmkgService],
    }).compile();

    service = module.get<BmkgService>(BmkgService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
