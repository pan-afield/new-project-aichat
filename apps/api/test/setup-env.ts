process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  'postgresql://postgres:postgres@localhost:5433/app_test?schema=public';
process.env.JWT_SECRET = 'test-only-jwt-secret';
process.env.JWT_EXPIRES_IN = '15m';
process.env.JWT_COOKIE_NAME = 'auth_token';
process.env.WEB_ORIGIN = 'http://localhost:3000';

process.env.AI_API_KEY = 'test-only-ai-key';
process.env.AI_BASE_URL = 'http://ai-provider.invalid';
process.env.AI_MODEL = 'test-model';
process.env.AI_PROVIDER_NAME = 'test-provider';
process.env.AI_REASONING_EFFORT = 'low';

jest.mock('@ai-sdk/openai', () => ({
  createOpenAI: () => ({
    responses: jest.fn(),
  }),
}));

jest.mock('ai', () => ({
  generateText: jest.fn(),
  stepCountIs: jest.fn((count: number) => ({ count })),
  streamText: jest.fn(),
  tool: (definition: unknown) => definition,
  ToolLoopAgent: jest.fn(),
}));
