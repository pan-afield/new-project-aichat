import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { MessageRole } from '@repo/database';
import { SendMessageDto } from './dto/send-message.dto';

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  async deleteConversation(
    userId: string,
    conversationId: string,
  ): Promise<void> {
    const deleteResult = await this.prisma.conversation.deleteMany({
      where: {
        id: conversationId,
        userId,
      },
    });

    if (deleteResult.count === 0) {
      throw new NotFoundException('Conversation not found.');
    }
  }

  async sendConversationMessage(
    userId: string,
    conversationId: string,
    dto: SendMessageDto,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const ownershipResult = await transaction.conversation.updateMany({
        where: {
          id: conversationId,
          userId,
        },
        data: {
          updatedAt: new Date(),
        },
      });

      if (ownershipResult.count === 0) {
        throw new NotFoundException('Conversation not found.');
      }

      const userMessage = await transaction.message.create({
        data: {
          conversationId,
          role: MessageRole.USER,
          content: dto.message,
        },
        select: {
          id: true,
          role: true,
          content: true,
          createdAt: true,
        },
      });

      const temporaryReply = this.createTemporaryReply(dto.message);

      const assistantMessage = await transaction.message.create({
        data: {
          conversationId,
          role: MessageRole.ASSISTANT,
          content: temporaryReply,
        },
        select: {
          id: true,
          role: true,
          content: true,
          createdAt: true,
        },
      });

      return [
        this.toMessageResponse(userMessage),
        this.toMessageResponse(assistantMessage),
      ];
    });
  }

  async listConversations(userId: string) {
    return this.prisma.conversation.findMany({
      // 归属过滤必须在数据库查询中完成，不能查询全部后再用 JS 过滤。
      where: {
        userId,
      },
      orderBy: [
        {
          updatedAt: 'desc',
        },
        {
          id: 'desc',
        },
      ],
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async createConversation(userId: string, dto: CreateConversationDto) {
    return this.prisma.conversation.create({
      data: {
        // userId 来自 JwtAuthGuard，不接受客户端指定对话归属。
        user: {
          connect: {
            id: userId,
          },
        },
        ...(typeof dto.title === 'string' ? { title: dto.title } : {}),
      },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async listMessages(userId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        userId,
      },
      select: {
        messages: {
          orderBy: [
            {
              createdAt: 'asc',
            },
            {
              id: 'asc',
            },
          ],
          select: {
            id: true,
            role: true,
            content: true,
            createdAt: true,
          },
        },
      },
    });
    // 不区分“不存在”和“属于别人”，避免泄漏资源是否存在。
    if (!conversation) {
      throw new NotFoundException('Conversation not found.');
    }
    return conversation.messages.map((message) =>
      this.toMessageResponse(message),
    );
  }

  private toMessageResponse(message: {
    id: string;
    role: MessageRole;
    content: string;
    createdAt: Date;
  }) {
    return {
      id: message.id,
      role:
        message.role === MessageRole.USER
          ? ('user' as const)
          : ('assistant' as const),
      content: message.content,
      createdAt: message.createdAt,
    };
  }

  private createTemporaryReply(message: string): string {
    return `这是临时回复：${message}`;
  }
}
