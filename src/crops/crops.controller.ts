import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { CropsService } from './crops.service.js';

@Controller('/api/crops')
export class CropsController {
  constructor(private readonly crops: CropsService) {}

  @Get()
  list(@Query('q') query?: string) {
    return this.crops.list(query);
  }

  @Get(':id')
  async detail(@Param('id', ParseIntPipe) id: number) {
    const crop = await this.crops.findById(id);
    if (!crop) {
      throw new NotFoundException(`Tanaman dengan id ${id} tidak ditemukan.`);
    }
    return crop;
  }
}
