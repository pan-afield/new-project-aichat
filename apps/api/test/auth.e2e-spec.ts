import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import type { Server } from 'node:http';
import * as request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

interface UserResponseBody {
  user: {
    id: string;
    email: string;
    name: string | null;
    createdAt: string;
    updatedAt: string;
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
  name?: string;
}

const defaultUser: RegisterPayload = {
  email: 'learner@example.com',
  password: 'password123',
  name: 'Learner',
};

describe('AuthController (e2e)', () => {
  let app: INestApplication<Server>;
  let prisma: PrismaService;

  const createAgent = (): request.Agent => request.agent(app.getHttpServer());

  const register = (
    agent: request.Agent,
    payload: RegisterPayload = defaultUser,
  ): request.Test => agent.post('/auth/register').send(payload).expect(201);

  beforeAll(async () => {
    // 防止测试代码误连接并清理开发数据库。
    if (!process.env.DATABASE_URL?.includes('localhost:5433/app_test')) {
      throw new Error('E2E tests must use the isolated test database.');
    }

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<INestApplication<Server>>();

    // E2E 测试必须复刻 main.ts 的请求处理配置，
    // 否则 Cookie 和 DTO 校验的测试结果不可信。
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
    // 每个测试都从空的 User 表开始，避免测试之间互相影响。
    await prisma.user.deleteMany();
  });

  describe('POST /auth/register', () => {
    it('creates a user and sets the auth cookie', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'Learner@Example.com',
          password: 'password123',
          name: 'Learner',
        })
        .expect(201);

      const body = response.body as UserResponseBody;

      // 检查 HTTP 响应，同时确认密码和认证信息没有泄漏。
      expect(body.user.email).toBe('learner@example.com');
      expect(body.user.name).toBe('Learner');
      expect(typeof body.user.id).toBe('string');
      expect(typeof body.user.createdAt).toBe('string');
      expect(typeof body.user.updatedAt).toBe('string');
      expect(body.user).not.toHaveProperty('passwordHash');
      expect(body.user).not.toHaveProperty('authVersion');
      expect(body).not.toHaveProperty('accessToken');

      const cookies = response.headers['set-cookie'];
      expect(cookies?.[0]).toContain('auth_token=');
      expect(cookies?.[0]).toContain('HttpOnly');
      expect(cookies?.[0]).toContain('SameSite=Lax');

      const storedUser = await prisma.user.findUnique({
        where: { email: 'learner@example.com' },
      });

      expect(storedUser).not.toBeNull();
      expect(storedUser?.id).toBe(body.user.id);
      expect(storedUser?.passwordHash).not.toBe('password123');
      expect(storedUser?.passwordHash.startsWith('$argon2id$')).toBe(true);
    });

    it('rejects an already registered email', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send(defaultUser)
        .expect(201);

      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'LEARNER@example.com',
          password: 'anotherPassword123',
        })
        .expect(409);

