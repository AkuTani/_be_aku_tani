import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../users/current-user.decorator.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { ListPestScansDto } from './dto/list-pest-scans.dto.js';
import { ScanPestDto } from './dto/scan-pest.dto.js';
import { PestsService } from './pests.service.js';

@ApiTags('pests')
@Controller('api/pests')
export class PestsController {
  constructor(private readonly pestsService: PestsService) {}

  @Post('scan')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Scan a plant photo for pests' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        plant_id: { type: 'integer', example: 1, nullable: true },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  scan(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: ScanPestDto,
    @CurrentUser() user: { id: number },
  ) {
    return this.pestsService.scan(user.id, dto, file);
  }

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get pest catalog' })
  findAll() {
    return this.pestsService.findAllPests();
  }

  @Get('scans')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List current user pest scans' })
  listScans(
    @CurrentUser() user: { id: number },
    @Query() query: ListPestScansDto,
  ) {
    return this.pestsService.listScans(user.id, query);
  }

  @Get('scans/:id')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get one pest scan by id' })
  getScan(
    @CurrentUser() user: { id: number },
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.pestsService.getScan(user.id, id);
  }
}
