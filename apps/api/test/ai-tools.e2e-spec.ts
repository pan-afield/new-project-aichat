import { Test, type TestingModule } from '@nestjs/testing';
import { MessageRole } from '@repo/database';

import { AiToolsService } from '../src/ai/ai-tools.service';
import { PrismaService } from '../src/prisma/prisma.service';

interface SearchResult {
  conversations: Array<{
    conversationId: string;
    title: string | null;
    updatedAt: string;
    matches: Array<{
      role: 'user' | 'assistant';
      excerpt: string;
      createdAt: string;
    }>;
  }>;
}

interface MessagePageResult {
  found: boolean;
  conversation: {
    conversationId: string;
    title: string | null;
  } | null;
  messages: Array<{
    messageId: string;
    role: 'user' | 'assistant';
    content: string;
    createdAt: string;
  }>;
  nextCursor: string | null;
}

type TestToolExecute = (
  input: unknown,
  options: {
    toolCallId: string;
    messages: [];
    context: undefined;
  },
) => unknown;

interface TestInputSchema {
  safeParse(input: unknown): { success: boolean };
}

describe('AiToolsService (e2e)', () => {
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let aiTools: AiToolsService;

  const executeTool = async <RESULT>(
    userId: string,
    toolName: 'searchOwnConversations' | 'getOwnConversationMessages',
    input: unknown,
  ): Promise<RESULT> => {
    const selectedTool = aiTools.createTools(userId)[toolName];
    const execute = selectedTool?.execute as TestToolExecute | undefined;

    if (!execute) {
      throw new Error(`Tool ${toolName} is not executable.`);
    }

    return (await execute(input, {
      toolCallId: `test-${toolName}`,
      messages: [],
      context: undefined,
    })) as RESULT;
  };

  const createUser = (email: string) =>
    prisma.user.create({
      data: {
        email,
        passwordHash: 'test-password-hash',
      },
    });

  beforeAll(async () => {
    if (!process.env.DATABASE_URL?.includes('localhost:5433/app_test')) {
      throw new Error('E2E tests must use the isolated test database.');
    }

    moduleFixture = await Test.createTestingModule({
      providers: [PrismaService, AiToolsService],
    }).compile();
    await moduleFixture.init();

    prisma = moduleFixture.get(PrismaService);
    aiTools = moduleFixture.get(AiToolsService);
  });

  beforeEach(async () => {
    await prisma.user.deleteMany();
  });

  it('rejects userId in both tool input schemas', () => {
    const tools = aiTools.createTools('bound-user-id');
    const searchSchema = tools.searchOwnConversations
      ?.inputSchema as unknown as TestInputSchema;
    const messagesSchema = tools.getOwnConversationMessages
      ?.inputSchema as unknown as TestInputSchema;

    expect(
      searchSchema.safeParse({
        query: 'NestJS',
        limit: 5,
        userId: 'forged-user-id',
      }).success,
    ).toBe(false);
    expect(
      messagesSchema.safeParse({
        conversationId: 'conversation-id',
        limit: 20,
        userId: 'forged-user-id',
      }).success,
    ).toBe(false);
  });

  it('searches titles and messages only within the bound user', async () => {
    const user = await createUser('search-owner@example.com');
    const otherUser = await createUser('search-other@example.com');
    const titleMatch = await prisma.conversation.create({
      data: {
        userId: user.id,
        title: 'NestJS notes',
      },
    });
    const messageMatch = await prisma.conversation.create({
      data: {
        userId: user.id,
        title: 'Database notes',
        messages: {
          create: {
            role: MessageRole.USER,
            content: `NestJS ${'x'.repeat(400)}`,
          },
        },
      },
    });
    const otherConversation = await prisma.conversation.create({
      data: {
        userId: otherUser.id,
        title: 'NestJS private conversation',
      },
    });

    const result = await executeTool<SearchResult>(
      user.id,
      'searchOwnConversations',
      { query: 'nestjs', limit: 10 },
    );

    expect(
      result.conversations.map((conversation) => conversation.conversationId),
    ).toEqual(expect.arrayContaining([titleMatch.id, messageMatch.id]));
    expect(
      result.conversations.map((conversation) => conversation.conversationId),
    ).not.toContain(otherConversation.id);
    expect(result.conversations).toHaveLength(2);

    const messageResult = result.conversations.find(
      (conversation) => conversation.conversationId === messageMatch.id,
    );
    expect(messageResult?.matches).toHaveLength(1);
    expect(messageResult?.matches[0]?.excerpt).toHaveLength(300);
    expect(messageResult?.matches[0]?.excerpt.endsWith('...')).toBe(true);
    expect(result.conversations[0]).not.toHaveProperty('userId');
  });

  it('returns an empty search result without exposing another user matches', async () => {
    const user = await createUser('empty-search-owner@example.com');
    const otherUser = await createUser('empty-search-other@example.com');
    await prisma.conversation.create({
      data: {
        userId: otherUser.id,
        title: 'Confidential launch plan',
      },
    });

    const result = await executeTool<SearchResult>(
      user.id,
      'searchOwnConversations',
      { query: 'launch', limit: 10 },
    );

    expect(result).toEqual({ conversations: [] });
  });

  it('paginates messages with a stable cursor and chronological page order', async () => {
    const user = await createUser('pagination-owner@example.com');
    const conversation = await prisma.conversation.create({
      data: {
        userId: user.id,
        title: 'Pagination',
      },
    });

    const messages = await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        prisma.message.create({
          data: {
            conversationId: conversation.id,
            role: index % 2 === 0 ? MessageRole.USER : MessageRole.ASSISTANT,
            content: `message-${index + 1}`,
            createdAt: new Date(`2026-01-01T00:00:0${index + 1}.000Z`),
          },
        }),
      ),
    );

    const firstPage = await executeTool<MessagePageResult>(
      user.id,
      'getOwnConversationMessages',
      { conversationId: conversation.id, limit: 2 },
    );
    expect(firstPage.found).toBe(true);
    expect(firstPage.messages.map((message) => message.content)).toEqual([
      'message-4',
      'message-5',
    ]);
    expect(firstPage.nextCursor).toBe(messages[3]?.id);

    const secondPage = await executeTool<MessagePageResult>(
      user.id,
      'getOwnConversationMessages',
      {
        conversationId: conversation.id,
        limit: 2,
        cursor: firstPage.nextCursor,
      },
    );
    expect(secondPage.messages.map((message) => message.content)).toEqual([
      'message-2',
      'message-3',
    ]);
    expect(secondPage.nextCursor).toBe(messages[1]?.id);

    const finalPage = await executeTool<MessagePageResult>(
      user.id,
      'getOwnConversationMessages',
      {
        conversationId: conversation.id,
        limit: 2,
        cursor: secondPage.nextCursor,
      },
    );
    expect(finalPage.messages.map((message) => message.content)).toEqual([
      'message-1',
    ]);
    expect(finalPage.nextCursor).toBeNull();
  });

  it('returns the same result for missing, unauthorized, and foreign-cursor access', async () => {
    const user = await createUser('isolation-owner@example.com');
    const otherUser = await createUser('isolation-other@example.com');
    const ownConversation = await prisma.conversation.create({
      data: {
        userId: user.id,
        messages: {
          create: {
            role: MessageRole.USER,
            content: 'Own message',
          },
        },
      },
      include: { messages: true },
    });
    const otherConversation = await prisma.conversation.create({
      data: {
        userId: otherUser.id,
        messages: {
          create: {
            role: MessageRole.USER,
            content: 'Private message',
          },
        },
      },
      include: { messages: true },
    });

    const expected: MessagePageResult = {
      found: false,
      conversation: null,
      messages: [],
      nextCursor: null,
    };

    await expect(
      executeTool<MessagePageResult>(user.id, 'getOwnConversationMessages', {
        conversationId: 'missing-conversation',
        limit: 10,
      }),
    ).resolves.toEqual(expected);
    await expect(
      executeTool<MessagePageResult>(user.id, 'getOwnConversationMessages', {
        conversationId: otherConversation.id,
        limit: 10,
        userId: otherUser.id,
      }),
    ).resolves.toEqual(expected);
    await expect(
      executeTool<MessagePageResult>(user.id, 'getOwnConversationMessages', {
        conversationId: ownConversation.id,
        limit: 10,
        cursor: otherConversation.messages[0]?.id,
      }),
    ).resolves.toEqual(expected);
  });

  it('enforces per-message and total content budgets without skipping a page', async () => {
    const user = await createUser('budget-owner@example.com');
    const conversation = await prisma.conversation.create({
      data: {
        userId: user.id,
        title: 'Large messages',
      },
    });
    await prisma.message.createMany({
      data: Array.from({ length: 5 }, (_, index) => ({
        conversationId: conversation.id,
        role: MessageRole.USER,
        content: `${index + 1}-${'x'.repeat(3_000)}`,
        createdAt: new Date(`2026-01-01T00:00:0${index + 1}.000Z`),
      })),
    });

    const firstPage = await executeTool<MessagePageResult>(
      user.id,
      'getOwnConversationMessages',
      { conversationId: conversation.id, limit: 20 },
    );

    expect(firstPage.messages).toHaveLength(4);
    expect(
      firstPage.messages.every((message) => message.content.length <= 2_000),
    ).toBe(true);
    expect(
      firstPage.messages.reduce(
        (length, message) => length + message.content.length,
        0,
      ),
    ).toBeLessThanOrEqual(8_000);
    expect(firstPage.nextCursor).not.toBeNull();

    const secondPage = await executeTool<MessagePageResult>(
      user.id,
      'getOwnConversationMessages',
      {
        conversationId: conversation.id,
        limit: 20,
        cursor: firstPage.nextCursor,
      },
    );
    expect(secondPage.messages).toHaveLength(1);
    expect(secondPage.nextCursor).toBeNull();
  });

  it('sanitizes database errors before returning tool results', async () => {
    const internalError = new Error(
      'Connection failed for postgresql://internal-secret at table Message.',
    );
    const searchSpy = jest
      .spyOn(prisma.conversation, 'findMany')
      .mockRejectedValueOnce(internalError);

    const searchResult = await executeTool<{ error: string }>(
      'bound-user-id',
      'searchOwnConversations',
      { query: 'private', limit: 5 },
    );
    searchSpy.mockRestore();

    expect(searchResult).toEqual({
      error: 'Conversation history is temporarily unavailable.',
    });
    expect(JSON.stringify(searchResult)).not.toContain('internal-secret');
    expect(JSON.stringify(searchResult)).not.toContain('Message');

    const messagesSpy = jest
      .spyOn(prisma.conversation, 'findFirst')
      .mockRejectedValueOnce(internalError);
    const messagesResult = await executeTool<{ error: string }>(
      'bound-user-id',
      'getOwnConversationMessages',
      { conversationId: 'private-conversation', limit: 20 },
    );
    messagesSpy.mockRestore();

    expect(messagesResult).toEqual({
      error: 'Conversation history is temporarily unavailable.',
    });
    expect(JSON.stringify(messagesResult)).not.toContain('internal-secret');
    expect(JSON.stringify(messagesResult)).not.toContain('Message');
  });

  afterAll(async () => {
    await prisma.user.deleteMany();
    await moduleFixture.close();
  });
});
