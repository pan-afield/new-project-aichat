import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { ThemeProvider } from 'next-themes';
import type { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthUser } from '@/features/auth/types';
import { server } from '@/test/server';

import { ChatView } from './chat-view';
import { conversationKeys } from './queries';
import type { ChatMessage, Conversation } from './types';

const apiUrl = 'http://localhost:3001';
const replace = vi.fn();
const push = vi.fn();
const currentUser: AuthUser = {
  id: 'user-1',
  email: 'learner@example.com',
  name: 'Learner',
  createdAt: '2026-08-02T00:00:00.000Z',
  updatedAt: '2026-08-02T00:00:00.000Z',
};
const firstConversation: Conversation = {
  id: 'cm-first-conversation',
  title: '第一段对话',
  createdAt: '2026-08-02T01:00:00.000Z',
  updatedAt: '2026-08-02T02:00:00.000Z',
};
const secondConversation: Conversation = {
  id: 'cm-second-conversation',
  title: '第二段对话',
  createdAt: '2026-08-02T00:00:00.000Z',
  updatedAt: '2026-08-02T01:00:00.000Z',
};

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
}));

function renderChat() {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  });
  const Wrapper = ({ children }: PropsWithChildren) => (
    <ThemeProvider attribute="class" defaultTheme="light">
      <QueryClientProvider client={queryClient}>
        <AntdApp>{children}</AntdApp>
      </QueryClientProvider>
    </ThemeProvider>
  );

  return { ...render(<ChatView />, { wrapper: Wrapper }), queryClient };
}

function useAuthenticatedSession() {
  server.use(
    http.get(`${apiUrl}/auth/me`, () =>
      HttpResponse.json({ user: currentUser }),
    ),
  );
}

function useConversationList(conversations: Conversation[] = []) {
  server.use(
    http.get(`${apiUrl}/conversations`, () =>
      HttpResponse.json({ conversations }),
    ),
  );
}

function createMessages(
  content: string,
  reply = `回复：${content}`,
): ChatMessage[] {
  return [
    {
      id: 'cm-server-user-message',
      role: 'user',
      content,
      createdAt: '2026-08-02T02:01:00.000Z',
    },
    {
      id: 'cm-server-assistant-message',
      role: 'assistant',
      content: reply,
      createdAt: '2026-08-02T02:01:01.000Z',
    },
  ];
}

function streamResponse(chunks: string[]) {
  const encoder = new TextEncoder();
  return new HttpResponse(
    new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    }),
    { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
}

