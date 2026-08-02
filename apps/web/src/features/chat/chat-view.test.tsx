import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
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

function createMessages(content: string): [ChatMessage, ChatMessage] {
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
      content: `回复：${content}`,
      createdAt: '2026-08-02T02:01:01.000Z',
    },
  ];
}

describe('ChatView', () => {
  beforeEach(() => {
    replace.mockReset();
    push.mockReset();
  });

  it('creates a conversation before sending the first persisted message', async () => {
    useAuthenticatedSession();
    useConversationList();
    const requestOrder: string[] = [];
    const persistedMessages = createMessages('你好，NestJS');
    server.use(
      http.post(`${apiUrl}/conversations`, async ({ request }) => {
        requestOrder.push('create');
        expect(await request.json()).toEqual({ title: '你好，NestJS' });
        return HttpResponse.json(
          {
            conversation: {
              ...firstConversation,
              title: '你好，NestJS',
            },
          },
          { status: 201 },
        );
      }),
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages`,
        async ({ request }) => {
          requestOrder.push('send');
          expect(await request.json()).toEqual({ message: '你好，NestJS' });
          return HttpResponse.json(
            { messages: persistedMessages },
            { status: 201 },
          );
        },
      ),
    );
    const user = userEvent.setup();
    const { queryClient } = renderChat();

    const composer = await screen.findByRole('textbox', { name: '消息内容' });
    await user.type(composer, '  你好，NestJS  ');
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    expect(await screen.findByText('回复：你好，NestJS')).toBeInTheDocument();
    expect(requestOrder).toEqual(['create', 'send']);
    expect(
      queryClient.getQueryData(conversationKeys.messages(firstConversation.id)),
    ).toEqual(persistedMessages);
    expect(composer).toHaveValue('');
  });

  it('loads persisted history when a conversation is selected', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    const persistedMessages = createMessages('历史问题');
    server.use(
      http.get(`${apiUrl}/conversations/${firstConversation.id}/messages`, () =>
        HttpResponse.json({ messages: persistedMessages }),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));

    expect(await screen.findByText('历史问题')).toBeInTheDocument();
    expect(screen.getByText('回复：历史问题')).toBeInTheDocument();
  });

  it('keeps the draft when sending fails and succeeds when retried', async () => {
    useAuthenticatedSession();
    useConversationList([firstConversation]);
    server.use(
      http.get(`${apiUrl}/conversations/${firstConversation.id}/messages`, () =>
        HttpResponse.json({ messages: [] }),
      ),
    );
    let attempt = 0;
    server.use(
      http.post(
        `${apiUrl}/conversations/${firstConversation.id}/messages`,
        () => {
          attempt += 1;
          return attempt === 1
            ? new HttpResponse(null, { status: 500 })
            : HttpResponse.json(
                { messages: createMessages('请重试') },
                { status: 201 },
              );
        },
      ),
    );
    const user = userEvent.setup();
    renderChat();

    await user.click(await screen.findByRole('button', { name: '第一段对话' }));
    const composer = screen.getByRole('textbox', { name: '消息内容' });
    await user.type(composer, '请重试');
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    const retry = await screen.findByRole('button', { name: '重新发送' });
    expect(composer).toHaveValue('请重试');
    await user.click(retry);

    expect(await screen.findByText('回复：请重试')).toBeInTheDocument();
    expect(composer).toHaveValue('');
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
