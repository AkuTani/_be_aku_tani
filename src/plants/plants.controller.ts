import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { PlantsService } from './plants.service.js';
import { ResolvePlantDto } from './dto/resolve-plant.dto.js';

@ApiTags('plants')
@Controller('api/plants')
export class PlantsController {
  constructor(private readonly plantsService: PlantsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all plants' })
  findAll() {
    return this.plantsService.findAll();
  }

  @Post('resolve')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Find a plant or fill it with AI' })
  resolve(@Body() dto: ResolvePlantDto) {
    return this.plantsService.resolvePlant(dto.name, dto.aliases ?? []);
  }
}
