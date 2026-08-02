import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ChatService } from './chat.service';
import { ConversationsController } from './conversations.controller';

@Module({
  imports: [AuthModule],
  controllers: [ConversationsController],
  providers: [ChatService],
})
export class ChatModule {}
