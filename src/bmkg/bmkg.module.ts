import { Module } from '@nestjs/common';
import { BmkgService } from './bmkg.service.js';
import { BmkgController } from './bmkg.controller.js';

@Module({
  providers: [BmkgService],
  controllers: [BmkgController],
  exports: [BmkgService],
})
export class BmkgModule {}
