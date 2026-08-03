import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import type { Server } from 'node:http';
import * as request from 'supertest';
import { MessageRole } from '@repo/database';
import type { ToolSet } from 'ai';

import { AppModule } from '../src/app.module';
import { AiProviderService } from '../src/ai/ai-provider.service';
import { ChatService } from '../src/chat/chat.service';
import { PrismaService } from '../src/prisma/prisma.service';

interface ConversationBody {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ConversationResponseBody {
  conversation: ConversationBody;
}

interface ConversationListResponseBody {
  conversations: ConversationBody[];
}

interface MessageBody {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

interface MessageListResponseBody {
  messages: MessageBody[];
}

interface UserResponseBody {
  user: {
    id: string;
  };
}

interface ErrorResponseBody {
  message: string | string[];
  error: string;
  statusCode: number;
}

interface RegisterPayload {
  email: string;
  password: string;
  name: string;
}

const defaultRegisterPayload: RegisterPayload = {
  email: 'chat-learner@example.com',
  password: 'password123',
  name: 'Chat Learner',
};

describe('ChatController (e2e)', () => {
  let app: INestApplication<Server>;
  let prisma: PrismaService;
  const generateReplyMock: jest.MockedFunction<
    AiProviderService['generateReply']
  > = jest.fn();
  const streamReplyMock: jest.MockedFunction<AiProviderService['streamReply']> =
    jest.fn();

  const createStreamResult = (
    chunks: string[],
    streamError?: unknown,
  ): Awaited<ReturnType<AiProviderService['streamReply']>> =>
    ({
      textStream: (async function* () {
        await Promise.resolve();

        for (const chunk of chunks) {
          yield chunk;
        }

        if (streamError) {
          throw streamError instanceof Error
            ? streamError
            : new Error('Mock stream failed.');
        }
      })(),
    }) as unknown as Awaited<ReturnType<AiProviderService['streamReply']>>;

  const createAgent = (): request.Agent => request.agent(app.getHttpServer());

  const expectHistoryTools = (tools: ToolSet | undefined): void => {
    expect(Object.keys(tools ?? {}).sort()).toEqual([
      'getOwnConversationMessages',
      'searchOwnConversations',
    ]);
  };

  const register = (
    agent: request.Agent,
    payload: RegisterPayload = defaultRegisterPayload,
  ): request.Test => agent.post('/auth/register').send(payload).expect(201);

  beforeAll(async () => {
    // 防止测试清理逻辑误操作开发数据库。
    if (!process.env.DATABASE_URL?.includes('localhost:5433/app_test')) {
      throw new Error('E2E tests must use the isolated test database.');
    }

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AiProviderService)
      .useValue({
        generateReply: generateReplyMock,
        streamReply: streamReplyMock,
      })
      .compile();

    app = moduleFixture.createNestApplication<INestApplication<Server>>();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );

    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    generateReplyMock.mockReset();
    generateReplyMock.mockResolvedValue('Mock assistant reply');
    streamReplyMock.mockReset();
    streamReplyMock.mockResolvedValue(
      createStreamResult(['Mock ', 'streamed ', 'reply']),
    );
    await prisma.user.deleteMany();
  });

