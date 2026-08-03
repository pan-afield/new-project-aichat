import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { PrismaService } from '../prisma/prisma.service';
import { MessageRole } from '@repo/database';
import { type ToolSet, tool } from 'ai';

const HISTORY_TOOL_ERROR = 'Conversation history is temporarily unavailable.';

const MAX_SEARCH_EXCERPT_LENGTH = 300;
const MAX_MESSAGE_CONTENT_LENGTH = 2_000;
const MAX_MESSAGE_PAGE_CONTENT_LENGTH = 8_000;

const searchOwnConversationsInputSchema = z
  .object({
    query: z.string().trim().min(1).max(200),
    limit: z.number().int().min(1).max(10).default(5),
  })
  .strict();

type SearchOwnConversationsInput = z.infer<
  typeof searchOwnConversationsInputSchema
>;

const getOwnConversationMessagesInputSchema = z
  .object({
    conversationId: z.string().trim().min(1).max(128),
    limit: z.number().int().min(1).max(20).default(20),
    cursor: z.string().trim().min(1).max(128).optional(),
  })
  .strict();

type GetOwnConversationMessagesInput = z.infer<
  typeof getOwnConversationMessagesInputSchema
>;

@Injectable()
export class AiToolsService {
  constructor(private readonly prisma: PrismaService) {}

  createTools(userId: string): ToolSet {
    return {
      searchOwnConversations: tool({
        description:
          'Search the current authenticated user conversations by title or message content.',
        inputSchema: searchOwnConversationsInputSchema,
        execute: (input) =>
          this.executeHistoryRead(() =>
            this.searchOwnConversations(userId, input),
          ),
      }),
      getOwnConversationMessages: tool({
        description:
          'Read a paginated page of messages from one conversation owned by the current authenticated user. Use a conversationId returned by searchOwnConversations and use nextCursor to request older messages.',
        inputSchema: getOwnConversationMessagesInputSchema,
        execute: (input) =>
          this.executeHistoryRead(() =>
            this.getOwnConversationMessages(userId, input),
          ),
      }),
    };
  }

  private async searchOwnConversations(
    userId: string,
    { query, limit }: SearchOwnConversationsInput,
  ) {
    const conversations = await this.prisma.conversation.findMany({
      where: {
        userId,
        OR: [
          {
            title: {
              contains: query,
              mode: 'insensitive',
            },
          },
          {
            messages: {
              some: {
                content: {
                  contains: query,
                  mode: 'insensitive',
                },
              },
            },
          },
        ],
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        title: true,
        updatedAt: true,
        messages: {
          where: {
            content: {
              contains: query,
              mode: 'insensitive',
            },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 3,
          select: {
            role: true,
            content: true,
            createdAt: true,
          },
        },
      },
    });

    return {
      conversations: conversations.map((conversation) => ({
        conversationId: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updatedAt.toISOString(),
        matches: conversation.messages.map((message) => {
          const content = message.content.trim();
          const excerpt =
            content.length > MAX_SEARCH_EXCERPT_LENGTH
              ? `${content.slice(0, MAX_SEARCH_EXCERPT_LENGTH - 3)}...`
              : content;

          return {
            role:
              message.role === MessageRole.USER
                ? ('user' as const)
                : ('assistant' as const),
            excerpt,
            createdAt: message.createdAt.toISOString(),
          };
        }),
      })),
    };
  }

  private async getOwnConversationMessages(
    userId: string,
    { conversationId, limit, cursor }: GetOwnConversationMessagesInput,
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        userId,
        ...(cursor
          ? {
              messages: {
                some: {
                  id: cursor,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        title: true,
        messages: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          ...(cursor
            ? {
                cursor: {
                  id: cursor,
                },
                skip: 1,
              }
            : {}),
          select: {
            id: true,
            role: true,
            content: true,
            createdAt: true,
          },
        },
      },
    });

    if (!conversation) {
      return {
        found: false,
        conversation: null,
        messages: [],
        nextCursor: null,
      };
    }

    const page = conversation.messages.slice(0, limit);
    const selectedMessages: Array<{
      messageId: string;
      role: 'user' | 'assistant';
      content: string;
      createdAt: string;
    }> = [];

    let remainingContentLength = MAX_MESSAGE_PAGE_CONTENT_LENGTH;

    for (const message of page) {
      if (remainingContentLength < 4) {
        break;
      }

      const originalContent = message.content.trim();
      const allowedLength = Math.min(
        MAX_MESSAGE_CONTENT_LENGTH,
        remainingContentLength,
      );
      const content =
        originalContent.length > allowedLength
          ? `${originalContent.slice(0, allowedLength - 3)}...`
          : originalContent;

      selectedMessages.push({
        messageId: message.id,
        role:
          message.role === MessageRole.USER
            ? ('user' as const)
            : ('assistant' as const),
        content,
        createdAt: message.createdAt.toISOString(),
      });

      remainingContentLength -= content.length;
    }

    const hasMore = conversation.messages.length > selectedMessages.length;
    const nextCursor = hasMore
      ? (selectedMessages.at(-1)?.messageId ?? null)
      : null;

    return {
      found: true,
      conversation: {
        conversationId: conversation.id,
        title: conversation.title,
      },
      messages: selectedMessages.reverse(),
      nextCursor,
    };
  }

  private async executeHistoryRead<T>(
    operation: () => Promise<T>,
  ): Promise<T | { error: string }> {
    try {
      return await operation();
    } catch {
      return {
        error: HISTORY_TOOL_ERROR,
      };
    }
  }
}
