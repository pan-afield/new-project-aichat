import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { PropsWithChildren } from 'react';
import { describe, expect, it } from 'vitest';

import { server } from '@/test/server';

import {
  authKeys,
  useCurrentUser,
  useDeleteAccountMutation,
  useLoginMutation,
  useLogoutMutation,
  useUpdateProfileMutation,
} from './queries';
import type { AuthUser } from './types';

const apiUrl = '/api';
const user: AuthUser = {
  id: 'user-1',
  email: 'learner@example.com',
  name: 'Learner',
  createdAt: '2026-07-31T00:00:00.000Z',
  updatedAt: '2026-07-31T00:00:00.000Z',
};

function createHarness() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, Wrapper };
}

describe('auth queries', () => {
  it('restores the current session', async () => {
    server.use(
      http.get(`${apiUrl}/auth/me`, () => HttpResponse.json({ user })),
    );
    const { queryClient, Wrapper } = createHarness();
    const { result } = renderHook(() => useCurrentUser(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(user);
    expect(queryClient.getQueryData(authKeys.me)).toEqual(user);
  });

  it('writes login and profile updates into the session cache', async () => {
    const updatedUser = { ...user, name: 'Updated Learner' };
    server.use(
      http.post(`${apiUrl}/auth/login`, () => HttpResponse.json({ user })),
      http.patch(`${apiUrl}/auth/me`, () =>
        HttpResponse.json({ user: updatedUser }),
      ),
    );
    const { queryClient, Wrapper } = createHarness();
    const loginHook = renderHook(() => useLoginMutation(), {
      wrapper: Wrapper,
    });
    const updateHook = renderHook(() => useUpdateProfileMutation(), {
      wrapper: Wrapper,
    });

    await act(() =>
      loginHook.result.current.mutateAsync({
        email: user.email,
        password: 'password123',
      }),
    );
    expect(queryClient.getQueryData(authKeys.me)).toEqual(user);

    await act(() =>
      updateHook.result.current.mutateAsync({ name: 'Updated Learner' }),
    );
    expect(queryClient.getQueryData(authKeys.me)).toEqual(updatedUser);
  });

  it.each([
    { action: 'logout', method: 'post' },
    { action: 'delete', method: 'delete' },
  ])('clears the session cache after $action', async ({ method }) => {
    server.use(
      method === 'post'
        ? http.post(
            `${apiUrl}/auth/logout`,
            () => new HttpResponse(null, { status: 204 }),
          )
        : http.delete(
            `${apiUrl}/auth/me`,
            () => new HttpResponse(null, { status: 204 }),
          ),
    );
    const { queryClient, Wrapper } = createHarness();
    queryClient.setQueryData(authKeys.me, user);
    const logoutHook = renderHook(() => useLogoutMutation(), {
      wrapper: Wrapper,
    });
    const deleteHook = renderHook(() => useDeleteAccountMutation(), {
      wrapper: Wrapper,
    });

    await act(() =>
      method === 'post'
        ? logoutHook.result.current.mutateAsync()
        : deleteHook.result.current.mutateAsync({
            currentPassword: 'password123',
          }),
    );

    expect(queryClient.getQueryData(authKeys.me)).toBeUndefined();
  });
});
