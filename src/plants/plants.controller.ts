import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { PlantsService } from './plants.service.js';
import { ResolvePlantDto } from './dto/resolve-plant.dto.js';
import { CurrentUser } from '../users/current-user.decorator.js';
import { SuitabilityForecastDto } from './dto/suitability-forecast.dto.js';
import { Throttle } from '@nestjs/throttler';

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
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Find a plant or create it from grounded sources' })
  resolve(@Body() dto: ResolvePlantDto) {
    return this.plantsService.resolvePlant(dto.name, dto.aliases ?? []);
  }

  @Get(':id/suitability')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check plant and weather suitability' })
  suitability(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { adm4: string },
  ) {
    return this.plantsService.checkSuitability(id, user.adm4);
  }

  @Get(':id/suitability/forecast')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check plant suitability for the next days' })
  suitabilityForecast(
    @Param('id', ParseIntPipe) id: number,
    @Query() dto: SuitabilityForecastDto,
    @CurrentUser() user: { adm4: string },
  ) {
    return this.plantsService.checkSuitabilityForecast(id, user.adm4, dto.days);
  }
}
