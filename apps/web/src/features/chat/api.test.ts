import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '@/test/server';

import { sendMessage } from './api';

const apiUrl = 'http://localhost:3001';

describe('chat api', () => {
  it('posts a message and returns the assistant reply', async () => {
    server.use(
      http.post(`${apiUrl}/chat/messages`, async ({ request }) => {
        expect(await request.json()).toEqual({ message: '你好，NestJS' });
        return HttpResponse.json({ reply: '这是临时回复：你好，NestJS' });
      }),
    );

    await expect(sendMessage({ message: '你好，NestJS' })).resolves.toEqual({
      reply: '这是临时回复：你好，NestJS',
    });
  });
});
