import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getApiStatus } from '@/lib/api-error';
import { server } from '@/test/server';

import {
  createConversation,
  deleteConversation,
  listConversationMessages,
  listConversations,
  streamConversationMessage,
} from './api';
import type { ChatMessage, Conversation } from './types';

const apiUrl = 'http://localhost:3001';
const conversation: Conversation = {
  id: 'cm123opaque',
  title: 'NestJS 学习',
  createdAt: '2026-08-02T01:00:00.000Z',
  updatedAt: '2026-08-02T01:00:00.000Z',
};
const messages: ChatMessage[] = [
  {
    id: 'cm-user-message',
    role: 'user',
    content: '你好，NestJS',
    createdAt: '2026-08-02T01:01:00.000Z',
  },
  {
    id: 'cm-assistant-message',
    role: 'assistant',
    content: '这是流式回复',
    createdAt: '2026-08-02T01:01:01.000Z',
  },
];

afterEach(() => vi.restoreAllMocks());

function mockFetchResponse(response: Response) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);
}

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

  it('loads persisted messages with an opaque conversation id', async () => {
    server.use(
      http.get(`${apiUrl}/conversations/${conversation.id}/messages`, () =>
        HttpResponse.json({ messages }),
      ),
    );

    await expect(listConversationMessages(conversation.id)).resolves.toEqual(
      messages,
    );
  });

  it('streams text chunks in order with Cookie credentials', async () => {
    const encoder = new TextEncoder();
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode('第一段'));
          controller.enqueue(encoder.encode('，第二段'));
          controller.close();
        },
      }),
      { status: 200 },
    );
    const fetchMock = mockFetchResponse(response);
    const chunks: string[] = [];

    await streamConversationMessage(
      'opaque/id with space',
      { message: '你好' },
      (chunk) => {
        chunks.push(chunk);
      },
    );

    expect(chunks.join('')).toBe('第一段，第二段');
    expect(fetchMock).toHaveBeenCalledWith(
      `${apiUrl}/conversations/opaque%2Fid%20with%20space/messages/stream`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({ message: '你好' }),
      }),
    );
  });

  it('decodes a Chinese character split across UTF-8 chunks', async () => {
    const bytes = new TextEncoder().encode('你');
    mockFetchResponse(
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes.slice(0, 2));
            controller.enqueue(bytes.slice(2));
            controller.close();
          },
        }),
        { status: 200 },
      ),
    );
    const chunks: string[] = [];

    await streamConversationMessage(
      conversation.id,
      { message: '测试中文' },
      (chunk) => {
        chunks.push(chunk);
      },
    );

    expect(chunks).toEqual(['你']);
  });

  it.each([401, 404, 503])(
    'preserves JSON error status %s before the first chunk',
    async (status) => {
      mockFetchResponse(
        Response.json(
          { message: 'Stream request failed.', statusCode: status },
          { status },
        ),
      );

      const error = await streamConversationMessage(
        conversation.id,
        { message: '失败请求' },
        () => undefined,
      ).catch((caught: unknown) => caught);

      expect(getApiStatus(error)).toBe(status);
      expect(error).toMatchObject({
        body: { message: 'Stream request failed.', statusCode: status },
      });
    },
  );

  it('rejects a successful response without a readable body', async () => {
    mockFetchResponse(new Response(null, { status: 200 }));

    await expect(
      streamConversationMessage(
        conversation.id,
        { message: '没有流' },
        () => undefined,
      ),
    ).rejects.toThrow('回复流不可用。');
  });

  it('rejects an empty text stream', async () => {
    mockFetchResponse(
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.close();
          },
        }),
        { status: 200 },
      ),
    );

    await expect(
      streamConversationMessage(
        conversation.id,
        { message: '空回复' },
        () => undefined,
      ),
    ).rejects.toThrow('AI 暂未返回有效内容。');
  });

  it('reports an interrupted reader after preserving received chunks', async () => {
    const onChunk = vi.fn();
    const reader = {
      read: vi
        .fn()
        .mockResolvedValueOnce({
          done: false,
          value: new TextEncoder().encode('部分回复'),
        })
        .mockRejectedValueOnce(new Error('socket closed')),
      releaseLock: vi.fn(),
    };
    mockFetchResponse({
      ok: true,
      status: 200,
      body: { getReader: () => reader },
    } as unknown as Response);

    await expect(
      streamConversationMessage(
        conversation.id,
        { message: '中断测试' },
        onChunk,
      ),
    ).rejects.toThrow('回复流已中断。');
    expect(onChunk).toHaveBeenCalledWith('部分回复');
    expect(reader.releaseLock).toHaveBeenCalledOnce();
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