  describe('POST /conversations', () => {
    it('rejects unauthenticated requests', async () => {
      const response = await request(app.getHttpServer())
        .post('/conversations')
        .send({ title: 'Private conversation' })
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Authentication required.');
      await expect(prisma.conversation.count()).resolves.toBe(0);
    });

    it('creates a conversation owned by the authenticated user', async () => {
      const agent = createAgent();
      const registration = await register(agent);
      const registeredBody = registration.body as UserResponseBody;

      const response = await agent
        .post('/conversations')
        .send({ title: '  NestJS persistence  ' })
        .expect(201);

      const body = response.body as ConversationResponseBody;
      expect(typeof body.conversation.id).toBe('string');
      expect(body.conversation.title).toBe('NestJS persistence');
      expect(typeof body.conversation.createdAt).toBe('string');
      expect(typeof body.conversation.updatedAt).toBe('string');
      expect(body.conversation).not.toHaveProperty('userId');

      const storedConversation = await prisma.conversation.findUnique({
        where: { id: body.conversation.id },
      });
      expect(storedConversation?.userId).toBe(registeredBody.user.id);
      expect(storedConversation?.title).toBe('NestJS persistence');
    });

    it('creates an untitled conversation when the body is empty', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent.post('/conversations').send({}).expect(201);
      const body = response.body as ConversationResponseBody;

      expect(body.conversation.title).toBeNull();
      await expect(prisma.conversation.count()).resolves.toBe(1);
    });

    it.each([
      {
        scenario: 'a whitespace-only title',
        payload: { title: '   ' },
      },
      {
        scenario: 'a non-string title',
        payload: { title: 123 },
      },
      {
        scenario: 'a title longer than 100 characters',
        payload: { title: 'a'.repeat(101) },
      },
      {
        scenario: 'an unknown field',
        payload: { title: 'Valid title', userId: 'forged-user-id' },
      },
    ])('rejects $scenario', async ({ payload }) => {
      const agent = createAgent();
      await register(agent);

      const response = await agent
        .post('/conversations')
        .send(payload)
        .expect(400);

      const body = response.body as ErrorResponseBody;
      expect(body.statusCode).toBe(400);
      await expect(prisma.conversation.count()).resolves.toBe(0);
    });
  });

