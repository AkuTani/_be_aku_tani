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
import { CurrentUser } from '../users/current-user.decorator.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { RecommendationRequestDto } from './dto/recommendation-request.dto.js';
import { RecommendationsService } from './recommendations.service.js';

type AuthUser = { id: number };

@Controller('/api/recommendations')
@UseGuards(JwtAuthGuard)
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: RecommendationRequestDto) {
    return this.recommendations.recommend(user.id, dto.cropName);
  }

  @Get()
  history(@CurrentUser() user: AuthUser, @Query('take') take?: string) {
    const parsed = Number.parseInt(take ?? '', 10);
    const limit = Number.isNaN(parsed) ? 20 : Math.min(Math.max(parsed, 1), 50);
    return this.recommendations.history(user.id, limit);
  }

  @Get(':id')
  detail(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.recommendations.detail(user.id, id);
  }
}
