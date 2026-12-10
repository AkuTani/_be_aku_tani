import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../users/current-user.decorator.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { ChatService, type ChatUser } from './chat.service.js';
import { ChatRequestDto } from './dto/chat.dto.js';
import { Throttle } from '@nestjs/throttler';

@ApiTags('chat')
@Controller('api/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Chat with the AkuTani assistant' })
  chat(@Body() dto: ChatRequestDto, @CurrentUser() user: ChatUser) {
    return this.chatService.chat(dto, user);
  }
}
