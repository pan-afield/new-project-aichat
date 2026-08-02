import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '@/test/server';

import {
  createConversation,
  deleteConversation,
  listConversationMessages,
  listConversations,
  sendConversationMessage,
} from './api';
import type { ChatMessage, Conversation } from './types';

const apiUrl = 'http://localhost:3001';
const conversation: Conversation = {
  id: 'cm123opaque',
  title: 'NestJS 学习',
  createdAt: '2026-08-02T01:00:00.000Z',
  updatedAt: '2026-08-02T01:00:00.000Z',
};
const messages: [ChatMessage, ChatMessage] = [
  {
    id: 'cm-user-message',
    role: 'user',
    content: '你好，NestJS',
    createdAt: '2026-08-02T01:01:00.000Z',
  },
  {
    id: 'cm-assistant-message',
    role: 'assistant',
    content: '这是临时回复：你好，NestJS',
    createdAt: '2026-08-02T01:01:01.000Z',
  },
];

describe('conversation api', () => {
  it('creates and lists conversations', async () => {
    server.use(
      http.post(`${apiUrl}/conversations`, async ({ request }) => {
        expect(await request.json()).toEqual({ title: 'NestJS 学习' });
        return HttpResponse.json({ conversation }, { status: 201 });
      }),
      http.get(`${apiUrl}/conversations`, () =>
        HttpResponse.json({ conversations: [conversation] }),
      ),
    );

    await expect(createConversation({ title: 'NestJS 学习' })).resolves.toEqual(
      conversation,
    );
    await expect(listConversations()).resolves.toEqual([conversation]);
  });

  it('loads and sends persisted messages with an opaque conversation id', async () => {
    server.use(
      http.get(`${apiUrl}/conversations/${conversation.id}/messages`, () =>
        HttpResponse.json({ messages }),
      ),
      http.post(
        `${apiUrl}/conversations/${conversation.id}/messages`,
        async ({ request }) => {
          expect(await request.json()).toEqual({ message: '你好，NestJS' });
          return HttpResponse.json({ messages }, { status: 201 });
        },
      ),
    );

    await expect(listConversationMessages(conversation.id)).resolves.toEqual(
      messages,
    );
    await expect(
      sendConversationMessage(conversation.id, { message: '你好，NestJS' }),
    ).resolves.toEqual(messages);
  });

  it('accepts a 204 response when deleting without parsing a body', async () => {
    server.use(
      http.delete(
        `${apiUrl}/conversations/${conversation.id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );

    await expect(deleteConversation(conversation.id)).resolves.toBeUndefined();
  });
});
