import { render, screen, waitFor } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useCurrentUser } from '@/features/auth/queries';
import type { AuthUser } from '@/features/auth/types';

import { AuthGuard, GuestGuard } from './auth-guard';

const replace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
}));

vi.mock('@/features/auth/queries', () => ({
  useCurrentUser: vi.fn(),
}));

const user: AuthUser = {
  id: 'user-1',
  email: 'learner@example.com',
  name: 'Learner',
  createdAt: '2026-07-31T00:00:00.000Z',
  updatedAt: '2026-07-31T00:00:00.000Z',
};

const mockCurrentUser = vi.mocked(useCurrentUser);

describe('auth guards', () => {
  beforeEach(() => replace.mockReset());

  it('renders protected content for an authenticated user', () => {
    mockCurrentUser.mockReturnValue({
      data: user,
      isError: false,
      isPending: false,
    } as unknown as ReturnType<typeof useCurrentUser>);

    render(
      <AuthGuard nextPath="/account">
        {(currentUser) => <p>{currentUser.email}</p>}
      </AuthGuard>,
    );

    expect(screen.getByText(user.email)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('redirects an unauthenticated user with the intended path', async () => {
    const unauthorizedError = new AxiosError(
      'Unauthorized',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        config: { headers: {} },
        data: { message: 'Authentication required.' },
        headers: {},
        status: 401,
        statusText: 'Unauthorized',
      } as AxiosResponse,
    );
    mockCurrentUser.mockReturnValue({
      data: undefined,
      error: unauthorizedError,
      isError: true,
      isPending: false,
    } as unknown as ReturnType<typeof useCurrentUser>);

    render(
      <AuthGuard nextPath="/account?section=security">
        {() => <p>protected</p>}
      </AuthGuard>,
    );

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        '/login?next=%2Faccount%3Fsection%3Dsecurity',
      ),
    );
  });

  it('redirects authenticated guests away from auth pages', async () => {
    mockCurrentUser.mockReturnValue({
      data: user,
      isError: false,
      isPending: false,
      isSuccess: true,
    } as unknown as ReturnType<typeof useCurrentUser>);

    render(
      <GuestGuard redirectPath="/account">
        <p>login form</p>
      </GuestGuard>,
    );

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/account'));
    expect(screen.queryByText('login form')).not.toBeInTheDocument();
  });

  it('offers a retry instead of redirecting on a service error', () => {
    mockCurrentUser.mockReturnValue({
      data: undefined,
      error: new Error('Network unavailable'),
      isError: true,
      isPending: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useCurrentUser>);

    render(
      <AuthGuard nextPath="/chat">{() => <p>protected</p>}</AuthGuard>,
    );

    expect(screen.getByText('暂时无法连接工作区')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