describe('ChatView', () => {
  beforeEach(() => {
    replace.mockReset();
    push.mockReset();
    vi.restoreAllMocks();
  });

  it('creates a conversation before streaming and converges to persisted IDs', async () => {
    useAuthenticatedSession();
    useConversationList();
    const requestOrder: string[] = [];
    const persistedMessages = createMessages('你好，NestJS', '流式回复完成');
    const persistedUserMessage = persistedMessages.slice(0, 1);
    let streamController:
      ReadableStreamDefaultController<Uint8Array> | undefined;
    let streamFinished = false;
    const encoder = new TextEncoder();
    server.use(
      http.post(`${apiUrl}/conversations`, async ({ request }) => {
        requestOrder.push('create');
        expect(await request.json()).toEqual({ title: '你好，NestJS' });
        return HttpResponse.json(
          { conversation: { ...firstConversation, title: '你好，NestJS' } },
          { status: 201 },
        );
      }),
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages/stream`,
        async ({ request }) => {
          requestOrder.push('stream');
          expect(await request.json()).toEqual({ message: '你好，NestJS' });
          return new HttpResponse(
            new ReadableStream<Uint8Array>({
              start(controller) {
                streamController = controller;
              },
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            },
          );
        },
      ),
      http.get(`${apiUrl}/conversations/${firstConversation.id}/messages`, () =>
        HttpResponse.json({
          messages: streamFinished ? persistedMessages : persistedUserMessage,
        }),
      ),
    );
    const user = userEvent.setup();
    const { queryClient } = renderChat();

    const composer = await screen.findByRole('textbox', { name: '消息内容' });
    await user.type(composer, '  你好，NestJS  ');
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    const messageList = await screen.findByLabelText('消息列表');
    await waitFor(() =>
      expect(
        queryClient.getQueryData(
          conversationKeys.messages(firstConversation.id),
        ),
      ).toEqual(persistedUserMessage),
    );
    expect(within(messageList).getAllByText('你好，NestJS')).toHaveLength(1);

    const streamingBubble = screen.getByRole('status', {
      name: '正在生成回复',
    });
    expect(streamingBubble).not.toHaveTextContent('流式');

    await act(async () => {
      streamController?.enqueue(encoder.encode('流式'));
    });
    await waitFor(() => expect(streamingBubble).toHaveTextContent('流式'));
    expect(streamingBubble).not.toHaveTextContent('流式回复完成');

    await act(async () => {
      streamFinished = true;
      streamController?.enqueue(encoder.encode('回复完成'));
      streamController?.close();
    });

    await waitFor(() =>
      expect(
        screen.queryByRole('status', { name: '正在生成回复' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('流式回复完成')).toBeInTheDocument();
    expect(requestOrder).toEqual(['create', 'stream']);
    await waitFor(() =>
      expect(
        queryClient.getQueryData(
          conversationKeys.messages(firstConversation.id),
        ),
      ).toEqual(persistedMessages),
    );
    expect(composer).toHaveValue('');
  });

  it('appends chunks inside one assistant bubble and locks conversation actions', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation, secondConversation]);
    const persistedMessages = createMessages('流式测试', '第一段第二段');
    let streamController:
      ReadableStreamDefaultController<Uint8Array> | undefined;
    let messageReadCount = 0;
    let allowPersistedRead: (() => void) | undefined;
    const persistedReadGate = new Promise<void>((resolve) => {
      allowPersistedRead = resolve;
    });
    const encoder = new TextEncoder();

    server.use(
      http.get(
        `${apiUrl}/conversations/${firstConversation.id}/messages`,
        async () => {
          messageReadCount += 1;
          if (messageReadCount === 1)
            return HttpResponse.json({ messages: [] });
          await persistedReadGate;
          return HttpResponse.json({ messages: persistedMessages });
        },
      ),
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages/stream`,
        () =>
          new HttpResponse(
            new ReadableStream<Uint8Array>({
              start(controller) {
                streamController = controller;
              },
            }),
            { status: 200 },
          ),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    const composer = screen.getByRole('textbox', { name: '消息内容' });
    await user.type(composer, '流式测试');
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    const streamingBubble = await screen.findByRole('status', {
      name: '正在生成回复',
    });
    expect(streamingBubble).not.toHaveTextContent('第一段');
    expect(composer).toBeDisabled();
    expect(screen.getByRole('button', { name: '新对话' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '第二段对话' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: '删除对话：第一段对话' }),
    ).toBeDisabled();

    await act(async () => {
      streamController?.enqueue(encoder.encode('第一段'));
    });
    await waitFor(() => expect(streamingBubble).toHaveTextContent('第一段'));

    await act(async () => {
      streamController?.enqueue(encoder.encode('第二段'));
      streamController?.close();
    });
    await waitFor(() =>
      expect(streamingBubble).toHaveTextContent('第一段第二段'),
    );
    allowPersistedRead?.();

    await waitFor(() =>
      expect(
        screen.queryByRole('status', { name: '正在生成回复' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('第一段第二段')).toBeInTheDocument();
  });

  it('submits only once when the form fires twice before state updates', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    const persistedMessages = createMessages('只发送一次', '只回复一次');
    let streamController:
      ReadableStreamDefaultController<Uint8Array> | undefined;
    let streamFinished = false;
    let streamRequestCount = 0;
    const encoder = new TextEncoder();
    server.use(
      http.get(`${apiUrl}/conversations/${firstConversation.id}/messages`, () =>
        HttpResponse.json({
          messages: streamFinished ? persistedMessages : [],
        }),
      ),
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages/stream`,
        () => {
          streamRequestCount += 1;
          return new HttpResponse(
            new ReadableStream<Uint8Array>({
              start(controller) {
                streamController = controller;
              },
            }),
            { status: 200 },
          );
        },
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    const composer = screen.getByRole('textbox', { name: '消息内容' });
    await user.type(composer, '只发送一次');
    const form = composer.closest('form');
    expect(form).not.toBeNull();

    act(() => {
      form?.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
      form?.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });

    await waitFor(() => expect(streamRequestCount).toBe(1));
    expect(composer).toBeDisabled();

    await act(async () => {
      streamFinished = true;
      streamController?.enqueue(encoder.encode('只回复一次'));
      streamController?.close();
    });

    await waitFor(() =>
      expect(
        screen.queryByRole('status', { name: '正在生成回复' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getAllByText('只发送一次')).toHaveLength(1);
    expect(screen.getAllByText('只回复一次')).toHaveLength(1);
    expect(streamRequestCount).toBe(1);
  });

  it.each([
    [
      '跨对话历史检索与总结',
      '我之前聊过 JWT 吗？',
      '你之前讨论过 JWT，并重点关注了 Cookie 鉴权。',
    ],
    [
      '没有搜索结果',
      '我之前聊过 Rust 吗？',
      '没有找到你之前讨论 Rust 的对话记录。',
    ],
  ])(
    'renders %s as an ordinary persisted assistant reply',
    async (_, question, reply) => {
      useAuthenticatedSession();
      useConversationList([firstConversation]);
      const previousMessages = createMessages('之前的问题', '之前的回答');
      const currentMessages = createMessages(question, reply).map(
        (message) => ({
          ...message,
          id: `current-${message.id}`,
        }),
      );
      const persistedMessages = [...previousMessages, ...currentMessages];
      let messageReadCount = 0;
      server.use(
        http.get(
          `${apiUrl}/conversations/${firstConversation.id}/messages`,
          () => {
            messageReadCount += 1;
            return HttpResponse.json({
              messages:
                messageReadCount === 1 ? previousMessages : persistedMessages,
            });
          },
        ),
        http.post(
          `${apiUrl}/conversations/${firstConversation.id}/messages/stream`,
          () => streamResponse([reply.slice(0, 6), reply.slice(6)]),
        ),
      );
      const user = userEvent.setup();
      const { queryClient } = renderChat();

      await user.click(
        await screen.findByRole('button', { name: '第一段对话' }),
      );
      await screen.findByText('之前的问题');
      await user.type(
        screen.getByRole('textbox', { name: '消息内容' }),
        question,
      );
      await user.click(screen.getByRole('button', { name: '发送消息' }));

      await waitFor(() =>
        expect(
          screen.queryByRole('status', { name: '正在生成回复' }),
        ).not.toBeInTheDocument(),
      );
      expect(screen.getByText(reply)).toBeInTheDocument();
      expect(
        queryClient.getQueryData(
          conversationKeys.messages(firstConversation.id),
        ),
      ).toEqual(persistedMessages);
    },
  );

  it('reloads persisted messages from the server after a fresh mount', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    const persistedMessages = createMessages('历史问题');
    let messageReadCount = 0;
    server.use(
      http.get(
        `${apiUrl}/conversations/${firstConversation.id}/messages`,
        () => {
          messageReadCount += 1;
          return HttpResponse.json({ messages: persistedMessages });
        },
      ),
    );
    const user = userEvent.setup();
    const firstMount = renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    expect(await screen.findByText('历史问题')).toBeInTheDocument();
    expect(screen.getByText('回复：历史问题')).toBeInTheDocument();

    firstMount.unmount();
    renderChat();
    await user.click(await screen.findByRole('button', { name: '第一段对话' }));

    expect(await screen.findByText('历史问题')).toBeInTheDocument();
    expect(screen.getByText('回复：历史问题')).toBeInTheDocument();
    expect(messageReadCount).toBe(2);
  });

  it('refetches a saved user message after generation fails without retrying it', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    const savedUserMessage = createMessages('失败消息').slice(0, 1);
    let messageReadCount = 0;
    server.use(
      http.get(
        `${apiUrl}/conversations/${firstConversation.id}/messages`,
        () => {
          messageReadCount += 1;
          return HttpResponse.json({
            messages: messageReadCount === 1 ? [] : savedUserMessage,
          });
        },
      ),
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages/stream`,
        () =>
          HttpResponse.json(
            {
              message: 'AI service is temporarily unavailable.',
              statusCode: 503,
            },
            { status: 503 },
          ),
      ),
    );
    const user = userEvent.setup();
    const { queryClient } = renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    const composer = screen.getByRole('textbox', { name: '消息内容' });
    await user.type(composer, '失败消息');
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    expect(await screen.findByText('失败消息')).toBeInTheDocument();
    expect(
      await screen.findByText(
        'AI 服务暂时不可用，请稍后再试。 用户消息已保存。',
      ),
    ).toBeInTheDocument();
    expect(composer).toHaveValue('');
    expect(
      screen.queryByRole('button', { name: '重新发送' }),
    ).not.toBeInTheDocument();
    expect(
      queryClient.getQueryData(conversationKeys.messages(firstConversation.id)),
    ).toEqual(savedUserMessage);
  });

  it('does not mistake an older identical user message for the failed send', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    const previousMessages = createMessages('重复内容', '之前的回复');
    server.use(
      http.get(`${apiUrl}/conversations/${firstConversation.id}/messages`, () =>
        HttpResponse.json({ messages: previousMessages }),
      ),
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages/stream`,
        () =>
          HttpResponse.json(
            {
              message: 'AI service is temporarily unavailable.',
              statusCode: 503,
            },
            { status: 503 },
          ),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    const composer = screen.getByRole('textbox', { name: '消息内容' });
    await user.type(composer, '重复内容');
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    expect(
      await screen.findByText('消息状态暂时无法确认，请刷新后查看。'),
    ).toBeInTheDocument();
    expect(composer).toHaveValue('重复内容');
    expect(
      within(screen.getByLabelText('消息列表')).getAllByText('重复内容'),
    ).toHaveLength(1);
  });

  it('treats a persisted assistant message as success after a transient sync error', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    const persistedMessages = createMessages('同步重试', '正式回复');
    let messageReadCount = 0;
    server.use(
      http.get(
        `${apiUrl}/conversations/${firstConversation.id}/messages`,
        () => {
          messageReadCount += 1;
          if (messageReadCount === 1) {
            return HttpResponse.json({ messages: [] });
          }
          if (messageReadCount === 2) {
            return new HttpResponse(null, { status: 500 });
          }
          return HttpResponse.json({ messages: persistedMessages });
        },
      ),
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages/stream`,
        () => streamResponse(['正式回复']),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    await user.type(
      screen.getByRole('textbox', { name: '消息内容' }),
      '同步重试',
    );
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('status', { name: '正在生成回复' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('正式回复')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('status', { name: '回复中断' }),
    ).not.toBeInTheDocument();
  });

  it('removes unpersisted assistant text when the stream is interrupted', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    const savedUserMessage = createMessages('中断消息').slice(0, 1);
    let messageReadCount = 0;
    server.use(
      http.get(
        `${apiUrl}/conversations/${firstConversation.id}/messages`,
        () => {
          messageReadCount += 1;
          return HttpResponse.json({
            messages: messageReadCount === 1 ? [] : savedUserMessage,
          });
        },
      ),
    );
    const reader = {
      read: vi
        .fn()
        .mockResolvedValueOnce({
          done: false,
          value: new TextEncoder().encode('未完成回复'),
        })
        .mockRejectedValueOnce(new Error('connection lost')),
      releaseLock: vi.fn(),
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      body: { getReader: () => reader },
    } as unknown as Response);
    const user = userEvent.setup();
    const { queryClient } = renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    await user.type(
      screen.getByRole('textbox', { name: '消息内容' }),
      '中断消息',
    );
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    expect(
      await screen.findByText(
        '回复中断，用户消息已保存；上方未完成的回复不会保留。',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('未完成回复')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('status', { name: '正在生成回复' }),
    ).not.toBeInTheDocument();
    expect(
      queryClient.getQueryData(conversationKeys.messages(firstConversation.id)),
    ).toEqual(savedUserMessage);
  });

  it('deletes the active conversation and selects the next one', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation, secondConversation]);
    server.use(
      http.get(`${apiUrl}/conversations/${firstConversation.id}/messages`, () =>
        HttpResponse.json({ messages: createMessages('即将删除') }),
      ),
      http.get(
        `${apiUrl}/conversations/${secondConversation.id}/messages`,
        () => HttpResponse.json({ messages: createMessages('保留下来') }),
      ),
      http.delete(
        `${apiUrl}/conversations/${firstConversation.id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    expect(await screen.findByText('即将删除')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: '删除对话：第一段对话' }),
    );
    await user.click(await screen.findByRole('button', { name: '删除' }));

    expect(await screen.findByText('保留下来')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '第一段对话' }),
    ).not.toBeInTheDocument();
  });

  it('redirects to login when loading conversations returns 401', async () => {
    useAuthenticatedSession();
    server.use(
      http.get(`${apiUrl}/conversations`, () =>
        HttpResponse.json(
          { message: 'Authentication required.', statusCode: 401 },
          { status: 401 },
        ),
      ),
    );
    renderChat();

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/login?next=%2Fchat'),
    );
  });

  it('redirects to login when the stream endpoint returns 401', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    server.use(
      http.get(`${apiUrl}/conversations/${firstConversation.id}/messages`, () =>
        HttpResponse.json({ messages: [] }),
      ),
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages/stream`,
        () =>
          HttpResponse.json(
            { message: 'Authentication required.', statusCode: 401 },
            { status: 401 },
          ),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    await user.type(
      screen.getByRole('textbox', { name: '消息内容' }),
      '需要登录',
    );
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/login?next=%2Fchat'),
    );
  });

  it('removes an unavailable conversation after a 404', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    server.use(
      http.get(`${apiUrl}/conversations/${firstConversation.id}/messages`, () =>
        HttpResponse.json(
          { message: 'Conversation not found.', statusCode: 404 },
          { status: 404 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));

    expect(
      await screen.findByText('Learner，从一个问题开始。'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '第一段对话' }),
    ).not.toBeInTheDocument();
  });
});
