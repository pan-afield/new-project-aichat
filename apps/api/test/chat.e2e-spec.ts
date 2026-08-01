import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import type { Server } from 'node:http';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

interface ChatResponseBody {
  reply: string;
}

interface ErrorResponseBody {
  message: string | string[];
  error: string;
  statusCode: number;
}

describe('ChatController (e2e)', () => {
  let app: INestApplication<Server>;
  let prisma: PrismaService;

  const createAgent = (): request.Agent => request.agent(app.getHttpServer());

  const register = (agent: request.Agent): request.Test =>
    agent
      .post('/auth/register')
      .send({
        email: 'chat-learner@example.com',
        password: 'password123',
        name: 'Chat Learner',
      })
      .expect(201);

  beforeAll(async () => {
    // 防止测试清理逻辑误操作开发数据库。
    if (!process.env.DATABASE_URL?.includes('localhost:5433/app_test')) {
      throw new Error('E2E tests must use the isolated test database.');
    }

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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
    await prisma.user.deleteMany();
  });

  it('POST /chat/messages rejects unauthenticated requests before DTO validation', async () => {
    const response = await request(app.getHttpServer())
      .post('/chat/messages')
      .send({ message: '   ' })
      .expect(401);

    const body = response.body as ErrorResponseBody;
    expect(body.message).toBe('Authentication required.');
  });

  it('POST /chat/messages returns a temporary reply for an authenticated user', async () => {
    const agent = createAgent();
    await register(agent);

    const response = await agent
      .post('/chat/messages')
      .send({ message: '  你好，NestJS  ' })
      .expect(200);

    const body = response.body as ChatResponseBody;
    expect(body).toEqual({
      reply: '这是临时回复：你好，NestJS',
    });
  });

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
      payload: { message: '你好', role: 'admin' },
    },
  ])('POST /chat/messages rejects $scenario', async ({ payload }) => {
    const agent = createAgent();
    await register(agent);

    const response = await agent
      .post('/chat/messages')
      .send(payload)
      .expect(400);

    const body = response.body as ErrorResponseBody;
    expect(body.statusCode).toBe(400);
  });

  afterAll(async () => {
    await prisma.user.deleteMany();
    await app.close();
  });
});
