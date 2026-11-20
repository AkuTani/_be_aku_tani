import { Module } from '@nestjs/common';
import { BmkgService } from './bmkg.service.js';
import { BmkgController } from './bmkg.controller.js';

@Module({
  providers: [BmkgService],
  controllers: [BmkgController],
})
export class BmkgModule {}
