process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  'postgresql://postgres:postgres@localhost:5433/app_test?schema=public';
process.env.JWT_SECRET = 'test-only-jwt-secret';
process.env.JWT_EXPIRES_IN = '15m';
process.env.JWT_COOKIE_NAME = 'auth_token';
process.env.WEB_ORIGIN = 'http://localhost:3000';
