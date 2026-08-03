import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { MessageRole } from '@repo/database';
import { SendMessageDto } from './dto/send-message.dto';
import {
  type AiConversationMessage,
  AiProviderService,
} from '../ai/ai-provider.service';
import { AiToolsService } from '../ai/ai-tools.service';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiProvider: AiProviderService,
    private readonly aiTools: AiToolsService,
  ) {}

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

  async *streamConversationMessage(
    userId: string,
    conversationId: string,
    dto: SendMessageDto,
  ): AsyncGenerator<string, void, unknown> {
    // 1. 先持久化用户消息，模型失败时这条消息仍然保留。
    await this.persistMessage(
      userId,
      conversationId,
      MessageRole.USER,
      dto.message,
    );

    // 2. 读取包含刚才用户消息在内的最近历史。
    const history = await this.loadRecentAiMessages(userId, conversationId);
    const tools = this.aiTools.createTools(userId);

    // 3. 模型调用位于数据库事务之外。
    const result = await this.aiProvider.streamReply(history, tools);

    let reply = '';

    try {
      for await (const textDelta of result.textStream) {
        // 累积完整回复，流结束后需要写入数据库。
        reply += textDelta;

        // 把当前片段交给 Controller，立即发送给客户端。
        yield textDelta;
      }
    } catch {
      throw new ServiceUnavailableException(
        'AI service is temporarily unavailable.',
      );
    }

    const assistantReply = reply.trim();

    if (!assistantReply) {
      throw new ServiceUnavailableException(
        'AI service returned an empty response.',
      );
    }

    await this.persistMessage(
      userId,
      conversationId,
      MessageRole.ASSISTANT,
      assistantReply,
    );
  }

  async sendConversationMessage(
    userId: string,
    conversationId: string,
    dto: SendMessageDto,
  ) {
    // 保存用户消息：
    const userMessage = await this.persistMessage(
      userId,
      conversationId,
      MessageRole.USER,
      dto.message,
    );

    // 查询最近历史：
    const history = await this.loadRecentAiMessages(userId, conversationId);
    const tools = this.aiTools.createTools(userId);

    // 在任何事务之外调用模型：
    let reply: string;
    try {
      reply = await this.aiProvider.generateReply(history, tools);
    } catch {
      throw new ServiceUnavailableException(
        'AI service is temporarily unavailable.',
      );
    }

    // 模型成功后保存助手消息：
    const assistantMessage = await this.persistMessage(
      userId,
      conversationId,
      MessageRole.ASSISTANT,
      reply,
    );

    return [
      this.toMessageResponse(userMessage),
      this.toMessageResponse(assistantMessage),
    ];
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

  private async persistMessage(
    userId: string,
    conversationId: string,
    role: MessageRole,
    content: string,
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

      return transaction.message.create({
        data: {
          conversationId,
          role,
          content,
        },
        select: {
          id: true,
          role: true,
          content: true,
          createdAt: true,
        },
      });
    });
  }

  private async loadRecentAiMessages(
    userId: string,
    conversationId: string,
  ): Promise<AiConversationMessage[]> {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        userId,
      },
      select: {
        messages: {
          orderBy: [
            {
              createdAt: 'desc',
            },
            {
              id: 'desc',
            },
          ],
          select: {
            role: true,
            content: true,
          },
          take: 20,
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found.');
    }

    return conversation.messages.reverse().map((message) => ({
      role:
        message.role === MessageRole.USER
          ? ('user' as const)
          : ('assistant' as const),
      content: message.content,
    }));
  }
}