      const body = response.body as ErrorResponseBody;
      expect(body).toEqual({
        message: 'Email is already registered.',
        error: 'Conflict',
        statusCode: 409,
      });
      await expect(prisma.user.count()).resolves.toBe(1);
    });

    it.each([
      {
        scenario: 'an invalid email',
        payload: { email: 'not-an-email', password: 'password123' },
      },
      {
        scenario: 'a short password',
        payload: { email: 'learner@example.com', password: '123' },
      },
      {
        scenario: 'an unknown field',
        payload: {
          email: 'learner@example.com',
          password: 'password123',
          role: 'admin',
        },
      },
    ])('rejects $scenario', async ({ payload }) => {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send(payload)
        .expect(400);

      const body = response.body as ErrorResponseBody;
      expect(body.statusCode).toBe(400);
      await expect(prisma.user.count()).resolves.toBe(0);
    });
  });

  describe('POST /auth/login', () => {
    it('logs in with normalized email and sets the auth cookie', async () => {
      await register(createAgent());
      const agent = createAgent();

      const response = await agent
        .post('/auth/login')
        .send({
          email: 'LEARNER@example.com',
          password: defaultUser.password,
        })
        .expect(200);

      const body = response.body as UserResponseBody;
      expect(body.user.email).toBe(defaultUser.email);
      expect(body.user).not.toHaveProperty('passwordHash');
      expect(body.user).not.toHaveProperty('authVersion');
      expect(body).not.toHaveProperty('accessToken');
      expect(response.headers['set-cookie']?.[0]).toContain('auth_token=');

      // agent 会保存响应 Cookie，后续请求可验证登录状态确实生效。
      await agent.get('/auth/me').expect(200);
    });

    it.each([
      {
        scenario: 'a wrong password',
        email: defaultUser.email,
        password: 'wrongPassword123',
      },
      {
        scenario: 'an unknown email',
        email: 'missing@example.com',
        password: defaultUser.password,
      },
    ])(
      'rejects $scenario without revealing which field failed',
      async (input) => {
        await register(createAgent());

        const response = await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: input.email, password: input.password })
          .expect(401);

        const body = response.body as ErrorResponseBody;
        expect(body.message).toBe('Invalid email or password.');
        expect(response.headers['set-cookie']).toBeUndefined();
      },
    );
  });

  describe('JwtAuthGuard and GET /auth/me', () => {
    it('returns the authenticated user from a valid cookie', async () => {
      const agent = createAgent();
      const registration = await register(agent);
      const registeredBody = registration.body as UserResponseBody;

      const response = await agent.get('/auth/me').expect(200);
      const body = response.body as UserResponseBody;

      expect(body.user).toEqual(registeredBody.user);
      expect(body.user).not.toHaveProperty('authVersion');
    });

    it('rejects a request without an auth cookie', async () => {
      const response = await request(app.getHttpServer())
        .get('/auth/me')
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Authentication required.');
    });

    it('rejects a forged auth cookie', async () => {
      const response = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Cookie', 'auth_token=forged-token')
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Invalid or expired authentication token.');
    });
  });

  describe('PATCH /auth/me', () => {
    it('updates and normalizes the current user profile', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent
        .patch('/auth/me')
        .send({
          email: 'UPDATED@Example.com',
          name: '  Updated Learner  ',
        })
        .expect(200);

      const body = response.body as UserResponseBody;
      expect(body.user.email).toBe('updated@example.com');
      expect(body.user.name).toBe('Updated Learner');

      const storedUser = await prisma.user.findUnique({
        where: { id: body.user.id },
      });
      expect(storedUser?.email).toBe('updated@example.com');
      expect(storedUser?.name).toBe('Updated Learner');

      // 修改资料不会递增 authVersion，原 Cookie 应继续有效。
      await agent.get('/auth/me').expect(200);
    });

    it('rejects an empty update', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent.patch('/auth/me').send({}).expect(400);
      const body = response.body as ErrorResponseBody;

      expect(body.message).toBe('At least one profile field is required.');
    });

    it('rejects an email already used by another user', async () => {
      const agent = createAgent();
      await register(agent);
      await register(createAgent(), {
        email: 'other@example.com',
        password: 'password456',
        name: 'Other User',
      });

      const response = await agent
        .patch('/auth/me')
        .send({ email: 'OTHER@example.com' })
        .expect(409);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Email is already registered.');
      await expect(prisma.user.count()).resolves.toBe(2);
    });
  });

  describe('POST /auth/logout', () => {
    it('clears the auth cookie and invalidates the agent session', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent.post('/auth/logout').expect(204);

      expect(response.headers['set-cookie']?.[0]).toContain('auth_token=;');
      expect(response.headers['set-cookie']?.[0]).toContain('HttpOnly');
      await agent.get('/auth/me').expect(401);
      await expect(prisma.user.count()).resolves.toBe(1);
    });
  });

  describe('PATCH /auth/password', () => {
    it('changes the password, rotates the cookie, and revokes the old token', async () => {
      const agent = createAgent();
      const registration = await register(agent);
      const oldCookie = registration.headers['set-cookie']?.[0]?.split(';')[0];

      if (!oldCookie) {
        throw new Error('Registration did not return an auth cookie.');
      }

      const response = await agent
        .patch('/auth/password')
        .send({
          currentPassword: defaultUser.password,
          newPassword: 'newPassword123',
        })
        .expect(200);

      const body = response.body as UserResponseBody;
      expect(body.user.email).toBe(defaultUser.email);
      expect(response.headers['set-cookie']?.[0]).toContain('auth_token=');

      const storedUser = await prisma.user.findUnique({
        where: { email: defaultUser.email },
      });
      expect(storedUser?.authVersion).toBe(1);

      await agent.get('/auth/me').expect(200);
      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Cookie', oldCookie)
        .expect(401);

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: defaultUser.email, password: defaultUser.password })
        .expect(401);
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: defaultUser.email, password: 'newPassword123' })
        .expect(200);
    });

    it('rejects a wrong current password without changing authVersion', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent
        .patch('/auth/password')
        .send({
          currentPassword: 'wrongPassword123',
          newPassword: 'newPassword123',
        })
        .expect(401);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Current password is incorrect.');

      const storedUser = await prisma.user.findUnique({
        where: { email: defaultUser.email },
      });
      expect(storedUser?.authVersion).toBe(0);
      await agent.get('/auth/me').expect(200);
    });

    it('rejects reusing the current password', async () => {
      const agent = createAgent();
      await register(agent);

      const response = await agent
        .patch('/auth/password')
        .send({
          currentPassword: defaultUser.password,
          newPassword: defaultUser.password,
        })
        .expect(400);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe(
        'New password must be different from current password.',
      );
    });
  });

  describe('DELETE /auth/me', () => {
    it('verifies the password, deletes the user, and clears the cookie', async () => {
      const agent = createAgent();
      await register(agent);

      const rejectedResponse = await agent
        .delete('/auth/me')
        .send({ currentPassword: 'wrongPassword123' })
        .expect(401);

      const rejectedBody = rejectedResponse.body as ErrorResponseBody;
      expect(rejectedBody.message).toBe('Current password is incorrect.');
      await expect(prisma.user.count()).resolves.toBe(1);

      const response = await agent
        .delete('/auth/me')
        .send({ currentPassword: defaultUser.password })
        .expect(204);

      expect(response.headers['set-cookie']?.[0]).toContain('auth_token=;');
      await expect(prisma.user.count()).resolves.toBe(0);
      await agent.get('/auth/me').expect(401);
    });
  });

  afterAll(async () => {
    // 测试全部结束后清空数据，再触发 Nest 和 Prisma 的关闭流程。
    await prisma.user.deleteMany();
    await app.close();
  });
});
