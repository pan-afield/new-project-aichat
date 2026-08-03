import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ChatService } from './chat.service';
import { ConversationsController } from './conversations.controller';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [AuthModule, AiModule],
  controllers: [ConversationsController],
  providers: [ChatService],
})
export class ChatModule {}
