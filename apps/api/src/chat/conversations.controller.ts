import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator';
import { type AuthenticatedUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatService } from './chat.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';
import type { Response } from 'express';

@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class ConversationsController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  async createConversation(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: CreateConversationDto,
  ) {
    const conversation = await this.chatService.createConversation(
      currentUser.id,
      dto,
    );

    return { conversation };
  }

  @Get()
  async listConversations(@CurrentUser() currentUser: AuthenticatedUser) {
    const conversations = await this.chatService.listConversations(
      currentUser.id,
    );
    return { conversations };
  }

  @Get(':id/messages')
  async listMessages(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') conversationId: string,
  ) {
    const messages = await this.chatService.listMessages(
      currentUser.id,
      conversationId,
    );
    return { messages };
  }

  @Post(':id/messages')
  async sendMessage(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') conversationId: string,
    @Body() dto: SendMessageDto,
  ) {
    const messages = await this.chatService.sendConversationMessage(
      currentUser.id,
      conversationId,
      dto,
    );
    return { messages };
  }

  @Post(':id/messages/stream')
  async streamMessage(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') conversationId: string,
    @Body() dto: SendMessageDto,
    @Res() response: Response,
  ): Promise<void> {
    const stream = this.chatService.streamConversationMessage(
      currentUser.id,
      conversationId,
      dto,
    );

    response.status(HttpStatus.OK);
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('X-Accel-Buffering', 'no');

    try {
      for await (const textDelta of stream) {
        response.write(textDelta);
      }

      response.end();
    } catch (error) {
      if (!response.headersSent) {
        throw error;
      }

      response.destroy(error instanceof Error ? error : undefined);
    }
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteConversation(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') conversationId: string,
  ) {
    await this.chatService.deleteConversation(currentUser.id, conversationId);
  }
}
