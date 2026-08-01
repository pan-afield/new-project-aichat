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

  return render(<ChatView />, { wrapper: Wrapper });
}

function useAuthenticatedSession() {
  server.use(
    http.get(`${apiUrl}/auth/me`, () =>
      HttpResponse.json({ user: currentUser }),
    ),
  );
}

describe('ChatView', () => {
  beforeEach(() => {
    replace.mockReset();
    push.mockReset();
  });

  it('sends a message and appends the reply to the current conversation', async () => {
    useAuthenticatedSession();
    server.use(
      http.post(`${apiUrl}/chat/messages`, async ({ request }) => {
        expect(await request.json()).toEqual({ message: '你好，NestJS' });
        return HttpResponse.json({ reply: '这是临时回复：你好，NestJS' });
      }),
    );
    const user = userEvent.setup();
    renderChat();

    const composer = await screen.findByRole('textbox', { name: '消息内容' });
    const submit = screen.getByRole('button', { name: '发送消息' });
    expect(submit).toBeDisabled();

    await user.type(composer, '  你好，NestJS  ');
    await user.click(submit);

    expect(await screen.findByText('你好，NestJS')).toBeInTheDocument();
    expect(
      await screen.findByText('这是临时回复：你好，NestJS'),
    ).toBeInTheDocument();
    expect(composer).toHaveValue('');
  });

  it('keeps a failed message and succeeds when retried', async () => {
    useAuthenticatedSession();
    let attempt = 0;
    server.use(
      http.post(`${apiUrl}/chat/messages`, () => {
        attempt += 1;
        return attempt === 1
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json({ reply: '重试后的回复' });
      }),
    );
    const user = userEvent.setup();
    renderChat();

    const composer = await screen.findByRole('textbox', { name: '消息内容' });
    await user.type(composer, '请重试');
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    const retry = await screen.findByRole('button', { name: '重新发送' });
    expect(screen.getByText('消息发送失败，请稍后重试。')).toBeInTheDocument();
    await user.click(retry);

    expect(await screen.findByText('重试后的回复')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '重新发送' })).not.toBeInTheDocument();
  });

  it('clears the session and redirects when sending returns 401', async () => {
    useAuthenticatedSession();
    server.use(
      http.post(`${apiUrl}/chat/messages`, () =>
        HttpResponse.json(
          { message: 'Authentication required.', statusCode: 401 },
          { status: 401 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    const composer = await screen.findByRole('textbox', { name: '消息内容' });
    await user.type(composer, '需要登录');
    await user.click(screen.getByRole('button', { name: '发送消息' }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/login?next=%2Fchat'),
    );
  });

  it('starts a new local conversation by clearing visible messages', async () => {
    useAuthenticatedSession();
    server.use(
      http.post(`${apiUrl}/chat/messages`, () =>
        HttpResponse.json({ reply: '已经收到' }),
      ),
    );
    const user = userEvent.setup();
    renderChat();

    const composer = await screen.findByRole('textbox', { name: '消息内容' });
    await user.type(composer, '保留到清空前');
    await user.click(screen.getByRole('button', { name: '发送消息' }));
    expect(await screen.findByText('已经收到')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '新对话' }));
    expect(screen.queryByText('保留到清空前')).not.toBeInTheDocument();
    expect(screen.getByText('Learner，从一个问题开始。')).toBeInTheDocument();
  });
});