  describe('GET /conversations', () => {
    it('rejects unauthenticated requests', async () => {
      const response = await request(app.getHttpServer())
        .get('/conversations')
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Authentication required.');
    });

    it('returns an empty list for a user without conversations', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent.get('/conversations').expect(200);
      const body = response.body as ConversationListResponseBody;

      expect(body).toEqual({ conversations: [] });
    });

    it('returns only the current user conversations in recent-first order', async () => {
      const agent = createAgent();
      await register(agent);

      const olderResponse = await agent
        .post('/conversations')
        .send({ title: 'Older conversation' })
        .expect(201);
      const newerResponse = await agent
        .post('/conversations')
        .send({ title: 'Newer conversation' })
        .expect(201);

      const olderBody = olderResponse.body as ConversationResponseBody;
      const newerBody = newerResponse.body as ConversationResponseBody;

      const otherAgent = createAgent();
      await register(otherAgent, {
        email: 'other-chat-user@example.com',
        password: 'password456',
        name: 'Other Chat User',
      });
      await otherAgent
        .post('/conversations')
        .send({ title: 'Other user conversation' })
        .expect(201);

      // 固定更新时间，明确验证排序规则而不是依赖请求执行速度。
      await prisma.conversation.update({
        where: { id: olderBody.conversation.id },
        data: { updatedAt: new Date('2026-01-01T00:00:00.000Z') },
      });
      await prisma.conversation.update({
        where: { id: newerBody.conversation.id },
        data: { updatedAt: new Date('2026-01-02T00:00:00.000Z') },
      });

      const response = await agent.get('/conversations').expect(200);
      const body = response.body as ConversationListResponseBody;

      expect(
        body.conversations.map((conversation) => conversation.title),
      ).toEqual(['Newer conversation', 'Older conversation']);
      expect(body.conversations).toHaveLength(2);
    });
  });

  describe('GET /conversations/:id/messages', () => {
    it('rejects unauthenticated requests', async () => {
      const response = await request(app.getHttpServer())
        .get('/conversations/missing-conversation/messages')
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Authentication required.');
    });

    it('returns an empty list for an empty conversation', async () => {
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({})
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;

      const response = await agent
        .get(`/conversations/${conversationBody.conversation.id}/messages`)
        .expect(200);
      const body = response.body as MessageListResponseBody;

      expect(body).toEqual({ messages: [] });
    });

    it('returns messages in chronological order with public role names', async () => {
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({ title: 'Ordered messages' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;

      // 故意按相反顺序写入，确保结果依赖 orderBy 而不是插入顺序。
      await prisma.message.createMany({
        data: [
          {
            conversationId,
            role: MessageRole.ASSISTANT,
            content: 'Second message',
            createdAt: new Date('2026-01-02T00:00:00.000Z'),
          },
          {
            conversationId,
            role: MessageRole.USER,
            content: 'First message',
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
          },
        ],
      });

      const response = await agent
        .get(`/conversations/${conversationId}/messages`)
        .expect(200);
      const body = response.body as MessageListResponseBody;

      expect(
        body.messages.map(({ role, content }) => ({ role, content })),
      ).toEqual([
        { role: 'user', content: 'First message' },
        { role: 'assistant', content: 'Second message' },
      ]);
      expect(
        body.messages.every((message) => typeof message.id === 'string'),
      ).toBe(true);
      expect(body.messages[0]).not.toHaveProperty('conversationId');
    });

    it('returns 404 when the conversation does not exist', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent
        .get('/conversations/missing-conversation/messages')
        .expect(404);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('Conversation not found.');
    });

    it('returns 404 for a conversation owned by another user', async () => {
      const agent = createAgent();
      await register(agent);

      const otherAgent = createAgent();
      await register(otherAgent, {
        email: 'message-owner@example.com',
        password: 'password456',
        name: 'Message Owner',
      });
      const conversationResponse = await otherAgent
        .post('/conversations')
        .send({ title: 'Private conversation' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;

      const response = await agent
        .get(`/conversations/${conversationBody.conversation.id}/messages`)
        .expect(404);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('Conversation not found.');
    });
  });

  describe('POST /conversations/:id/messages', () => {
    it('rejects unauthenticated requests before DTO validation', async () => {
      const response = await request(app.getHttpServer())
        .post('/conversations/missing-conversation/messages')
        .send({ message: '   ' })
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Authentication required.');
      await expect(prisma.message.count()).resolves.toBe(0);
    });

    it('persists the user and assistant messages in one conversation', async () => {
      generateReplyMock.mockResolvedValueOnce(
        'AI explains NestJS transactions.',
      );
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({ title: 'Persistent messages' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;
      const oldUpdatedAt = new Date('2026-01-01T00:00:00.000Z');

      await prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: oldUpdatedAt },
      });

      const response = await agent
        .post(`/conversations/${conversationId}/messages`)
        .send({ message: '  Explain NestJS transactions  ' })
        .expect(201);
      const body = response.body as MessageListResponseBody;

      expect(
        body.messages.map(({ role, content }) => ({ role, content })),
      ).toEqual([
        { role: 'user', content: 'Explain NestJS transactions' },
        {
          role: 'assistant',
          content: 'AI explains NestJS transactions.',
        },
      ]);
      expect(body.messages).toHaveLength(2);
      expect(
        body.messages.every((message) => typeof message.id === 'string'),
      ).toBe(true);

      const storedMessages = await prisma.message.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      expect(
        storedMessages.map(({ role, content }) => ({ role, content })),
      ).toEqual([
        { role: MessageRole.USER, content: 'Explain NestJS transactions' },
        {
          role: MessageRole.ASSISTANT,
          content: 'AI explains NestJS transactions.',
        },
      ]);

      expect(generateReplyMock).toHaveBeenCalledTimes(1);
      expect(generateReplyMock.mock.calls[0]?.[0]).toEqual([
        { role: 'user', content: 'Explain NestJS transactions' },
      ]);
      expectHistoryTools(generateReplyMock.mock.calls[0]?.[1]);

      const updatedConversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
      });
      expect(updatedConversation?.updatedAt.getTime()).toBeGreaterThan(
        oldUpdatedAt.getTime(),
      );

      const historyResponse = await agent
        .get(`/conversations/${conversationId}/messages`)
        .expect(200);
      const historyBody = historyResponse.body as MessageListResponseBody;
      expect(historyBody.messages).toEqual(body.messages);
    });

    it('sends only the most recent 20 messages to the AI in chronological order', async () => {
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({ title: 'Limited AI context' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;

      const priorMessages = Array.from({ length: 21 }, (_, index) => ({
        conversationId,
        role: index % 2 === 0 ? MessageRole.USER : MessageRole.ASSISTANT,
        content: `history-${index}`,
        createdAt: new Date(
          `2026-01-01T00:00:${String(index).padStart(2, '0')}.000Z`,
        ),
      }));
      await prisma.message.createMany({ data: priorMessages });
      generateReplyMock.mockResolvedValueOnce('History-aware reply');

      await agent
        .post(`/conversations/${conversationId}/messages`)
        .send({ message: 'latest-question' })
        .expect(201);

      expect(generateReplyMock).toHaveBeenCalledTimes(1);
      expect(generateReplyMock.mock.calls[0]?.[0]).toEqual([
        ...priorMessages.slice(-19).map((message) => ({
          role:
            message.role === MessageRole.USER
              ? ('user' as const)
              : ('assistant' as const),
          content: message.content,
        })),
        { role: 'user', content: 'latest-question' },
      ]);
      expectHistoryTools(generateReplyMock.mock.calls[0]?.[1]);
    });

    it.each([
      ['provider failure', new Error('Upstream unavailable')],
      ['provider timeout', new DOMException('Timed out', 'TimeoutError')],
    ])(
      'returns 503 and keeps only the user message after a %s',
      async (_scenario, providerError) => {
        generateReplyMock.mockRejectedValueOnce(providerError);
        const agent = createAgent();
        await register(agent);
        const conversationResponse = await agent
          .post('/conversations')
          .send({ title: 'Recoverable AI failure' })
          .expect(201);
        const conversationBody =
          conversationResponse.body as ConversationResponseBody;
        const conversationId = conversationBody.conversation.id;

        const response = await agent
          .post(`/conversations/${conversationId}/messages`)
          .send({ message: 'Keep this user message' })
          .expect(503);
        const body = response.body as ErrorResponseBody;

        expect(body.message).toBe('AI service is temporarily unavailable.');
        const storedMessages = await prisma.message.findMany({
          where: { conversationId },
        });
        expect(
          storedMessages.map(({ role, content }) => ({ role, content })),
        ).toEqual([
          {
            role: MessageRole.USER,
            content: 'Keep this user message',
          },
        ]);
      },
    );

    it.each([
      {
        scenario: 'an empty message',
        payload: { message: '' },
      },
      {
        scenario: 'a whitespace-only message',
        payload: { message: '   ' },
      },
      {
        scenario: 'a non-string message',
        payload: { message: 123 },
      },
      {
        scenario: 'a message longer than 4000 characters',
        payload: { message: 'a'.repeat(4001) },
      },
      {
        scenario: 'an unknown field',
        payload: { message: 'Valid message', role: 'assistant' },
      },
    ])('rejects $scenario without writing messages', async ({ payload }) => {
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({})
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;

      const response = await agent
        .post(`/conversations/${conversationBody.conversation.id}/messages`)
        .send(payload)
        .expect(400);
      const body = response.body as ErrorResponseBody;

      expect(body.statusCode).toBe(400);
      await expect(prisma.message.count()).resolves.toBe(0);
    });

    it('returns 404 without writing messages when the conversation is missing', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent
        .post('/conversations/missing-conversation/messages')
        .send({ message: 'Hello' })
        .expect(404);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('Conversation not found.');
      await expect(prisma.message.count()).resolves.toBe(0);
    });

    it('returns 404 without writing messages for another user conversation', async () => {
      const agent = createAgent();
      await register(agent);

      const otherAgent = createAgent();
      await register(otherAgent, {
        email: 'private-message-owner@example.com',
        password: 'password456',
        name: 'Private Message Owner',
      });
      const conversationResponse = await otherAgent
        .post('/conversations')
        .send({ title: 'Private messages' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;

      const response = await agent
        .post(`/conversations/${conversationBody.conversation.id}/messages`)
        .send({ message: 'Unauthorized message' })
        .expect(404);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('Conversation not found.');
      await expect(prisma.message.count()).resolves.toBe(0);
    });

    it('moves the active conversation to the top of the list', async () => {
      const agent = createAgent();
      await register(agent);

      const activeResponse = await agent
        .post('/conversations')
        .send({ title: 'Active conversation' })
        .expect(201);
      const newerResponse = await agent
        .post('/conversations')
        .send({ title: 'Previously newer conversation' })
        .expect(201);
      const activeBody = activeResponse.body as ConversationResponseBody;
      const newerBody = newerResponse.body as ConversationResponseBody;

      await prisma.conversation.update({
        where: { id: activeBody.conversation.id },
        data: { updatedAt: new Date('2026-01-01T00:00:00.000Z') },
      });
      await prisma.conversation.update({
        where: { id: newerBody.conversation.id },
        data: { updatedAt: new Date('2026-01-02T00:00:00.000Z') },
      });

      await agent
        .post(`/conversations/${activeBody.conversation.id}/messages`)
        .send({ message: 'Make this conversation active' })
        .expect(201);

      const response = await agent.get('/conversations').expect(200);
      const body = response.body as ConversationListResponseBody;
      expect(
        body.conversations.map((conversation) => conversation.title),
      ).toEqual(['Active conversation', 'Previously newer conversation']);
    });
  });

  describe('POST /conversations/:id/messages/stream', () => {
    it('rejects unauthenticated requests before DTO validation', async () => {
      const response = await request(app.getHttpServer())
        .post('/conversations/missing-conversation/messages/stream')
        .send({ message: '   ' })
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Authentication required.');
      expect(streamReplyMock).not.toHaveBeenCalled();
      await expect(prisma.message.count()).resolves.toBe(0);
    });

    it('streams text chunks and persists the complete reply', async () => {
      streamReplyMock.mockResolvedValueOnce(
        createStreamResult(['NestJS ', 'streams ', 'incrementally.']),
      );
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({ title: 'Streaming response' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;

      const response = await agent
        .post(`/conversations/${conversationId}/messages/stream`)
        .send({ message: '  Explain streaming  ' })
        .expect('Content-Type', /text\/plain/)
        .expect(200);

      expect(response.text).toBe('NestJS streams incrementally.');
      expect(response.headers['cache-control']).toBe('no-cache, no-transform');
      expect(response.headers['x-accel-buffering']).toBe('no');
      expect(streamReplyMock).toHaveBeenCalledTimes(1);
      expect(streamReplyMock.mock.calls[0]?.[0]).toEqual([
        { role: 'user', content: 'Explain streaming' },
      ]);
      expectHistoryTools(streamReplyMock.mock.calls[0]?.[1]);

      const storedMessages = await prisma.message.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      expect(
        storedMessages.map(({ role, content }) => ({ role, content })),
      ).toEqual([
        { role: MessageRole.USER, content: 'Explain streaming' },
        {
          role: MessageRole.ASSISTANT,
          content: 'NestJS streams incrementally.',
        },
      ]);
    });

    it('rejects invalid input without writing messages', async () => {
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({})
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;

      const response = await agent
        .post(
          `/conversations/${conversationBody.conversation.id}/messages/stream`,
        )
        .send({ message: '   ' })
        .expect(400);
      const body = response.body as ErrorResponseBody;

      expect(body.statusCode).toBe(400);
      expect(streamReplyMock).not.toHaveBeenCalled();
      await expect(prisma.message.count()).resolves.toBe(0);
    });

    it('returns 404 without exposing another user conversation', async () => {
      const agent = createAgent();
      await register(agent);

      const ownerAgent = createAgent();
      await register(ownerAgent, {
        email: 'stream-owner@example.com',
        password: 'password456',
        name: 'Stream Owner',
      });
      const conversationResponse = await ownerAgent
        .post('/conversations')
        .send({ title: 'Private stream' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;

      const response = await agent
        .post(`/conversations/${conversationId}/messages/stream`)
        .send({ message: 'Read another user conversation' })
        .expect(404);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('Conversation not found.');
      expect(streamReplyMock).not.toHaveBeenCalled();
      await expect(
        prisma.message.count({ where: { conversationId } }),
      ).resolves.toBe(0);
    });

    it('keeps only the user message when the provider fails before streaming', async () => {
      streamReplyMock.mockResolvedValueOnce(
        createStreamResult([], new Error('Upstream unavailable')),
      );
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({ title: 'Failed stream' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;

      const response = await agent
        .post(`/conversations/${conversationId}/messages/stream`)
        .send({ message: 'Keep this streamed question' })
        .expect(503);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('AI service is temporarily unavailable.');
      const storedMessages = await prisma.message.findMany({
        where: { conversationId },
      });
      expect(
        storedMessages.map(({ role, content }) => ({ role, content })),
      ).toEqual([
        {
          role: MessageRole.USER,
          content: 'Keep this streamed question',
        },
      ]);
    });

    it('does not persist partial assistant text when streaming fails', async () => {
      streamReplyMock.mockResolvedValueOnce(
        createStreamResult(
          ['Partial ', 'assistant text'],
          new Error('Stream interrupted'),
        ),
      );
      const agent = createAgent();
      const registration = await register(agent);
      const registeredBody = registration.body as UserResponseBody;
      const conversationResponse = await agent
        .post('/conversations')
        .send({ title: 'Interrupted stream' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;
      const chatService = app.get(ChatService);
      const receivedChunks: string[] = [];

      await expect(
        (async () => {
          for await (const chunk of chatService.streamConversationMessage(
            registeredBody.user.id,
            conversationId,
            { message: 'Keep only this user message' },
          )) {
            receivedChunks.push(chunk);
          }
        })(),
      ).rejects.toMatchObject({ status: 503 });

      expect(receivedChunks).toEqual(['Partial ', 'assistant text']);
      const storedMessages = await prisma.message.findMany({
        where: { conversationId },
      });
      expect(
        storedMessages.map(({ role, content }) => ({ role, content })),
      ).toEqual([
        {
          role: MessageRole.USER,
          content: 'Keep only this user message',
        },
      ]);
    });

    it('does not persist an assistant message for an empty stream', async () => {
      streamReplyMock.mockResolvedValueOnce(createStreamResult([]));
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({ title: 'Empty stream' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;

      const response = await agent
        .post(`/conversations/${conversationId}/messages/stream`)
        .send({ message: 'Do not fake a reply' })
        .expect(503);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('AI service returned an empty response.');
      await expect(
        prisma.message.count({
          where: { conversationId, role: MessageRole.ASSISTANT },
        }),
      ).resolves.toBe(0);
      await expect(
        prisma.message.count({
          where: { conversationId, role: MessageRole.USER },
        }),
      ).resolves.toBe(1);
    });
  });

  describe('DELETE /conversations/:id', () => {
    it('rejects unauthenticated requests', async () => {
      const response = await request(app.getHttpServer())
        .delete('/conversations/missing-conversation')
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Authentication required.');
    });

    it('deletes the current user conversation and its messages', async () => {
      const agent = createAgent();
      await register(agent);
      const conversationResponse = await agent
        .post('/conversations')
        .send({ title: 'Conversation to delete' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;

      await agent
        .post(`/conversations/${conversationId}/messages`)
        .send({ message: 'Delete this history' })
        .expect(201);
      await expect(
        prisma.message.count({ where: { conversationId } }),
      ).resolves.toBe(2);

      const response = await agent
        .delete(`/conversations/${conversationId}`)
        .expect(204);

      expect(response.text).toBe('');
      await expect(
        prisma.conversation.count({ where: { id: conversationId } }),
      ).resolves.toBe(0);
      await expect(
        prisma.message.count({ where: { conversationId } }),
      ).resolves.toBe(0);
    });

    it('returns 404 when the conversation does not exist', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent
        .delete('/conversations/missing-conversation')
        .expect(404);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('Conversation not found.');
    });

    it('returns 404 without deleting another user conversation', async () => {
      const agent = createAgent();
      await register(agent);

      const ownerAgent = createAgent();
      await register(ownerAgent, {
        email: 'delete-owner@example.com',
        password: 'password456',
        name: 'Delete Owner',
      });
      const conversationResponse = await ownerAgent
        .post('/conversations')
        .send({ title: 'Private conversation' })
        .expect(201);
      const conversationBody =
        conversationResponse.body as ConversationResponseBody;
      const conversationId = conversationBody.conversation.id;
      await ownerAgent
        .post(`/conversations/${conversationId}/messages`)
        .send({ message: 'Private history' })
        .expect(201);

      const response = await agent
        .delete(`/conversations/${conversationId}`)
        .expect(404);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('Conversation not found.');
      await expect(
        prisma.conversation.count({ where: { id: conversationId } }),
      ).resolves.toBe(1);
      await expect(
        prisma.message.count({ where: { conversationId } }),
      ).resolves.toBe(2);
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany();
    await app.close();
  });
});
