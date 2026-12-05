import { Module } from '@nestjs/common';
import { BmkgModule } from '../bmkg/bmkg.module.js';
import { PlantsModule } from '../plants/plants.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { GeminiChatClient } from './gemini-chat.client.js';

@Module({
  imports: [PlantsModule, BmkgModule],
  controllers: [ChatController],
  providers: [ChatService, GeminiChatClient],
})
export class ChatModule {}
